// Tabla catálogo: ftm_vendedores
// Ventas:         sys_movimientos (Documento='FACPVT', campo Vendedor → ftm_vendedores.ID)
// SOLO LECTURA — este modelo nunca escribe en el ERP.

const { queryEmpresa } = require('../utils/db');

async function findAll(empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            ID, Codigo, Nombre, Activo,
            ComisionTipo, Comision_pct, Usuario
     FROM {{DB}}.ftm_vendedores
     ORDER BY Nombre ASC`,
    [], empresa
  );
}

async function findActivos(empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            ID, Codigo, Nombre, Usuario, Comision_pct
     FROM {{DB}}.ftm_vendedores
     WHERE Activo = 1
     ORDER BY Nombre ASC`,
    [], empresa
  );
}

// Métricas de ventas por vendedor en un rango de fechas
async function metricas(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.Vendedor        AS vendedor_id,
            fv.Nombre         AS vendedor,
            fv.Comision_pct,
            COUNT(*)              AS total_facturas,
            COUNT(DISTINCT m.Cliente) AS clientes_atendidos,
            SUM(m.TotalNeto)      AS total_ventas,
            SUM(m.TotalDescuento) AS total_descuentos,
            AVG(m.TotalNeto)      AS ticket_promedio,
            MAX(m.Fecha)          AS ultima_venta
     FROM {{DB}}.sys_movimientos m
     JOIN {{DB}}.ftm_vendedores fv ON fv.ID = m.Vendedor
     WHERE m.Documento  = 'FACPVT'
       AND m.Anulado    IS NULL
       AND m.Fecha BETWEEN ? AND ?
     GROUP BY m.Vendedor, fv.Nombre, fv.Comision_pct
     ORDER BY total_ventas DESC`,
    [desde, hasta], empresa
  );
}

// Evolución diaria de ventas para un vendedor específico
async function evolucionDiaria(vendedorId, desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            Fecha,
            COUNT(*)       AS facturas,
            SUM(TotalNeto) AS total
     FROM {{DB}}.sys_movimientos
     WHERE Documento = 'FACPVT'
       AND Anulado   IS NULL
       AND Vendedor  = ?
       AND Fecha BETWEEN ? AND ?
     GROUP BY Fecha
     ORDER BY Fecha ASC`,
    [vendedorId, desde, hasta], empresa
  );
}

module.exports = { findAll, findActivos, metricas, evolucionDiaria };
