const express         = require('express');
const router          = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireRol }  = require('../middleware/roles');
const usuariosCtrl    = require('../controllers/usuariosController');

// Solo admin
router.get('/',         requireAuth, requireRol('admin'), usuariosCtrl.usuarios);
router.get('/api',      requireAuth, requireRol('admin'), usuariosCtrl.apiListar);
router.post('/api',     requireAuth, requireRol('admin'), usuariosCtrl.apiCrear);
router.put('/api/:id',  requireAuth, requireRol('admin'), usuariosCtrl.apiActualizar);
router.delete('/api/:id', requireAuth, requireRol('admin'), usuariosCtrl.apiDesactivar);

module.exports = router;
