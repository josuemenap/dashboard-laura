require('dotenv').config();
const mysql = require('mysql2/promise');
const sql   = require('mssql');

// ── Empresas disponibles ───────────────────────────────────────────────────────
const DB_EMPRESAS = {
  tsido_logic:      'Principal',
  tsido_logic_ghio: 'Ghio'
};

// ── Configuración MSSQL ────────────────────────────────────────────────────────
//
// Tres bases de datos en DESKTOP-9QU7S3B\SQLEXPRESS:
//   dashboard_laura   → tablas de seguridad/análisis (usuarios, roles)
//   tsido_logic       → espejo ERP Principal  (misma estructura que MySQL tsido_logic)
//   tsido_logic_ghio  → espejo ERP Ghio       (misma estructura que MySQL tsido_logic_ghio)
//
// Se usan tres ConnectionPool independientes para que cada conexión quede
// directamente apuntada a su BD — sin prefijos de BD en las queries de failover.

const _mssqlBase = {
  server:   process.env.MSSQL_HOST || 'localhost',
  port:     parseInt(process.env.MSSQL_PORT) || 1433,
  user:     process.env.MSSQL_USER,
  password: process.env.MSSQL_PASS,
  options:  { trustServerCertificate: true, encrypt: false },
  pool:     { max: 10, min: 0, idleTimeoutMillis: 30000 }
};

const MSSQL_CONFIGS = {
  dashboard_laura:  { ..._mssqlBase, database: process.env.MSSQL_DB || 'dashboard_laura' },
  tsido_logic:      { ..._mssqlBase, database: 'tsido_logic'      },
  tsido_logic_ghio: { ..._mssqlBase, database: 'tsido_logic_ghio' }
};

// ── Configuración MySQL ────────────────────────────────────────────────────────
const MYSQL_CONFIG = {
  host:               process.env.MYSQL_HOST,
  port:               parseInt(process.env.MYSQL_PORT) || 3306,
  user:               process.env.MYSQL_USER,
  password:           process.env.MYSQL_PASS,
  // Sin 'database': las queries referencian la BD por nombre (cross-DB queries).
  waitForConnections: true,
  connectionLimit:    10,
  connectTimeout:     5000,
  timezone:           '+00:00'
};

// ── Estado interno ─────────────────────────────────────────────────────────────
let mssqlPools   = {};      // { dashboard_laura, tsido_logic, tsido_logic_ghio }
let mysqlPool    = null;
let mysqlOnline  = false;

const RETRY_MS = 60_000;

// ── Inicialización ─────────────────────────────────────────────────────────────

async function initConnections() {
  // dashboard_laura es obligatoria (login, roles del sistema)
  try {
    mssqlPools.dashboard_laura = await new sql.ConnectionPool(MSSQL_CONFIGS.dashboard_laura).connect();
    console.log('✅  MSSQL dashboard_laura conectado    (seguridad/análisis)');
  } catch (err) {
    throw new Error(`MSSQL dashboard_laura no disponible: ${err.message}`);
  }

  // BDs espejo ERP — opcionales: si no tienen datos cargados sigue funcionando
  // con MySQL. El failover solo actúa cuando MySQL cae.
  for (const dbName of Object.keys(DB_EMPRESAS)) {
    try {
      mssqlPools[dbName] = await new sql.ConnectionPool(MSSQL_CONFIGS[dbName]).connect();
      console.log(`✅  MSSQL ${dbName} conectado  (failover ERP ${DB_EMPRESAS[dbName]})`);
    } catch (err) {
      console.warn(`⚠️   MSSQL ${dbName} no disponible — failover ERP ${DB_EMPRESAS[dbName]} sin respaldo`);
    }
  }

  // MySQL — fuente de verdad del negocio
  await tryConnectMySQL();

  setInterval(async () => {
    if (!mysqlOnline) {
      console.log('🔄  Reintentando conexión a MySQL...');
      await tryConnectMySQL();
    }
  }, RETRY_MS);
}

async function tryConnectMySQL() {
  try {
    const pool = mysql.createPool(MYSQL_CONFIG);
    const conn = await pool.getConnection();
    await conn.query('SELECT 1');
    conn.release();
    mysqlPool   = pool;
    mysqlOnline = true;
    console.log('✅  MySQL conectado           (business DB — ventas/productos/clientes)');
  } catch (err) {
    mysqlOnline = false;
    mysqlPool   = null;
    console.warn('⚠️   MySQL no disponible — activando failover MSSQL');
  }
}

// ── Dashboard DB (dashboard_laura) ────────────────────────────────────────────
// Solo para tablas exclusivas del dashboard (usuarios, roles).

