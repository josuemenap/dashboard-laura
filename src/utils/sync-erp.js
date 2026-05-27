'use strict';
// sync-erp.js — Replica estructural + datos: MySQL ERP → MSSQL Express (failover)
// Uso: npm run sync
// Borra y recrea cada tabla en MSSQL con la misma estructura y datos de MySQL.
// Solo actúa sobre tsido_logic y tsido_logic_ghio — nunca toca dashboard_laura.

require('dotenv').config();
const mysql = require('mysql2/promise');
const sql   = require('mssql');

// ── Configuración ─────────────────────────────────────────────────────────────

const MYSQL_CFG = {
  host:               process.env.MYSQL_HOST,
  port:               parseInt(process.env.MYSQL_PORT) || 3306,
  user:               process.env.MYSQL_USER,
  password:           process.env.MYSQL_PASS,
  waitForConnections: true,
  connectionLimit:    3,
  connectTimeout:     30000,
  timezone:           '+00:00',
  dateStrings:        true   // fechas como string → evita conversión JS/UTC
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
const BATCH   = 2000;  // filas por lote

// ── Mapeo de tipos MySQL → tipo DDL MSSQL ─────────────────────────────────────

function toDdl(col) {
  const t   = (col.DATA_TYPE || '').toLowerCase();
  const len = col.CHARACTER_MAXIMUM_LENGTH;
  const p   = col.NUMERIC_PRECISION;
  const s   = col.NUMERIC_SCALE;

  switch (t) {
    case 'bigint':                            return 'BIGINT';
    case 'int': case 'mediumint':            return 'INT';
    case 'smallint':                          return 'SMALLINT';
    case 'tinyint':                           return 'SMALLINT'; // MySQL TINYINT signed (-128..127) → MSSQL SMALLINT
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
    case 'tinyint':                           return sql.SmallInt; // TINYINT signed → SMALLINT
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

// ── Limpieza de valores antes de insertar en MSSQL ───────────────────────────

function clean(val, dataType) {
  if (val === null || val === undefined) return null;
  const t = (dataType || '').toLowerCase();

  // Buffer de MySQL: BIT(1) → número; BLOB/BINARY → mantener como Buffer
  if (Buffer.isBuffer(val)) {
    if (t === 'bit') return val[0];
    return val;   // BLOB, VARBINARY, BINARY → Buffer completo
  }

  // Fechas inválidas de MySQL ('0000-00-00...') → NULL
  if ((t === 'datetime' || t === 'timestamp' || t === 'date') &&
      typeof val === 'string' &&
      (val.startsWith('0000') || val.trim() === '')) {
    return null;
  }

  // BIT/BOOL → entero 0 ó 1
  if (t === 'bit' || t === 'bool' || t === 'boolean') {
    return val ? 1 : 0;
  }

  return val;
}

// ── Helpers de base de datos ──────────────────────────────────────────────────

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

async function dropAndCreate(pool, tableName, columns) {
  await pool.request().query(
    `IF OBJECT_ID('dbo.[${tableName}]','U') IS NOT NULL DROP TABLE dbo.[${tableName}]`
  );

  const defs = columns.map(c =>
    // Tablas espejo de failover: siempre NULL — MySQL puede tener NULLs en columnas
    // declaradas NOT NULL cuando strict_mode está deshabilitado. MSSQL es más estricto.
    `  [${c.COLUMN_NAME}] ${toDdl(c)} NULL`
  );

  await pool.request().query(
    `CREATE TABLE dbo.[${tableName}] (\n${defs.join(',\n')}\n)`
  );
}

async function copyData(mysqlConn, mssqlPool, dbName, tableName, columns) {
  const [[{ n: total }]] = await mysqlConn.query(
    `SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${tableName}\``
  );

  if (total === 0) return { total: 0, copiado: 0 };

  let offset = 0;
  let copiado = 0;

  while (offset < total) {
    const [rows] = await mysqlConn.query(
      `SELECT * FROM \`${dbName}\`.\`${tableName}\` LIMIT ${BATCH} OFFSET ${offset}`
    );
    if (!rows.length) break;

    const tbl = new sql.Table(`[${tableName}]`);
    tbl.create = false;

    columns.forEach(c =>
      tbl.columns.add(c.COLUMN_NAME, toBulk(c), { nullable: true }) // todas NULL en tabla espejo
    );

    rows.forEach(row =>
      tbl.rows.add(...columns.map(c => clean(row[c.COLUMN_NAME], c.DATA_TYPE)))
    );

    await mssqlPool.request().bulk(tbl);
    copiado += rows.length;
    offset  += BATCH;

    if (total > 1000) {
      process.stdout.write(
        `\r      ${copiado.toLocaleString('es-DO').padStart(8)} / ${total.toLocaleString('es-DO')} filas`
      );
    }
  }

  if (total > 1000) process.stdout.write('\n');
  return { total, copiado };
}

// ── Validación final ──────────────────────────────────────────────────────────

async function validar(mysqlConn, mssqlPool, dbName, tableName) {
  const [[{ n: myCount }]] = await mysqlConn.query(
    `SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${tableName}\``
  );
  const msResult = await mssqlPool.request()
    .query(`SELECT COUNT(*) AS n FROM dbo.[${tableName}]`);
  const msCount = msResult.recordset[0].n;
  return { myCount, msCount, ok: Number(myCount) === Number(msCount) };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const inicio = Date.now();

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║       Sync ERP: MySQL  →  MSSQL Express (failover)          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');

  const mysqlPool = mysql.createPool(MYSQL_CFG);
  const conn      = await mysqlPool.getConnection();
  console.log('\n✅  MySQL conectado');

  const resumen = [];

  for (const dbName of ERP_DBS) {
    console.log(`\n┌── ${dbName} ${'─'.repeat(55 - dbName.length)}`);

    let mssqlPool;
    try {
      mssqlPool = await new sql.ConnectionPool({ ...MSSQL_BASE, database: dbName }).connect();
      console.log(`│   MSSQL conectado`);
    } catch (err) {
      console.log(`│   ❌ No se pudo conectar a MSSQL ${dbName}: ${err.message}`);
      continue;
    }

    const tables = await getTables(conn, dbName);
    console.log(`│   ${tables.length} tablas a procesar\n`);

    for (const tableName of tables) {
      process.stdout.write(`│   ${tableName.padEnd(48)}`);

      try {
        const columns = await getColumns(conn, dbName, tableName);
        await dropAndCreate(mssqlPool, tableName, columns);
        const { total, copiado } = await copyData(conn, mssqlPool, dbName, tableName, columns);
        const ok = total === copiado;
        const label = ok
          ? `✅  ${copiado.toLocaleString('es-DO').padStart(9)} filas`
          : `⚠️   ${copiado}/${total} (diferencia)`;
        console.log(label);
        resumen.push({ db: dbName, tabla: tableName, total, copiado, ok });
      } catch (err) {
        const msg = err.message.replace(/\n/g, ' ').slice(0, 75);
        console.log(`❌  ${msg}`);
        resumen.push({ db: dbName, tabla: tableName, total: -1, copiado: -1, ok: false, err: err.message });
      }
    }

    console.log(`└${'─'.repeat(60)}`);
    await mssqlPool.close();
  }

  conn.release();
  await mysqlPool.end();

  // ── Resumen ────────────────────────────────────────────────────────────────
  const totalOk    = resumen.filter(r => r.ok).length;
  const totalFail  = resumen.filter(r => !r.ok).length;
  const totalFilas = resumen.reduce((s, r) => s + Math.max(r.copiado, 0), 0);
  const seg        = ((Date.now() - inicio) / 1000).toFixed(1);

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log(`║  ✅  Tablas OK   : ${String(totalOk).padEnd(41)}║`);
  console.log(`║  ❌  Con error   : ${String(totalFail).padEnd(41)}║`);
  console.log(`║  📋  Total filas : ${totalFilas.toLocaleString('es-DO').padEnd(41)}║`);
  console.log(`║  ⏱   Tiempo      : ${(seg + ' seg').padEnd(41)}║`);
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  if (totalFail > 0) {
    console.log('Tablas con error:');
    resumen
      .filter(r => !r.ok)
      .forEach(r => console.log(`  ❌  ${r.db}.${r.tabla}  —  ${(r.err || 'diferencia').slice(0, 100)}`));
    console.log('');
  }

  process.exit(totalFail > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('\n❌  Error fatal:', err.message);
  process.exit(1);
});
