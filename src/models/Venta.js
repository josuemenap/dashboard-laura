// Cabecera:  sys_movimientos          (Documento='FACPVT', Anulado IS NULL)
// Productos: sys_movimientos_inv_detalle  (join por Indice)
// Pagos:     sys_movimientos_ftm_detalle  (join por Indice)
// Cajero:    campo Creado en sys_movimientos (código de usuario PVT)
// SOLO LECTURA — este modelo nunca escribe en el ERP.

const { queryEmpresa } = require('../utils/db');

const FILTRO_VENTAS = `Documento = 'FACPVT' AND Anulado IS NULL`;

// KPIs resumen para un período
async function kpis(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            COUNT(*)                  AS total_facturas,
            SUM(TotalNeto)            AS total_ventas,
            SUM(TotalDescuento)       AS total_descuentos,
            SUM(TotalImpuesto)        AS total_impuesto,
            AVG(TotalNeto)            AS ticket_promedio,
            COUNT(DISTINCT Cliente)   AS clientes_unicos,
            COUNT(DISTINCT Vendedor)  AS vendedores_activos,
            COUNT(DISTINCT Creado)    AS cajeros_activos
     FROM {{DB}}.sys_movimientos
     WHERE ${FILTRO_VENTAS}
       AND Fecha BETWEEN ? AND ?`,
    [desde, hasta], empresa
  );
}

// Ventas agrupadas por día
async function porDia(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            Fecha,
            COUNT(*)        AS facturas,
            SUM(TotalNeto)  AS total,
            AVG(TotalNeto)  AS promedio
     FROM {{DB}}.sys_movimientos
     WHERE ${FILTRO_VENTAS}
       AND Fecha BETWEEN ? AND ?
     GROUP BY Fecha
     ORDER BY Fecha ASC`,
    [desde, hasta], empresa
  );
}

// Ventas por cliente (TOP N)
async function porCliente(desde, hasta, limite = 20, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            m.Cliente       AS cliente_id,
            c.Nombre        AS cliente,
            c.RNC_Cedula,
            COUNT(*)            AS facturas,
            SUM(m.TotalNeto)    AS total,
            AVG(m.TotalNeto)    AS ticket_promedio,
            MAX(m.Fecha)        AS ultima_compra
     FROM {{DB}}.sys_movimientos m
     JOIN {{DB}}.cxc_clientes c ON c.ID = m.Cliente
     WHERE m.${FILTRO_VENTAS}
       AND m.Fecha BETWEEN ? AND ?
     GROUP BY m.Cliente, c.Nombre, c.RNC_Cedula
     ORDER BY total DESC
     LIMIT ?`,
    [desde, hasta, limite], empresa
  );
}

// Ventas por producto (usando detalle de inventario)
async function porProducto(desde, hasta, limite = 20, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            d.Mercancia      AS producto_id,
            d.Descripcion    AS producto,
            cat.Nombre       AS categoria,
            SUM(d.Cantidad)  AS unidades,
            SUM(d.TotalNeto) AS total_ventas,
            AVG(d.Precio)    AS precio_promedio
     FROM {{DB}}.sys_movimientos_inv_detalle d
     JOIN {{DB}}.sys_movimientos m
          ON m.Indice = d.Indice
     LEFT JOIN {{DB}}.inv_mercancias mc
          ON mc.ID = d.Mercancia
     LEFT JOIN {{DB}}.inv_mercancia_categorias cat
          ON cat.Codigo = mc.Categoria
     WHERE m.${FILTRO_VENTAS}
       AND d.Servicio = 0
       AND m.Fecha BETWEEN ? AND ?
     GROUP BY d.Mercancia, d.Descripcion, cat.Nombre
     ORDER BY total_ventas DESC
     LIMIT ?`,
    [desde, hasta, limite], empresa
  );
}

// Formas de pago utilizadas en un período
async function porFormaPago(desde, hasta, empresa = 'ambas') {
  return queryEmpresa(
    `SELECT '{{EMPRESA}}' AS empresa,
            p.Nombre       AS forma_pago,
            COUNT(DISTINCT m.ID)  AS facturas,
            SUM(fd.Valor)         AS total
     FROM {{DB}}.sys_movimientos_ftm_detalle fd
     JOIN {{DB}}.sys_movimientos m
          ON m.Indice = fd.Indice
     JOIN {{DB}}.sys_pagos p
          ON p.Codigo = fd.Pago
     WHERE m.${FILTRO_VENTAS}
       AND m.Fecha BETWEEN ? AND ?
     GROUP BY p.Nombre
     ORDER BY total DESC`,
    [desde, hasta], empresa
  );
}

module.exports = { kpis, porDia, porCliente, porProducto, porFormaPago };
