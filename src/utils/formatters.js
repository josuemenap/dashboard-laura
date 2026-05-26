// Por qué: centralizar el formato evita inconsistencias entre vistas y controllers.

const MONEDA = 'RD$';   // Cambiar según la empresa

function moneda(valor, decimales = 2) {
  if (valor == null || isNaN(valor)) return '—';
  return `${MONEDA} ${parseFloat(valor).toLocaleString('es-DO', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales
  })}`;
}

function porcentaje(valor, decimales = 1) {
  if (valor == null || isNaN(valor)) return '—';
  return `${parseFloat(valor).toFixed(decimales)}%`;
}

function numero(valor, decimales = 0) {
  if (valor == null || isNaN(valor)) return '—';
  return parseFloat(valor).toLocaleString('es-DO', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales
  });
}

function fecha(valor, opciones = {}) {
  if (!valor) return '—';
  const d = valor instanceof Date ? valor : new Date(valor);
  if (isNaN(d)) return '—';
  return d.toLocaleDateString('es-DO', {
    day:   '2-digit',
    month: '2-digit',
    year:  'numeric',
    ...opciones
  });
}

function fechaHora(valor) {
  if (!valor) return '—';
  const d = valor instanceof Date ? valor : new Date(valor);
  if (isNaN(d)) return '—';
  return d.toLocaleString('es-DO', {
    day:    '2-digit',
    month:  '2-digit',
    year:   'numeric',
    hour:   '2-digit',
    minute: '2-digit'
  });
}

// Variación con color para usar en vistas
function variacion(valor) {
  if (valor == null || isNaN(valor)) return { texto: '—', clase: 'text-muted' };
  const v = parseFloat(valor);
  if (v > 0)  return { texto: `+${v.toFixed(1)}%`, clase: 'text-success' };
  if (v < 0)  return { texto: `${v.toFixed(1)}%`,  clase: 'text-danger'  };
  return       { texto: '0.0%',                    clase: 'text-muted'   };
}

module.exports = { moneda, porcentaje, numero, fecha, fechaHora, variacion };
