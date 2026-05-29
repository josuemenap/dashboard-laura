const express         = require('express');
const router          = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireRol }  = require('../middleware/roles');
const productosCtrl   = require('../controllers/productosController');

const ROLES_PERMITIDOS = ['admin', 'gerente', 'supervisor', 'almacen'];

router.get('/',                 requireAuth, requireRol(...ROLES_PERMITIDOS), productosCtrl.productos);
router.get('/api/top-vendidos', requireAuth, productosCtrl.apiTopVendidos);
router.get('/api/sin-movimiento', requireAuth, productosCtrl.apiSinMovimiento);

module.exports = router;
