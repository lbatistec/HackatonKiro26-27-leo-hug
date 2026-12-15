/*
 * Capa informativa básica de protección de datos y casilla de Consentimiento reutilizables
 * (Req 12.1 a 12.7). La usan el alta y edición de Donantes y el registro de Donaciones.
 *
 * - Capa informativa (art. 13 RGPD y art. 11 LOPDGDD, información por capas): responsable,
 *   finalidad, base jurídica, destinatarios, derechos y enlace a la Política de privacidad.
 *   Los datos del responsable se leen de la ficha de la Entidad (RS.store.entidad.get()).
 * - Casilla «He leído y acepto la Política de privacidad (versión X.Y)», siempre desmarcada al
 *   crearse (Req 12.3). La versión sale de un único punto: RS.params.VERSION_POLITICA (Req 12.7).
 * - La casilla tiene la misma forma que un campo de RS.formulario ({id, etiqueta, control,
 *   error, ayuda}), así que su error entra en el resumen de errores con aria-invalid,
 *   aria-describedby y anuncio aria-live (Req 12.4, 15.11).
 * - Marca de tiempo: la genera ESTE componente en el momento del envío (registro()) y el Store la
 *   conserva tal cual (consentimientoDe solo crea otra si la recibida no es ISO 8601). Así hay una
 *   única marca de tiempo por aceptación (Req 12.5).
 *
 * Todo el texto se asigna con RS.dom (textContent), nunca con innerHTML (Req 18.5).
 *
 * API (RS.consentimiento):
 *   version() -> string                  Versión vigente de la Política de privacidad.
 *   textoCasilla(version?) -> string     «He leído y acepto la Política de privacidad (versión 1.0)».
 *   MENSAJE_ERROR                        «Debes aceptar la Política de privacidad para continuar».
 *   RUTA_PRIVACIDAD                      «#/legal/privacidad».
 *   capaInformativa(op?) -> Element      op: {entidad?} (por defecto, la ficha guardada).
 *   crea(op?) -> Consentimiento          op: {id? ('consentimiento'), entidad?, leyenda?}
 *     Consentimiento = {
 *       nodo,                            <fieldset> con la capa informativa y la casilla.
 *       campo,                           Campo compatible con RS.formulario (la casilla).
 *       marcado() -> bool,
 *       valida() -> [{campo, mensaje}],  [] si está marcada; si no, el error para muestraErrores.
 *       registro(ahora?) -> {aceptado:true, fecha:ISO 8601, version} | null,
 *       reinicia()                       Desmarca la casilla y quita el error.
 *     }
 *   registro(marcado, ahora?) -> objeto | null   Construye el registro de Consentimiento.
 *   esVigente(registro) -> bool          true si se aceptó la versión vigente (útil al editar, Req 2.16).
 *   fechaHora(iso) -> 'dd/mm/aaaa hh:mm' Hora local; '' si la marca no es válida.
 *   describe(registro) -> string         Texto para el perfil del Donante (Req 12.6).
 */
