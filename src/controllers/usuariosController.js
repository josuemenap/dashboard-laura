'use strict';
const bcrypt  = require('bcrypt');
const Usuario = require('../models/Usuario');

const ROLES_VALIDOS = ['admin', 'gerente', 'supervisor', 'vendedor', 'almacen', 'auditor'];
const RE_EMAIL      = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function usuarios(req, res, next) {
  try {
    res.render('pages/usuarios', {
      titulo:       'Gestión de Usuarios',
      pagina:       'usuarios',
      usuario:      req.session.usuario,
      extraScripts: '<script src="/js/usuarios.js"></script>'
    });
  } catch (err) {
    next(err);
  }
}

async function apiListar(req, res) {
  try {
    const data = await Usuario.findAll();
    res.json({ ok: true, data });
  } catch (err) {
    console.error('apiListar:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiCrear(req, res) {
  try {
    const { nombre, email, password, rol } = req.body;

    if (!nombre || !nombre.trim())   return res.status(400).json({ ok: false, error: 'El nombre es requerido.' });
    if (!email  || !email.trim())    return res.status(400).json({ ok: false, error: 'El correo es requerido.' });
    if (!RE_EMAIL.test(email.trim())) return res.status(400).json({ ok: false, error: 'Formato de correo inválido.' });
    if (!password)                   return res.status(400).json({ ok: false, error: 'La contraseña es requerida.' });
    if (password.length < 8)         return res.status(400).json({ ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' });
    if (!rol)                        return res.status(400).json({ ok: false, error: 'El rol es requerido.' });
    if (!ROLES_VALIDOS.includes(rol)) return res.status(400).json({ ok: false, error: `Rol inválido. Valores aceptados: ${ROLES_VALIDOS.join(', ')}` });

    const passwordHash = await bcrypt.hash(password, 10);
    await Usuario.create(
      { nombre: nombre.trim(), email: email.trim().toLowerCase(), passwordHash, rol },
      req.session.usuario.email
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('apiCrear:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiActualizar(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ ok: false, error: 'ID inválido.' });

    const { nombre, email, rol, password } = req.body;

    if (!nombre || !nombre.trim())    return res.status(400).json({ ok: false, error: 'El nombre es requerido.' });
    if (!email  || !email.trim())     return res.status(400).json({ ok: false, error: 'El correo es requerido.' });
    if (!RE_EMAIL.test(email.trim())) return res.status(400).json({ ok: false, error: 'Formato de correo inválido.' });
    if (!rol)                         return res.status(400).json({ ok: false, error: 'El rol es requerido.' });
    if (!ROLES_VALIDOS.includes(rol)) return res.status(400).json({ ok: false, error: `Rol inválido. Valores aceptados: ${ROLES_VALIDOS.join(', ')}` });
    if (password && password.length < 8) return res.status(400).json({ ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' });

    const campos = { nombre: nombre.trim(), email: email.trim().toLowerCase(), rol };
    if (password) campos.passwordHash = await bcrypt.hash(password, 10);

    await Usuario.update(id, campos, req.session.usuario.email);

    res.json({ ok: true });
  } catch (err) {
    console.error('apiActualizar:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

async function apiDesactivar(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ ok: false, error: 'ID inválido.' });
    if (id === req.session.usuario.id) {
      return res.status(400).json({ ok: false, error: 'No puedes desactivar tu propia cuenta.' });
    }
    await Usuario.desactivar(id, req.session.usuario.email);
    res.json({ ok: true });
  } catch (err) {
    console.error('apiDesactivar:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
}

module.exports = { usuarios, apiListar, apiCrear, apiActualizar, apiDesactivar };
