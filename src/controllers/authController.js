const bcrypt  = require('bcrypt');
const Usuario = require('../models/Usuario');

async function showLogin(req, res) {
  if (req.session?.usuario) return res.redirect('/');
  res.render('pages/login', { titulo: 'Iniciar Sesión', error: null });
}

async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.render('pages/login', {
      titulo: 'Iniciar Sesión',
      error:  'Ingresa tu correo y contraseña.'
    });
  }

  try {
    const usuario = await Usuario.findByEmail(email);

    if (!usuario) {
      return res.render('pages/login', {
        titulo: 'Iniciar Sesión',
        error:  'Credenciales incorrectas.'
      });
    }

    const passwordValido = await bcrypt.compare(password, usuario.password_hash);
    if (!passwordValido) {
      return res.render('pages/login', {
        titulo: 'Iniciar Sesión',
        error:  'Credenciales incorrectas.'
      });
    }

    req.session.usuario = {
      id:     usuario.id,
      nombre: usuario.nombre,
      email:  usuario.email,
      rol:    usuario.rol
    };

    await Usuario.registrarLogin(usuario.id);
    res.redirect('/');

  } catch (err) {
    console.error('Error en login:', err);
    res.render('pages/login', {
      titulo: 'Iniciar Sesión',
      error:  'Error del servidor. Intenta de nuevo.'
    });
  }
}

function logout(req, res) {
  req.session.destroy(() => res.redirect('/auth/login'));
}

module.exports = { showLogin, login, logout };
