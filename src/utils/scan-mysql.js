// Script de escaneo — uso único para extraer la estructura real de MySQL.
// Ejecutar: node src/utils/scan-mysql.js
// No commitear este archivo con credenciales hardcodeadas.

const mysql = require('mysql2/promise');

const CONFIG = {
  host:           'rafmar.ddns.net',
  port:           53204,
  user:           'rafmar_jmena',
  password:       'zS4eU5iF6oP1wM0c',
  multipleStatements: true,
  connectTimeout: 10000
};

const EXCLUIR_DBS = ['punta cana', 'punta_cana', 'puntacana', 'information_schema', 'mysql', 'performance_schema', 'sys'];

async function scan() {
  const conn = await mysql.createConnection(CONFIG);
  console.log('\n✅  Conectado a MySQL en rafmar.ddns.net:53204\n');
  console.log('='.repeat(70));

  // 1. Listar bases de datos disponibles
  const [dbs] = await conn.query('SHOW DATABASES');
  const dbsDisponibles = dbs
    .map(r => r.Database)
    .filter(db => !EXCLUIR_DBS.some(ex => db.toLowerCase().includes(ex.replace(/\s/g, '_'))));

  console.log(`\n📦  Bases de datos encontradas (excluyendo punta cana):\n`);
  dbsDisponibles.forEach((db, i) => console.log(`  ${i + 1}. ${db}`));
  console.log('\n' + '='.repeat(70));

  const resultado = {};

  for (const db of dbsDisponibles) {
    console.log(`\n\n${'━'.repeat(70)}`);
    console.log(`  DATABASE: ${db}`);
    console.log('━'.repeat(70));
    resultado[db] = {};

    await conn.query(`USE \`${db}\``);

    // 2. Tablas de la BD
    const [tablas] = await conn.query('SHOW TABLES');
    const keyTabla = `Tables_in_${db}`;

    for (const tablaRow of tablas) {
      const tabla = tablaRow[keyTabla];
      resultado[db][tabla] = {};

      // 3. Estructura de columnas
      const [columnas] = await conn.query(`DESCRIBE \`${tabla}\``);
      resultado[db][tabla].columnas = columnas;

      console.log(`\n  📋  ${tabla}`);
      console.log(`  ${'─'.repeat(60)}`);
      console.log(`  ${'Campo'.padEnd(25)} ${'Tipo'.padEnd(20)} ${'Null'.padEnd(6)} ${'Key'.padEnd(5)} ${'Default'}`);
      console.log(`  ${'─'.repeat(60)}`);
      columnas.forEach(col => {
        const key = col.Key === 'PRI' ? '🔑PRI' : col.Key === 'MUL' ? '🔗MUL' : col.Key === 'UNI' ? '✦UNI' : '    ';
        console.log(`  ${col.Field.padEnd(25)} ${col.Type.padEnd(20)} ${col.Null.padEnd(6)} ${key.padEnd(5)} ${col.Default ?? '—'}`);
      });

      // 4. Foreign keys
      const [fks] = await conn.query(`
        SELECT
          kcu.COLUMN_NAME,
          kcu.REFERENCED_TABLE_NAME,
          kcu.REFERENCED_COLUMN_NAME
        FROM information_schema.KEY_COLUMN_USAGE kcu
        WHERE kcu.TABLE_SCHEMA = ? AND kcu.TABLE_NAME = ?
          AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
      `, [db, tabla]);

      if (fks.length > 0) {
        console.log(`\n  🔗  Relaciones:`);
        fks.forEach(fk => {
          console.log(`       ${fk.COLUMN_NAME} → ${fk.REFERENCED_TABLE_NAME}.${fk.REFERENCED_COLUMN_NAME}`);
        });
        resultado[db][tabla].relaciones = fks;
      }

      // 5. Conteo de registros
      const [[{ total }]] = await conn.query(`SELECT COUNT(*) as total FROM \`${tabla}\``);
      resultado[db][tabla].totalRegistros = total;
      console.log(`\n  📊  Registros: ${total.toLocaleString()}`);

      // 6. Muestra de datos (5 filas)
      if (total > 0) {
        const [muestra] = await conn.query(`SELECT * FROM \`${tabla}\` LIMIT 5`);
        resultado[db][tabla].muestra = muestra;
        console.log(`\n  👁   Muestra (primeras ${muestra.length} filas):`);
        muestra.forEach((row, i) => {
          const valores = Object.entries(row)
            .map(([k, v]) => `${k}: ${String(v).substring(0, 30)}`)
            .join(' | ');
          console.log(`       [${i + 1}] ${valores}`);
        });
      }
    }
  }

  console.log('\n\n' + '='.repeat(70));
  console.log('\n✅  Scan completado.\n');
  await conn.end();
  return resultado;
}

scan().catch(err => {
  console.error('\n❌  Error en scan:', err.message);
  process.exit(1);
});
