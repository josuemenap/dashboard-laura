# Historial de decisiones — DashBoard_Laura
<!-- Entradas automáticas vía hook Stop -->

---

## [2026-05-29] — Hash de contraseña en auditoría con toggle admin para revelar

- **Bug original:** El trigger `TR_usuarios_auditoria` no incluía `password_hash`, por lo que al cambiar solo la contraseña ambos registros en `auditoria_cambios` quedaban idénticos — el cambio era invisible.
- **Fix trigger (`database/schema.mssql.sql`):** Ahora guarda el hash bcrypt real en `registro_nuevo` (`,contraseña=$2b$10$...`) y, en UPDATE, también el hash anterior en `registro_anterior`. En INSERT guarda solo el hash nuevo.
- **Enmascarado por defecto (`public/js/auditoria.js`):** `aplicarMascara()` reemplaza `contraseña=<valor>` → `contraseña=••••••` en tabla y modal antes de mostrar. Los hashes nunca llegan al DOM sin la acción del admin.
- **Toggle admin (`auditoria.ejs` + `auditoria.js`):** Botón "Mostrar hash / Ocultar hash" visible únicamente para `usuario.rol === 'admin'`. Al activarlo se re-renderiza la tabla (`renderTabla(rawData)`) y se actualiza el modal si estaba abierto. El estado `mostrarHash` vive en la sesión del navegador (se resetea al recargar).
- **Acción requerida:** Recrear el trigger en SSMS (`dashboard_laura`) con el bloque DROP/CREATE del schema actualizado.

---

## [2026-05-26] — Lectura local + sync incremental + scheduler 22:00

### Cambios de arquitectura
- Accion: `src/utils/db.js` — invertida prioridad de lectura: MSSQL local es ahora la fuente primaria; MySQL actua como fallback solo si los pools MSSQL ERP no estan disponibles.
- Accion: `getDbStatus()` actualizado — `fuenteActiva` ahora refleja `'mssql'` (normal) vs `'mysql'` (fallback) vs `'sin_datos'`.

### Nuevo sync incremental
- Accion: `src/utils/sync-incremental.js` creado — reemplaza el drop/recreate total por:
  - Tablas con PK auto-increment: cursor por PK (`WHERE pk > maxMssqlPk`) — solo filas nuevas.
  - Tablas sin PK auto-inc: compara COUNT; si difiere, hace full sync de esa tabla (son tablas pequenas).
  - Tablas ausentes en MSSQL: crea + full copy inicial.
- Accion: `database/schema.mssql.sql` — agregada tabla `sync_log` (una fila por ejecucion, guarda duracion/tablas/filas/resumen JSON).
- Accion: `package.json` — agregado script `sync:inc` para ejecutar el sync incremental manualmente.

### Scheduler automatico
- Accion: `src/utils/scheduler.js` creado — programa el sync incremental todos los dias a las 22:00 usando `setTimeout` nativo (sin dependencias nuevas).
- Accion: `src/index.js` — importa y llama `programarSync()` al arrancar el servidor; al iniciar muestra la hora de la proxima sincronizacion.

### Notas
- `npm run sync` (sync-erp.js) sigue disponible para hacer un sync full manual si se necesita.
- La tabla `sync_log` se crea automaticamente en el primer `npm run sync:inc` (no requiere re-ejecutar setup).

---

## [2026-05-26] — Indicadores de estado dual en Overview

- Accion: `src/index.js` — `getDbStatus()` expuesto como middleware global en `res.locals.dbStatus`; todas las vistas tienen acceso sin pasarlo por cada controlador.
- Accion: `src/views/pages/index.ejs` — badges "MSSQL Local" y "MySQL TSI" colocados en `page-rightheader` (arriba a la derecha del titulo de pagina); el badge de la fuente activa muestra "(Activo)".
- Accion: `src/views/partials/navbar.ejs` — eliminado el badge unico de BD del navbar; navbar queda limpio con solo usuario y dropdown.

---

## [2026-05-27] — Verificacion de integridad + limpieza de redundancia

