# Guía de Diseño — DashBoard Laura

Referencia visual para mantener consistencia en gráficos, colores y textos del dashboard.
**IMPORTANTE:** El Theme Asta es un tema OSCURO. Fondo del body `#242b50`, cards `#0e1746`.
Todo color de texto debe ser claro para ser legible. No usar colores de tema claro aquí.

Aplica a todo nuevo desarrollo en `src/views/` y `public/`.

---

## 0. Paleta base del Theme Asta (fuente de verdad)

Extraída directamente de `public/assets/css/style.css`. Estos son los valores exactos.

### Fondos

| Elemento | Color Asta |
|----------|-----------|
| Body background | `#242b50` |
| Card background | `#0e1746` |
| Secondary bg (sidebar, jumbotron) | `#162050` |
| Borders / separadores | `rgba(255,255,255,0.1)` |

### Texto

| Clase | Color Asta | Uso |
|-------|-----------|-----|
| body (default) | `#bfc8f5` | Texto principal, valor KPI |
| `.text-muted` | `#7c82a2` | Labels, subtítulos, footers de card |
| `.text-dark` | `#3f4256` | **Evitar** en tema oscuro — gris oscuro invisible |
| `.text-primary` | `#3454f5` | Íconos y acentos primarios |
| `.text-success` | `#01cf6b` | Íconos y acentos de éxito |
| `.text-warning` | `#fe7100` | Íconos y acentos de advertencia (naranja) |
| `.text-danger` | `#fa292e` | Íconos y acentos de error |
| `.text-info` | `#01b8ff` | Íconos y acentos de info |
| `.text-cyan` | `#1891f2` | Alternativa azul-cian |
| `.text-pink` | `#e618f2` | Alternativa rosa |
| `.breadcrumb-item.active` | `#8396f5` | Breadcrumb activo |
| links `a` | `#8396f5` | |

### Colores sólidos (`bg-*`)

| Clase | Color Asta |
|-------|-----------|
| `.bg-primary` | `#3454f5` |
| `.bg-success` | `#01cf6b` |
| `.bg-warning` | `#fe7100` |
| `.bg-danger` | `#fa292e` |
| `.bg-info` | `#01b8ff` |

### Font

| Propiedad | Valor Asta |
|-----------|-----------|
| Font family | `'Nunito', sans-serif` |
| Font size body | `14px` |

---

## 1. Paleta de colores en uso

### Clases custom (`custom.css`) — derivadas de Asta

Cada `bg-*-transparent` se construye con el mismo RGB del `bg-*` sólido de Asta al 12% de opacidad.

| Nombre | Base Asta | Custom transparent | `text-*` del ícono |
|--------|-----------|--------------------|--------------------|
| Primary | `#3454f5` | `rgba(52, 84, 245, 0.12)` | `text-primary` |
| Success | `#01cf6b` | `rgba(1, 207, 107, 0.12)` | `text-success` |
| Warning | `#fe7100` | `rgba(254, 113, 0, 0.12)` | `text-warning` |
| Info    | `#01b8ff` | `rgba(1, 184, 255, 0.12)` | `text-info` |
| Danger  | `#fa292e` | `rgba(250, 41, 46, 0.12)` | `text-danger` |

> `danger` se reserva para errores y métricas negativas. No para métricas neutras.

### Colores de gráficas (Chart.js)

Array `COLORES` en `public/js/overview.js`. Construido con los colores base de Asta:

| Índice | Hex (= bg-* de Asta) | Uso |
|--------|----------------------|-----|
| 0 | `#3454f5` | Primera serie / empresa Principal |
| 1 | `#fa292e` | Segunda serie / empresa Ghio |
| 2 | `#01cf6b` | Tercera serie |
| 3 | `#fe7100` | Cuarta serie |
| 4 | `#8B5CF6` | Quinta serie |
| 5 | `#01b8ff` | Sexta serie |

---

## 2. KPI Cards

### Patrón estándar

```
┌────────────────────────────────────┐
│  Etiqueta (13px, text-muted)       │
│  VALOR GRANDE (h3, font-weight-bold)│  [Ícono con fondo tenue]
├────────────────────────────────────┤
│  Descripción corta (12px, text-muted) │
└────────────────────────────────────┘
```

### Asignación de colores por tipo de KPI

| Tipo de métrica | Color | Ejemplo |
|----------------|-------|---------|
| Monetaria (monto, ventas) | `primary` | Total Ventas, Ticket Promedio |
| Conteo positivo completado | `success` | Facturas, Pedidos |
| Promedio o indicador medio | `warning` | Ticket Promedio |
| Métrica de personas/entidades | `info` | Clientes Únicos, Usuarios |
| Indicador de error o pérdida | `danger` | Devoluciones, Errores |

### Íconos recomendados por métrica

| Métrica | Ícono FA |
|---------|----------|
| Ventas / monto | `fa-dollar-sign` |
| Facturas / documentos | `fa-file-invoice` |
| Ticket promedio | `fa-receipt` |
| Clientes | `fa-users` |
| Productos | `fa-boxes` |
| Vendedores | `fa-user-tie` |

