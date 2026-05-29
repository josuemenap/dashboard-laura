'use strict';
// sync-incremental.js — Sync incremental MySQL ERP -> MSSQL Express
//
// Estrategia por tabla:
//   - Tabla NO existe en MSSQL  → crear + full copy
//   - Tabla CON PK auto-inc     → insertar solo filas donde PK > max MSSQL (cursor)
//   - Tabla SIN PK auto-inc     → comparar conteos; si difieren, full sync de esa tabla
//
// Uso standalone : npm run sync:inc
// Uso scheduler  : require('./sync-incremental').runIncrementalSync()

require('dotenv').config();
const mysql = require('mysql2/promise');
const sql   = require('mssql');

// ── Configuracion ──────────────────────────────────────────────────────────────

const MYSQL_CFG = {
  host:               process.env.MYSQL_HOST,
  port:               parseInt(process.env.MYSQL_PORT) || 3306,
  user:               process.env.MYSQL_USER,
  password:           process.env.MYSQL_PASS,
  waitForConnections: true,
  connectionLimit:    3,
  connectTimeout:     30000,
  timezone:           '+00:00',
  dateStrings:        true
};

const MSSQL_BASE = {
  server:   process.env.MSSQL_HOST || 'localhost',
  port:     parseInt(process.env.MSSQL_PORT) || 1433,
  user:     process.env.MSSQL_USER,
  password: process.env.MSSQL_PASS,
  options:  { trustServerCertificate: true, encrypt: false },
  pool:     { max: 3, min: 0, idleTimeoutMillis: 30000 }
};

const ERP_DBS = ['tsido_logic', 'tsido_logic_ghio'];
const BATCH   = 2000;

// ── Mapeo de tipos MySQL → DDL MSSQL ──────────────────────────────────────────

function toDdl(col) {
  const t   = (col.DATA_TYPE || '').toLowerCase();
  const len = col.CHARACTER_MAXIMUM_LENGTH;
  const p   = col.NUMERIC_PRECISION;
  const s   = col.NUMERIC_SCALE;

  switch (t) {
    case 'bigint':                            return 'BIGINT';
    case 'int': case 'mediumint':            return 'INT';
    case 'smallint':                          return 'SMALLINT';
    case 'tinyint':                           return 'SMALLINT';
    case 'decimal': case 'numeric':          return `DECIMAL(${p || 18},${s || 0})`;
    case 'float': case 'double':             return 'FLOAT';
    case 'char':                              return `CHAR(${len > 0 ? len : 1})`;
    case 'varchar':
      return (len > 0 && len <= 4000) ? `VARCHAR(${len})` : 'VARCHAR(MAX)';
    case 'tinytext':                          return 'VARCHAR(255)';
    case 'text': case 'mediumtext':
    case 'longtext':                          return 'VARCHAR(MAX)';
    case 'datetime': case 'timestamp':       return 'DATETIME';
    case 'date':                              return 'DATE';
    case 'time':                              return 'TIME(0)';
    case 'year':                              return 'SMALLINT';
    case 'bit': case 'bool': case 'boolean': return 'BIT';
    case 'json': case 'enum': case 'set':    return 'VARCHAR(MAX)';
    case 'binary':  return `BINARY(${len > 0 ? len : 1})`;
    case 'varbinary': return len > 0 ? `VARBINARY(${len})` : 'VARBINARY(MAX)';
    case 'blob': case 'tinyblob':
    case 'mediumblob': case 'longblob':       return 'VARBINARY(MAX)';
    default:                                  return 'VARCHAR(255)';
  }
}

// ── Mapeo de tipos MySQL → tipo mssql para bulk insert ────────────────────────