- Accion: `src/controllers/ventasController.js` — eliminada importacion redundante de `getDbStatus`; el middleware global `res.locals.dbStatus` ya lo provee a todas las vistas.
- Verificado: todos los `require()` del proyecto apuntan a archivos existentes (sin imports rotos).
- Verificado: todos los scripts de `package.json` apuntan a rutas correctas.
- Verificado: adaptador MSSQL `LIMIT → OFFSET/FETCH` funciona para `porCliente` y `porProducto`.
- Verificado: servidor arranca sin errores tras todos los cambios acumulados.

---

## [2026-05-29] — Página de consulta de auditoría

- Accion: `src/routes/auditoria.js` — rutas GET `/auditoria`, `/auditoria/api`, `/auditoria/api/tablas`. Protegidas con `requireRol('admin', 'auditor')`.
- Accion: `src/controllers/auditoriaController.js` — `auditoria` (render), `apiConsultar` (filtros: usuario, tabla, fechaDesde, fechaHasta, horaDesde, horaHasta; TOP 500 ORDER BY fecha_hora DESC), `apiTablas` (distinct tablas para el select).
- Accion: `src/views/pages/auditoria.ejs` — filtros: usuario (text), tabla (select dinámico), fecha desde/hasta (date), hora desde/hasta (time, militar, default 00:00–23:59). Tabla con badges por acción (INSERT=verde, UPDATE=amarillo, DELETE=rojo). Campos largos truncados a 80 chars con botón "ver" que abre modal con contenido completo.
- Accion: `public/js/auditoria.js` — carga tablas disponibles al iniciar, busca automáticamente con fecha de hoy al cargar, Enter en filtros dispara búsqueda.
- Accion: `src/app.js` — registrada ruta `/auditoria`.
- Accion: `src/middleware/roles.js` — agregado `auditor: 1` al mapa NIVEL.
- Accion: `src/controllers/usuariosController.js` — `auditor` agregado a ROLES_VALIDOS.
- Accion: `src/views/partials/sidebar.ejs` — variable `esAuditor`; Vendedores excluye auditor; sección "Auditoría" visible para admin y auditor (admin la muestra bajo "Administración", auditor bajo "Seguridad").
- BD: rol `auditor` insertado en tabla `roles` de MSSQL.

---

## [2026-05-29] — Auditoría de cambios en BD (trigger MSSQL)

- Accion: `database/schema.mssql.sql` — agregada tabla `auditoria_cambios` (id, tabla_modificada, accion, registro_anterior, registro_nuevo, usuario, fecha_hora) y trigger `TR_usuarios_auditoria` AFTER INSERT/UPDATE/DELETE en `usuarios`. `password_hash` excluido del log por seguridad.
- Accion: `src/utils/db.js` — `writeDashboard` acepta tercer parámetro `appUser`; si viene, prepende `SET CONTEXT_INFO @_ctx` al batch SQL para que el trigger pueda leer quién hizo el cambio.
- Accion: `src/models/Usuario.js` — `create`, `update` y `desactivar` aceptan `appUser = null` y lo pasan a `writeDashboard`.
- Accion: `src/controllers/usuariosController.js` — `apiCrear`, `apiActualizar` y `apiDesactivar` pasan `req.session.usuario.email` como `appUser`.
- Verificado: trigger captura UPDATE con `usuario=admin@empresa.com`, registros anterior y nuevo en formato `campo=valor,...`.

---

## [2026-05-28] — Fix: contraseña no guardaba al editar usuario

- Causa: `apiActualizar` hacía dos `writeDashboard` consecutivos — uno para nombre/email/rol y otro para `password_hash`. El segundo completaba sin lanzar excepción de Node pero el pool MSSQL reciclaba la conexión con estado sucio y la escritura no persistía en la BD.
- Accion `src/models/Usuario.js` — nuevo método `actualizar(id, { nombre, email, rol, passwordHash })` que hace todo en un solo `UPDATE` atómico: incluye `password_hash` en el SET si `passwordHash` viene definido, o lo omite si no viene. Exportado en `module.exports`.
- Accion `src/controllers/usuariosController.js` — `apiActualizar` ya no llama `Usuario.update` + `Usuario.updatePassword` por separado; genera el hash antes si viene `password` en el body y llama `Usuario.actualizar` con todo en un solo paso.

---

## [2026-05-28] — Fix modal bloqueado en gris + reset contraseña l.cruz

