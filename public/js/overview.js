/* overview.js — Dashboard Laura
 * Maneja el filtrado AJAX y los gráficos del Overview.
 * Requiere: jQuery (ya cargado), Chart.js 2.x (ya cargado desde /assets/js/chart.min.js)
 */
(function ($) {
  'use strict';

  var graficoLineal = null;
  var graficoDonut  = null;

  // Colores extraídos directamente de bg-* del theme Asta (style.css)
  var COLORES = ['#3454f5', '#fa292e', '#01cf6b', '#fe7100', '#8B5CF6', '#01b8ff'];

  var NOMBRE_EMPRESA = {
    'tsido_logic':      'Principal',
    'tsido_logic_ghio': 'Ghio'
  };

  // Asta usa fondo oscuro (#0e1746) — el texto de gráficas debe ser claro.
  // tspan en style.css = #7c82a2 (text-muted de Asta); font = 'Nunito' (body de Asta).
  Chart.defaults.global.defaultFontColor  = '#9ba5c5';
  Chart.defaults.global.defaultFontFamily = "'Nunito', sans-serif";

  // ---------------------------------------------------------------------------
  // Helpers de formato (cliente-side, sin depender del servidor)
  // ---------------------------------------------------------------------------
  function fmtMoneda(v) {
    if (v == null || isNaN(v)) return '—';
    return 'RD$ ' + parseFloat(v).toLocaleString('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function fmtNum(v) {
    if (v == null || isNaN(v)) return '—';
    return parseInt(v).toLocaleString('es-DO');
  }

  // ---------------------------------------------------------------------------
  // Leer filtros del formulario
  // ---------------------------------------------------------------------------
  function obtenerFiltros() {
    return {
      desde:   $('#filtro-desde').val(),
      hasta:   $('#filtro-hasta').val(),
      empresa: $('#filtro-empresa').val()
    };
  }

  function qs(f) {
    return '?desde=' + f.desde + '&hasta=' + f.hasta + '&empresa=' + f.empresa;
  }

  // ---------------------------------------------------------------------------
  // KPI Cards
  // ---------------------------------------------------------------------------
  function cargarKpis(f) {
    $('#kpi-loader').show();
    $.get('/api/ventas/kpis' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return mostrarErrorKpis(resp.error);
        var d = resp.data;
        $('#kpi-ventas').text(fmtMoneda(d.total_ventas));
        $('#kpi-facturas').text(fmtNum(d.total_facturas));
        $('#kpi-ticket').text(fmtMoneda(d.ticket_promedio));
        $('#kpi-clientes').text(fmtNum(d.clientes_unicos));
      })
      .fail(function () {
        mostrarErrorKpis('Error de conexión');
      })
      .always(function () {
        $('#kpi-loader').hide();
      });
  }

  function mostrarErrorKpis(msg) {
    var html = '<span class="text-danger" style="font-size:14px;"><i class="fa fa-exclamation-circle mr-1"></i>' + (msg || 'Error') + '</span>';
    $('#kpi-ventas, #kpi-facturas, #kpi-ticket, #kpi-clientes').html(html);
  }

  // ---------------------------------------------------------------------------
  // Gráfico de línea — Ventas por día
  // ---------------------------------------------------------------------------
  function cargarGraficoLineal(f) {
    $.get('/api/ventas/por-dia' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;
        var rows = resp.data;
        if (!rows || rows.length === 0) {
          mostrarSinDatos('chart-ventas-dia');
          return;
        }

        // Obtener lista de empresas y fechas únicas ordenadas
        var empresas = [];
        var fechas   = [];
        rows.forEach(function (r) {
          var emp   = r.empresa;
          var fecha = (r.Fecha || '').slice(0, 10);
          if (empresas.indexOf(emp) === -1) empresas.push(emp);
          if (fechas.indexOf(fecha)   === -1) fechas.push(fecha);
        });
        fechas.sort();

        var datasets = empresas.map(function (emp, i) {
          var datos = fechas.map(function (fecha) {
            var fila = rows.find(function (r) {
              return r.empresa === emp && (r.Fecha || '').slice(0, 10) === fecha;
            });
            return fila ? parseFloat(fila.total || 0) : 0;
          });
          return {
            label:           NOMBRE_EMPRESA[emp] || emp,
            data:            datos,
            borderColor:     COLORES[i] || '#999',
            backgroundColor: (COLORES[i] || '#999') + '22',
            fill:            true,
            borderWidth:     2,
            pointRadius:     2,
            pointHoverRadius: 5
          };
        });

        if (graficoLineal) graficoLineal.destroy();

        var ctx = document.getElementById('chart-ventas-dia').getContext('2d');
        graficoLineal = new Chart(ctx, {
          type: 'line',
          data: { labels: fechas, datasets: datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            legend: { position: 'top', labels: { boxWidth: 12, fontSize: 12, fontColor: '#bfc8f5' } },
            scales: {
              xAxes: [{
                gridLines: { display: false },
                ticks: { fontSize: 11, fontColor: '#9ba5c5', maxRotation: 45, minRotation: 0, maxTicksLimit: 15 }
              }],
              yAxes: [{
                gridLines: { color: 'rgba(255,255,255,0.07)' },
                ticks: {
                  fontSize: 11,
                  fontColor: '#9ba5c5',
                  callback: function (v) {
                    if (v >= 1000000) return 'RD$ ' + (v / 1000000).toFixed(1) + 'M';
                    if (v >= 1000)    return 'RD$ ' + (v / 1000).toFixed(0) + 'K';
                    return 'RD$ ' + v;
                  }
                }
              }]
            },
            tooltips: {
              mode: 'index',
              intersect: false,
              callbacks: {
                label: function (item, data) {
                  var label = data.datasets[item.datasetIndex].label || '';
                  return label + ': ' + fmtMoneda(item.yLabel);
                }
              }
            }
          }
        });
      });
  }

  function mostrarSinDatos(canvasId) {
    var canvas = document.getElementById(canvasId);
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle    = '#aaa';
    ctx.font         = '14px sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin datos para el período seleccionado', canvas.width / 2, canvas.height / 2);
  }

  // ---------------------------------------------------------------------------
  // Gráfico Donut — Formas de Pago
  // ---------------------------------------------------------------------------
  function cargarGraficoDonut(f) {
    $.get('/api/ventas/formas-pago' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;
        var rows = resp.data;
        if (!rows || rows.length === 0) {
          mostrarSinDatos('chart-formas-pago');
          return;
        }

        // Consolidar por forma_pago (pueden venir de 2 empresas)
        var mapa = {};
        rows.forEach(function (r) {
          var k = r.forma_pago || 'Otro';
          mapa[k] = (mapa[k] || 0) + parseFloat(r.total || 0);
        });

        var pares = Object.keys(mapa).map(function (k) {
          return { label: k, valor: mapa[k] };
        });
        pares.sort(function (a, b) { return b.valor - a.valor; });
        var labels = pares.map(function (p) { return p.label; });
        var datos  = pares.map(function (p) { return p.valor; });

        if (graficoDonut) graficoDonut.destroy();

        var ctx = document.getElementById('chart-formas-pago').getContext('2d');
        graficoDonut = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: labels,
            datasets: [{
              data:            datos,
              backgroundColor: COLORES.slice(0, labels.length),
              borderWidth:     2
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            legend: { position: 'bottom', labels: { boxWidth: 12, fontSize: 11, fontColor: '#bfc8f5' } },
            cutoutPercentage: 65,
            tooltips: {
              callbacks: {
                label: function (item, data) {
                  var label = data.labels[item.index] || '';
                  var valor = data.datasets[0].data[item.index];
                  var total = data.datasets[0].data.reduce(function (s, v) { return s + v; }, 0);
                  var pct   = total > 0 ? (valor / total * 100).toFixed(1) : 0;
                  return label + ': ' + fmtMoneda(valor) + ' (' + pct + '%)';
                }
              }
            }
          }
        });
      });
  }

  // ---------------------------------------------------------------------------
  // Tabla Top Productos
  // ---------------------------------------------------------------------------
  function cargarTopProductos(f) {
    $.get('/api/ventas/top-productos' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;

        // Consolidar productos entre empresas (mismo nombre puede aparecer dos veces)
        var mapa = {};
        (resp.data || []).forEach(function (r) {
          var k = String(r.producto_id || r.producto);
          if (!mapa[k]) {
            mapa[k] = {
              producto:     r.producto,
              categoria:    r.categoria || '—',
              total_ventas: 0,
              unidades:     0
            };
          }
          mapa[k].total_ventas += parseFloat(r.total_ventas || 0);
          mapa[k].unidades     += parseFloat(r.unidades     || 0);
        });

        var filas = Object.values(mapa)
          .sort(function (a, b) { return b.total_ventas - a.total_ventas; })
          .slice(0, 10);

        var totalGlobal = filas.reduce(function (s, r) { return s + r.total_ventas; }, 0);

        var html = '';
        filas.forEach(function (r, i) {
          var pct  = totalGlobal > 0 ? (r.total_ventas / totalGlobal * 100).toFixed(1) : 0;
          var barra = Math.max(parseFloat(pct), 1);
          html += '<tr>' +
            '<td class="text-muted">' + (i + 1) + '</td>' +
            '<td><span title="' + r.categoria + '">' + r.producto + '</span></td>' +
            '<td class="text-right">' + fmtNum(r.unidades) + '</td>' +
            '<td class="text-right font-weight-semibold">' + fmtMoneda(r.total_ventas) + '</td>' +
            '<td>' +
              '<div class="progress progress-xs mb-1" style="height:5px;">' +
                '<div class="progress-bar bg-primary" style="width:' + barra + '%;"></div>' +
              '</div>' +
              '<small class="text-muted">' + pct + '%</small>' +
            '</td>' +
          '</tr>';
        });

        $('#tabla-top-productos tbody').html(
          html || '<tr><td colspan="5" class="text-center text-muted py-4">Sin movimientos en el período</td></tr>'
        );
      });
  }

  // ---------------------------------------------------------------------------
  // Tabla Top Clientes
  // ---------------------------------------------------------------------------
  function cargarTopClientes(f) {
    $.get('/api/ventas/top-clientes' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;

        // Consolidar clientes entre empresas
        var mapa = {};
        (resp.data || []).forEach(function (r) {
          var k = String(r.cliente_id);
          if (!mapa[k]) {
            mapa[k] = {
              cliente:  r.cliente,
              total:    0,
              facturas: 0
            };
          }
          mapa[k].total    += parseFloat(r.total     || 0);
          mapa[k].facturas += parseInt(r.facturas || 0);
        });

        var filas = Object.values(mapa)
          .sort(function (a, b) { return b.total - a.total; })
          .slice(0, 10);

        var html = '';
        filas.forEach(function (r, i) {
          var ticket = r.facturas > 0 ? r.total / r.facturas : 0;
          html += '<tr>' +
            '<td class="text-muted">' + (i + 1) + '</td>' +
            '<td>' + r.cliente + '</td>' +
            '<td class="text-center">' + fmtNum(r.facturas) + '</td>' +
            '<td class="text-right font-weight-semibold">' + fmtMoneda(r.total) + '</td>' +
            '<td class="text-right">' + fmtMoneda(ticket) + '</td>' +
          '</tr>';
        });

        $('#tabla-top-clientes tbody').html(
          html || '<tr><td colspan="5" class="text-center text-muted py-4">Sin clientes en el período</td></tr>'
        );
      });
  }

  // ---------------------------------------------------------------------------
  // Cargar todo en paralelo
  // ---------------------------------------------------------------------------
  function mostrarErrorFiltro(msg) {
    $('#filtro-error-msg').text(msg);
    $('#filtro-error').show();
    setTimeout(function () { $('#filtro-error').fadeOut(300); }, 4000);
  }

  function cargarTodo() {
    var f = obtenerFiltros();
    if (!f.desde || !f.hasta) {
      mostrarErrorFiltro('Seleccioná las fechas Desde y Hasta.');
      return;
    }
    $('#filtro-error').hide();
    cargarKpis(f);
    cargarGraficoLineal(f);
    cargarGraficoDonut(f);
    cargarTopProductos(f);
    cargarTopClientes(f);
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  $(document).ready(function () {
    // Carga automática al entrar
    cargarTodo();

    // Botón Buscar
    $('#btn-buscar').on('click', function () {
      cargarTodo();
    });

    // Enter en cualquier input del formulario
    $('#form-filtros').on('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); cargarTodo(); }
    });
  });

}(jQuery));
