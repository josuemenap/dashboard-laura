// Todos los datos de usuarios y roles viven en MSSQL (dashboard DB local)
const { queryDashboard, writeDashboard } = require('../utils/db');

async function findByEmail(email) {
  const rows = await queryDashboard(
    `SELECT * FROM usuarios WHERE email = @email AND activo = 1`,
    { email: email.trim().toLowerCase() }
  );
  return rows[0] || null;
}

async function findById(id) {
  const rows = await queryDashboard(
    `SELECT id, nombre, email, rol, activo, created_at, last_login
     FROM usuarios WHERE id = @id`,
    { id }
  );
  return rows[0] || null;
}

async function findAll() {
  return queryDashboard(
    `SELECT id, nombre, email, rol, activo, created_at, last_login
     FROM usuarios ORDER BY nombre ASC`
  );
}

async function create({ nombre, email, passwordHash, rol }, appUser = null) {
  return writeDashboard(
    `INSERT INTO usuarios (nombre, email, password_hash, rol, activo, created_at)
     VALUES (@nombre, @email, @passwordHash, @rol, 1, GETDATE())`,
    { nombre, email: email.trim().toLowerCase(), passwordHash, rol },
    appUser
  );
}

// Mapa param → columna real. Permite pasar passwordHash y que SQL use password_hash.
const COLUMNAS = {
  nombre:       'nombre',
  email:        'email',
  rol:          'rol',
  activo:       'activo',
  passwordHash: 'password_hash'
};

async function update(id, campos, appUser = null) {
  const filtrado = Object.fromEntries(
    Object.entries(campos).filter(([k]) => k in COLUMNAS)
  );
  if (!Object.keys(filtrado).length) return;

  const sets = Object.keys(filtrado).map(k => `${COLUMNAS[k]} = @${k}`).join(', ');
  return writeDashboard(
    `UPDATE usuarios SET ${sets} WHERE id = @id`,
    { ...filtrado, id },
    appUser
  );
}

async function registrarLogin(id) {
  return writeDashboard(
    `UPDATE usuarios SET last_login = GETDATE() WHERE id = @id`,
    { id }
  );
}

// Soft delete — no eliminar físicamente
async function desactivar(id, appUser = null) {
  return writeDashboard(
    `UPDATE usuarios SET activo = 0 WHERE id = @id`,
    { id },
    appUser
  );
}

module.exports = { findByEmail, findById, findAll, create, update, registrarLogin, desactivar };
