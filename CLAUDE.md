# DashBoard_Laura — Especificaciones del Proyecto

> Complementa las guías globales en `../CLAUDE.md`. Las reglas globales aplican aquí
> salvo que este archivo las sobreescriba explícitamente.

---

## Propósito
Dashboard administrativo empresarial. Centraliza el seguimiento de rendimiento de
vendedores y cajeros, métricas de productos y análisis de comportamiento de clientes.
Dirigido a la gerencia y administración de la empresa con acceso por roles.

---

## Estado actual
- ✅ Overview/Ventas funcional — MSSQL + MySQL conectados, login operativo
- ✅ MSSQL local es ahora la fuente primaria de lectura; MySQL actua como fallback de lectura
- ✅ Failover MSSQL 100% operativo — 215 tablas copiadas (109 tsido_logic + 106 tsido_logic_ghio)
- ✅ Sync incremental activo — se ejecuta automaticamente cada dia a las 22:00
- ✅ Tabla `sync_log` en `dashboard_laura` — registra cada ejecucion del sync
- ✅ Modulos Cajeros, Productos, Clientes implementados — UI + API endpoints + JS cliente
- ✅ Modulo Usuarios implementado — CRUD completo con modal (solo admin)
- ✅ Migracion index.js → app.js + server.js completada — entry point es `server.js`

---

## Stack específico
- **Framework:** Express.js
- **Frontend:** Theme Asta (Bootstrap 4 + jQuery) — referencia en `../DashBoard_Theme/Theme/`
- **BD primaria:** MySQL (servidor principal)
- **BD respaldo:** Microsoft SQL Server Express (máquina local — failover)
- **ORM/Query:** `mysql2` + `mssql`
- **Autenticación:** `express-session` + `bcrypt`

---

## Arquitectura de Base de Datos (Dual DB)

### Estructura de MSSQL Express (DESKTOP-9QU7S3B\SQLEXPRESS, puerto 1433)

Tres bases de datos independientes en la misma instancia:

```
MSSQL Express
├── dashboard_laura          ← tablas exclusivas del dashboard
│   ├── usuarios             ← login y acceso al dashboard
│   ├── roles                ← admin, gerente, supervisor, vendedor, almacen
│   └── [futuras tablas de análisis propias]
│
├── tsido_logic              ← espejo failover del ERP Principal
│   └── [mismas tablas que MySQL tsido_logic — nombres idénticos]
│
└── tsido_logic_ghio         ← espejo failover del ERP Ghio
    └── [mismas tablas que MySQL tsido_logic_ghio — nombres idénticos]
```

**Por qué tres bases de datos separadas:**
- Permite que las queries de failover sean idénticas a las de MySQL (sin cambiar nombres de tabla).
- `queryEmpresa()` conecta al pool correcto (`tsido_logic` o `tsido_logic_ghio`) y ejecuta la misma query sin prefijo de BD.
- Las tablas del dashboard (`usuarios`, `roles`) viven en `dashboard_laura` y nunca hacen failover.

### Estrategia: Lectura local + Sync incremental nocturno

```
  App Node.js
      │
      ├─► LEE de MSSQL local (primario — datos de negocio sin carga de red)
      │        └─ Si MSSQL no responde ──► LEE de MySQL (fallback)
      │
      ├─► LEE/ESCRIBE siempre en MSSQL (datos del dashboard: usuarios, roles)
      │
      └─► SYNC NOCTURNO (22:00 diario via scheduler.js)
               └─ sync-incremental.js: MySQL → MSSQL
                    ├─ Tablas con PK auto-inc → solo filas nuevas (cursor por PK)
                    ├─ Tablas sin PK auto-inc → full sync si COUNT difiere
                    └─ Tablas ausentes       → crear + full copy inicial
```

### Lógica de failover (`src/utils/db.js`)
- Datos de negocio: escritura dual MySQL + MSSQL en cada operación.
- Si MSSQL falla en escritura, se loguea pero **no interrumpe** (MySQL es fuente de verdad).
- Lecturas de negocio van a MySQL. Si MySQL no responde, cambia a MSSQL automáticamente.
- Datos del dashboard (usuarios, roles): siempre en MSSQL — sin failover needed.
- El estado de conexión se expone en el Overview del dashboard (indicador visual).

### Variables de entorno para ambas bases

