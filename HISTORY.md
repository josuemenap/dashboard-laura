# Historial de decisiones — DashBoard_Laura
<!-- Entradas automáticas vía hook Stop -->

---

## [2026-05-25] — Arquitectura diseñada, proyecto pendiente de implementar

### Decisiones de arquitectura
- Acción: Estrategia dual-DB definida — MySQL como fuente de verdad (ERP Logic), MSSQL Express local como respaldo.
- Acción: Escritura dual en cada operación de negocio; si MSSQL falla en escritura, se loguea pero no interrumpe.
- Acción: Lecturas de negocio van a MySQL; failover automático a MSSQL si MySQL no responde.
- Acción: Tablas del dashboard (usuarios, roles) viven solo en MSSQL — sin failover needed.
- Acción: Roles definidos: admin, gerente, supervisor, vendedor, almacen — con matriz de acceso por módulo.
- Acción: Dashboard es solo lectura sobre las tablas del ERP — nunca escribe en `tsido_logic` ni `tsido_logic_ghio`.
- Acción: Consultas multi-empresa via `queryEmpresa(template, params, empresa)` en `src/utils/db.js`.

### Estado
- ❌ Sin archivos de código — estructura y arquitectura definidas en CLAUDE.md, implementación pendiente.

---

## [2026-05-25] — Módulo Overview/Ventas implementado (sesión anterior + esta)

### Archivos creados/modificados
- Acción: `src/controllers/ventasController.js` — render + 5 endpoints API (kpis, por-dia, top-productos, top-clientes, formas-pago).
- Acción: `src/routes/index.js` — rutas conectadas al controller (`/` y `/api/ventas/*`).
- Acción: `src/views/pages/index.ejs` — UI completa: filtros, 4 KPI cards, 2 gráficos Chart.js, 2 tablas Top 10.
- Acción: `public/js/overview.js` — lógica AJAX + Chart.js 2.7.1 con consolidación multi-empresa en cliente.
- Acción: `public/css/custom.css` — estilos para KPI icons (`.bg-*-transparent`), tabla ellipsis, progress-xs.
- Acción: `public/assets/` — assets del theme Asta copiados desde `../DashBoard_Theme/Theme/assets/`.
- Acción: `src/views/partials/scripts.ejs` — corregido paths de jQuery, Bootstrap y scripts del theme.

### Corrección: paths incorrectos en vistas (detectado en revisión pre-ejecución 2026-05-25)
- Corrección: ~~`/assets/favicon.ico`~~ → `/favicon.ico` en `head.ejs` y `login.ejs` (favicon está en `public/`, no en `public/assets/`).
- Corrección: ~~`/assets/plugins/jquery/jquery.min.js`~~ → `/assets/js/jquery.min.js` en `login.ejs` (ruta real del theme Asta).

## [2026-05-25] — Configuración MSSQL cambiada a Windows Authentication

- Acción: `src/utils/db.js` — `MSSQL_CONFIG` actualizado para usar `trustedConnection: true`; eliminados `port`, `user` y `password`.
- Acción: `.env.example` — eliminadas variables `MSSQL_USER`, `MSSQL_PASS`, `MSSQL_PORT`; agregada nota sobre instancia `DESKTOP-9QU7S3B\SQLEXPRESS`.
- Corrección: ~~Windows Authentication~~ → SQL Authentication (Mixed Mode). El driver `tedious` de Node.js no pasa credenciales Windows; se creó login SQL `dash_app` con `db_owner` en `dashboard_laura`.
- Acción: TCP/IP habilitado en `MSSQL15.SQLEXPRESS` puerto fijo 1433 (registro + reinicio elevado).
- Acción: Mixed Mode habilitado via `xp_instance_regwrite` + reinicio del servicio.
- Acción: Base de datos `dashboard_laura` creada en `DESKTOP-9QU7S3B\SQLEXPRESS`.
- Acción: Login SQL `dash_app` creado con rol `db_owner` en `dashboard_laura`.
- Acción: `.env` creado con credenciales reales (MySQL y MSSQL).
- Verificado: MySQL `SELECT 1` → OK | MSSQL `SELECT SUSER_SNAME()` → `dash_app` OK.
- Corrección: `setup-db.js` filtraba bloques SQL que empezaban con comentarios `--`; fix: strip comments antes del filter.
- Acción: 9 tablas creadas en `dashboard_laura` (vendedores, cajeros, clientes, productos, ventas, detalle_venta, transacciones, roles, usuarios).
- Acción: Usuario admin creado — `admin@empresa.com` / rol `admin` / contraseña `Admin2025!` (hash bcrypt ronda 12).
- Verificado: App arranca en `http://localhost:3000` — ambas BDs conectadas.

## [2026-05-25] — Replica estructural ERP MySQL → MSSQL (failover)

- Acción: `src/utils/sync-erp.js` creado — replica estructura y datos de todas las tablas BASE TABLE de `tsido_logic` y `tsido_logic_ghio` hacia MSSQL.
- Acción: `src/utils/validate-erp.js` creado — protocolo de 5 pasos: detectar ausentes, comparar conteos, reparar de menor a mayor, reintentar (MAX 3), validación final.
- Acción: `package.json` — agregados scripts `sync` y `validate`.
- Corrección: ~~TINYINT~~ → SMALLINT en mapeo de tipos (MySQL TINYINT firmado -128..127 no cabe en MSSQL TINYINT 0..255).
- Corrección: Buffer para BLOB/BINARY se pasaba como primer byte — corregido para pasar Buffer completo; solo BIT(1) usa `val[0]`.
- Corrección: BATCH aumentado de 500 a 2000 filas para mejor throughput en tablas millonarias.
- Estado: sync en ejecución — `sys_log` (1.46M filas) es la tabla más grande de `tsido_logic`.

## [2026-05-25] — Arquitectura MSSQL rediseñada: 3 bases de datos separadas

- Decisión: Las tablas de failover ERP deben ser idénticas en nombre y estructura a MySQL → se crean en BDs separadas con el mismo nombre (`tsido_logic`, `tsido_logic_ghio`) en lugar de en `dashboard_laura`.
- Acción: `src/utils/db.js` — rediseñado con tres `ConnectionPool` independientes: `dashboard_laura`, `tsido_logic`, `tsido_logic_ghio`.
- Acción: `queryEmpresa()` — failover MSSQL ahora usa el pool de la BD correcta sin prefijo de BD en la query; adapta backticks y `?` → `@p0`.
- Acción: `database/schema.mssql.sql` — eliminadas tablas ERP incorrectas (`vendedores`, `cajeros`, etc.); solo quedan `roles` y `usuarios` en `dashboard_laura`; agrega nota sobre cómo generar schema ERP espejo desde MySQL.
- Acción: MSSQL — creadas BDs `tsido_logic` y `tsido_logic_ghio`; `dash_app` con `db_owner` en ambas.
- Acción: MSSQL `dashboard_laura` — eliminadas tablas ERP incorrectas del setup anterior; quedan solo `roles` (5 filas) y `usuarios` (admin).
- Corrección: `index.ejs` badge — `dbStatus.mysql` (string) comparado con `=== 'online'` correctamente.
- Verificado: App arranca con 4 conexiones exitosas — MSSQL×3 + MySQL.
