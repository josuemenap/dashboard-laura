/* auditoria.js — Dashboard Laura
 * Consulta y visualización de la tabla auditoria_cambios.
 * Acceso: admin, auditor.
 */
(function ($) {
  'use strict';

  var BADGE_ACCION = {
    INSERT: '<span class="badge badge-success">INSERT</span>',
    UPDATE: '<span class="badge badge-warning text-white">UPDATE</span>',
    DELETE: '<span class="badge badge-danger">DELETE</span>'
  };

  // Estado global: hash visible por defecto para admin
  var mostrarHash = true;
  var rawData     = [];

  // Enmascara el valor de contraseña en un string de registro.
  // "contraseña=$2b$10$abc..." → "contraseña=••••••"
  function aplicarMascara(texto) {
    if (!texto) return texto;
    return texto.replace(/(contraseña=)(\S+)/g, function (_, prefijo, valor) {
      return mostrarHash ? prefijo + valor : prefijo + '••••••';
    });
  }

  // ── Fecha de hoy en formato YYYY-MM-DD ────────────────────────────────────
  function hoy() {
    var d = new Date();
    return d.toISOString().slice(0, 10);
  }

  // ── Formato fecha/hora legible ────────────────────────────────────────────
  function fmtDatetime(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return v;
    return d.toLocaleString('es-DO', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false
    });
  }

  // ── Truncar texto largo ───────────────────────────────────────────────────
  function truncar(texto, max) {
    if (!texto) return '<span class="text-muted">—</span>';
    if (texto.length <= max) return $('<span>').text(texto).html();
    return $('<span>').text(texto.substring(0, max)).html() + '…';
  }

  // ── Cargar tablas disponibles en el select ────────────────────────────────
  function cargarTablas() {
    $.get('/auditoria/api/tablas')
      .done(function (resp) {
        if (!resp.ok) return;
        var $sel = $('#filtro-tabla');
        (resp.data || []).forEach(function (t) {
          $sel.append('<option value="' + t + '">' + t + '</option>');
        });
      });
  }

  // ── Construir params de la query ──────────────────────────────────────────
  function obtenerFiltros() {
    return {
      fechaDesde: $('#filtro-fecha-desde').val(),
      fechaHasta: $('#filtro-fecha-hasta').val(),
      horaDesde:  $('#filtro-hora-desde').val()  || '00:00',
      horaHasta:  $('#filtro-hora-hasta').val()  || '23:59',
      usuario:    $('#filtro-usuario').val().trim(),
      tabla:      $('#filtro-tabla').val()
    };
  }

  // ── Renderizar filas con los datos en memoria ─────────────────────────────
  function renderTabla(data) {
    if (!data.length) {
      $('#tbody-auditoria').html(
        '<tr><td colspan="7" class="text-center text-muted py-4">Sin resultados para los filtros aplicados</td></tr>'
      );
      return;
    }

    var html = '';
    data.forEach(function (r) {
      var anterior = aplicarMascara(r.registro_anterior || '');
      var nuevo    = aplicarMascara(r.registro_nuevo    || '');

      html += '<tr>' +
        '<td class="text-muted">' + r.id + '</td>' +
        '<td><span class="badge badge-light border">' + r.tabla_modificada + '</span></td>' +
        '<td class="text-center">' + (BADGE_ACCION[r.accion] || r.accion) + '</td>' +
        '<td style="font-size:12px;">' + $('<span>').text(r.usuario || '—').html() + '</td>' +
        '<td style="font-size:12px;white-space:nowrap;">' + fmtDatetime(r.fecha_hora) + '</td>' +
        '<td style="font-size:11px;font-family:monospace;">' +
          truncar(anterior, 80) +
          (anterior.length > 80
            ? ' <a href="#" class="btn-ver-detalle text-primary" style="font-size:11px;"' +
              ' data-id="' + r.id + '">ver</a>'
            : '') +
        '</td>' +
        '<td style="font-size:11px;font-family:monospace;">' +
          truncar(nuevo, 80) +
          (nuevo.length > 80
            ? ' <a href="#" class="btn-ver-detalle text-primary" style="font-size:11px;"' +
              ' data-id="' + r.id + '">ver</a>'
            : '') +
        '</td>' +
        '</tr>';
    });

    $('#tbody-auditoria').html(html);
  }

  // ── Consultar API y renderizar tabla ─────────────────────────────────────
  function buscar() {
    var filtros = obtenerFiltros();

    $('#tbody-auditoria').html(
      '<tr><td colspan="7" class="text-center text-muted py-4">' +
      '<i class="fa fa-spinner fa-spin mr-1"></i> Consultando...</td></tr>'
    );
    $('#badge-total').hide();

    $.get('/auditoria/api', filtros)
      .done(function (resp) {
        if (!resp.ok) {
          $('#tbody-auditoria').html(
            '<tr><td colspan="7" class="text-center text-danger py-3">' +
            '<i class="fa fa-exclamation-circle mr-1"></i>' + (resp.error || 'Error al consultar') + '</td></tr>'
          );
          return;
        }

        rawData = resp.data || [];
        $('#badge-total').text(rawData.length + (rawData.length === 500 ? ' (límite)' : '') + ' registros').show();
        renderTabla(rawData);
      })
      .fail(function () {
        $('#tbody-auditoria').html(
          '<tr><td colspan="7" class="text-center text-danger py-3">Error de conexión al consultar</td></tr>'
        );
      });
  }

  // ── Abrir modal con detalle completo ──────────────────────────────────────
  function abrirDetalle(id) {
    var r = rawData.find(function (x) { return x.id === id; });
    if (!r) return;
    $('#modal-detalle-titulo').text('Detalle — registro #' + id);
    $('#detalle-anterior').text(aplicarMascara(r.registro_anterior || '') || '(vacío)');
    $('#detalle-nuevo').text(aplicarMascara(r.registro_nuevo    || '') || '(vacío)');
    $('#modal-detalle').modal('show');
  }

  // ── Limpiar backdrop residual ─────────────────────────────────────────────
  $('#modal-detalle').on('hidden.bs.modal', function () {
    $('.modal-backdrop').remove();
    $('body').removeClass('modal-open').css('padding-right', '');
  });

  // ── Init ──────────────────────────────────────────────────────────────────
  $(document).ready(function () {
    // Defaults: hoy, hora completa
    var fechaHoy = hoy();
    $('#filtro-fecha-desde').val(fechaHoy);
    $('#filtro-fecha-hasta').val(fechaHoy);

    cargarTablas();

    $('#btn-buscar').on('click', buscar);

    // Enter en cualquier filtro dispara búsqueda
    $('#filtro-usuario, #filtro-fecha-desde, #filtro-fecha-hasta,#filtro-hora-desde, #filtro-hora-hasta')
      .on('keydown', function (e) { if (e.key === 'Enter') buscar(); });

    // Toggle mostrar/ocultar hash (solo admin ve el botón)
    $(document).on('click', '#btn-toggle-hash', function () {
      mostrarHash = !mostrarHash;
      $(this)
        .toggleClass('btn-outline-warning', mostrarHash)
        .toggleClass('btn-outline-secondary', !mostrarHash)
        .html(mostrarHash
          ? '<i class="fa fa-eye-slash mr-1"></i>Ocultar hash'
          : '<i class="fa fa-eye mr-1"></i>Mostrar hash');
      renderTabla(rawData);
      // Si el modal estaba abierto, actualizarlo también
      if ($('#modal-detalle').hasClass('show')) {
        var id = parseInt($('#modal-detalle-titulo').text().replace(/\D/g, ''), 10);
        if (id) abrirDetalle(id);
      }
    });

    // Delegar click en "ver" para abrir modal
    $(document).on('click', '.btn-ver-detalle', function (e) {
      e.preventDefault();
      abrirDetalle(parseInt($(this).data('id'), 10));
    });

    // Buscar automáticamente al cargar con los filtros por defecto
    buscar();
  });

}(jQuery));
