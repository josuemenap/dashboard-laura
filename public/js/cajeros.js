/* cajeros.js — Dashboard Laura
 * Requiere: jQuery, Chart.js 2.x
 */
(function ($) {
  'use strict';

  var graficoRanking = null;
  var COLORES = ['#3454f5', '#fa292e', '#01cf6b', '#fe7100', '#8B5CF6', '#01b8ff', '#f5a623', '#7ed321'];

  Chart.defaults.global.defaultFontColor  = '#9ba5c5';
  Chart.defaults.global.defaultFontFamily = "'Nunito', sans-serif";

  function fmtMoneda(v) {
    if (v == null || isNaN(v)) return '—';
    return 'RD$ ' + parseFloat(v).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtNum(v) {
    if (v == null || isNaN(v)) return '—';
    return parseInt(v).toLocaleString('es-DO');
  }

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

  // ── Consolidar múltiples filas por cajero (puede venir de 2 empresas) ──────
  function consolidarPorCajero(rows) {
    var mapa = {};
    rows.forEach(function (r) {
      var k = r.cajero_codigo || r.cajero || '_sin_clave';
      if (!mapa[k]) {
        mapa[k] = {
          cajero:           r.cajero || r.cajero_codigo || 'Sin nombre',
          total_facturas:   0,
          clientes_atendidos: 0,
          total_procesado:  0,
          total_descuentos: 0
        };
      }
      mapa[k].total_facturas      += parseInt(r.total_facturas   || 0);
      mapa[k].clientes_atendidos  += parseInt(r.clientes_atendidos || 0);
      mapa[k].total_procesado     += parseFloat(r.total_procesado  || 0);
      mapa[k].total_descuentos    += parseFloat(r.total_descuentos || 0);
    });
    return Object.values(mapa).sort(function (a, b) { return b.total_procesado - a.total_procesado; });
  }

  function cargarMetricas(f) {
    $('#caj-loader').show();
    $.get('/cajeros/api/metricas' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;
        var filas = consolidarPorCajero(resp.data || []);

        // KPIs
        var totalProcesado = filas.reduce(function (s, r) { return s + r.total_procesado; }, 0);
        var totalFacturas  = filas.reduce(function (s, r) { return s + r.total_facturas; }, 0);
        var ticketPromedio = totalFacturas > 0 ? totalProcesado / totalFacturas : 0;

        $('#kpi-procesado').text(fmtMoneda(totalProcesado));
        $('#kpi-facturas').text(fmtNum(totalFacturas));
        $('#kpi-ticket').text(fmtMoneda(ticketPromedio));

        // Tabla
        var html = '';
        filas.forEach(function (r, i) {
          var ticket = r.total_facturas > 0 ? r.total_procesado / r.total_facturas : 0;
          html += '<tr>' +
            '<td class="text-muted">' + (i + 1) + '</td>' +
            '<td class="font-weight-semibold">' + r.cajero + '</td>' +
            '<td class="text-right">' + fmtNum(r.total_facturas) + '</td>' +
            '<td class="text-right">' + fmtNum(r.clientes_atendidos) + '</td>' +
            '<td class="text-right font-weight-semibold">' + fmtMoneda(r.total_procesado) + '</td>' +
            '<td class="text-right">' + fmtMoneda(ticket) + '</td>' +
            '<td class="text-right text-warning">' + fmtMoneda(r.total_descuentos) + '</td>' +
            '</tr>';
        });
        $('#tabla-cajeros tbody').html(
          html || '<tr><td colspan="7" class="text-center text-muted py-4">Sin datos para el período</td></tr>'
        );

        // Gráfico ranking
        if (filas.length > 0) {
          var labels  = filas.slice(0, 8).map(function (r) { return r.cajero.split(' ')[0]; });
          var datos   = filas.slice(0, 8).map(function (r) { return r.total_procesado; });
          var colores = labels.map(function (_, i) { return COLORES[i % COLORES.length]; });

          if (graficoRanking) graficoRanking.destroy();
          var ctx = document.getElementById('chart-ranking').getContext('2d');
          graficoRanking = new Chart(ctx, {
            type: 'horizontalBar',
            data: {
              labels: labels,
              datasets: [{ data: datos, backgroundColor: colores, borderWidth: 0 }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              legend: { display: false },
              scales: {
                xAxes: [{
                  gridLines: { color: 'rgba(255,255,255,0.07)' },
                  ticks: {
                    fontSize: 10, fontColor: '#9ba5c5',
                    callback: function (v) {
                      if (v >= 1000000) return 'RD$ ' + (v / 1000000).toFixed(1) + 'M';
                      if (v >= 1000)    return 'RD$ ' + (v / 1000).toFixed(0) + 'K';
                      return 'RD$ ' + v;
                    }
                  }
                }],
                yAxes: [{ gridLines: { display: false }, ticks: { fontSize: 11, fontColor: '#bfc8f5' } }]
              },
              tooltips: {
                callbacks: {
                  label: function (item) { return ' ' + fmtMoneda(item.xLabel); }
                }
              }
            }
          });
        }
      })
      .always(function () { $('#caj-loader').hide(); });
  }

  function cargarAnuladas(f) {
    $.get('/cajeros/api/anuladas' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;

        // Consolidar anuladas
        var mapa = {};
        (resp.data || []).forEach(function (r) {
          var k = r.cajero_codigo || r.cajero || '_sin_clave';
          if (!mapa[k]) mapa[k] = { cajero: r.cajero || k, total_anuladas: 0, monto_anulado: 0 };
          mapa[k].total_anuladas += parseInt(r.total_anuladas || 0);
          mapa[k].monto_anulado  += parseFloat(r.monto_anulado || 0);
        });

        var totalAnuladas = Object.values(mapa).reduce(function (s, r) { return s + r.total_anuladas; }, 0);
        $('#kpi-anuladas').text(fmtNum(totalAnuladas));

        var filas  = Object.values(mapa).sort(function (a, b) { return b.total_anuladas - a.total_anuladas; });
        var html = '';
        filas.forEach(function (r) {
          html += '<tr>' +
            '<td class="font-weight-semibold">' + r.cajero + '</td>' +
            '<td class="text-right text-danger font-weight-semibold">' + fmtNum(r.total_anuladas) + '</td>' +
            '<td class="text-right text-danger">' + fmtMoneda(r.monto_anulado) + '</td>' +
            '</tr>';
        });
        $('#tabla-anuladas tbody').html(
          html || '<tr><td colspan="3" class="text-center text-muted py-3">Sin anuladas en el período</td></tr>'
        );
      });
  }

  function cargarTodo() {
    var f = obtenerFiltros();
    cargarMetricas(f);
    cargarAnuladas(f);
  }

  $(document).ready(function () {
    cargarTodo();
    $('#btn-buscar').on('click', cargarTodo);
    $('#form-filtros').on('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); cargarTodo(); }
    });
  });

}(jQuery));
