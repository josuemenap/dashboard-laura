'use strict';
const Cliente = require('../models/Cliente');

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

async function clientes(req, res, next) {
  try {
    const filtros = rangoDefecto();
    filtros.empresa = 'ambas';
    res.render('pages/clientes', {
      titulo:       'Clientes',
      pagina:       'clientes',
      usuario:      req.session.usuario,
      filtros,
      extraScripts: '<script src="/js/clientes.js"></script>'
    });
  } catch (err) {
    next(err);
  }
}

async function apiTopCompras(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Cliente.topCompras(desde, hasta, 20, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiTopCompras:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiNuevos(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Cliente.nuevos(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiNuevos:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiSinCompras(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Cliente.sinCompras(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiSinCompras:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

module.exports = { clientes, apiTopCompras, apiNuevos, apiSinCompras };
