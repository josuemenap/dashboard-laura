const express          = require('express');
const router           = express.Router();
const { requireAuth }  = require('../middleware/auth');
const { requireNivel } = require('../middleware/roles');

router.get('/', requireAuth, requireNivel(4), (req, res) => {
  res.render('pages/clientes', {
    titulo:  'Clientes',
    pagina:  'clientes',
    usuario: req.session.usuario
  });
});

module.exports = router;
