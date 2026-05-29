'use strict';
/**
 * src/middleware/errors.js — Manejadores 404 y 500 para Express.
 * Extraer los handlers inline de src/index.js a este archivo.
 *
 * Registrar en src/app.js como ÚLTIMOS middlewares:
 *   app.use(notFound);
 *   app.use(serverError);
 */

exports.notFound = (req, res) => {
  res.status(404).render('pages/404', {
    titulo:  'Página no encontrada',
    usuario: req.session?.usuario || null,
  });
};

exports.serverError = (err, req, res, _next) => {
  console.error('[Error]', err.stack);
  res.status(err.status || 500).render('pages/500', {
    titulo:  'Error del servidor',
    usuario: req.session?.usuario || null,
    detalle: process.env.NODE_ENV !== 'production' ? err.message : null,
  });
};
