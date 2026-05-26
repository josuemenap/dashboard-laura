// Catálogo:  inv_mercancias
// Vendidos:  sys_movimientos_inv_detalle (join por Indice con sys_movimientos)
// Stock:     vw_inv_balance
// SOLO LECTURA — este modelo nunca escribe en el ERP.

const { queryEmpresa } = require('../utils/db');

async function findAll(empresa = 'ambas', soloActivos = true) {
  const where = soloActivos ? 'WHERE m.Activo = 1' : '';
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.ID, m.Codigo, m.Nombre,
            cat.Nombre  AS categoria,
            m._Precio   AS precio,
            m._Costo    AS costo,
            m.Activo,
            m.ActivoFTM, m.ActivoINV, m.ActivoPVT
     FROM {{DB}}.inv_mercancias m
     LEFT JOIN {{DB}}.inv_mercancia_categorias cat ON cat.Codigo = m.Categoria
     ${where}
     ORDER BY m.Nombre ASC`,
    [], empresa
  );
}

// Top productos vendidos (por monto y unidades)
async function topVendidos(desde, hasta, limite = 20, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            d.Mercancia      AS producto_id,
            mc.Codigo,
            d.Descripcion    AS producto,
            cat.Nombre       AS categoria,
            SUM(d.Cantidad)  AS unidades_vendidas,
            SUM(d.TotalNeto) AS total_ventas,
            AVG(d.Precio)    AS precio_promedio
     FROM {{DB}}.sys_movimientos_inv_detalle d
     JOIN {{DB}}.sys_movimientos sm
          ON sm.Indice = d.Indice
     LEFT JOIN {{DB}}.inv_mercancias mc
          ON mc.ID = d.Mercancia
     LEFT JOIN {{DB}}.inv_mercancia_categorias cat
          ON cat.Codigo = mc.Categoria
     WHERE sm.Documento = 'FACPVT'
       AND sm.Anulado   IS NULL
       AND d.Servicio   = 0
       AND sm.Fecha BETWEEN ? AND ?
     GROUP BY d.Mercancia, mc.Codigo, d.Descripcion, cat.Nombre
     ORDER BY total_ventas DESC
     LIMIT ?`,
    [desde, hasta, limite], empresa
  );
}

// Productos sin movimiento de venta en el período
async function sinMovimiento(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.ID, m.Codigo, m.Nombre,
            cat.Nombre AS categoria,
            m._Precio  AS precio
     FROM {{DB}}.inv_mercancias m
     LEFT JOIN {{DB}}.inv_mercancia_categorias cat ON cat.Codigo = m.Categoria
     WHERE m.Activo = 1
       AND m.ID NOT IN (
           SELECT DISTINCT d.Mercancia
           FROM {{DB}}.sys_movimientos_inv_detalle d
           JOIN {{DB}}.sys_movimientos sm ON sm.Indice = d.Indice
           WHERE sm.Documento = 'FACPVT'
             AND sm.Anulado   IS NULL
             AND sm.Fecha BETWEEN ? AND ?
       )
     ORDER BY m.Nombre ASC`,
    [desde, hasta], empresa
  );
}

module.exports = { findAll, topVendidos, sinMovimiento };