---

## 3. Gráficas

### Tipos aprobados (Chart.js)

| Tipo de dato | Gráfica | Configuración clave |
|-------------|---------|---------------------|
| Evolución en el tiempo | `line` | `fill: true`, `borderWidth: 2`, `pointRadius: 2` |
| Distribución / proporción | `doughnut` | `cutoutPercentage: 65`, leyenda en `bottom` |
| Comparativa entre categorías | `bar` | Eje Y con `callback` de formato moneda/número |

### Gráfica de línea — reglas

- **Leyenda:** `position: 'top'`, `fontSize: 12`
- **Eje X:** sin gridlines, `maxTicksLimit: 15`, rotación `maxRotation: 45`
- **Eje Y:** gridlines `#f0f0f0`, callback que abrevia con K/M:
  ```js
  if (v >= 1000000) return 'RD$ ' + (v / 1000000).toFixed(1) + 'M';
  if (v >= 1000)    return 'RD$ ' + (v / 1000).toFixed(0) + 'K';
  ```
- **Tooltip:** `mode: 'index'`, `intersect: false` — muestra todas las series en el mismo punto X
- **Etiquetas de empresa:** Siempre usar `NOMBRE_EMPRESA[clave]`, nunca el nombre de la BD directamente

### Gráfica de donut — reglas

- Segmentos ordenados de **mayor a menor** antes de renderizar
- Tooltip muestra: nombre + monto formateado + porcentaje
- Sin borde exterior visible (`borderColor` no definido → blanco por defecto)

### Estado "sin datos"

Cuando el API devuelve array vacío, llamar `mostrarSinDatos(canvasId)`.
El texto se dibuja centrado en el canvas: `"Sin datos para el período seleccionado"`.

---

## 4. Textos y etiquetas

### Formato de valores

| Tipo | Función | Ejemplo |
|------|---------|---------|
| Moneda | `fmtMoneda(v)` | `RD$ 1,250,000.00` |
| Número entero | `fmtNum(v)` | `1,250` |
| Sin valor | Ambas retornan | `—` |

> Nunca formatear moneda o números directamente en la vista EJS.
> Usar siempre `formatters.js` en servidor y `fmtMoneda` / `fmtNum` en cliente.

### Nombres de empresa

| BD interna | Nombre visible |
|-----------|---------------|
| `tsido_logic` | Principal |
| `tsido_logic_ghio` | Ghio |

Mapeado via `NOMBRE_EMPRESA` en `overview.js`. Aplicar en etiquetas de gráficas, tablas y cualquier texto al usuario.

### Mensajes de error y validación

- **Errores de filtro** (fecha vacía, etc.): span `#filtro-error` — aparece inline junto al botón, desaparece en 4 s. No usar `alert()` nativo.
- **Error en API**: mostrar `text-danger` con ícono `fa-exclamation-circle` en el contenedor del componente.
- **Sin datos**: texto gris sobre el canvas o fila `colspan` con mensaje neutro.

### Abreviaciones en tablas

| Abreviación | Significado | Ícono sugerido |
|-------------|------------|----------------|
| Unid. | Unidades | — |
| Facts. | Facturas | — |
| Ticket Prom. | Ticket Promedio | — |

---

## 5. Tablas de ranking (Top N)

### Columnas estándar por módulo

**Top Productos:**
`# | Producto | Unid. | Total | Participación`

**Top Clientes:**
`# | Cliente | Facts. | Total | Ticket Prom.`

### Reglas visuales

- Columna `#` en `text-muted` — no es dato principal
- Columna de monto: `font-weight-semibold` + `text-right`
- Participación: barra `progress-xs` (`height: 5px`, `bg-primary`) + porcentaje en `small text-muted`
- Nombre largo: truncado con `text-overflow: ellipsis` — atributo `title` con tooltip nativo para ver el texto completo
- `thead` con `thead-light`, tabla con `table-hover table-sm`

---

## 6. Estados de carga

| Estado | Indicador visual |
|--------|-----------------|
| Cargando KPIs | `#kpi-loader` visible + spinner `fa-spin` en cada `h3` |
| Cargando tabla | Fila `colspan` con `fa-spinner fa-spin` + "Cargando..." |
| Error de filtro | `#filtro-error` con mensaje, fade out en 4 s |
| Sin datos (gráfica) | Texto centrado sobre canvas |
| Sin datos (tabla) | Fila `colspan` con mensaje "Sin movimientos en el período" |

---

## 7. Archivos a tocar

| Cambio | Archivo |
|--------|---------|
| Nuevo color semántico | `public/css/custom.css` |
| Nueva gráfica | `public/js/overview.js` (o JS del módulo correspondiente) |
| Nuevo KPI card | `src/views/pages/index.ejs` + seguir el patrón de la sección 2 |
| Nuevo módulo con vista | `src/views/pages/<modulo>.ejs` |

> Nunca modificar `public/assets/` — son los archivos del theme Asta.
