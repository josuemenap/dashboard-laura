'use strict';
const { queryDashboard } = require('../utils/db');

function hoy() {
  return new Date().toISOString().slice(0, 10);
}

// Construye un objeto Date combinando fecha (YYYY-MM-DD) y hora (HH:MM).
// hora='23:59' → toma el segundo final del día (23:59:59.999).
function construirDatetime(fecha, hora) {
  if (!hora || hora === '23:59') {
    return new Date(fecha + 'T23:59:59.999');
  }
  return new Date(fecha + 'T' + hora + ':00.000');
}

async function auditoria(req, res, next) {
  try {
    res.render('pages/auditoria', {
      titulo:       'Auditoría de Cambios',
      pagina:       'auditoria',
      usuario:      req.session.usuario,
      extraScripts: '<script src="/js/auditoria.js"></script>'
    });
  } catch (err) { next(err); }
}

async function apiConsultar(req, res) {
  try {
    const fechaDesde = req.query.fechaDesde || hoy();
    const fechaHasta = req.query.fechaHasta || hoy();
    const horaDesde  = req.query.horaDesde  || '00:00';
    const horaHasta  = req.query.horaHasta  || '23:59';
    const usuario    = (req.query.usuario || '').trim() || null;
    const tabla      = (req.query.tabla   || '').trim() || null;

    const desde = construirDatetime(fechaDesde, horaDesde);
    const hasta = construirDatetime(fechaHasta, horaHasta);

    const filtroUsuario = usuario ? 'AND usuario LIKE @usuario' : '';
    const filtroTabla   = tabla   ? 'AND tabla_modificada = @tabla' : '';

    const rows = await queryDashboard(
      `SELECT TOP 500
         id,
         tabla_modificada,
         accion,
         registro_anterior,
         registro_nuevo,
         usuario,
         fecha_hora
       FROM auditoria_cambios
       WHERE fecha_hora >= @desde
         AND fecha_hora <= @hasta
         ${filtroUsuario}
         ${filtroTabla}
       ORDER BY fecha_hora DESC`,
      {
        desde,
        hasta,
        ...(usuario ? { usuario: '%' + usuario + '%' } : {}),
        ...(tabla   ? { tabla }                        : {})
      }
    );

    res.json({ ok: true, data: rows, total: rows.length });
  } catch (err) {
    console.error('apiConsultar auditoria:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiTablas(req, res) {
  try {
    const rows = await queryDashboard(
      'SELECT DISTINCT tabla_modificada FROM auditoria_cambios ORDER BY tabla_modificada'
    );
    res.json({ ok: true, data: rows.map(r => r.tabla_modificada) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
}

module.exports = { auditoria, apiConsultar, apiTablas };
