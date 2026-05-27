# Checklist de Implementación — DashBoard_Laura

> Estado auditado al 2026-05-27. Las casillas marcadas `[x]` ya existen.
> Completar en el orden listado — cada fase depende de la anterior.

---

## Fase 1 — Estructura de carpetas faltante

- [x] `src/` ← existe
- [x] `src/controllers/` ← existe (`authController.js`, `ventasController.js`)
- [x] `src/routes/` ← existe (todos los módulos)
- [x] `src/models/` ← existe (todos los modelos)
- [x] `src/middleware/` ← existe (`auth.js`, `roles.js`)
- [x] `src/utils/` ← existe (`db.js`, `formatters.js`, `scheduler.js`, `sync-erp.js`, `sync-incremental.js`, `validate-erp.js`, `scan-mysql.js`, `setup-db.js`)
- [x] `src/views/` ← existe (todas las páginas EJS + partials)
- [x] `database/` ← existe (`schema.mysql.sql`, `schema.mssql.sql`)
- [x] `public/` ← existe (`css/`, `js/`, assets del theme, `favicon.ico`)
- [ ] Crear `src/config/` ← **falta**
- [ ] Crear `src/services/` ← **falta**
- [ ] Crear `tests/` ← **falta**

---

## Fase 2 — Separar app.js de index.js (refactor crítico)

> Actualmente `src/index.js` mezcla la configuración de Express con el `app.listen()`.
> El patrón correcto es: `src/app.js` (Express puro) + `server.js` (entry point con listen).

