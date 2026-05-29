'use strict';
/**
 * server.js — Entry point del servidor (raíz del proyecto).
 * Extrae el app.listen() de src/index.js siguiendo el patrón server/app.
 *
 * TODO: verificar que los imports coincidan con src/index.js actual.
 */
require('./src/config/env');  // validar .env como primera instrucción

const app = require('./src/app');
const PORT = process.env.PORT || 3000;

const { initConnections } = require('./src/utils/db');
const { programarSync }   = require('./src/services/scheduler');

async function start() {
  await initConnections();
  programarSync();

  app.listen(PORT, () => {
    console.log(`\n🚀  DashBoard Laura: http://localhost:${PORT}`);
    console.log(`🔌  Entorno: ${process.env.NODE_ENV || 'development'}\n`);
  });
}

start().catch(err => {
  console.error('\n❌  Error al iniciar:', err.message);
  process.exit(1);
});
