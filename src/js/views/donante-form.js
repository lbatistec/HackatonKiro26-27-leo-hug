/*
 * Vista «Alta y edición de Donantes» (#/donantes/nuevo y #/donantes/:id/editar) — Req 2.1 a 2.17.
 *
 * - Selector accesible «Persona física» / «Persona jurídica»: botones de opción dentro de un
 *   <fieldset> con <legend> (Req 2.1). Al cambiar de tipo se muestran u ocultan (atributo
 *   hidden) los campos propios de cada tipo sin perder lo escrito: los ocultos no se validan,
 *   no se envían y no son enfocables (Req 2.2, 2.3).
 * - Campos comunes: NIF, dirección, código postal, localidad, provincia y email (Req 2.4), con
 *   el patrón accesible de RS.formulario (label for/id, «(obligatorio)», aria-required,
 *   aria-invalid, aria-describedby, resumen de errores y anuncio aria-live) (Req 2.5, 2.8).
 * - Aviso permanente junto al NIF: «Prototipo de demostración: introduce únicamente NIF
 *   ficticios. No uses datos personales reales» (Req 2.6), asociado por aria-describedby.
 * - Validación al enviar: NIF según el tipo de persona con mensaje de formato o de carácter de
 *   control (Req 2.7, 2.8), NIF duplicado comparando el NIF normalizado (Req 2.9), código postal
 *   01–52 (Req 2.10), email (Req 2.12). El NIF se guarda normalizado (Req 2.13).
 * - Un código postal válido propone la provincia, que se puede cambiar (Req 2.11).
 * - Minimización: no se piden teléfono, fecha de nacimiento, datos bancarios ni otros datos
 *   que no exijan el certificado o el Modelo 182 (Req 2.17).
 * - Protección de datos (Req 2.14, 12): en el alta, capa informativa y casilla de Consentimiento
 *   (RS.consentimiento.crea). En la edición se conserva el Consentimiento original y solo se
 *   pide una nueva aceptación si la versión aceptada no es la vigente (Req 2.16).
 * - Alta correcta: el Store asigna id y fecha de alta y guarda el Consentimiento; se anuncia
 *   «Donante dado de alta correctamente» y se navega al perfil (#/donantes/:id) (Req 2.15).
 *
 * Todo el texto se asigna con RS.dom (textContent), nunca con innerHTML (Req 18.5).
 *
 * API: RS.views.donanteForm(contenedor, params)   params.id → edición; sin id → alta.
 *      RS.views.donanteForm.valida(datos) -> [{campo, mensaje}]   (función pura, para pruebas)
 *      RS.views.donanteForm.AVISO_NIF, MENSAJES
 */