function toBulk(col) {
  const t   = (col.DATA_TYPE || '').toLowerCase();
  const len = col.CHARACTER_MAXIMUM_LENGTH;
  const p   = col.NUMERIC_PRECISION;
  const s   = col.NUMERIC_SCALE;
  const MAX = sql.MAX;

  switch (t) {
    case 'bigint':                            return sql.BigInt;
    case 'int': case 'mediumint':            return sql.Int;
    case 'smallint': case 'year':
    case 'tinyint':                           return sql.SmallInt;
    case 'decimal': case 'numeric':          return sql.Decimal(p || 18, s || 0);
    case 'float': case 'double':             return sql.Float;
    case 'char':                              return sql.Char(len > 0 ? len : 1);
    case 'varchar':
      return (len > 0 && len <= 4000) ? sql.VarChar(len) : sql.VarChar(MAX);
    case 'tinytext':                          return sql.VarChar(255);
    case 'text': case 'mediumtext':
    case 'longtext':                          return sql.VarChar(MAX);
    case 'datetime': case 'timestamp':       return sql.DateTime;
    case 'date':                              return sql.Date;
    case 'time':                              return sql.Time(0);
    case 'bit': case 'bool': case 'boolean': return sql.Bit;
    case 'json': case 'enum': case 'set':    return sql.VarChar(MAX);
    case 'binary':                            return sql.Binary;
    case 'varbinary':
      return len > 0 ? sql.VarBinary(len) : sql.VarBinary(MAX);
    case 'blob': case 'tinyblob':
    case 'mediumblob': case 'longblob':       return sql.VarBinary(MAX);
    default:                                  return sql.VarChar(255);
  }
}

// ── Limpieza de valores para MSSQL ────────────────────────────────────────────

function clean(val, dataType) {
  if (val === null || val === undefined) return null;
  const t = (dataType || '').toLowerCase();

  if (Buffer.isBuffer(val)) {
    if (t === 'bit') return val[0];
    return val;
  }

  if ((t === 'datetime' || t === 'timestamp' || t === 'date') &&
      typeof val === 'string' &&
      (val.startsWith('0000') || val.trim() === '')) {
    return null;
  }

  if (t === 'bit' || t === 'bool' || t === 'boolean') {
    return val ? 1 : 0;
  }

  return val;
}

// ── Helpers MySQL ──────────────────────────────────────────────────────────────

async function getTables(conn, dbName) {
  const [rows] = await conn.query(
    `SELECT TABLE_NAME
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
     ORDER BY TABLE_NAME`,
    [dbName]
  );
  return rows.map(r => r.TABLE_NAME);
}

async function getColumns(conn, dbName, tableName) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME, DATA_TYPE,
            CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION,
            NUMERIC_SCALE, IS_NULLABLE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [dbName, tableName]
  );
  return rows;
}

async function getPkAutoInc(conn, dbName, tableName) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND EXTRA LIKE '%auto_increment%'
     LIMIT 1`,
    [dbName, tableName]
  );
  return rows.length ? rows[0].COLUMN_NAME : null;
}

// ── Helpers MSSQL ─────────────────────────────────────────────────────────────

async function mssqlTableExists(pool, tableName) {
  const res = await pool.request()
    .query(`SELECT OBJECT_ID('dbo.[${tableName}]','U') AS oid`);
  return res.recordset[0].oid !== null;
}

async function getMssqlCount(pool, tableName) {
  const res = await pool.request()
    .query(`SELECT COUNT(*) AS n FROM dbo.[${tableName}]`);
  return Number(res.recordset[0].n);
}

async function getMssqlMaxPk(pool, tableName, pkCol) {
  const res = await pool.request()
    .query(`SELECT ISNULL(MAX([${pkCol}]), 0) AS maxPk FROM dbo.[${tableName}]`);
  return Number(res.recordset[0].maxPk);
}

async function crearTabla(pool, tableName, columns) {
  const defs = columns.map(c => `  [${c.COLUMN_NAME}] ${toDdl(c)} NULL`);
  await pool.request().query(
    `CREATE TABLE dbo.[${tableName}] (\n${defs.join(',\n')}\n)`
  );
}

async function dropYCrear(pool, tableName, columns) {
  await pool.request().query(
    `IF OBJECT_ID('dbo.[${tableName}]','U') IS NOT NULL DROP TABLE dbo.[${tableName}]`
  );
  await crearTabla(pool, tableName, columns);
}

// ── Copia de filas ────────────────────────────────────────────────────────────
// Para full sync: usa LIMIT/OFFSET (tabla pequeña, sin PK conocido).
// Para incremental: usa cursor por PK (eficiente en tablas millonarias).

async function copiarConOffset(mysqlConn, mssqlPool, dbName, tableName, columns, total) {
  let offset = 0, copiado = 0;
  while (offset < total) {
    const [rows] = await mysqlConn.query(
      `SELECT * FROM \`${dbName}\`.\`${tableName}\` LIMIT ${BATCH} OFFSET ${offset}`
    );
    if (!rows.length) break;

    const tbl = new sql.Table(`[${tableName}]`);
    tbl.create = false;
    columns.forEach(c => tbl.columns.add(c.COLUMN_NAME, toBulk(c), { nullable: true }));
    rows.forEach(row => tbl.rows.add(...columns.map(c => clean(row[c.COLUMN_NAME], c.DATA_TYPE))));

    await mssqlPool.request().bulk(tbl);
    copiado += rows.length;
    offset  += BATCH;
  }
  return copiado;
}