- Causa backdrop: Bootstrap 4 deja el `div.modal-backdrop` en el DOM cuando el modal se cierra programáticamente (`$('#modal-usuario').modal('hide')` dentro del callback AJAX `.done()`). La página quedaba gris e inaccesible.
- Accion `public/js/usuarios.js` — agregado handler `hidden.bs.modal` que ejecuta `$('.modal-backdrop').remove()` y restaura `$('body').removeClass('modal-open').css('padding-right', '')` para limpiar siempre, independientemente de cómo se cierre el modal.
- Causa login l.cruz: usuario `l.cruz@pinturascrysmar.com` fue creado con una contraseña diferente a `12345678`. El hash almacenado era válido pero no correspondía a esa contraseña. El pipeline bcrypt siempre funcionó correctamente.
- Accion: contraseña de `l.cruz@pinturascrysmar.com` reseteada directamente via `writeDashboard` con `bcrypt.hash('12345678', 10)`. Verificado: `bcrypt.compare` devuelve `true` y el endpoint HTTP `/auth/login` responde 200 redirigiendo al dashboard.

---

## [2026-05-28] — Correccion: validacion de campos en CRUD Usuarios

- Causa: `mostrarErrorModal()` usaba `$.show()` sobre un div con `style="display:none;"` inline; algunos estilos del theme sobreescriben esto, haciendo el mensaje invisible. Ademas faltaba validacion por campo (is-invalid), formato de email y longitud de contraseña. En el backend, `apiActualizar` no validaba nombre/email vacios y tampoco podia actualizar la contraseña.
- Accion `public/js/usuarios.js` — reescrito: errores por campo con clase `is-invalid` + `invalid-feedback`; error global usa `d-none/removeClass` (Bootstrap puro, sin jQuery show/hide); validacion de formato email (regex), longitud minima de contraseña (8 chars); limpiar estado al abrir modal; limpiar campo en tiempo real al editar.
- Accion `src/views/pages/usuarios.ejs` — `#modal-error` cambiado a clase `d-none` (sin inline style); `<form novalidate>` para no mezclar con HTML5 nativo; `<div class="invalid-feedback">` agregado debajo de cada campo.
- Accion `src/controllers/usuariosController.js` — `apiActualizar`: agregada validacion completa (nombre, email, rol no vacios; formato email; longitud password si se envia); `apiActualizar` ahora actualiza contraseña si viene en el cuerpo; `apiCrear`: validaciones individuales con mensajes especificos por campo.

---

## [2026-05-28] — Implementacion de controllers + migracion index.js → app.js + server.js

### Controllers implementados
- Accion: `src/controllers/indexController.js` — render de Overview (extraido de ventasController).
- Accion: `src/controllers/cajerosController.js` — render + `apiMetricas` + `apiAnuladas`.
- Accion: `src/controllers/productosController.js` — render + `apiTopVendidos` + `apiSinMovimiento`.
- Accion: `src/controllers/clientesController.js` — render + `apiTopCompras` + `apiNuevos` + `apiSinCompras`.
- Accion: `src/controllers/usuariosController.js` — render + CRUD completo (`apiListar`, `apiCrear`, `apiActualizar`, `apiDesactivar`).
- Accion: `src/controllers/ventasController.js` — eliminada funcion `overview` (movida a indexController); solo conserva endpoints API.

### Rutas actualizadas
- Accion: `src/routes/index.js` — usa `indexController.overview` para GET `/`; sigue usando ventasCtrl para APIs.
- Accion: `src/routes/cajeros.js` — agrega `GET /cajeros/api/metricas` y `GET /cajeros/api/anuladas`.
- Accion: `src/routes/productos.js` — agrega `GET /productos/api/top-vendidos` y `GET /productos/api/sin-movimiento`.
- Accion: `src/routes/clientes.js` — agrega `GET /clientes/api/top-compras`, `/api/nuevos`, `/api/sin-compras`.
- Accion: `src/routes/usuarios.js` — agrega CRUD completo `GET/POST /usuarios/api` y `PUT/DELETE /usuarios/api/:id`.

