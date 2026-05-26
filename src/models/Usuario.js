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

async function create({ nombre, email, passwordHash, rol }) {
  return writeDashboard(
    `INSERT INTO usuarios (nombre, email, password_hash, rol, activo, created_at)
     VALUES (@nombre, @email, @passwordHash, @rol, 1, GETDATE())`,
    { nombre, email: email.trim().toLowerCase(), passwordHash, rol }
  );
}

async function update(id, campos) {
  const permitidos = ['nombre', 'email', 'rol', 'activo'];
  const filtrado   = Object.fromEntries(
    Object.entries(campos).filter(([k]) => permitidos.includes(k))
  );
  if (!Object.keys(filtrado).length) return;

  const sets = Object.keys(filtrado).map(k => `${k} = @${k}`).join(', ');
  return writeDashboard(
    `UPDATE usuarios SET ${sets} WHERE id = @id`,
    { ...filtrado, id }
  );
}

async function updatePassword(id, passwordHash) {
  return writeDashboard(
    `UPDATE usuarios SET password_hash = @passwordHash WHERE id = @id`,
    { passwordHash, id }
  );
}

async function registrarLogin(id) {
  return writeDashboard(
    `UPDATE usuarios SET last_login = GETDATE() WHERE id = @id`,
    { id }
  );
}

// Soft delete — no eliminar físicamente
async function desactivar(id) {
  return writeDashboard(
    `UPDATE usuarios SET activo = 0 WHERE id = @id`,
    { id }
  );
}

module.exports = { findByEmail, findById, findAll, create, update, updatePassword, registrarLogin, desactivar };
