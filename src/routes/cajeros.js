const express          = require('express');
const router           = express.Router();
const { requireAuth }  = require('../middleware/auth');
const { requireNivel } = require('../middleware/roles');
const cajerosCtrl      = require('../controllers/cajerosController');

// Página — nivel supervisor (3) o superior
router.get('/',             requireAuth, requireNivel(3), cajerosCtrl.cajeros);

// API — AJAX (requireAuth suficiente, la data no es más sensible que la página)
router.get('/api/metricas', requireAuth, cajerosCtrl.apiMetricas);
router.get('/api/anuladas', requireAuth, cajerosCtrl.apiAnuladas);

module.exports = router;