async function queryDashboard(query, inputs = {}) {
  const req = mssqlPools.dashboard_laura.request();
  Object.entries(inputs).forEach(([k, v]) => req.input(k, v));
  const result = await req.query(query);
  return result.recordset;
}

async function writeDashboard(query, inputs = {}, appUser = null) {
  const req = mssqlPools.dashboard_laura.request();

  // Si viene el usuario de la app, lo inyectamos como CONTEXT_INFO en el mismo
  // batch para que el trigger TR_usuarios_auditoria pueda leerlo.
  let finalQuery = query;
  if (appUser) {
    const buf = Buffer.alloc(128, 0);
    Buffer.from(String(appUser).substring(0, 128), 'utf8').copy(buf);
    req.input('_ctx', buf);
    finalQuery = `SET CONTEXT_INFO @_ctx;\n${query}`;
  }

  Object.entries(inputs).forEach(([k, v]) => req.input(k, v));
  return req.query(finalQuery);
}

// ── Consulta multi-empresa (MSSQL local primario → MySQL fallback) ────────────
//
// queryTemplate: string con {{DB}} y {{EMPRESA}} como placeholders.
//   En MSSQL  → {{DB}} se elimina (cada pool ya esta en su BD).
//   En MySQL  → {{DB}} se reemplaza por `tsido_logic` (cross-DB con backticks).
//
// empresa: 'tsido_logic' | 'tsido_logic_ghio' | 'ambas'
// params : array de valores para los ? posicionales.

async function queryEmpresa(queryTemplate, params = [], empresa = 'ambas') {
  const dbs = empresa === 'ambas'
    ? Object.keys(DB_EMPRESAS)
    : [empresa];

  // ── MSSQL local (primario — lectura local, sin carga de red al ERP) ─────────
  const mssqlReady = dbs.every(db => mssqlPools[db]);
  if (mssqlReady) {
    try {
      const allRows = [];
      for (const db of dbs) {
        const pool = mssqlPools[db];
        let idx = 0;
        const mssqlQuery = queryTemplate
          .replace(/\{\{DB\}\}\./g,      '')
          .replace(/\{\{DB\}\}/g,        '')
          .replace(/`/g,                 '')
          .replace(/\{\{EMPRESA\}\}/g,   DB_EMPRESAS[db])
          .replace(/\?/g,                () => `@p${idx++}`)
          // LIMIT N / LIMIT @pN → MSSQL FETCH (requiere ORDER BY previo)
          .replace(/\bLIMIT\s+(@p\d+|\d+)\b/gi, 'OFFSET 0 ROWS FETCH NEXT $1 ROWS ONLY');

        const req = pool.request();
        params.forEach((v, i) => req.input(`p${i}`, v));
        const result = await req.query(mssqlQuery);
        allRows.push(...result.recordset);
      }
      return allRows;
    } catch (err) {
      console.warn('⚠️   MSSQL read falló, activando fallback MySQL:', err.message);
    }
  }

  // ── MySQL (fallback — MSSQL no disponible) ────────────────────────────────
  if (mysqlOnline) {
    try {
      const parts = dbs.map(db =>
        queryTemplate
          .replace(/\{\{DB\}\}/g,      `\`${db}\``)
          .replace(/\{\{EMPRESA\}\}/g, DB_EMPRESAS[db])
      );
      const fullQuery  = parts.join('\nUNION ALL\n');
      const fullParams = Array(dbs.length).fill(params).flat();
      const [rows] = await mysqlPool.query(fullQuery, fullParams);
      return rows;
    } catch (err) {
      console.warn('⚠️   MySQL fallback también falló:', err.message);
      mysqlOnline = false;
    }
  }

  throw new Error(`Sin fuente de datos disponible para empresa: ${empresa}`);
}

// ── Estado de conexiones (indicador visual en el Overview) ────────────────────

function getDbStatus() {
  const erpOk = !!(mssqlPools.tsido_logic && mssqlPools.tsido_logic_ghio);
  return {
    mysql:        mysqlOnline                      ? 'online' : 'offline',
    mssql_dash:   mssqlPools.dashboard_laura       ? 'online' : 'offline',
    mssql_logic:  mssqlPools.tsido_logic           ? 'online' : 'offline',
    mssql_ghio:   mssqlPools.tsido_logic_ghio      ? 'online' : 'offline',
    fuenteActiva: erpOk ? 'mssql' : (mysqlOnline   ? 'mysql'  : 'sin_datos')
  };
}

module.exports = {
  initConnections,
  queryDashboard,
  writeDashboard,
  queryEmpresa,
  getDbStatus,
  DB_EMPRESAS
};