### Migracion index.js → app.js + server.js
- Accion: `src/app.js` — completado con toda la configuracion Express (middlewares, rutas, error handlers); exporta `app`.
- Accion: `src/index.js` — reducido a `module.exports = require('./app')` para compatibilidad de imports.
- Accion: `package.json` — `main`/`start`/`dev` apuntan a `server.js` (entry point definitivo).

### Vistas y JS del cliente
- Accion: `src/views/pages/cajeros.ejs` — UI completa: filtros, 4 KPI cards, tabla de rendimiento, grafico horizontal, tabla de anuladas.
- Accion: `src/views/pages/productos.ejs` — UI completa: filtros, 3 KPI cards, tabla top-20 con barra de participacion, seccion sin movimiento (collapsible).
- Accion: `src/views/pages/clientes.ejs` — UI completa: filtros, 4 KPI cards, tabla top-20, grafico de nuevos por dia, seccion sin compras (collapsible).
- Accion: `src/views/pages/usuarios.ejs` — UI completa: tabla con acciones, modal Bootstrap 4 para crear/editar.
- Accion: `public/js/cajeros.js` creado — AJAX + Chart.js horizontal bar para ranking.
- Accion: `public/js/productos.js` creado — AJAX, consolidacion multi-empresa, KPIs dinamicos.
- Accion: `public/js/clientes.js` creado — AJAX + Chart.js bar para clientes nuevos por dia.
- Accion: `public/js/usuarios.js` creado — CRUD completo con modal y delegacion de eventos.

---

## [2026-05-28] — Reorganizacion v2.0 con reorganize-project.js --project laura --yes

- Accion: `reorganize-project.js --project laura --yes` ejecutado — creados archivos template faltantes sin sobreescribir existentes.
- Accion: `src/config/env.js` creado — valida variables de entorno requeridas al arrancar (`SESSION_SECRET`, `MYSQL_*`, `MSSQL_*`); exporta objeto de config centralizado.
- Accion: `src/config/db.js` creado — template con objetos de configuracion MySQL/MSSQL (pendiente de completar con valores de `db.js`).
- Accion: `src/middleware/errors.js` creado — handlers `notFound` (404) y `serverError` (500) listos para importar en `src/index.js`.
- Accion: Controllers placeholder creados: `cajerosController.js`, `productosController.js`, `clientesController.js`, `usuariosController.js`, `indexController.js` — implementacion pendiente.
- Accion: `server.js` y `src/app.js` creados como templates para el patron server/app (separar `app.listen` de la configuracion Express) — migracion manual pendiente.
- Correccion: ~~`package.json` actualizado por el script para apuntar a `server.js`~~ → revertido a `src/index.js`; `src/app.js` es solo un template vacio, el servidor real sigue siendo `src/index.js`.

---

## [2026-05-27] — Reorganizacion de proyecto + servicios movidos a src/services/

- Accion: `reorganize-project.js --skip-templates` — creadas carpetas faltantes: `src/config/`, `src/services/`, `src/views/layouts/`, `data/`, `logs/`, `uploads/`, `docs/`, `tests/`.
- Accion: `src/utils/scheduler.js` → `src/services/scheduler.js`
- Accion: `src/utils/sync-erp.js` → `src/services/sync-erp.js`
- Accion: `src/utils/sync-incremental.js` → `src/services/sync-incremental.js`
- Accion: `src/index.js` — import actualizado: `./utils/scheduler` → `./services/scheduler`.
- Accion: `package.json` — scripts `sync` y `sync:inc` actualizados a `src/services/`.

---

## [2026-05-26] — Correccion: MSSQL fallaba silenciosamente por sintaxis LIMIT

- Causa: las queries en `Venta.js` usan `LIMIT ?` (MySQL). El adaptador de `queryEmpresa()` no lo convertia, causando error de sintaxis en MSSQL. El `catch` atrapaba el error y caia al fallback MySQL, haciendo que MySQL siguiera siendo la fuente efectiva.
- Corrección: agregada conversion `LIMIT N / LIMIT @pN` → `OFFSET 0 ROWS FETCH NEXT N ROWS ONLY` en la cadena de transformacion de `queryEmpresa()` en `src/utils/db.js`.
- Resultado: todas las queries (incluyendo `porCliente` y `porProducto`) se ejecutan ahora en MSSQL local.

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

## [2026-05-26] — Sync y validación ERP completados — Failover 100% operativo