async function copiarNuevasPorCursor(mysqlConn, mssqlPool, dbName, tableName, columns, pkCol, desdePk) {
  let lastPk = desdePk, copiado = 0;

  while (true) {
    const [rows] = await mysqlConn.query(
      `SELECT * FROM \`${dbName}\`.\`${tableName}\`
       WHERE \`${pkCol}\` > ? ORDER BY \`${pkCol}\` LIMIT ${BATCH}`,
      [lastPk]
    );
    if (!rows.length) break;

    const tbl = new sql.Table(`[${tableName}]`);
    tbl.create = false;
    columns.forEach(c => tbl.columns.add(c.COLUMN_NAME, toBulk(c), { nullable: true }));
    rows.forEach(row => tbl.rows.add(...columns.map(c => clean(row[c.COLUMN_NAME], c.DATA_TYPE))));

    await mssqlPool.request().bulk(tbl);
    copiado += rows.length;
    lastPk   = rows[rows.length - 1][pkCol];
    if (rows.length < BATCH) break;
  }
  return copiado;
}

// ── Logica de sync por tabla ───────────────────────────────────────────────────

async function syncTabla(conn, mssqlPool, dbName, tableName) {
  const columns = await getColumns(conn, dbName, tableName);
  const existe  = await mssqlTableExists(mssqlPool, tableName);

  if (!existe) {
    await crearTabla(mssqlPool, tableName, columns);
    const [[{ n: total }]] = await conn.query(
      `SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${tableName}\``
    );
    const copiado = await copiarConOffset(conn, mssqlPool, dbName, tableName, columns, Number(total));
    return { tipo: 'full-nuevo', filas: copiado };
  }

  const pkCol = await getPkAutoInc(conn, dbName, tableName);

  if (pkCol) {
    const maxPk   = await getMssqlMaxPk(mssqlPool, tableName, pkCol);
    const copiado = await copiarNuevasPorCursor(conn, mssqlPool, dbName, tableName, columns, pkCol, maxPk);
    return { tipo: 'incremental', filas: copiado };
  }

  // Sin PK auto-inc: comparar conteos y hacer full sync si difieren
  const [[{ n: mysqlCount }]] = await conn.query(
    `SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${tableName}\``
  );
  const mssqlCount = await getMssqlCount(mssqlPool, tableName);

  if (Number(mysqlCount) === mssqlCount) {
    return { tipo: 'sin-cambios', filas: 0 };
  }

  await dropYCrear(mssqlPool, tableName, columns);
  const copiado = await copiarConOffset(conn, mssqlPool, dbName, tableName, columns, Number(mysqlCount));
  return { tipo: 'full-sync', filas: copiado };
}

// ── Tabla sync_log en dashboard_laura ─────────────────────────────────────────

async function ensureSyncLog(dashPool) {
  await dashPool.request().query(`
    IF OBJECT_ID('sync_log','U') IS NULL
    CREATE TABLE sync_log (
      id           INT IDENTITY(1,1) PRIMARY KEY,
      ejecutado_at DATETIME NOT NULL DEFAULT GETDATE(),
      duracion_seg FLOAT        NULL,
      tablas_ok    INT      NOT NULL DEFAULT 0,
      tablas_error INT      NOT NULL DEFAULT 0,
      filas_nuevas INT      NOT NULL DEFAULT 0,
      resumen      VARCHAR(MAX) NULL
    )
  `);
}

// ── Punto de entrada principal ────────────────────────────────────────────────

