const express         = require('express');
const router          = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireRol }  = require('../middleware/roles');

// Acceso: supervisor, gerente, admin, almacen
router.get('/', requireAuth, requireRol('admin','gerente','supervisor','almacen'), (req, res) => {
  res.render('pages/productos', {
    titulo:  'Productos',
    pagina:  'productos',
    usuario: req.session.usuario
  });
});

module.exports = router;
