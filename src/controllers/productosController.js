'use strict';
const Producto = require('../models/Producto');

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

async function productos(req, res, next) {
  try {
    const filtros = rangoDefecto();
    filtros.empresa = 'ambas';
    res.render('pages/productos', {
      titulo:       'Productos',
      pagina:       'productos',
      usuario:      req.session.usuario,
      filtros,
      extraScripts: '<script src="/js/productos.js"></script>'
    });
  } catch (err) {
    next(err);
  }
}

async function apiTopVendidos(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Producto.topVendidos(desde, hasta, 20, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiTopVendidos:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiSinMovimiento(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Producto.sinMovimiento(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiSinMovimiento:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

module.exports = { productos, apiTopVendidos, apiSinMovimiento };
