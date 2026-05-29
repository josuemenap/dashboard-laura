'use strict';
/**
 * src/config/db.js — Objetos de configuración para MySQL y MSSQL.
 * La lógica de conexión, pool y failover vive en src/utils/db.js.
 * Este archivo solo exporta la configuración centralizada.
 *
 * src/utils/db.js debe importar desde aquí en lugar de leer process.env directamente.
 */
const env = require('./env');

const mysqlConfig = {
  host:               env.mysql.host,
  port:               env.mysql.port,
  user:               env.mysql.user,
  password:           env.mysql.pass,
  database:           env.mysql.db,
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
};

const mssqlConfig = {
  server:   env.mssql.host,
  user:     env.mssql.user,
  password: env.mssql.pass,
  database: env.mssql.db,
  options: {
    instanceName:           env.mssql.instance,
    trustServerCertificate: true,
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

module.exports = { mysqlConfig, mssqlConfig };
