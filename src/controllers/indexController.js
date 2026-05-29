'use strict';
// Render de la página Overview. Los datos llegan vía AJAX desde ventasController.

function rangoDefecto() {
  const hoy   = new Date();
  const desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  return {
    desde: desde.toISOString().slice(0, 10),
    hasta: hoy.toISOString().slice(0, 10)
  };
}

async function overview(req, res, next) {
  try {
    const filtros = rangoDefecto();
    filtros.empresa = 'ambas';
    res.render('pages/index', {
      titulo:       'Overview',
      pagina:       'overview',
      usuario:      req.session.usuario,
      filtros,
      extraScripts: '<script src="/js/overview.js"></script>'
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { overview };
