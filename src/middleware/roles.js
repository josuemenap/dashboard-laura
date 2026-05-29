// Jerarquía numérica — permite comparar niveles de acceso fácilmente
const NIVEL = {
  admin:      5,
  gerente:    4,
  supervisor: 3,
  vendedor:   2,
  almacen:    1,
  auditor:    1   // rol especial — acceso solo a auditoría, no hereda jerarquía
};

// Uso: requireRol('admin', 'gerente')  →  solo esos roles pasan
function requireRol(...rolesPermitidos) {
  return (req, res, next) => {
    const rol = req.session?.usuario?.rol;
    if (!rol || !rolesPermitidos.includes(rol)) {
      return res.status(403).render('pages/403', {
        titulo:  'Acceso denegado',
        usuario: req.session?.usuario || null
      });
    }
    next();
  };
}

// Uso: requireNivel(3)  →  supervisor, gerente y admin pasan
function requireNivel(nivelMinimo) {
  return (req, res, next) => {
    const rol   = req.session?.usuario?.rol;
    const nivel = NIVEL[rol] ?? 0;
    if (nivel < nivelMinimo) {
      return res.status(403).render('pages/403', {
        titulo:  'Acceso denegado',
        usuario: req.session?.usuario || null
      });
    }
    next();
  };
}

module.exports = { requireRol, requireNivel, NIVEL };
