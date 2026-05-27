'use strict';
// validate-erp.js — Protocolo de validación y reparación del failover ERP
//
// Pasos del protocolo:
//   1. Detectar tablas presentes en MySQL pero ausentes en MSSQL
//   2. Comparar cantidad de registros tabla a tabla
//   3. Recargar individualmente las tablas con diferencias (menor a mayor)
//   4. Revalidar — reintentar hasta MAX_REINTENTOS veces por tabla
//   5. Reporte final de ambas BDs con estado completo
//
// Uso: npm run validate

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

const ERP_DBS       = ['tsido_logic', 'tsido_logic_ghio'];
const BATCH         = 2000;
const MAX_REINTENTOS = 3;

// ── Mapeo de tipos (idéntico a sync-erp.js) ───────────────────────────────────

function toDdl(col) {
  const t = (col.DATA_TYPE || '').toLowerCase();
  const len = col.CHARACTER_MAXIMUM_LENGTH;
  const p = col.NUMERIC_PRECISION, s = col.NUMERIC_SCALE;
  switch (t) {
    case 'bigint':                            return 'BIGINT';
    case 'int': case 'mediumint':            return 'INT';
    case 'smallint':                          return 'SMALLINT';
    case 'tinyint':                           return 'SMALLINT';
    case 'decimal': case 'numeric':          return `DECIMAL(${p||18},${s||0})`;
    case 'float': case 'double':             return 'FLOAT';
    case 'char':                              return `CHAR(${len>0?len:1})`;
    case 'varchar':
      return (len>0 && len<=4000) ? `VARCHAR(${len})` : 'VARCHAR(MAX)';
    case 'tinytext':                          return 'VARCHAR(255)';
    case 'text': case 'mediumtext':
    case 'longtext':                          return 'VARCHAR(MAX)';
    case 'datetime': case 'timestamp':       return 'DATETIME';
    case 'date':                              return 'DATE';
    case 'time':                              return 'TIME(0)';
    case 'year':                              return 'SMALLINT';
    case 'bit': case 'bool': case 'boolean': return 'BIT';
    case 'json': case 'enum': case 'set':    return 'VARCHAR(MAX)';
    case 'binary':  return `BINARY(${len>0?len:1})`;
    case 'varbinary': return len>0 ? `VARBINARY(${len})` : 'VARBINARY(MAX)';
    case 'blob': case 'tinyblob':
    case 'mediumblob': case 'longblob':       return 'VARBINARY(MAX)';
    default:                                  return 'VARCHAR(255)';
  }
}

function toBulk(col) {
  const t = (col.DATA_TYPE || '').toLowerCase();
  const len = col.CHARACTER_MAXIMUM_LENGTH;
  const p = col.NUMERIC_PRECISION, s = col.NUMERIC_SCALE;
  const MAX = sql.MAX;
  switch (t) {
    case 'bigint':                            return sql.BigInt;
    case 'int': case 'mediumint':            return sql.Int;
    case 'smallint': case 'year':
    case 'tinyint':                           return sql.SmallInt;
    case 'decimal': case 'numeric':          return sql.Decimal(p||18, s||0);
    case 'float': case 'double':             return sql.Float;
    case 'char':                              return sql.Char(len>0?len:1);
    case 'varchar':
      return (len>0 && len<=4000) ? sql.VarChar(len) : sql.VarChar(MAX);
    case 'tinytext':                          return sql.VarChar(255);
    case 'text': case 'mediumtext':
    case 'longtext':                          return sql.VarChar(MAX);
    case 'datetime': case 'timestamp':       return sql.DateTime;
    case 'date':                              return sql.Date;
    case 'time':                              return sql.Time(0);
    case 'bit': case 'bool': case 'boolean': return sql.Bit;
    case 'json': case 'enum': case 'set':    return sql.VarChar(MAX);
    case 'binary':                            return sql.Binary;
    case 'varbinary': return len>0 ? sql.VarBinary(len) : sql.VarBinary(MAX);
    case 'blob': case 'tinyblob':
    case 'mediumblob': case 'longblob':       return sql.VarBinary(MAX);
    default:                                  return sql.VarChar(255);
  }
}

function clean(val, dataType) {
  if (val === null || val === undefined) return null;
  const t = (dataType || '').toLowerCase();
  if (Buffer.isBuffer(val)) {
    return t === 'bit' ? val[0] : val;
  }
  if ((t === 'datetime' || t === 'timestamp' || t === 'date') &&
      typeof val === 'string' &&
      (val.startsWith('0000') || val.trim() === '')) return null;
  if (t === 'bit' || t === 'bool' || t === 'boolean') return val ? 1 : 0;
  return val;
}

// ── Helpers de BD ─────────────────────────────────────────────────────────────