(function (RS) {
  'use strict';

  var dom = RS.dom;
  var F = RS.formulario;

  var AVISO_NIF = 'Prototipo de demostración: introduce únicamente NIF ficticios. No uses datos personales reales';
  var MAX_CORTO = 200;
  var RETARDO_ANUNCIO = 500;   // respaldo si el cambio de hash no llega (ms)

  var MENSAJES = {
    nombre: 'Indica el nombre.',
    apellido1: 'Indica el primer apellido.',
    razonSocial: 'Indica la razón social.',
    nif: 'Indica el NIF.',
    duplicado: 'Este NIF ya está registrado en otro donante.',
    direccion: 'Indica la dirección del domicilio fiscal.',
    cp: 'Indica el código postal.',
    localidad: 'Indica la localidad.',
    provincia: 'Selecciona la provincia.',
    email: 'Indica el email.',
    emailFormato: 'Introduce un email válido (por ejemplo, nombre@ejemplo.org).',
    alta: 'Donante dado de alta correctamente',
    edicion: 'Cambios del donante guardados correctamente'
  };

  // Campos que se envían según el tipo de persona, en el orden del formulario.
  var CAMPOS_TIPO = { fisica: ['nombre', 'apellido1', 'apellido2'], juridica: ['razonSocial'] };
  var CAMPOS_COMUNES = ['nif', 'direccion', 'cp', 'localidad', 'provincia', 'email'];

  /* ---------- Lógica pura ---------- */

  function tipoValido(t) {
    return t === 'juridica' ? 'juridica' : 'fisica';
  }

  /** Lista de claves de campo visibles para un tipo de persona, en el orden del formulario. */
  function camposDe(tipo) {
    return CAMPOS_TIPO[tipoValido(tipo)].concat(CAMPOS_COMUNES);
  }

  /**
   * Valida los datos del formulario. Devuelve los errores en el orden del formulario.
   * @param {Object} d {tipoPersona, nombre, apellido1, apellido2, razonSocial, nif, direccion,
   *        cp, localidad, provincia, email}
   * @param {{existeNif?: function(string):boolean}} [op] Detección de duplicados (Req 2.9).
   * @returns {{campo:string, mensaje:string}[]}
   */
  function valida(d, op) {
    op = op || {};
    var errores = [];
    var tipo = tipoValido(d.tipoPersona);
    function v(c) { return String(d[c] === null || d[c] === undefined ? '' : d[c]).trim(); }
    function err(c, m) { errores.push({ campo: c, mensaje: m }); }

    if (tipo === 'fisica') {
      if (!v('nombre')) { err('nombre', MENSAJES.nombre); }
      if (!v('apellido1')) { err('apellido1', MENSAJES.apellido1); }
    } else if (!v('razonSocial')) {
      err('razonSocial', MENSAJES.razonSocial);
    }

    if (!v('nif')) {
      err('nif', MENSAJES.nif);
    } else {
      var r = RS.nif.valida(v('nif'), tipo);   // Req 2.7, 2.8
      if (!r.ok) {
        err('nif', r.motivo);
      } else if (typeof op.existeNif === 'function' && op.existeNif(r.nif)) {
        err('nif', MENSAJES.duplicado);       // Req 2.9
      }
    }

    if (!v('direccion')) { err('direccion', MENSAJES.direccion); }
    if (!v('cp')) {
      err('cp', MENSAJES.cp);
    } else {
      var cp = RS.provincias.porCodigoPostal(v('cp'));   // Req 2.10
      if (!cp.ok) { err('cp', cp.motivo + '.'); }
    }
    if (!v('localidad')) { err('localidad', MENSAJES.localidad); }
    if (!v('provincia')) { err('provincia', MENSAJES.provincia); }
    if (!v('email')) {
      err('email', MENSAJES.email);
    } else if (!F.esEmail(v('email'))) {
      err('email', MENSAJES.emailFormato);    // Req 2.12
    }
    return errores;
  }

  /* ---------- Utilidades de interfaz ---------- */

  function opcionesProvincia(actual) {
    var lista = RS.provincias.lista().map(function (p) { return { valor: p.provincia, texto: p.provincia }; });
    var hay = lista.some(function (o) { return o.valor === actual; });
    if (actual && !hay) {
      lista.unshift({ valor: actual, texto: actual });   // valor guardado fuera de la tabla
    }
    lista.unshift({ valor: '', texto: 'Selecciona una provincia' });
    return lista;
  }

  function nombreVisible(d) {
    if (!d) {
      return '';
    }
    if (d.tipoPersona === 'juridica') {
      return d.razonSocial || '';
    }
    return [d.nombre, d.apellido1, d.apellido2].filter(Boolean).join(' ');
  }

  /**
   * Navega y anuncia el resultado después de que el router haya pintado la nueva vista (el
   * router anuncia «Vista cargada…» y, si no, taparía el mensaje). Si el cambio de hash no
   * llega (p. ej. sin router), se anuncia igualmente tras un breve retardo.
   */
  function navegaYAnuncia(ruta, mensaje) {
    var hecho = false;
    function anuncia() {
      window.removeEventListener('hashchange', anuncia);
      if (!hecho) {
        hecho = true;
        RS.ariaLive.info(mensaje);
      }
    }
    if (!RS.router || typeof RS.router.navega !== 'function') {
      anuncia();
      return;
    }
    window.addEventListener('hashchange', anuncia);
    setTimeout(anuncia, RETARDO_ANUNCIO);
    RS.router.navega(ruta);
  }

  function avisoSimple(main, titulo, texto, enlace) {
    dom.anade(main, [
      dom.el('h1', { texto: titulo }),
      dom.el('div', { class: 'aviso aviso--advertencia' }, [
        dom.el('p', { texto: texto }),
        enlace ? dom.el('p', null, dom.el('a', { href: enlace.href, texto: enlace.texto })) : null
      ])
    ]);
  }

  /* ---------- Formulario ---------- */

  function pintaFormulario(main, actual) {
    var edicion = Boolean(actual);
    var base = actual || {};
    var tipoInicial = tipoValido(base.tipoPersona);

    /* Selector de tipo de persona (Req 2.1) */
    var radios = {};
    function opcionTipo(valor, texto) {
      var id = 'donante-tipo-' + valor;
      radios[valor] = dom.el('input', {
        type: 'radio', id: id, name: 'donante-tipo', value: valor, checked: valor === tipoInicial
      });
      return dom.el('div', { class: 'opcion' }, [radios[valor], dom.el('label', { for: id, texto: texto })]);
    }
    var selectorTipo = dom.el('fieldset', null, [
      dom.el('legend', null, ['Tipo de persona ', dom.el('span', { class: 'obligatorio', texto: '(obligatorio)' })]),
      dom.el('div', { class: 'grupo-opciones grupo-opciones--linea' }, [
        opcionTipo('fisica', 'Persona física'),
        opcionTipo('juridica', 'Persona jurídica')
      ])
    ]);

    /* Campos (Req 2.2 a 2.6). Solo los datos que exigen el certificado y el Modelo 182 (Req 2.17). */
    var c = {
      nombre: F.campo({ id: 'donante-nombre', etiqueta: 'Nombre', valor: base.nombre, obligatorio: true,
        atributos: { autocomplete: 'given-name', maxlength: MAX_CORTO } }),
      apellido1: F.campo({ id: 'donante-apellido1', etiqueta: 'Primer apellido', valor: base.apellido1,
        obligatorio: true, atributos: { autocomplete: 'family-name', maxlength: MAX_CORTO } }),
      apellido2: F.campo({ id: 'donante-apellido2', etiqueta: 'Segundo apellido (opcional)', valor: base.apellido2,
        atributos: { autocomplete: 'off', maxlength: MAX_CORTO } }),
      razonSocial: F.campo({ id: 'donante-razon-social', etiqueta: 'Razón social', valor: base.razonSocial,
        obligatorio: true, completo: true, atributos: { autocomplete: 'organization', maxlength: MAX_CORTO } }),
      nif: F.campo({ id: 'donante-nif', etiqueta: 'NIF', valor: base.nif, obligatorio: true, ayuda: AVISO_NIF,
        atributos: { autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters', maxlength: 20 } }),
      direccion: F.campo({ id: 'donante-direccion', etiqueta: 'Dirección', valor: base.direccion, obligatorio: true,
        completo: true, atributos: { autocomplete: 'street-address', maxlength: MAX_CORTO } }),
      cp: F.campo({ id: 'donante-cp', etiqueta: 'Código postal', valor: base.cp, obligatorio: true,
        ayuda: '5 dígitos. Al escribirlo se propone la provincia.',
        atributos: { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 5 } }),
      localidad: F.campo({ id: 'donante-localidad', etiqueta: 'Localidad', valor: base.localidad, obligatorio: true,
        atributos: { autocomplete: 'address-level2', maxlength: MAX_CORTO } }),
      provincia: F.campo({ id: 'donante-provincia', etiqueta: 'Provincia', tipo: 'select', valor: base.provincia,
        obligatorio: true, opciones: opcionesProvincia(base.provincia), atributos: { autocomplete: 'address-level1' } }),
      email: F.campo({ id: 'donante-email', etiqueta: 'Email', tipo: 'email', valor: base.email, obligatorio: true,
        atributos: { autocomplete: 'email', maxlength: MAX_CORTO } })
    };
    // El aviso de NIF ficticio se destaca visualmente además de asociarse al campo (Req 2.6).
    c.nif.ayuda.className = 'campo__ayuda aviso aviso--advertencia';

    var grupoFisica = dom.el('div', { class: 'formulario__rejilla' }, [c.nombre.nodo, c.apellido1.nodo, c.apellido2.nodo]);
    var grupoJuridica = dom.el('div', { class: 'formulario__rejilla' }, [c.razonSocial.nodo]);

    function tipoActual() {
      return radios.juridica.checked ? 'juridica' : 'fisica';
    }

    function aplicaTipo() {
      var t = tipoActual();
      grupoFisica.hidden = t !== 'fisica';
      grupoJuridica.hidden = t !== 'juridica';
    }
    radios.fisica.addEventListener('change', aplicaTipo);
    radios.juridica.addEventListener('change', aplicaTipo);
    aplicaTipo();

    // Código postal válido → se propone la provincia; la persona gestora puede cambiarla (Req 2.11).
    c.cp.control.addEventListener('input', function () {
      var r = RS.provincias.porCodigoPostal(F.valor(c.cp));
      if (r.ok && c.provincia.control.value !== r.provincia) {
        c.provincia.control.value = r.provincia;
        RS.ariaLive.info('Provincia propuesta: ' + r.provincia + '.');
      }
    });

    /* Protección de datos (Req 2.14, 2.16, 12) */
    var consentimiento = null;
    var bloqueRgpd;
    if (!edicion || !RS.consentimiento.esVigente(base.consentimiento)) {
      consentimiento = RS.consentimiento.crea({ id: 'donante-consentimiento' });
      bloqueRgpd = consentimiento.nodo;
      if (edicion) {
        // La versión aceptada ya no es la vigente: se pide aceptar la nueva (Req 2.16).
        bloqueRgpd.insertBefore(dom.el('p', { class: 'aviso aviso--advertencia',
          texto: 'La Política de privacidad ha cambiado a la versión ' + RS.consentimiento.version() +
            '. Consentimiento registrado: ' + RS.consentimiento.describe(base.consentimiento) +
            '. Para guardar los cambios, el donante debe aceptar la nueva versión.' }),
        bloqueRgpd.querySelector('.rgpd-capa'));
      }
    } else {
      bloqueRgpd = dom.el('fieldset', { class: 'rgpd' }, [
        dom.el('legend', { texto: 'Protección de datos personales' }),
        RS.consentimiento.capaInformativa(),
        dom.el('p', { texto: 'Consentimiento registrado: ' + RS.consentimiento.describe(base.consentimiento) +
          '. Se conserva al guardar los cambios.' })
      ]);
    }

    var resumen = F.resumen();
    var hrefCancelar = edicion ? '#/donantes/' + encodeURIComponent(base.id) : '#/donantes';
    var form = dom.el('form', { class: 'formulario', novalidate: 'novalidate',
      'aria-label': edicion ? 'Editar donante' : 'Alta de donante' }, [
      dom.el('p', { texto: 'Los campos marcados con «(obligatorio)» son obligatorios. Solo se piden los datos necesarios para el certificado fiscal y el Modelo 182.' }),
      resumen,
      selectorTipo,
      dom.el('fieldset', null, [
        dom.el('legend', { texto: 'Identificación' }),
        grupoFisica,
        grupoJuridica,
        dom.el('div', { class: 'formulario__rejilla' }, [c.nif.nodo, c.email.nodo])
      ]),
      dom.el('fieldset', null, [
        dom.el('legend', { texto: 'Domicilio fiscal' }),
        dom.el('div', { class: 'formulario__rejilla' }, [c.direccion.nodo, c.cp.nodo, c.localidad.nodo, c.provincia.nodo])
      ]),
      bloqueRgpd,
      dom.el('div', { class: 'acciones' }, [
        dom.el('button', { type: 'submit', class: 'boton boton--primario',
          texto: edicion ? 'Guardar cambios' : 'Dar de alta' }),
        dom.el('a', { class: 'boton boton--secundario', href: hrefCancelar, texto: 'Cancelar' })
      ])
    ]);

    function todosLosCampos() {
      var lista = Object.keys(c).map(function (k) { return c[k]; });
      return consentimiento ? lista.concat([consentimiento.campo]) : lista;
    }

    function muestra(errores) {
      F.muestraErrores(errores, resumen, {
        prefijo: edicion ? 'No se han podido guardar los cambios' : 'No se ha podido dar de alta al donante'
      });
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var tipo = tipoActual();
      var datos = { tipoPersona: tipo };
      camposDe(tipo).forEach(function (k) { datos[k] = F.valor(c[k]); });

      F.limpiaErrores(todosLosCampos(), resumen);
      var errores = valida(datos, {
        existeNif: function (nif) { return RS.store.donantes.existeNif(nif, edicion ? base.id : undefined); }
      }).map(function (e) { return { campo: c[e.campo], mensaje: e.mensaje }; });
      if (consentimiento) {
        errores = errores.concat(consentimiento.valida());
      }
      if (errores.length) {
        muestra(errores);
        return;
      }

      datos.nif = RS.nif.normaliza(datos.nif);   // Req 2.13
      if (consentimiento) {
        datos.consentimiento = consentimiento.registro();   // marca ISO 8601 + versión (Req 12.5)
      }
      var r = edicion ? RS.store.donantes.actualiza(base.id, datos) : RS.store.donantes.crea(datos);
      if (!r || !r.ok) {
        var codigo = r && r.codigo;
        if (codigo === 'NIF_DUPLICADO') {
          muestra([{ campo: c.nif, mensaje: MENSAJES.duplicado }]);
        } else if (codigo === 'NIF_INVALIDO') {
          muestra([{ campo: c.nif, mensaje: r.motivo }]);
        } else if (codigo === 'CONSENTIMIENTO' && consentimiento) {
          muestra([{ campo: consentimiento.campo, mensaje: RS.consentimiento.MENSAJE_ERROR }]);
        } else {
          RS.ariaLive.alerta('No se ha podido guardar el donante: ' + ((r && r.motivo) || 'error desconocido.'));
        }
        return;
      }
      navegaYAnuncia('#/donantes/' + encodeURIComponent(r.donante.id), edicion ? MENSAJES.edicion : MENSAJES.alta);
    });

    return form;
  }

  /* ---------- Vista ---------- */

  function donanteForm(main, params) {
    var id = params && params.id;
    if (!id) {
      dom.anade(main, [dom.el('h1', { texto: 'Nuevo donante' }), pintaFormulario(main, null)]);
      return null;   // el router enfoca el <h1>
    }

    var actual = RS.store.donantes.porId(id);
    if (!actual) {
      avisoSimple(main, 'Editar donante', 'No existe el donante indicado.',
        { href: '#/donantes', texto: 'Volver al listado de donantes' });
      return null;
    }
    if (actual.anonimizado) {
      avisoSimple(main, 'Editar donante', 'Este donante está anonimizado y sus datos no se pueden editar.',
        { href: '#/donantes', texto: 'Volver al listado de donantes' });
      return null;
    }
    dom.anade(main, [
      dom.el('h1', { texto: 'Editar donante' }),
      dom.el('p', null, [
        dom.el('strong', { texto: nombreVisible(actual) }),
        actual.esDemo ? ' ' : null,
        actual.esDemo ? dom.el('span', { class: 'distintivo-demo', texto: 'Dato de demostración' }) : null
      ]),
      pintaFormulario(main, actual)
    ]);
    return null;
  }

  donanteForm.valida = valida;
  donanteForm.camposDe = camposDe;
  donanteForm.AVISO_NIF = AVISO_NIF;
  donanteForm.MENSAJES = MENSAJES;

  RS.views.donanteForm = donanteForm;
})(window.RS);
