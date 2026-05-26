const express          = require('express');
const router           = express.Router();
const { requireAuth }  = require('../middleware/auth');
const { requireNivel } = require('../middleware/roles');

router.get('/', requireAuth, requireNivel(3), (req, res) => {
  res.render('pages/cajeros', {
    titulo:  'Cajeros',
    pagina:  'cajeros',
    usuario: req.session.usuario
  });
});

module.exports = router;
