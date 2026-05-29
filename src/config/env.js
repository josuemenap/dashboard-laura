'use strict';
/**
 * src/config/env.js
 * Valida variables de entorno al arrancar.
 * Importar al inicio de server.js como primera instrucción.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const required = [
  'SESSION_SECRET',
  'MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_USER', 'MYSQL_PASS',
  'MSSQL_HOST', 'MSSQL_USER', 'MSSQL_PASS', 'MSSQL_DB',
];

const missing = required.filter(k => !process.env[k]);
if (missing.length) {
  console.error('\n❌  Variables de entorno faltantes:');
  missing.forEach(k => console.error(`   - ${k}`));
  console.error('   Copiar .env.example → .env y completar.\n');
  process.exit(1);
}

module.exports = {
  port:          parseInt(process.env.PORT) || 3000,
  sessionSecret: process.env.SESSION_SECRET,
  mysql: {
    host: process.env.MYSQL_HOST,
    port: parseInt(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER,
    pass: process.env.MYSQL_PASS,
    db:   process.env.MYSQL_DB || null,   // las BDs de negocio son tsido_logic / tsido_logic_ghio
  },
  mssql: {
    host:     process.env.MSSQL_HOST,
    user:     process.env.MSSQL_USER,
    pass:     process.env.MSSQL_PASS,
    db:       process.env.MSSQL_DB,
    instance: process.env.MSSQL_INSTANCE || 'SQLEXPRESS',
  },
  isProd: process.env.NODE_ENV === 'production',
};