### Resultado final
- ✅ `tsido_logic`: 109 tablas correctamente copiadas y validadas
- ✅ `tsido_logic_ghio`: 106 tablas correctamente copiadas y validadas
- ✅ **215 tablas totales — 0 errores** — failover 100% operativo

### Correcciones en `src/utils/validate-erp.js`
- Corrección: ~~comparación contra conteo cacheado del Paso 2~~ → re-consulta MySQL en vivo (`getMysqlCount` fresco) en el loop de reintentos y en PASO 5. Evita falsos negativos cuando MySQL crece durante la validación (`sys_movimientos_inv_detalle`: 611K→875K mientras corría).
- Corrección: ~~`nullable: c.IS_NULLABLE === 'YES'`~~ → `nullable: true` en `tbl.columns.add()` — el bulk insert debe reflejar que la tabla física tiene todas las columnas como NULL.
- Corrección: ~~DDL con `NOT NULL` del schema de MySQL~~ → siempre `NULL` en tablas espejo. MySQL con `strict_mode` deshabilitado permite NULLs en columnas declaradas NOT NULL; MSSQL rechaza el insert (`Cannot insert NULL into 'RecibidoFecha'`).

### Correcciones en `src/utils/sync-erp.js`
- Corrección: ~~`nullable: c.IS_NULLABLE === 'YES'`~~ → `nullable: true` en bulk insert — alineado con DDL nullable.
- Corrección: ~~DDL `NOT NULL` copiado del schema MySQL~~ → siempre `NULL` en tablas espejo.

### Errores encontrados y resueltos durante el proceso
- `sys_movimientos_ctb_detalle` (`tsido_logic`): sync interrumpido a 340K/712K → reparado por validate.
- 43 tablas de `tsido_logic` ausentes (sync cortado): reparadas automáticamente por el protocolo.
- `sys_movimientos_ftm_detalle` (`tsido_logic_ghio`): `Cannot insert NULL into 'RecibidoFecha'` → resuelto con DDL nullable.
- `sys_movimientos_ftm_detalle` intento 2: `Invalid column type from bcp client for colid 1` → resuelto con `nullable: true` en sql.Table.

---

## [2026-05-26] — Alineación completa de colores al Theme Asta (comparación directa)

### Diagnóstico
- El Theme Asta es OSCURO: body `#242b50`, cards `#0e1746`, texto body `#bfc8f5`.
- Laura usaba colores de tema claro en custom.css y overview.js, provocando texto invisible sobre fondo oscuro.

### Correcciones
- Corrección: ~~KPI color `#111` (negro)~~ → `#fff` (blanco) — negro es invisible sobre card `#0e1746`.
- Corrección: ~~`Chart.defaultFontColor = '#555'`~~ → `#9ba5c5` (entre `#7c82a2` muted y `#bfc8f5` body de Asta).
- Corrección: ~~`defaultFontFamily = 'Segoe UI'`~~ → `'Nunito', sans-serif` (font body de Asta).
- Corrección: ~~chart legend `fontColor: '#444'`~~ → `#bfc8f5` (texto body de Asta).
- Corrección: ~~chart ticks `fontColor: '#555'`~~ → `#9ba5c5`.
- Corrección: ~~chart gridlines `#f0f0f0` (blanco sólido)~~ → `rgba(255,255,255,0.07)` (estilo border de Asta para tema oscuro).
- Corrección: ~~COLORES de gráficas `['#4B7CF3','#FC5A5A',...]` (colores inventados)~~ → `['#3454f5','#fa292e','#01cf6b','#fe7100',...]` (extraídos directamente de `bg-*` en style.css de Asta).
- Acción: `DESIGN_GUIDE.md` — sección 0 agregada con paleta completa de Asta como fuente de verdad (fondos, texto, bg-*, font).

---

## [2026-05-26] — Valor KPI opaco y colores de iconos desalineados corregidos