(function (RS) {
  'use strict';

  var dom = RS.dom;

  var MENSAJE_ERROR = 'Debes aceptar la Política de privacidad para continuar';
  var RUTA_PRIVACIDAD = '#/legal/privacidad';
  // Delegado de protección de datos ficticio (tabla «Identidad de la ONG ficticia»).
  var DPO_POR_DEFECTO = 'dpo@raicessolidarias.example.org';

  function version() {
    return (RS.params && RS.params.VERSION_POLITICA) || '1.0';
  }

  function textoCasilla(v) {
    return 'He leído y acepto la Política de privacidad (versión ' + (v || version()) + ')';
  }

  function entidadActual(op) {
    if (op && op.entidad) {
      return op.entidad;
    }
    if (RS.store && RS.store.entidad) {
      return RS.store.entidad.get();
    }
    return {};
  }

  function texto(v) {
    return typeof v === 'string' ? v.trim() : '';
  }

  /** Párrafos de la capa informativa básica. Devuelve [[término, contenido]]. */
  function filasCapa(ent) {
    var denominacion = texto(ent.denominacion) || 'La Entidad';
    var nif = texto(ent.nif);
    var email = texto(ent.email);
    var dpo = texto(ent.dpoEmail) || texto(ent.dpo) || DPO_POR_DEFECTO;
    var responsable = denominacion + (nif ? ' (NIF ' + nif + ')' : '') +
      (email ? '. Contacto: ' + email : '') + '. Delegado de protección de datos: ' + dpo + '.';

    return [
      ['Responsable', responsable],
      ['Finalidad', 'Gestionar las donaciones, emitir los certificados fiscales de donativos y cumplir las ' +
        'obligaciones fiscales de la entidad, incluida la declaración informativa Modelo 182.'],
      ['Base jurídica', 'Tu consentimiento (art. 6.1.a RGPD) y el cumplimiento de obligaciones legales ' +
        '(art. 6.1.c RGPD; Ley 49/2002 y normativa tributaria).'],
      ['Destinatarios', 'Agencia Estatal de Administración Tributaria (AEAT), por obligación legal. ' +
        'No se ceden datos a terceros con otros fines ni se hacen transferencias internacionales.'],
      ['Derechos', 'Acceso, rectificación, supresión, limitación, portabilidad y oposición, escribiendo a ' +
        dpo + '. Puedes reclamar ante la Agencia Española de Protección de Datos (AEPD).']
    ];
  }

  function enlacePrivacidad() {
    // Se abre en otra pestaña de la misma aplicación para no perder lo escrito en el formulario.
    return dom.el('a', { href: RUTA_PRIVACIDAD, target: '_blank', rel: 'noopener' }, [
      'Política de privacidad completa',
      dom.el('span', { class: 'visualmente-oculto', texto: ' (se abre en una pestaña nueva)' })
    ]);
  }

  /** Capa informativa básica (Req 12.1). */
  function capaInformativa(op) {
    var ent = entidadActual(op);
    var lista = dom.el('dl', { class: 'rgpd-capa__lista' });
    filasCapa(ent).forEach(function (f) {
      dom.anade(lista, [dom.el('dt', { texto: f[0] }), dom.el('dd', { texto: f[1] })]);
    });
    dom.anade(lista, [
      dom.el('dt', { texto: 'Más información' }),
      dom.el('dd', null, ['Consulta la ', enlacePrivacidad(), '.'])
    ]);
    return dom.el('div', { class: 'rgpd-capa' }, [
      dom.el('p', { class: 'rgpd-capa__titulo', texto: 'Información básica sobre protección de datos' }),
      lista
    ]);
  }

  /** Registro de Consentimiento con marca de tiempo ISO 8601 y versión (Req 12.5). */
  function registro(marcado, ahora) {
    if (marcado !== true) {
      return null;
    }
    var fecha = ahora instanceof Date ? ahora : new Date();
    return { aceptado: true, fecha: fecha.toISOString(), version: version() };
  }

  function esVigente(r) {
    return Boolean(r && r.aceptado === true && r.version === version());
  }

  function dos(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /** Fecha y hora local legibles: «dd/mm/aaaa hh:mm». */
  function fechaHora(iso) {
    if (typeof iso !== 'string' || !iso) {
      return '';
    }
    var d = new Date(iso);
    if (isNaN(d.getTime())) {
      return '';
    }
    return dos(d.getDate()) + '/' + dos(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' +
      dos(d.getHours()) + ':' + dos(d.getMinutes());
  }

  /** Texto del Consentimiento registrado para el perfil del Donante (Req 12.6). */
  function describe(r) {
    if (!r || r.aceptado !== true) {
      return 'No consta consentimiento registrado.';
    }
    var cuando = fechaHora(r.fecha);
    return 'Aceptado' + (cuando ? ' el ' + cuando : '') +
      ' · Política de privacidad, versión ' + (texto(r.version) || 'desconocida');
  }

  /** Bloque completo: capa informativa + casilla (Req 12.1 a 12.4). */
  function crea(op) {
    op = op || {};
    var id = op.id || 'consentimiento';
    var v = version();

    // autocomplete="off" evita que el navegador restaure la casilla marcada al volver atrás.
    var control = dom.el('input', {
      type: 'checkbox', id: id, name: id, value: 'acepto', autocomplete: 'off',
      'aria-required': 'true', checked: false
    });
    var etiqueta = dom.el('label', { for: id }, [
      textoCasilla(v), ' ',
      dom.el('span', { class: 'obligatorio', texto: '(obligatorio)' })
    ]);
    var error = dom.el('p', { id: id + '-error', class: 'campo__error' });
    var nodoCampo = dom.el('div', { class: 'campo campo--completo' }, [
      dom.el('div', { class: 'opcion' }, [control, etiqueta]),
      error
    ]);

    var campo = {
      id: id,
      etiqueta: 'Política de privacidad',
      nodo: nodoCampo,
      control: control,
      error: error,
      ayuda: null
    };

    // Al marcarla tras un error, se retira el mensaje.
    control.addEventListener('change', function () {
      if (control.checked && control.hasAttribute('aria-invalid') && RS.formulario) {
        RS.formulario.quitaError(campo);
      }
    });

    var nodo = dom.el('fieldset', { class: 'rgpd' }, [
      dom.el('legend', { texto: op.leyenda || 'Protección de datos personales' }),
      capaInformativa(op),
      nodoCampo
    ]);

    return {
      nodo: nodo,
      campo: campo,
      marcado: function () { return control.checked === true; },
      valida: function () {
        return control.checked ? [] : [{ campo: campo, mensaje: MENSAJE_ERROR }];
      },
      registro: function (ahora) { return registro(control.checked === true, ahora); },
      reinicia: function () {
        control.checked = false;
        if (RS.formulario) {
          RS.formulario.quitaError(campo);
        }
      }
    };
  }

  RS.consentimiento = {
    MENSAJE_ERROR: MENSAJE_ERROR,
    RUTA_PRIVACIDAD: RUTA_PRIVACIDAD,
    version: version,
    textoCasilla: textoCasilla,
    capaInformativa: capaInformativa,
    crea: crea,
    registro: registro,
    esVigente: esVigente,
    fechaHora: fechaHora,
    describe: describe
  };
})(window.RS);
