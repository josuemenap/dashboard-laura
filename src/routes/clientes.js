const express          = require('express');
const router           = express.Router();
const { requireAuth }  = require('../middleware/auth');
const { requireNivel } = require('../middleware/roles');
const clientesCtrl     = require('../controllers/clientesController');

// Nivel gerente (4) o superior
router.get('/',               requireAuth, requireNivel(4), clientesCtrl.clientes);
router.get('/api/top-compras', requireAuth, clientesCtrl.apiTopCompras);
router.get('/api/nuevos',      requireAuth, clientesCtrl.apiNuevos);
router.get('/api/sin-compras', requireAuth, clientesCtrl.apiSinCompras);

module.exports = router;
