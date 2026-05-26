// Tabla catálogo: cxc_clientes
// Ventas:         sys_movimientos (campo Cliente → cxc_clientes.ID)
// SOLO LECTURA — este modelo nunca escribe en el ERP.

const { queryEmpresa } = require('../utils/db');

async function findAll(empresa = 'ambas', soloActivos = true) {
  const where = soloActivos ? 'WHERE c.Activo = 1' : '';
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            c.ID, c.Codigo, c.Nombre, c.RNC_Cedula,
            c.Telefono, c.Celular, c.Email,
            c.Credito, c.CreditoDias,
            c.Activo,
            z.Nombre   AS zona,
            ca.Nombre  AS cartera,
            c._row_created AS created_at
     FROM {{DB}}.cxc_clientes c
     LEFT JOIN {{DB}}.cxc_cliente_zonas    z  ON z.Codigo  = c.Zona
     LEFT JOIN {{DB}}.cxc_cliente_carteras ca ON ca.Codigo = c.Cartera
     ${where}
     ORDER BY c.Nombre ASC`,
    [], empresa
  );
}

// Clientes nuevos registrados en un período
async function nuevos(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            DATE(c._row_created) AS fecha,
            COUNT(*)             AS cantidad
     FROM {{DB}}.cxc_clientes c
     WHERE c._row_created BETWEEN ? AND ?
     GROUP BY DATE(c._row_created)
     ORDER BY fecha ASC`,
    [desde, hasta], empresa
  );
}

// Top clientes por monto de compras en un período
async function topCompras(desde, hasta, limite = 20, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.Cliente         AS cliente_id,
            c.Nombre          AS cliente,
            c.RNC_Cedula,
            z.Nombre          AS zona,
            COUNT(*)          AS facturas,
            SUM(m.TotalNeto)  AS total_compras,
            AVG(m.TotalNeto)  AS ticket_promedio,
            MAX(m.Fecha)      AS ultima_compra
     FROM {{DB}}.sys_movimientos m
     JOIN {{DB}}.cxc_clientes c ON c.ID = m.Cliente
     LEFT JOIN {{DB}}.cxc_cliente_zonas z ON z.Codigo = c.Zona
     WHERE m.Documento = 'FACPVT'
       AND m.Anulado   IS NULL
       AND m.Fecha BETWEEN ? AND ?
     GROUP BY m.Cliente, c.Nombre, c.RNC_Cedula, z.Nombre
     ORDER BY total_compras DESC
     LIMIT ?`,
    [desde, hasta, limite], empresa
  );
}

// Clientes sin compras en un período (inactivos)
async function sinCompras(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            c.ID, c.Codigo, c.Nombre,
            c.Telefono, c.Celular,
            z.Nombre AS zona
     FROM {{DB}}.cxc_clientes c
     LEFT JOIN {{DB}}.cxc_cliente_zonas z ON z.Codigo = c.Zona
     WHERE c.Activo = 1
       AND c.ID NOT IN (
           SELECT DISTINCT Cliente
           FROM {{DB}}.sys_movimientos
           WHERE Documento = 'FACPVT'
             AND Anulado   IS NULL
             AND Fecha BETWEEN ? AND ?
       )
     ORDER BY c.Nombre ASC`,
    [desde, hasta], empresa
  );
}

module.exports = { findAll, nuevos, topCompras, sinCompras };
