// Cajeros = sys_usuarios con 'PVT' en Sistemas
// En sys_movimientos el campo Creado = código del cajero que procesó la factura
// SOLO LECTURA — este modelo nunca escribe en el ERP.

const { queryEmpresa } = require('../utils/db');

async function findAll(empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            ID, Codigo, Nombre, Activo, Sistemas
     FROM {{DB}}.sys_usuarios
     WHERE FIND_IN_SET('PVT', Sistemas) > 0
     ORDER BY Nombre ASC`,
    [], empresa
  );
}

// Métricas por cajero (Creado = código del usuario que procesó)
async function metricas(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.Creado              AS cajero_codigo,
            u.Nombre              AS cajero,
            COUNT(*)              AS total_facturas,
            COUNT(DISTINCT m.Cliente) AS clientes_atendidos,
            SUM(m.TotalNeto)      AS total_procesado,
            AVG(m.TotalNeto)      AS ticket_promedio,
            SUM(m.TotalDescuento) AS total_descuentos,
            MIN(m.Fecha)          AS primera_venta,
            MAX(m.Fecha)          AS ultima_venta
     FROM {{DB}}.sys_movimientos m
     LEFT JOIN {{DB}}.sys_usuarios u ON u.Codigo = m.Creado
     WHERE m.Documento = 'FACPVT'
       AND m.Anulado   IS NULL
       AND m.Fecha BETWEEN ? AND ?
     GROUP BY m.Creado, u.Nombre
     ORDER BY total_procesado DESC`,
    [desde, hasta], empresa
  );
}

// Facturas anuladas por cajero (indicador de errores operativos)
async function anuladasPorCajero(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.Creado         AS cajero_codigo,
            u.Nombre         AS cajero,
            COUNT(*)         AS total_anuladas,
            SUM(m.TotalNeto) AS monto_anulado
     FROM {{DB}}.sys_movimientos m
     LEFT JOIN {{DB}}.sys_usuarios u ON u.Codigo = m.Creado
     WHERE m.Documento   = 'FACPVT'
       AND m.Anulado     IS NOT NULL
       AND m.AnuladoFecha BETWEEN ? AND ?
     GROUP BY m.Creado, u.Nombre
     ORDER BY total_anuladas DESC`,
    [desde, hasta], empresa
  );
}

module.exports = { findAll, metricas, anuladasPorCajero };
