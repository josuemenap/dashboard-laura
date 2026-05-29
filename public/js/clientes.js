/* clientes.js — Dashboard Laura
 * Requiere: jQuery, Chart.js 2.x
 */
(function ($) {
  'use strict';

  var graficoNuevos = null;
  var COLORES = ['#3454f5', '#fa292e', '#01cf6b', '#fe7100', '#8B5CF6', '#01b8ff'];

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
  function fmtFecha(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return String(v).slice(0, 10);
    return d.toLocaleDateString('es-DO', { day: '2-digit', month: '2-digit', year: 'numeric' });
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

  // Consolidar top clientes de 2 empresas
  function consolidarTopClientes(rows) {
    var mapa = {};
    rows.forEach(function (r) {
      var k = String(r.cliente_id);
      if (!mapa[k]) {
        mapa[k] = { cliente: r.cliente || '—', zona: r.zona || '—', facturas: 0, total_compras: 0 };
      }
      mapa[k].facturas      += parseInt(r.facturas      || 0);
      mapa[k].total_compras += parseFloat(r.total_compras || 0);
    });
    return Object.values(mapa).sort(function (a, b) { return b.total_compras - a.total_compras; });
  }

  function cargarTopClientes(f) {
    $('#cli-loader').show();
    $.get('/clientes/api/top-compras' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;
        var filas = consolidarTopClientes(resp.data || []).slice(0, 20);

        // KPIs
        $('#kpi-con-compras').text(fmtNum(filas.length));
        var ticketProm = filas.length > 0
          ? filas.reduce(function (s, r) { return s + (r.facturas > 0 ? r.total_compras / r.facturas : 0); }, 0) / filas.length
          : 0;
        $('#kpi-ticket').text(fmtMoneda(ticketProm));

        var html = '';
        filas.forEach(function (r, i) {
          var ticket = r.facturas > 0 ? r.total_compras / r.facturas : 0;
          html += '<tr>' +
            '<td class="text-muted">' + (i + 1) + '</td>' +
            '<td class="font-weight-semibold">' + r.cliente + '</td>' +
            '<td class="text-muted">' + r.zona + '</td>' +
            '<td class="text-center">' + fmtNum(r.facturas) + '</td>' +
            '<td class="text-right font-weight-semibold">' + fmtMoneda(r.total_compras) + '</td>' +
            '<td class="text-right">' + fmtMoneda(ticket) + '</td>' +
            '</tr>';
        });
        $('#tabla-top-clientes tbody').html(
          html || '<tr><td colspan="6" class="text-center text-muted py-4">Sin compras en el período</td></tr>'
        );
      })
      .always(function () { $('#cli-loader').hide(); });
  }

  function cargarNuevos(f) {
    $.get('/clientes/api/nuevos' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;

        // Consolidar por fecha entre empresas
        var mapa = {};
        (resp.data || []).forEach(function (r) {
          var k = String(r.fecha).slice(0, 10);
          mapa[k] = (mapa[k] || 0) + parseInt(r.cantidad || 0);
        });

        var pares  = Object.keys(mapa).sort();
        var labels = pares;
        var datos  = pares.map(function (k) { return mapa[k]; });
        var total  = datos.reduce(function (s, v) { return s + v; }, 0);
        $('#kpi-nuevos').text(fmtNum(total));

        if (graficoNuevos) graficoNuevos.destroy();
        var ctx = document.getElementById('chart-nuevos').getContext('2d');
        graficoNuevos = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: labels,
            datasets: [{
              label:           'Clientes nuevos',
              data:            datos,
              backgroundColor: COLORES[2] + 'aa',
              borderColor:     COLORES[2],
              borderWidth:     1
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            legend: { display: false },
            scales: {
              xAxes: [{
                gridLines: { display: false },
                ticks: { fontSize: 10, fontColor: '#9ba5c5', maxRotation: 45, maxTicksLimit: 12 }
              }],
              yAxes: [{
                gridLines: { color: 'rgba(255,255,255,0.07)' },
                ticks: { fontSize: 10, fontColor: '#9ba5c5', beginAtZero: true, precision: 0 }
              }]
            },
            tooltips: {
              callbacks: {
                label: function (item) { return ' ' + item.yLabel + ' cliente(s)'; }
              }
            }
          }
        });
      });
  }

  function cargarSinCompras(f) {
    $.get('/clientes/api/sin-compras' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;

        // Deduplicar
        var vistos = {};
        var filas = (resp.data || []).filter(function (r) {
          var k = String(r.Codigo || r.ID);
          if (vistos[k]) return false;
          vistos[k] = true;
          return true;
        });

        $('#kpi-sin-compras').text(fmtNum(filas.length));
        $('#sin-compras-badge').text(filas.length).show();

        var html = '';
        filas.forEach(function (r) {
          html += '<tr>' +
            '<td class="text-muted">' + (r.Codigo || '—') + '</td>' +
            '<td>' + (r.Nombre || '—') + '</td>' +
            '<td class="text-muted">' + (r.zona || '—') + '</td>' +
            '<td>' + (r.Telefono || '—') + '</td>' +
            '<td>' + (r.Celular || '—') + '</td>' +
            '</tr>';
        });
        $('#tabla-sin-compras-data tbody').html(
          html || '<tr><td colspan="5" class="text-center text-muted py-3">Todos los clientes activos compraron ✓</td></tr>'
        );
      });
  }

  function cargarTodo() {
    var f = obtenerFiltros();
    cargarTopClientes(f);
    cargarNuevos(f);
    cargarSinCompras(f);
  }

  $(document).ready(function () {
    cargarTodo();
    $('#btn-buscar').on('click', cargarTodo);
    $('#form-filtros').on('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); cargarTodo(); }
    });
  });

}(jQuery));
