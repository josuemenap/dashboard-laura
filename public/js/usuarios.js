/* usuarios.js — Dashboard Laura
 * CRUD de usuarios del sistema (solo admin).
 * Requiere: jQuery, Bootstrap 4 modal
 */
(function ($) {
  'use strict';

  var RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var BADGE_ROL = {
    admin:      'badge-danger',
    gerente:    'badge-purple',
    supervisor: 'badge-warning',
    vendedor:   'badge-primary',
    almacen:    'badge-info'
  };

  function fmtFechaHora(v) {
    if (!v) return '<span class="text-muted">—</span>';
    var d = new Date(v);
    if (isNaN(d)) return '—';
    return d.toLocaleString('es-DO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  // ── Helpers de validación visual ─────────────────────────────────────────
  function marcarError(id, msg) {
    var $input = $('#' + id);
    $input.addClass('is-invalid').removeClass('is-valid');
    $input.siblings('.invalid-feedback').text(msg);
  }
  function marcarOk(id) {
    $('#' + id).removeClass('is-invalid').addClass('is-valid');
  }
  function limpiarValidacion() {
    $('#form-usuario .form-control, #form-usuario select')
      .removeClass('is-invalid is-valid');
    $('#modal-error').addClass('d-none').text('');
  }

  function mostrarErrorModal(msg) {
    $('#modal-error').text(msg).removeClass('d-none');
  }
  function ocultarErrorModal() {
    $('#modal-error').addClass('d-none').text('');
  }

  // ── Validación de campos ──────────────────────────────────────────────────
  // Devuelve true si todo está OK, false si hay errores.
  function validarFormulario(esNuevo) {
    var nombre   = $('#u-nombre').val().trim();
    var email    = $('#u-email').val().trim();
    var password = $('#u-password').val();
    var rol      = $('#u-rol').val();
    var valido   = true;

    ocultarErrorModal();

    if (!nombre) {
      marcarError('u-nombre', 'El nombre es requerido.');
      valido = false;
    } else {
      marcarOk('u-nombre');
    }

    if (!email) {
      marcarError('u-email', 'El correo es requerido.');
      valido = false;
    } else if (!RE_EMAIL.test(email)) {
      marcarError('u-email', 'Ingresa un correo válido (ej: usuario@empresa.com).');
      valido = false;
    } else {
      marcarOk('u-email');
    }

    if (esNuevo && !password) {
      marcarError('u-password', 'La contraseña es requerida para nuevos usuarios.');
      valido = false;
    } else if (password && password.length < 8) {
      marcarError('u-password', 'La contraseña debe tener al menos 8 caracteres.');
      valido = false;
    } else {
      marcarOk('u-password');
    }

    if (!rol) {
      marcarError('u-rol', 'Seleccioná un rol.');
      valido = false;
    } else {
      marcarOk('u-rol');
    }

    return valido;
  }

  // ── Carga y render de la tabla ───────────────────────────────────────────
  function cargarUsuarios() {
    $.get('/usuarios/api')
      .done(function (resp) {
        if (!resp.ok) return console.error('Error al cargar usuarios:', resp.error);
        var html = '';
        (resp.data || []).forEach(function (u) {
          var estadoBadge = u.activo
            ? '<span class="badge badge-success">Activo</span>'
            : '<span class="badge badge-secondary">Inactivo</span>';
          var rolBadge = '<span class="badge ' + (BADGE_ROL[u.rol] || 'badge-secondary') + '">' + u.rol + '</span>';
          var btnDesact = u.activo
            ? '<button class="btn btn-sm btn-outline-danger btn-desactivar ml-1" data-id="' + u.id + '" title="Desactivar"><i class="fa fa-user-slash"></i></button>'
            : '';
          html += '<tr>' +
            '<td class="text-muted">' + u.id + '</td>' +
            '<td class="font-weight-semibold">' + u.nombre + '</td>' +
            '<td>' + u.email + '</td>' +
            '<td>' + rolBadge + '</td>' +
            '<td class="text-center">' + estadoBadge + '</td>' +
            '<td>' + fmtFechaHora(u.last_login) + '</td>' +
            '<td class="text-center">' +
              '<button class="btn btn-sm btn-outline-primary btn-editar"' +
                ' data-id="' + u.id + '"' +
                ' data-nombre="' + $('<div>').text(u.nombre).html() + '"' +
                ' data-email="' + $('<div>').text(u.email).html() + '"' +
                ' data-rol="' + u.rol + '"' +
                ' title="Editar"><i class="fa fa-edit"></i></button>' +
              btnDesact +
            '</td>' +
            '</tr>';
        });
        $('#tabla-usuarios tbody').html(
          html || '<tr><td colspan="7" class="text-center text-muted py-4">Sin usuarios registrados</td></tr>'
        );
      })
      .fail(function () {
        $('#tabla-usuarios tbody').html('<tr><td colspan="7" class="text-center text-danger py-4">Error al cargar</td></tr>');
      });
  }

  // ── Abrir modal modo NUEVO ────────────────────────────────────────────────
  function abrirModalNuevo() {
    $('#modal-usuario-titulo').text('Nuevo Usuario');
    $('#u-id').val('');
    $('#u-nombre').val('');
    $('#u-email').val('');
    $('#u-password').val('');
    $('#u-rol').val('');
    $('#pass-req').show();
    $('#pass-hint').hide();
    limpiarValidacion();
    $('#modal-usuario').modal('show');
  }

  // ── Abrir modal modo EDITAR ───────────────────────────────────────────────
  function abrirModalEditar(btn) {
    var $btn = $(btn);
    $('#modal-usuario-titulo').text('Editar Usuario');
    $('#u-id').val($btn.data('id'));
    $('#u-nombre').val($btn.data('nombre'));
    $('#u-email').val($btn.data('email'));
    $('#u-password').val('');
    $('#u-rol').val($btn.data('rol'));
    $('#pass-req').hide();
    $('#pass-hint').show();
    limpiarValidacion();
    $('#modal-usuario').modal('show');
  }

  // ── Guardar (POST = crear, PUT = actualizar) ──────────────────────────────
  function guardarUsuario() {
    var id    = $('#u-id').val();
    var esNuevo = !id;

    if (!validarFormulario(esNuevo)) return;

    var nombre   = $('#u-nombre').val().trim();
    var email    = $('#u-email').val().trim();
    var password = $('#u-password').val();
    var rol      = $('#u-rol').val();

    $('#btn-guardar-txt').text('Guardando...');
    $('#btn-guardar-spin').show();
    $('#btn-guardar-usuario').prop('disabled', true);

    var payload = { nombre: nombre, email: email, rol: rol };
    if (password) payload.password = password;

    var peticion = id
      ? $.ajax({ url: '/usuarios/api/' + id,  method: 'PUT',  contentType: 'application/json', data: JSON.stringify(payload) })
      : $.ajax({ url: '/usuarios/api',         method: 'POST', contentType: 'application/json', data: JSON.stringify(payload) });

    peticion
      .done(function (resp) {
        if (!resp.ok) return mostrarErrorModal(resp.error || 'Error desconocido.');
        $('#modal-usuario').modal('hide');
        cargarUsuarios();
      })
      .fail(function (xhr) {
        var msg = 'Error de conexión. Intenta de nuevo.';
        try { msg = JSON.parse(xhr.responseText).error || msg; } catch (e) {}
        mostrarErrorModal(msg);
      })
      .always(function () {
        $('#btn-guardar-txt').text('Guardar');
        $('#btn-guardar-spin').hide();
        $('#btn-guardar-usuario').prop('disabled', false);
      });
  }

  // ── Desactivar usuario ────────────────────────────────────────────────────
  function desactivarUsuario(id) {
    if (!confirm('¿Desactivar este usuario? No podrá iniciar sesión.')) return;
    $.ajax({ url: '/usuarios/api/' + id, method: 'DELETE' })
      .done(function (resp) {
        if (!resp.ok) return alert('Error: ' + resp.error);
        cargarUsuarios();
      })
      .fail(function () { alert('Error de conexión al desactivar.'); });
  }

  // ── Init ─────────────────────────────────────────────────────────────────
  $(document).ready(function () {
    cargarUsuarios();

    $('#btn-nuevo-usuario').on('click', abrirModalNuevo);
    $('#btn-guardar-usuario').on('click', guardarUsuario);

    // Limpiar el error de campo en tiempo real al escribir
    $('#form-usuario').on('input change', '.form-control, select', function () {
      $(this).removeClass('is-invalid');
    });

    // Delegados para editar y desactivar (filas se recrean dinámicamente)
    $(document).on('click', '.btn-editar',     function () { abrirModalEditar(this); });
    $(document).on('click', '.btn-desactivar', function () { desactivarUsuario($(this).data('id')); });

    // Limpiar backdrop residual — evita que la página quede bloqueada en gris
    // cuando el modal se cierra programáticamente (ej: tras guardar con éxito).
    $('#modal-usuario').on('hidden.bs.modal', function () {
      $('.modal-backdrop').remove();
      $('body').removeClass('modal-open').css('padding-right', '');
    });
  });

}(jQuery));
