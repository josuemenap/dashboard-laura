/* productos.js — Dashboard Laura
 * Requiere: jQuery, Chart.js 2.x
 */
(function ($) {
  'use strict';

  var sinMovimientoCargado = false;

  function fmtMoneda(v) {
    if (v == null || isNaN(v)) return '—';
    return 'RD$ ' + parseFloat(v).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtNum(v) {
    if (v == null || isNaN(v)) return '—';
    return parseFloat(v).toLocaleString('es-DO', { maximumFractionDigits: 0 });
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

  // Consolidar filas del mismo producto que vienen de 2 empresas
  function consolidarProductos(rows) {
    var mapa = {};
    rows.forEach(function (r) {
      // Clave: codigo de mercancía es el más confiable
      var k = String(r.Codigo || r.producto_id || r.producto);
      if (!mapa[k]) {
        mapa[k] = {
          producto:         r.producto || r.Codigo || '—',
          categoria:        r.categoria || '—',
          unidades_vendidas: 0,
          total_ventas:      0
        };
      }
      mapa[k].unidades_vendidas += parseFloat(r.unidades_vendidas || 0);
      mapa[k].total_ventas      += parseFloat(r.total_ventas      || 0);
    });
    return Object.values(mapa).sort(function (a, b) { return b.total_ventas - a.total_ventas; });
  }

  function cargarTopVendidos(f) {
    $('#prod-loader').show();
    $.get('/productos/api/top-vendidos' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;
        var filas = consolidarProductos(resp.data || []).slice(0, 20);

        var totalVentas   = filas.reduce(function (s, r) { return s + r.total_ventas; }, 0);
        var totalUnidades = filas.reduce(function (s, r) { return s + r.unidades_vendidas; }, 0);
        $('#kpi-ventas').text(fmtMoneda(totalVentas));
        $('#kpi-unidades').text(fmtNum(totalUnidades));

        var html = '';
        filas.forEach(function (r, i) {
          var pct  = totalVentas > 0 ? (r.total_ventas / totalVentas * 100).toFixed(1) : 0;
          var barra = Math.max(parseFloat(pct), 1);
          html += '<tr>' +
            '<td class="text-muted">' + (i + 1) + '</td>' +
            '<td><span title="' + r.producto + '">' + r.producto + '</span></td>' +
            '<td class="text-muted">' + r.categoria + '</td>' +
            '<td class="text-right">' + fmtNum(r.unidades_vendidas) + '</td>' +
            '<td class="text-right font-weight-semibold">' + fmtMoneda(r.total_ventas) + '</td>' +
            '<td>' +
              '<div class="progress mb-1" style="height:5px;">' +
                '<div class="progress-bar bg-primary" style="width:' + barra + '%;"></div>' +
              '</div>' +
              '<small class="text-muted">' + pct + '%</small>' +
            '</td>' +
            '</tr>';
        });
        $('#tabla-top-vendidos tbody').html(
          html || '<tr><td colspan="6" class="text-center text-muted py-4">Sin ventas de productos en el período</td></tr>'
        );
      })
      .always(function () { $('#prod-loader').hide(); });
  }

  function cargarSinMovimiento(f) {
    $.get('/productos/api/sin-movimiento' + qs(f))
      .done(function (resp) {
        if (!resp.ok) return;

        // Deduplicar por código (puede venir de ambas empresas)
        var vistos = {};
        var filas = (resp.data || []).filter(function (r) {
          var k = r.Codigo || r.ID;
          if (vistos[k]) return false;
          vistos[k] = true;
          return true;
        });

        $('#kpi-sin-mov').text(fmtNum(filas.length));
        $('#sin-mov-badge').text(filas.length).show();

        var html = '';
        filas.forEach(function (r) {
          html += '<tr>' +
            '<td class="text-muted">' + (r.Codigo || '—') + '</td>' +
            '<td>' + (r.Nombre || r.producto || '—') + '</td>' +
            '<td class="text-muted">' + (r.categoria || '—') + '</td>' +
            '<td class="text-right">' + fmtMoneda(r.precio) + '</td>' +
            '</tr>';
        });
        $('#tabla-sin-mov tbody').html(
          html || '<tr><td colspan="4" class="text-center text-muted py-3">Todos los productos tuvieron movimiento ✓</td></tr>'
        );
      });
  }

  function cargarTodo() {
    sinMovimientoCargado = false;
    var f = obtenerFiltros();
    cargarTopVendidos(f);
    // Sin movimiento: solo carga si el collapse está abierto o al primer expand
    cargarSinMovimiento(f);
  }

  $(document).ready(function () {
    cargarTodo();
    $('#btn-buscar').on('click', function () {
      cargarTodo();
    });
    $('#form-filtros').on('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); cargarTodo(); }
    });
  });

}(jQuery));