async function getMysqlTables(conn, dbName) {
  const [rows] = await conn.query(
    `SELECT TABLE_NAME, TABLE_ROWS
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
     ORDER BY TABLE_NAME`,
    [dbName]
  );
  return rows;
}

async function getMysqlCount(conn, dbName, tableName) {
  const [[{ n }]] = await conn.query(
    `SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${tableName}\``
  );
  return Number(n);
}

async function getMssqlTables(pool) {
  const r = await pool.request().query(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`
  );
  return r.recordset.map(x => x.TABLE_NAME);
}

async function getMssqlCount(pool, tableName) {
  try {
    const r = await pool.request().query(
      `SELECT COUNT(*) AS n FROM dbo.[${tableName}]`
    );
    return Number(r.recordset[0].n);
  } catch { return -1; }
}

async function getColumns(conn, dbName, tableName) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH,
            NUMERIC_PRECISION, NUMERIC_SCALE, IS_NULLABLE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [dbName, tableName]
  );
  return rows;
}

// ── Carga de una tabla (drop → create → bulk insert) ─────────────────────────

async function cargarTabla(mysqlConn, mssqlPool, dbName, tableName) {
  const columns = await getColumns(mysqlConn, dbName, tableName);

  // Drop + Create
  await mssqlPool.request().query(
    `IF OBJECT_ID('dbo.[${tableName}]','U') IS NOT NULL DROP TABLE dbo.[${tableName}]`
  );
  const defs = columns.map(c =>
    // Tablas espejo de failover: siempre NULL — MySQL puede tener NULLs en columnas
    // declaradas NOT NULL cuando strict_mode está deshabilitado. MSSQL es más estricto.
    `  [${c.COLUMN_NAME}] ${toDdl(c)} NULL`
  );
  await mssqlPool.request().query(
    `CREATE TABLE dbo.[${tableName}] (\n${defs.join(',\n')}\n)`
  );

  // Count
  const [[{ n: total }]] = await mysqlConn.query(
    `SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${tableName}\``
  );
  if (total === 0) return 0;

  // Bulk insert por lotes
  let offset = 0, copiado = 0;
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
  }
  return copiado;
}

// ── Protocolo principal ───────────────────────────────────────────────────────