```env
# MySQL (primaria)
MYSQL_HOST=
MYSQL_PORT=3306
MYSQL_USER=
MYSQL_PASS=
MYSQL_DB=dashboard_laura

# MSSQL Express (respaldo local)
MSSQL_HOST=localhost
MSSQL_PORT=1433
MSSQL_USER=
MSSQL_PASS=
MSSQL_DB=dashboard_laura_backup
MSSQL_INSTANCE=SQLEXPRESS

# App
PORT=3000
SESSION_SECRET=
NODE_ENV=development
```

---

## Autenticación y Roles

### Roles del sistema

| Rol | Acceso |
|-----|--------|
| `admin` | Todo el sistema + gestión de usuarios |
| `gerente` | Todos los módulos de métricas + exportación |
| `supervisor` | Vendedores y cajeros bajo su cargo + productos |
| `vendedor` | Solo sus propias métricas de ventas |
| `almacen` | Solo módulo de Productos |

### Matriz de acceso por módulo

| Módulo | Admin | Gerente | Supervisor | Vendedor | Almacén |
|--------|:-----:|:-------:|:----------:|:--------:|:-------:|
| Overview / KPIs | ✅ | ✅ | ✅ (parcial) | ❌ | ❌ |
| Vendedores | ✅ | ✅ | ✅ (su equipo) | ✅ (solo él) | ❌ |
| Cajeros | ✅ | ✅ | ✅ | ❌ | ❌ |
| Productos | ✅ | ✅ | ✅ | ❌ | ✅ |
| Clientes | ✅ | ✅ | ❌ | ❌ | ❌ |
| Gestión Usuarios | ✅ | ❌ | ❌ | ❌ | ❌ |

---

## Módulos del sistema

### 1. Overview / KPIs Generales
Resumen ejecutivo con filtros por día / semana / mes:
- Ventas totales del período
- Total transacciones procesadas
- Clientes nuevos vs recurrentes
- Top 5 productos más vendidos
- Indicador de estado de conexión a BD (MySQL ✅ / MSSQL failover ⚠️)

### 2. Vendedores
Seguimiento de rendimiento individual:
- Ventas por vendedor (monto y cantidad)
- Ranking comparativo entre vendedores
- Cumplimiento de metas por período
- Histórico mensual

### 3. Cajeros
Métricas operativas de caja:
- Transacciones procesadas por cajero
- Ticket promedio
- Descuentos y devoluciones aplicados

### 4. Productos
Análisis de catálogo:
- Top productos por volumen y monto de ventas
- Productos sin movimiento en el período
- Tendencias por período
- Control de inventario (si aplica)

### 5. Clientes
Análisis de base de clientes:
- Clientes nuevos vs recurrentes
- Frecuencia de compra
- Ticket promedio por cliente
- Segmentación básica

### 6. Gestión de Usuarios *(solo Admin)*
- CRUD de usuarios del sistema
- Asignación de roles
- Historial de accesos

---

## Cómo correr el proyecto

```bash
# Instalar dependencias
npm install

# Configurar entorno
copy .env.example .env
# Completar .env con credenciales de MySQL y MSSQL

# Crear las tablas
node src/utils/setup-db.js

# Desarrollo
npm run dev

# Producción
npm start
```

Puerto por defecto: `3000` (configurable en `.env`)

---

## Estructura de archivos