async function runIncrementalSync() {
  const inicio = Date.now();

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║       Sync Incremental ERP: MySQL  ->  MSSQL Express         ║');
  console.log(`║       ${new Date().toLocaleString('es-DO').padEnd(54)}║`);
  console.log('╚══════════════════════════════════════════════════════════════╝');

  const mysqlPool = mysql.createPool(MYSQL_CFG);
  const conn      = await mysqlPool.getConnection();
  console.log('\n  MySQL conectado');

  const dashPool = await new sql.ConnectionPool({
    ...MSSQL_BASE, database: process.env.MSSQL_DB || 'dashboard_laura'
  }).connect();
  await ensureSyncLog(dashPool);

  const resumen = [];
  let totalNuevas = 0;

  for (const dbName of ERP_DBS) {
    console.log(`\n┌── ${dbName}`);

    let mssqlPool;
    try {
      mssqlPool = await new sql.ConnectionPool({ ...MSSQL_BASE, database: dbName }).connect();
      console.log(`│   MSSQL conectado`);
    } catch (err) {
      console.log(`│   ❌ No se pudo conectar: ${err.message}`);
      resumen.push({ db: dbName, tabla: '*', tipo: 'error-conexion', filas: 0, ok: false, err: err.message });
      continue;
    }

    const tables = await getTables(conn, dbName);
    console.log(`│   ${tables.length} tablas\n`);

    for (const tableName of tables) {
      process.stdout.write(`│   ${tableName.padEnd(48)}`);
      try {
        const result = await syncTabla(conn, mssqlPool, dbName, tableName);
        let label;
        if (result.tipo === 'sin-cambios') {
          label = `--  sin cambios`;
        } else if (result.tipo === 'incremental') {
          label = `+${result.filas.toLocaleString('es-DO')} nuevas`;
        } else {
          label = `${result.filas.toLocaleString('es-DO')} filas (${result.tipo})`;
        }
        console.log(label);
        resumen.push({ db: dbName, tabla: tableName, ...result, ok: true });
        totalNuevas += result.filas;
      } catch (err) {
        console.log(`❌  ${err.message.replace(/\n/g, ' ').slice(0, 70)}`);
        resumen.push({ db: dbName, tabla: tableName, tipo: 'error', filas: 0, ok: false, err: err.message });
      }
    }

    console.log(`└${'─'.repeat(60)}`);
    await mssqlPool.close();
  }

  conn.release();
  await mysqlPool.end();

  const seg      = ((Date.now() - inicio) / 1000).toFixed(1);
  const tabOk    = resumen.filter(r => r.ok).length;
  const tabErr   = resumen.filter(r => !r.ok).length;

  // Guardar resumen en sync_log
  try {
    const detalle = resumen
      .filter(r => !r.ok || r.filas > 0)
      .map(r => ({ db: r.db, tabla: r.tabla, tipo: r.tipo, filas: r.filas, error: r.err }));

    await dashPool.request()
      .input('dur',     sql.Float,            parseFloat(seg))
      .input('ok',      sql.Int,              tabOk)
      .input('err',     sql.Int,              tabErr)
      .input('nuevas',  sql.Int,              totalNuevas)
      .input('resumen', sql.VarChar(sql.MAX), JSON.stringify(detalle))
      .query(`INSERT INTO sync_log (duracion_seg, tablas_ok, tablas_error, filas_nuevas, resumen)
              VALUES (@dur, @ok, @err, @nuevas, @resumen)`);
  } catch (logErr) {
    console.warn('  Advertencia: no se pudo escribir en sync_log:', logErr.message);
  }

  await dashPool.close();

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log(`║  Tablas procesadas : ${String(tabOk).padEnd(40)}║`);
  console.log(`║  Con error         : ${String(tabErr).padEnd(40)}║`);
  console.log(`║  Filas nuevas      : ${totalNuevas.toLocaleString('es-DO').padEnd(40)}║`);
  console.log(`║  Tiempo            : ${(seg + ' seg').padEnd(40)}║`);
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  return { tabOk, tabErr, totalNuevas, seg };
}

// Cuando se ejecuta directamente: npm run sync:inc
if (require.main === module) {
  runIncrementalSync()
    .then(r => process.exit(r.tabErr > 0 ? 1 : 0))
    .catch(err => {
      console.error('\n❌  Error fatal:', err.message);
      process.exit(1);
    });
}

module.exports = { runIncrementalSync };