- Corrección: ~~`.text-dark` del theme = `#3f4256` (gris-azulado, 54% menos saturado que negro)~~ → `#kpi-ventas/facturas/ticket/clientes` forzados a `color: #111 !important` en `custom.css`.
- Corrección: ~~`bg-*-transparent` derivados de colores Bootstrap base~~ → actualizados a los colores reales que el theme Asta redefine en `style.css` (`primary=#3454f5`, `success=#01cf6b`, `warning=#fe7100`, `danger=#fa292e`, `info=#01b8ff`). Ahora fondo e ícono son exactamente del mismo tono.
- Nota: `text-warning` en este theme es naranja (`#fe7100`), no amarillo.

---

## [2026-05-26] — Textos opacos en gráficos corregidos

- Corrección: ~~`Chart.defaults.global.defaultFontColor` = `rgba(0,0,0,0.54)`~~ (default Chart.js 2.x, 54% opacidad) → sobreescrito a `#555` globalmente al inicio de `overview.js`.
- Acción: `Chart.defaults.global.defaultFontFamily` definido con la fuente del theme para consistencia.
- Acción: `fontColor: '#444'` agregado explícitamente en `legend.labels` de ambos gráficos (línea y donut).
- Acción: `fontColor: '#555'` agregado en `ticks` del eje X e Y del gráfico de línea.
- Verificado: montos en chart son correctos — `SUM(TotalNeto)` del ERP, consolidado server-side con `Number()`, formateado client-side con `fmtMoneda`.

---

## [2026-05-26] — Validación UI: gráficos, colores y textos

- Acción: `public/js/overview.js` — agregado `NOMBRE_EMPRESA` para mapear nombres de BD a nombres legibles ("Principal" / "Ghio"); aplicado en etiqueta de datasets del gráfico de línea.
- Corrección: ~~labels de gráfico mostraban `tsido_logic` / `tsido_logic_ghio`~~ → ahora muestran "Principal" / "Ghio".
- Corrección: ~~KPI "Clientes Únicos" usaba `bg-danger-transparent` / `text-danger` (rojo)~~ → cambiado a `bg-info-transparent` / `text-info`; rojo se reserva para errores.
- Acción: `public/css/custom.css` — agregada clase `.bg-info-transparent` (`rgba(23, 162, 184, 0.12)`).
- Corrección: ~~`alert()` nativo para validar fechas vacías~~ → reemplazado por `mostrarErrorFiltro()` que muestra span `#filtro-error` inline y desaparece en 4 s.
- Acción: `src/views/pages/index.ejs` — agregado span `#filtro-error` / `#filtro-error-msg` junto al loader.
- Corrección: ~~segmentos del donut "Formas de Pago" en orden arbitrario~~ → ordenados de mayor a menor antes de renderizar.
- Corrección: ~~variable `parent` no usada en `mostrarSinDatos`~~ → eliminada.
- Acción: `DESIGN_GUIDE.md` — creado documento de referencia de paleta, tipos de gráfica, KPI cards, tablas y estados de carga.

---

## [2026-05-25] — Arquitectura MSSQL rediseñada: 3 bases de datos separadas

- Decisión: Las tablas de failover ERP deben ser idénticas en nombre y estructura a MySQL → se crean en BDs separadas con el mismo nombre (`tsido_logic`, `tsido_logic_ghio`) en lugar de en `dashboard_laura`.
- Acción: `src/utils/db.js` — rediseñado con tres `ConnectionPool` independientes: `dashboard_laura`, `tsido_logic`, `tsido_logic_ghio`.
- Acción: `queryEmpresa()` — failover MSSQL ahora usa el pool de la BD correcta sin prefijo de BD en la query; adapta backticks y `?` → `@p0`.
- Acción: `database/schema.mssql.sql` — eliminadas tablas ERP incorrectas (`vendedores`, `cajeros`, etc.); solo quedan `roles` y `usuarios` en `dashboard_laura`; agrega nota sobre cómo generar schema ERP espejo desde MySQL.
- Acción: MSSQL — creadas BDs `tsido_logic` y `tsido_logic_ghio`; `dash_app` con `db_owner` en ambas.
- Acción: MSSQL `dashboard_laura` — eliminadas tablas ERP incorrectas del setup anterior; quedan solo `roles` (5 filas) y `usuarios` (admin).
- Corrección: `index.ejs` badge — `dbStatus.mysql` (string) comparado con `=== 'online'` correctamente.
- Verificado: App arranca con 4 conexiones exitosas — MSSQL×3 + MySQL.