async function validarYReparar(mysqlConn, mssqlPool, dbName) {
  const SEP = '─'.repeat(70);
  console.log(`\n${'═'.repeat(70)}`);
  console.log(`  PROTOCOLO: ${dbName}`);
  console.log(`${'═'.repeat(70)}`);

  // ── PASO 1: Tablas presentes ──────────────────────────────────────────────
  console.log('\n[PASO 1] Tablas en MySQL vs MSSQL');
  console.log(SEP);

  const mysqlTablas  = await getMysqlTables(mysqlConn, dbName);
  const mssqlTablas  = await getMssqlTables(mssqlPool);
  const mssqlSet     = new Set(mssqlTablas);
  const ausentes     = mysqlTablas.filter(r => !mssqlSet.has(r.TABLE_NAME));

  console.log(`  MySQL  : ${mysqlTablas.length} tablas`);
  console.log(`  MSSQL  : ${mssqlTablas.length} tablas`);
  if (ausentes.length === 0) {
    console.log('  ✅  Todas las tablas están presentes en MSSQL');
  } else {
    console.log(`  ⚠️   ${ausentes.length} tabla(s) ausentes en MSSQL:`);
    ausentes.forEach(t => console.log(`       ❌  ${t.TABLE_NAME}`));
  }

  // ── PASO 2: Comparar conteos ──────────────────────────────────────────────
  console.log('\n[PASO 2] Conteo de registros tabla a tabla');
  console.log(SEP);

  const reporte = [];

  for (const { TABLE_NAME: nombre } of mysqlTablas) {
    const myCount = await getMysqlCount(mysqlConn, dbName, nombre);
    const msCount = mssqlSet.has(nombre)
      ? await getMssqlCount(mssqlPool, nombre)
      : -1;
    const ok = myCount === msCount;

    const estado = ok
      ? `✅`
      : (msCount === -1 ? `❌ AUSENTE` : `⚠️  MY:${myCount.toLocaleString('es-DO')} MS:${msCount.toLocaleString('es-DO')}`);

    console.log(`  ${nombre.padEnd(48)} ${estado}`);
    reporte.push({ nombre, myCount, msCount, ok });
  }

  // ── PASO 3 y 4: Reparar tablas con diferencias (menor a mayor) ───────────
  const pendientes = reporte
    .filter(r => !r.ok)
    .sort((a, b) => a.myCount - b.myCount);   // menor a mayor

  if (pendientes.length === 0) {
    console.log('\n[PASO 3] ✅  Sin tablas que reparar');
  } else {
    console.log(`\n[PASO 3] Reparando ${pendientes.length} tabla(s) con diferencias (menor a mayor)`);
    console.log(SEP);

    for (const item of pendientes) {
      let exito = false;

      for (let intento = 1; intento <= MAX_REINTENTOS; intento++) {
        process.stdout.write(
          `  ${item.nombre.padEnd(42)} intento ${intento}/${MAX_REINTENTOS}... `
        );
        try {
          const copiado  = await cargarTabla(mysqlConn, mssqlPool, dbName, item.nombre);
          const msNuevo  = await getMssqlCount(mssqlPool, item.nombre);
          const myActual = await getMysqlCount(mysqlConn, dbName, item.nombre); // conteo vivo — MySQL puede crecer
          if (msNuevo === myActual) {
            console.log(`✅  ${copiado.toLocaleString('es-DO')} filas`);
            item.myCount = myActual;
            item.msCount = msNuevo;
            item.ok      = true;
            exito = true;
            break;
          } else {
            console.log(`⚠️  aún MS:${msNuevo} / MY:${myActual} — reintentando`);
            item.myCount = myActual; // actualizar para siguiente intento
          }
        } catch (err) {
          console.log(`❌  ${err.message.slice(0, 60)}`);
        }
      }

      if (!exito) {
        console.log(`  ❌  ${item.nombre}: falló tras ${MAX_REINTENTOS} intentos`);
      }
    }
  }

  // ── PASO 5: Validación final de esta BD ───────────────────────────────────
  console.log(`\n[PASO 5] Validación final — ${dbName}`);
  console.log(SEP);

  let okFinal = 0, failFinal = 0;
  for (const r of reporte) {
    const msCount  = await getMssqlCount(mssqlPool, r.nombre);
    const myActual = await getMysqlCount(mysqlConn, dbName, r.nombre); // conteo vivo
    const ok = msCount === myActual;
    ok ? okFinal++ : failFinal++;
    if (!ok) {
      console.log(
        `  ❌  ${r.nombre.padEnd(42)} MY:${myActual.toLocaleString('es-DO')}  MS:${msCount >= 0 ? msCount.toLocaleString('es-DO') : 'AUSENTE'}`
      );
    }
  }

  if (failFinal === 0) {
    console.log(`  ✅  ${okFinal} tablas — conteos perfectamente coinciden`);
  } else {
    console.log(`\n  ⚠️   ${okFinal} tablas OK  /  ${failFinal} con diferencia persistente`);
  }

  return { ok: okFinal, fail: failFinal, total: reporte.length };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const inicio = Date.now();

  console.log('\n╔══════════════════════════════════════════════════════════════════╗');
  console.log('║    Protocolo de Validación y Reparación ERP — MSSQL Failover    ║');
  console.log('╚══════════════════════════════════════════════════════════════════╝');

  const mysqlPool = mysql.createPool(MYSQL_CFG);
  const conn      = await mysqlPool.getConnection();
  console.log('\n✅  MySQL conectado');

  const totales = { ok: 0, fail: 0, total: 0 };

  for (const dbName of ERP_DBS) {
    let mssqlPool;
    try {
      mssqlPool = await new sql.ConnectionPool({ ...MSSQL_BASE, database: dbName }).connect();
    } catch (err) {
      console.log(`\n❌  No se pudo conectar a MSSQL ${dbName}: ${err.message}`);
      continue;
    }

    const res = await validarYReparar(conn, mssqlPool, dbName);
    totales.ok    += res.ok;
    totales.fail  += res.fail;
    totales.total += res.total;

    await mssqlPool.close();
  }

  conn.release();
  await mysqlPool.end();

  const seg = ((Date.now() - inicio) / 1000).toFixed(1);

  console.log('\n╔══════════════════════════════════════════════════════════════════╗');
  console.log('║                    RESULTADO FINAL GLOBAL                       ║');
  console.log('╠══════════════════════════════════════════════════════════════════╣');
  console.log(`║  ✅  Tablas correctas  : ${String(totales.ok).padEnd(40)}║`);
  console.log(`║  ❌  Tablas con error  : ${String(totales.fail).padEnd(40)}║`);
  console.log(`║  📋  Total tablas      : ${String(totales.total).padEnd(40)}║`);
  console.log(`║  ⏱   Tiempo            : ${(seg + ' seg').padEnd(40)}║`);

  if (totales.fail === 0) {
    console.log('╠══════════════════════════════════════════════════════════════════╣');
    console.log('║  🎉  FAILOVER 100% OPERATIVO — ambas BDs perfectamente copiadas ║');
  }

  console.log('╚══════════════════════════════════════════════════════════════════╝\n');

  process.exit(totales.fail > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('\n❌  Error fatal:', err.message);
  process.exit(1);
});
