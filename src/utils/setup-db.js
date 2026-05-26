// Ejecutar UNA sola vez para crear las tablas en MSSQL local.
// Para MySQL usar: database/schema.mysql.sql desde tu cliente SQL.
// Uso: node src/utils/setup-db.js

require('dotenv').config();
const { initConnections, writeDashboard } = require('./db');
const fs   = require('fs');
const path = require('path');

async function setup() {
  console.log('\n📦  Iniciando setup de base de datos...\n');
  await initConnections();

  const schemaPath = path.join(__dirname, '../../database/schema.mssql.sql');
  const schema     = fs.readFileSync(schemaPath, 'utf-8');

  // Ejecutar sentencia por sentencia (dividir por GO)
  // Quitar líneas de comentario antes de decidir si el bloque tiene SQL real.
  const sentencias = schema
    .split(/\bGO\b/i)
    .map(s => s.replace(/--[^\n]*/g, '').trim())
    .filter(s => s.length > 0);

  let ok = 0;
  for (const sentencia of sentencias) {
    try {
      await writeDashboard(sentencia);
      ok++;
    } catch (err) {
      // Ignorar errores de "ya existe" en re-ejecuciones
      if (!err.message.includes('already exists') && !err.message.includes('ya existe')) {
        console.error('⚠️  Error en sentencia:', err.message.substring(0, 120));
      }
    }
  }

  console.log(`\n✅  Setup completado — ${ok} sentencias ejecutadas.`);
  console.log('👉  Recuerda actualizar el hash del usuario admin en la tabla usuarios.\n');
  process.exit(0);
}

setup().catch(err => {
  console.error('❌  Error en setup:', err.message);
  process.exit(1);
});
