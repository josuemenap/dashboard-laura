const express         = require('express');
const router          = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireRol }  = require('../middleware/roles');

// Solo admin
router.get('/', requireAuth, requireRol('admin'), (req, res) => {
  res.render('pages/usuarios', {
    titulo:  'Gestión de Usuarios',
    pagina:  'usuarios',
    usuario: req.session.usuario
  });
});

module.exports = router;
