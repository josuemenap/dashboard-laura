const Venta        = require('../models/Venta');
const { getDbStatus } = require('../utils/db');

function rangoDefecto() {
  const hoy   = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  return {
    desde: desde.toISOString().slice(0, 10),
    hasta: hoy.toISOString().slice(0, 10)
  };
}

function parsearFiltros(query) {
  const def = rangoDefecto();
  return {
    desde:   query.desde   || def.desde,
    hasta:   query.hasta   || def.hasta,
    empresa: query.empresa || 'ambas'
  };
}

async function overview(req, res) {
  const filtros = rangoDefecto();
  filtros.empresa = 'ambas';
  res.render('pages/index', {
    titulo:       'Overview',
    pagina:       'overview',
    usuario:      req.session.usuario,
    dbStatus:     getDbStatus(),
    filtros,
    extraScripts: '<script src="/js/overview.js"></script>'
  });
}

// --- Endpoints API ---

async function apiKpis(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const filas = await Venta.kpis(desde, hasta, empresa);

    const consolidado = filas.reduce((acc, f) => {
      acc.total_facturas   += Number(f.total_facturas   || 0);
      acc.total_ventas     += Number(f.total_ventas     || 0);
      acc.total_descuentos += Number(f.total_descuentos || 0);
      acc.clientes_unicos  += Number(f.clientes_unicos  || 0);
      return acc;
    }, { total_facturas: 0, total_ventas: 0, total_descuentos: 0, clientes_unicos: 0 });

    consolidado.ticket_promedio = consolidado.total_facturas > 0
      ? consolidado.total_ventas / consolidado.total_facturas
      : 0;
    consolidado.por_empresa = filas;

    res.json({ ok: true, data: consolidado });
  } catch (err) {
    console.error('apiKpis:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiPorDia(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Venta.porDia(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiPorDia:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiTopProductos(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Venta.porProducto(desde, hasta, 15, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiTopProductos:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiTopClientes(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Venta.porCliente(desde, hasta, 10, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiTopClientes:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiFormasPago(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Venta.porFormaPago(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiFormasPago:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

module.exports = { overview, apiKpis, apiPorDia, apiTopProductos, apiTopClientes, apiFormasPago };
