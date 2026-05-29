const express          = require('express');
const router           = express.Router();
const { requireAuth }  = require('../middleware/auth');
const { requireNivel } = require('../middleware/roles');
const indexCtrl        = require('../controllers/indexController');
const ventasCtrl       = require('../controllers/ventasController');

// Overview — supervisor o superior
router.get('/', requireAuth, requireNivel(3), indexCtrl.overview);

// API — datos en JSON para el overview (AJAX, requireAuth suficiente)
router.get('/api/ventas/kpis',          requireAuth, ventasCtrl.apiKpis);
router.get('/api/ventas/por-dia',       requireAuth, ventasCtrl.apiPorDia);
router.get('/api/ventas/top-productos', requireAuth, ventasCtrl.apiTopProductos);
router.get('/api/ventas/top-clientes',  requireAuth, ventasCtrl.apiTopClientes);
router.get('/api/ventas/formas-pago',   requireAuth, ventasCtrl.apiFormasPago);

module.exports = router;
