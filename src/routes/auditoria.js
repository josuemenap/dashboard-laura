'use strict';
const express        = require('express');
const router         = express.Router();
const { requireAuth } = require('../middleware/auth');
const { requireRol }  = require('../middleware/roles');
const ctrl            = require('../controllers/auditoriaController');

const soloAuditores = requireRol('admin', 'auditor');

router.get('/',          requireAuth, soloAuditores, ctrl.auditoria);
router.get('/api',       requireAuth, soloAuditores, ctrl.apiConsultar);
router.get('/api/tablas',requireAuth, soloAuditores, ctrl.apiTablas);

module.exports = router;