```
DashBoard_Laura/
├── src/
│   ├── routes/
│   │   ├── index.js              # Overview / KPIs
│   │   ├── vendedores.js
│   │   ├── cajeros.js
│   │   ├── productos.js
│   │   ├── clientes.js
│   │   ├── usuarios.js           # Gestión de usuarios (solo admin)
│   │   └── auth.js
│   ├── controllers/
│   │   ├── vendedoresController.js
│   │   ├── cajerosController.js
│   │   ├── productosController.js
│   │   ├── clientesController.js
│   │   ├── usuariosController.js
│   │   └── authController.js
│   ├── models/
│   │   ├── Vendedor.js
│   │   ├── Cajero.js
│   │   ├── Producto.js
│   │   ├── Cliente.js
│   │   └── Usuario.js
│   ├── views/
│   │   ├── layouts/
│   │   │   └── main.ejs          # Layout con sidebar y navbar del theme
│   │   ├── partials/
│   │   │   ├── sidebar.ejs       # Menú según rol activo
│   │   │   └── navbar.ejs
│   │   └── pages/
│   │       ├── index.ejs
│   │       ├── vendedores.ejs
│   │       ├── cajeros.ejs
│   │       ├── productos.ejs
│   │       ├── clientes.ejs
│   │       ├── usuarios.ejs
│   │       └── login.ejs
│   ├── middleware/
│   │   ├── auth.js               # Verifica sesión activa
│   │   └── roles.js              # Verifica permiso por rol
│   └── utils/
│       ├── db.js                 # Conexión dual MySQL/MSSQL + lógica de failover
│       ├── setup-db.js           # Script de creación de tablas en ambas BDs
│       └── formatters.js         # Moneda, fechas, porcentajes
├── public/
│   ├── css/
│   │   └── custom.css            # Solo estilos propios — no tocar assets del theme
│   ├── js/
│   │   └── charts.js             # Inicialización de gráficas
│   └── assets/                   # Assets del theme Asta (copia local)
├── database/
│   ├── schema.mysql.sql          # Script DDL para MySQL
│   └── schema.mssql.sql          # Script DDL para MSSQL Express
├── .env.example
├── package.json
└── CLAUDE.md
```

---

## Base de datos — Tablas reales del ERP (Logic)

El sistema fuente es **Logic ERP**. Las dos BDs tienen estructura idéntica.
El dashboard es **solo lectura** en estas tablas — nunca escribe en el ERP.

### BDs de negocio (MySQL)
| BD | Empresa | Registros clave |
|----|---------|-----------------|
| `tsido_logic` | Principal | 243K movimientos, 43K clientes |
| `tsido_logic_ghio` | Ghio | 20K movimientos, 20K clientes |

### Mapeo Módulo → Tabla real

| Módulo dashboard | Tabla(s) ERP | Notas |
|-----------------|--------------|-------|
| **Ventas (cabecera)** | `_vw_inv_movimientos` | Vista consolidada. Filtrar `Tipoftm='V'` y `Anulado IS NULL` |
| **Ventas (detalle productos)** | `sys_movimientos_inv_detalle` | Join por `Indice`. `Servicio=0` para excluir servicios |
| **Vendedores** | `ftm_vendedores` | 20 vendedores en Principal, 8 en Ghio |
| **Cajeros** | `sys_usuarios` con `PVT` en Sistemas | El campo `Creado` en movimientos identifica qué cajero procesó |
| **Clientes** | `cxc_clientes` | JOIN con `cxc_cliente_zonas` y `cxc_cliente_carteras` |
| **Productos** | `inv_mercancias` | JOIN con `inv_mercancia_categorias` |
| **Stock actual** | `vw_inv_balance` | Columnas: Almacen, Mercancia, Entradas, Salidas, Balance |
| **Inventario mínimos** | `inv_mercancias_almacenamiento` | Tiene ReordenMin / ReordenMax |
| **Categorías** | `inv_mercancia_categorias` | 73 en Principal, 63 en Ghio |

### Consultas multi-empresa
Usar `queryEmpresa(template, params, empresa)` de `src/utils/db.js`:
- `empresa = 'tsido_logic'` → solo Principal
- `empresa = 'tsido_logic_ghio'` → solo Ghio  
- `empresa = 'ambas'` → UNION ALL de ambas (campo `empresa` diferencia la fuente)

### BD del dashboard (MSSQL local)
| Tabla | Descripción |
|-------|-------------|
| `usuarios` | Acceso al dashboard con rol |
| `roles` | admin, gerente, supervisor, vendedor, almacen |

---

## Reglas específicas de este proyecto

- **BD:** Toda operación de escritura pasa por `src/utils/db.js` — nunca conectar directamente a la BD desde controladores o modelos.
- **Failover:** MSSQL Express es solo respaldo — la fuente de verdad siempre es MySQL.
- **Roles:** Usar el middleware `src/middleware/roles.js` en cada ruta protegida. Nunca validar roles dentro del controlador.
- **UI:** Solo estilos propios en `public/css/custom.css`. No modificar los assets del theme.
- **Gráficas:** Usar Chart.js (incluido en el theme Asta). No agregar otras librerías de visualización.
- **Sidebar:** Debe renderizar solo las opciones accesibles según el rol del usuario logueado.
- **Moneda:** Todos los valores monetarios se formatean con `formatters.js` — nunca en la vista directamente.
