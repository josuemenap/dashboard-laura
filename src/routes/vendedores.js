const express          = require('express');
const router           = express.Router();
const { requireAuth }  = require('../middleware/auth');
const { requireNivel } = require('../middleware/roles');

// Vendedor (nivel 2) ve solo sus propias métricas
// Supervisor+ (nivel 3) ve todos
router.get('/', requireAuth, requireNivel(2), (req, res) => {
  res.render('pages/vendedores', {
    titulo:  'Vendedores',
    pagina:  'vendedores',
    usuario: req.session.usuario
  });
});

module.exports = router;
