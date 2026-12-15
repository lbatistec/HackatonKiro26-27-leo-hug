/*
 * Patrón de formulario accesible reutilizable (Req 1.5, 2.5, 2.8, 15.11).
 *
 * Lo usan todas las vistas con formulario (ficha de la Entidad, alta y edición de Donantes,
 * registro de Donaciones…) para que el comportamiento sea idéntico en toda la aplicación:
 *  - cada control tiene un <label for> explícito; los obligatorios llevan el texto visible
 *    «(obligatorio)» (no solo color ni un asterisco) y aria-required="true";
 *  - el formulario se crea con novalidate: los mensajes los controla la aplicación, no el
 *    navegador;
 *  - al enviar con errores: aria-invalid="true" en cada campo erróneo, mensaje de texto
 *    asociado con aria-describedby, resumen de errores visible con enlaces a cada campo,
 *    anuncio por la región aria-live «assertive» y foco al primer campo erróneo.
 *
 * Todo el texto se asigna con RS.dom (textContent), nunca con innerHTML (Req 18.5).
 *
 * API (RS.formulario):
 *   campo(op) -> Campo            Crea un campo. op: {id, nombre?, etiqueta, tipo?
 *                                  ('text'|'email'|'textarea'|'select'|…), valor?, obligatorio?,
 *                                  ayuda?, opciones? ([{valor, texto}] para select),
 *                                  atributos? (autocomplete, inputmode, maxlength, rows…),
 *                                  completo? (ocupa toda la fila de la rejilla)}
 *                                  Campo = {id, etiqueta, nodo, control, error, ayuda}
 *   valor(campo) -> string         Valor del control sin espacios sobrantes.
 *   resumen() -> Element           Contenedor .resumen-errores (oculto hasta que haya errores).
 *   muestraErrores(errores, resumen, op?) Marca los campos, rellena el resumen, lo anuncia y
 *                                  mueve el foco al primer campo erróneo.
 *                                  errores: [{campo: Campo, mensaje}] en el orden del formulario.
 *                                  op.prefijo: inicio del anuncio (por defecto «No se ha podido guardar»).
 *   limpiaErrores(campos, resumen) Quita marcas y mensajes de error.
 *   marcaError(campo, mensaje) / quitaError(campo)
 *   esEmail(txt) -> bool           Formato básico usuario@dominio.tld, sin espacios.
 */
(function (RS) {
  'use strict';

  var dom = RS.dom;

  // usuario@dominio.tld: sin espacios ni «@» adicionales y con al menos un punto en el dominio.
  var RE_EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

  function esEmail(txt) {
    return typeof txt === 'string' && RE_EMAIL.test(txt.trim());
  }

  /** Recalcula aria-describedby: ayuda (si existe) + mensaje de error (si lo hay). */
  function actualizaDescripcion(campo) {
    var ids = [];
    if (campo.ayuda) {
      ids.push(campo.ayuda.id);
    }
    if (campo.error.textContent) {
      ids.push(campo.error.id);
    }
    if (ids.length) {
      campo.control.setAttribute('aria-describedby', ids.join(' '));
    } else {
      campo.control.removeAttribute('aria-describedby');
    }
  }

  function creaControl(op, id) {
    var tipo = op.tipo || 'text';
    var props = { id: id, name: op.nombre || id, class: 'campo__control' };
    var extra = op.atributos || {};
    Object.keys(extra).forEach(function (k) { props[k] = extra[k]; });
    if (op.obligatorio) {
      props['aria-required'] = 'true';
    }

    if (tipo === 'textarea') {
      var area = dom.el('textarea', props);
      area.value = op.valor === null || op.valor === undefined ? '' : String(op.valor);
      return area;
    }
    if (tipo === 'select') {
      var opciones = (op.opciones || []).map(function (o) {
        return dom.el('option', { value: o.valor, texto: o.texto });
      });
      var sel = dom.el('select', props, opciones);
      sel.value = op.valor === null || op.valor === undefined ? '' : String(op.valor);
      return sel;
    }
    props.type = tipo;
    props.value = op.valor;
    return dom.el('input', props);
  }

  function campo(op) {
    if (!op || !op.id || !op.etiqueta) {
      throw new TypeError('RS.formulario.campo: faltan «id» o «etiqueta»');
    }
    var id = op.id;
    var etiqueta = dom.el('label', { for: id, class: 'campo__etiqueta' }, [
      op.etiqueta,
      op.obligatorio ? dom.el('span', { class: 'obligatorio', texto: '(obligatorio)' }) : null
    ]);
    var control = creaControl(op, id);
    var ayuda = op.ayuda ? dom.el('p', { id: id + '-ayuda', class: 'campo__ayuda', texto: op.ayuda }) : null;
    var error = dom.el('p', { id: id + '-error', class: 'campo__error' });
    var nodo = dom.el('div', { class: op.completo ? 'campo campo--completo' : 'campo' },
      [etiqueta, control, ayuda, error]);

    var c = { id: id, etiqueta: op.etiqueta, nodo: nodo, control: control, error: error, ayuda: ayuda };
    actualizaDescripcion(c);
    return c;
  }

  function valor(c) {
    return String(c.control.value || '').trim();
  }

  function marcaError(c, mensaje) {
    dom.setText(c.error, mensaje);
    c.control.setAttribute('aria-invalid', 'true');
    actualizaDescripcion(c);
  }

  function quitaError(c) {
    dom.setText(c.error, '');
    c.control.removeAttribute('aria-invalid');
    actualizaDescripcion(c);
  }

  function resumen() {
    return dom.el('div', { class: 'resumen-errores', hidden: true });
  }

  function limpiaErrores(campos, nodoResumen) {
    (campos || []).forEach(quitaError);
    if (nodoResumen) {
      dom.limpia(nodoResumen);
      nodoResumen.hidden = true;
    }
  }

  function textoErrores(n) {
    return n === 1 ? 'El formulario tiene 1 error' : 'El formulario tiene ' + n + ' errores';
  }

  function muestraErrores(errores, nodoResumen, op) {
    op = op || {};
    if (!errores || !errores.length) {
      return;
    }
    errores.forEach(function (e) { marcaError(e.campo, e.mensaje); });

    if (nodoResumen) {
      dom.limpia(nodoResumen);
      var lista = dom.el('ul', null, errores.map(function (e) {
        return dom.el('li', null, dom.el('a', {
          href: '#' + e.campo.id,
          texto: e.campo.etiqueta + ': ' + e.mensaje,
          on: {
            // Se enfoca el campo sin cambiar el hash (el router usa «#/…» para las vistas).
            click: function (ev) {
              ev.preventDefault();
              e.campo.control.focus();
            }
          }
        }));
      }));
      dom.anade(nodoResumen, [dom.el('h2', { texto: textoErrores(errores.length) }), lista]);
      nodoResumen.hidden = false;
    }

    if (RS.ariaLive) {
      RS.ariaLive.alerta((op.prefijo || 'No se ha podido guardar') + '. ' + textoErrores(errores.length) + ': ' +
        errores.map(function (e) { return e.campo.etiqueta + ': ' + e.mensaje; }).join(' '));
    }
    errores[0].campo.control.focus();
  }

  RS.formulario = {
    campo: campo,
    valor: valor,
    resumen: resumen,
    muestraErrores: muestraErrores,
    limpiaErrores: limpiaErrores,
    marcaError: marcaError,
    quitaError: quitaError,
    esEmail: esEmail
  };
})(window.RS);
