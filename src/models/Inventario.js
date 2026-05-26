// Tablas reales: vw_inv_balance, inv_mercancias, inv_almacenes (ambas BDs)
// vw_inv_balance columnas: Almacen, Mercancia, Lote, Vencimiento, Entradas, Salidas, Balance
// SOLO LECTURA — este modelo nunca escribe en el ERP.
const { queryEmpresa } = require('../utils/db');

// Balance de stock actual por producto
async function balanceActual(empresa = 'ambas') {
  return queryEmpresa(
    `SELECT {{EMPRESA}} AS empresa,
            b.Almacen,
            a.Nombre     AS almacen_nombre,
            b.Mercancia  AS producto_id,
            m.Codigo,
            m.Nombre     AS producto,
            cat.Nombre   AS categoria,
            b.Entradas,
            b.Salidas,
            b.Balance,
            m._Costo     AS costo,
            m._Precio    AS precio
     FROM {{DB}}.vw_inv_balance b
     JOIN {{DB}}.inv_mercancias            m   ON m.ID     = b.Mercancia
     JOIN {{DB}}.inv_almacenes             a   ON a.Codigo = b.Almacen
     LEFT JOIN {{DB}}.inv_mercancia_categorias cat ON cat.Codigo = m.Categoria
     WHERE m.Activo = 1
       AND b.Balance > 0
     ORDER BY m.Nombre ASC`,
    [], empresa
  );
}

// Productos bajo el mínimo de reorden
async function bajoMinimo(empresa = 'ambas') {
  return queryEmpresa(
    `SELECT {{EMPRESA}} AS empresa,
            b.Almacen,
            a.Nombre     AS almacen_nombre,
            m.Codigo, m.Nombre AS producto,
            b.Balance    AS stock_actual,
            alm.ReordenMin AS minimo
     FROM {{DB}}.vw_inv_balance b
     JOIN {{DB}}.inv_mercancias              m   ON m.ID     = b.Mercancia
     JOIN {{DB}}.inv_almacenes               a   ON a.Codigo = b.Almacen
     JOIN {{DB}}.inv_mercancias_almacenamiento alm ON alm.Mercancia = b.Mercancia
                                                  AND alm.Almacen   = b.Almacen
     WHERE m.Activo   = 1
       AND alm.ReordenMin > 0
       AND b.Balance < alm.ReordenMin
     ORDER BY m.Nombre ASC`,
    [], empresa
  );
}

// KPI de inventario: valor total de stock
async function valorTotalStock(empresa = 'ambas') {
  return queryEmpresa(
    `SELECT {{EMPRESA}} AS empresa,
            COUNT(DISTINCT b.Mercancia)  AS total_productos,
            SUM(b.Balance)               AS unidades_totales,
            SUM(b.Balance * m._Costo)    AS valor_costo,
            SUM(b.Balance * m._Precio)   AS valor_precio
     FROM {{DB}}.vw_inv_balance b
     JOIN {{DB}}.inv_mercancias m ON m.ID = b.Mercancia
     WHERE m.Activo = 1`,
    [], empresa
  );
}

module.exports = { balanceActual, bajoMinimo, valorTotalStock };