### Crear `server.js` en raíz
- [ ] Crear `server.js`:
  ```js
  require('dotenv').config();
  const app  = require('./src/app');
  const PORT = process.env.PORT || 3000;

  const { initConnections } = require('./src/utils/db');
  const { programarSync }   = require('./src/utils/scheduler');

  async function start() {
    await initConnections();
    programarSync();
    app.listen(PORT, () => {
      console.log(`\n🚀  DashBoard Laura: http://localhost:${PORT}`);
      console.log(`🔌  Entorno: ${process.env.NODE_ENV || 'development'}\n`);
    });
  }

  start().catch(err => { console.error(err.message); process.exit(1); });
  ```

### Crear `src/app.js`
- [ ] Extraer de `src/index.js` todo excepto el `start()` y el `app.listen()`:
  - `require` de express, session, path
  - `app.set('view engine', 'ejs')`
  - Todos los `app.use(...)` de middlewares
  - Todas las rutas
  - Manejadores 404 y 500 (mover a `src/middleware/errors.js`)
  - `module.exports = app;` al final

### Actualizar `package.json`
- [x] Scripts ya definidos (`start`, `dev`, `setup`, `sync`, `sync:inc`, `validate`, `lint`)
- [ ] Cambiar `"main": "src/index.js"` → `"main": "server.js"`
- [ ] Cambiar `"start": "node src/index.js"` → `"node server.js"`
- [ ] Cambiar `"dev": "nodemon src/index.js"` → `"nodemon server.js"`

---

## Fase 3 — Archivos de configuración faltantes

### `src/config/env.js` — nueva
- [ ] Validar que todas las variables de entorno requeridas existan al arrancar:
  ```js
  const required = [
    'SESSION_SECRET',
    'MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_USER', 'MYSQL_PASS',
    'MSSQL_HOST', 'MSSQL_USER', 'MSSQL_PASS', 'MSSQL_DB'
  ];
  required.forEach(key => {
    if (!process.env[key]) throw new Error(`Variable de entorno faltante: ${key}`);
  });
  module.exports = { /* exportar vars con tipos correctos */ };
  ```
- [ ] Importar `src/config/env.js` al inicio de `server.js` (antes de cualquier otra cosa)

### `src/config/db.js` — extraer configuración de `src/utils/db.js`
- [ ] Mover los objetos de config de MySQL y MSSQL de `src/utils/db.js` → `src/config/db.js`
- [ ] Mantener la lógica de conexión y failover en `src/utils/db.js`
- [ ] `src/utils/db.js` importa config desde `src/config/db.js`

---

## Fase 4 — Middleware de errores

> El manejo de errores 404 y 500 está inline en `src/index.js`.
> Debe estar en su propio archivo.

### `src/middleware/errors.js` — nueva
- [ ] Extraer los manejadores de `src/index.js`:
  ```js
  // 404
  exports.notFound = (req, res) => {
    res.status(404).render('pages/404', {
      titulo: 'Página no encontrada',
      usuario: req.session?.usuario || null
    });
  };

  // 500 — manejador de errores Express (4 params)
  exports.serverError = (err, req, res, next) => {
    console.error(err.stack);
    res.status(500).render('pages/500', {
      titulo: 'Error del servidor',
      usuario: req.session?.usuario || null,
      detalle: process.env.NODE_ENV !== 'production' ? err.message : null
    });
  };
  ```
- [ ] En `src/app.js` importar y usar:
  ```js
  const { notFound, serverError } = require('./middleware/errors');
  app.use(notFound);
  app.use(serverError);
  ```

---

## Fase 5 — Reorganizar utils → services

> `src/utils/` tiene archivos que son "servicios de negocio" (sync, scheduler),
> no helpers reutilizables. Reorganizar por responsabilidad.

### Mover a `src/services/`
- [ ] Mover `src/utils/sync-erp.js` → `src/services/sync-erp.js`
- [ ] Mover `src/utils/sync-incremental.js` → `src/services/sync-incremental.js`
- [ ] Mover `src/utils/scheduler.js` → `src/services/scheduler.js`
- [ ] Actualizar imports en `src/index.js` / `server.js`:
  ```js
  const { programarSync } = require('./services/scheduler');
  ```
- [ ] Actualizar `package.json` scripts:
  ```json
  "sync":     "node src/services/sync-erp.js",
  "sync:inc": "node src/services/sync-incremental.js"
  ```

### Mantener en `src/utils/`
- [x] `src/utils/db.js` ← conexión dual MySQL/MSSQL + failover (queda aquí)
- [x] `src/utils/formatters.js` ← helpers de formato (queda aquí)
- [x] `src/utils/setup-db.js` ← script de setup (queda aquí)
- [x] `src/utils/validate-erp.js` ← utilidad de validación (queda aquí)
- [x] `src/utils/scan-mysql.js` ← utilidad de escaneo (queda aquí)

---

## Fase 6 — Controladores faltantes

> Actualmente solo existen `authController.js` y `ventasController.js`.
> Cada ruta necesita su controlador.

- [x] `src/controllers/authController.js`
- [x] `src/controllers/ventasController.js`
- [ ] Crear `src/controllers/cajerosController.js`
- [ ] Crear `src/controllers/productosController.js`
- [ ] Crear `src/controllers/clientesController.js`
- [ ] Crear `src/controllers/usuariosController.js`
- [ ] Crear `src/controllers/indexController.js` ← Overview / KPIs

---

## Fase 7 — Verificar rutas y vistas

- [x] `src/routes/auth.js`
- [x] `src/routes/index.js`
- [x] `src/routes/vendedores.js`
- [x] `src/routes/cajeros.js`
- [x] `src/routes/productos.js`
- [x] `src/routes/clientes.js`
- [x] `src/routes/usuarios.js`
- [ ] Verificar que cada ruta usa su controlador correspondiente (no lógica inline)

- [x] `src/views/pages/` ← todas las vistas EJS
- [x] `src/views/partials/` ← navbar, sidebar, head, scripts
- [ ] Verificar que `src/views/partials/sidebar.ejs` filtra menú según el rol del usuario logueado
- [ ] Crear `src/views/layouts/main.ejs` ← layout base reutilizable (actualmente cada página incluye partials por separado)

---

## Fase 8 — Base de datos

- [x] `database/schema.mysql.sql` ← DDL completo para MySQL
- [x] `database/schema.mssql.sql` ← DDL completo para MSSQL Express
- [ ] Ejecutar `schema.mysql.sql` en MySQL ERP (si aplica configurar BD de prueba)
- [ ] Ejecutar `schema.mssql.sql` en MSSQL Express local
- [ ] Ejecutar `npm run setup` para crear tablas dashboard (usuarios, roles)
- [ ] Verificar conexión dual con `src/utils/db.js` — probar failover manualmente

---

## Fase 9 — Variables de entorno

- [x] `.env` ← existe (con valores reales)
- [x] `.env.example` ← existe con todas las variables
- [ ] Verificar que `.env` tenga `SESSION_SECRET` con valor seguro (no el default)
- [ ] Verificar `MYSQL_HOST`, `MYSQL_PORT=53204`, `MYSQL_USER`, `MYSQL_PASS`
- [ ] Verificar `MSSQL_HOST`, `MSSQL_INSTANCE=SQLEXPRESS`, `MSSQL_USER`, `MSSQL_PASS`, `MSSQL_DB`
- [ ] Verificar `NODE_ENV=development` en desarrollo, `production` en producción

---

## Fase 10 — Documentación y git

- [x] `CLAUDE.md` ← completo y actualizado
- [x] `HISTORY.md` ← existe
- [x] `.gitignore` ← existe
- [x] `DESIGN_GUIDE.md` ← existe
- [ ] Crear `README.md` ← **falta** (no tiene)
- [ ] Actualizar `CLAUDE.md` sección "Estado actual" cuando termine la reorganización
- [ ] Commit en `dev` con la reorganización completa
- [ ] Merge `dev → main` cuando esté probado y corriendo sin errores

---

## Fase 11 — Tests (post-reorganización)

- [ ] Crear `tests/` directorio
- [ ] `tests/db.test.js` ← verifica conexión MySQL y MSSQL
- [ ] `tests/auth.test.js` ← verifica login y validación de sesión
- [ ] `tests/routes.test.js` ← verifica que rutas retornan 200/302 correctamente
- [ ] Agregar `"test": "node --test tests/"` en `package.json`

---

## Resumen de progreso

| Fase | Descripción | Estado |
|------|-------------|--------|
| 1 | Estructura de carpetas | 🟡 Parcial — falta `config/`, `services/`, `tests/` |
| 2 | Separar `app.js` de `index.js` | ⏳ Pendiente |
| 3 | Config: `env.js` + `config/db.js` | ⏳ Pendiente |
| 4 | Middleware de errores | ⏳ Pendiente |
| 5 | Reorganizar utils → services | ⏳ Pendiente |
| 6 | Controladores faltantes | 🟡 Parcial — faltan 5 |
| 7 | Rutas y vistas | 🟡 Parcial — falta layout base |
| 8 | Base de datos | 🟡 Parcial — schemas listos, pendiente ejecutar |
| 9 | Variables de entorno | 🟡 Parcial — verificar valores |
| 10 | Documentación y git | 🟡 Parcial — falta README |
| 11 | Tests | ⏳ Opcional |

> Actualizar este resumen a medida que se completen las fases.
