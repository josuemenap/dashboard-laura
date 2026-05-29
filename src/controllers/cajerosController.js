'use strict';
const Cajero = require('../models/Cajero');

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

async function cajeros(req, res, next) {
  try {
    const filtros = rangoDefecto();
    filtros.empresa = 'ambas';
    res.render('pages/cajeros', {
      titulo:       'Cajeros',
      pagina:       'cajeros',
      usuario:      req.session.usuario,
      filtros,
      extraScripts: '<script src="/js/cajeros.js"></script>'
    });
  } catch (err) {
    next(err);
  }
}

async function apiMetricas(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Cajero.metricas(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiMetricas:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiAnuladas(req, res) {
  try {
    const { desde, hasta, empresa } = parsearFiltros(req.query);
    const data = await Cajero.anuladasPorCajero(desde, hasta, empresa);
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiAnuladas:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

module.exports = { cajeros, apiMetricas, apiAnuladas };
