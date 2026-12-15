/*
 * Vista «Ficha de la Entidad» (#/entidad) — Req 1.1 a 1.10.
 *
 * Dos modos dentro de la misma ruta:
 *  - Consulta: datos de la ficha (precargados con los Datos sintéticos), declaración de
 *    acogida a la Ley 49/2002 y botón «Editar ficha».
 *  - Edición: formulario con todos los campos precargados (Req 1.3). Al guardar se validan
 *    los obligatorios y el NIF de persona jurídica (Req 1.5, 1.6), se persiste en el Store
 *    y se anuncia «Ficha de la entidad guardada» (Req 1.4).
 *
 * El NIF admite el Valor reservado de demostración «G00000000 - FICTICIO» (Req 1.9): se
 * valida su parte G00000000 y se guarda y muestra completo, con el Sufijo de demostración.
 * Los certificados leen la ficha del Store al generarse, así que usan siempre los datos
 * vigentes (Req 1.8).
 *
 * Foco: «Editar ficha» → primer campo; «Cancelar» → botón «Editar ficha»; guardado → <h1>.
 *
 * API: RS.views.entidad(contenedor, params)
 *      RS.views.entidad.valida(datos) -> [{campo, mensaje}]   (función pura, para pruebas)
 *      RS.views.entidad.nifParaGuardar(txt) -> string
 *      RS.views.entidad.DECLARACION
 */
(function (RS) {
  'use strict';

  var dom = RS.dom;
  var F = RS.formulario;

  var DECLARACION = 'La entidad está acogida al régimen fiscal especial del Título II de la Ley 49/2002 ' +
    'y se encuentra incluida entre las entidades beneficiarias del mecenazgo reguladas en el ' +
    'artículo 16 de dicha ley';
  var SUFIJO_DEMO = ' - FICTICIO';
  var RE_SUFIJO_DEMO = /\s*-\s*FICTICIO\s*$/i;
  var SIN_INDICAR = 'Sin indicar';
  var MAX_CORTO = 200;
  var MAX_LARGO = 2000;

  var MENSAJES = {
    denominacion: 'Indica la denominación de la entidad.',
    nif: 'Indica el NIF de la entidad.',
    direccion: 'Indica la dirección del domicilio social.',
    cp: 'Indica el código postal.',
    localidad: 'Indica la localidad.',
    provincia: 'Selecciona la provincia.',
    email: 'Introduce un email válido (por ejemplo, contacto@ejemplo.org).'
  };

  /* ---------- Lógica pura ---------- */

  /**
   * NIF tal como se guarda: normalizado (mayúsculas, sin espacios ni guiones) y, si se
   * escribió con el Sufijo de demostración, con « - FICTICIO» al final (Req 1.9).
   */
  function nifParaGuardar(txt) {
    var s = String(txt || '');
    var conSufijo = RE_SUFIJO_DEMO.test(s);
    var n = RS.nif.normaliza(s);
    return conSufijo && n ? n + SUFIJO_DEMO : n;
  }

  /**
   * Valida los datos de la ficha. Devuelve los errores en el orden del formulario.
   * @param {Object} d Valores ya recortados.
   * @returns {{campo:string, mensaje:string}[]}
   */
  function valida(d) {
    var errores = [];
    function vacio(c) { return !String(d[c] || '').trim(); }
    function err(c, m) { errores.push({ campo: c, mensaje: m }); }

    if (vacio('denominacion')) { err('denominacion', MENSAJES.denominacion); }
    if (vacio('nif')) {
      err('nif', MENSAJES.nif);
    } else if (!RS.nif.valida(d.nif, 'juridica').ok) {
      err('nif', RS.nif.MENSAJES.ENTIDAD);   // Req 1.6
    }
    if (!vacio('email') && !F.esEmail(d.email)) { err('email', MENSAJES.email); }
    if (vacio('direccion')) { err('direccion', MENSAJES.direccion); }
    if (vacio('cp')) {
      err('cp', MENSAJES.cp);
    } else {
      var cp = RS.provincias.porCodigoPostal(String(d.cp).trim());
      if (!cp.ok) { err('cp', cp.motivo + '.'); }
    }
    if (vacio('localidad')) { err('localidad', MENSAJES.localidad); }
    if (vacio('provincia')) { err('provincia', MENSAJES.provincia); }
    return errores;
  }

  /* ---------- Modo consulta ---------- */

  function filaDato(termino, valor) {
    var v = String(valor || '').trim();
    return [dom.el('dt', { texto: termino }), dom.el('dd', { texto: v || SIN_INDICAR })];
  }

  function seccion(titulo, hijos) {
    var id = dom.uid('entidad-sec');
    return dom.el('section', { class: 'seccion', 'aria-labelledby': id }, [
      dom.el('h2', { id: id, texto: titulo }),
      hijos
    ]);
  }

  function pintaConsulta(main, ent, op) {
    var botonEditar = dom.el('button', { type: 'button', class: 'boton boton--primario', texto: 'Editar ficha' });

    dom.anade(main, [
      dom.el('h1', { texto: 'Ficha de la Entidad' }),
      ent.esDemo ? dom.el('p', null, dom.el('span', { class: 'distintivo-demo', texto: 'Datos de demostración' })) : null,
      op.guardado ? dom.el('div', { class: 'aviso aviso--exito' }, dom.el('p', { texto: 'Ficha de la entidad guardada.' })) : null,
      dom.el('div', { class: 'aviso aviso--info' }, dom.el('p', { texto: DECLARACION + '.' })),   // Req 1.2
      seccion('Datos identificativos', dom.el('dl', { class: 'datos' }, [
        filaDato('Denominación', ent.denominacion),
        filaDato('NIF', ent.nif),                                   // completo, con sufijo (Req 1.9)
        filaDato('N.º de inscripción en el Registro de Fundaciones', ent.inscripcion),
        filaDato('Régimen fiscal', 'Acogida al régimen fiscal especial del Título II de la Ley 49/2002'),
        filaDato('Email de contacto', ent.email)
      ])),
      seccion('Misión', dom.el('p', { texto: String(ent.mision || '').trim() || SIN_INDICAR })),   // Req 1.10
      seccion('Domicilio social', dom.el('dl', { class: 'datos' }, [
        filaDato('Dirección', ent.direccion),
        filaDato('Código postal', ent.cp),
        filaDato('Localidad', ent.localidad),
        filaDato('Provincia', ent.provincia)
      ])),
      seccion('Persona firmante de los certificados', dom.el('dl', { class: 'datos' }, [   // Req 1.7
        filaDato('Nombre', ent.firmanteNombre),
        filaDato('Cargo', ent.firmanteCargo)
      ])),
      dom.el('div', { class: 'acciones' }, botonEditar)
    ]);

    return { botonEditar: botonEditar };
  }

  /* ---------- Modo edición ---------- */

  function opcionesProvincia(actual) {
    var lista = RS.provincias.lista().map(function (p) { return { valor: p.provincia, texto: p.provincia }; });
    var hay = lista.some(function (o) { return o.valor === actual; });
    if (actual && !hay) {
      lista.unshift({ valor: actual, texto: actual });   // valor guardado fuera de la tabla
    }
    lista.unshift({ valor: '', texto: 'Selecciona una provincia' });
    return lista;
  }

  function pintaEdicion(main, ent, alGuardar, alCancelar) {
    var c = {
      denominacion: F.campo({ id: 'entidad-denominacion', etiqueta: 'Denominación', valor: ent.denominacion,
        obligatorio: true, completo: true, atributos: { autocomplete: 'organization', maxlength: MAX_CORTO } }),
      nif: F.campo({ id: 'entidad-nif', etiqueta: 'NIF', valor: ent.nif, obligatorio: true,
        ayuda: 'NIF de persona jurídica: letra, 7 dígitos y carácter de control. Se admite el valor de demostración «G00000000 - FICTICIO».',
        atributos: { autocomplete: 'off', spellcheck: 'false', maxlength: 40 } }),
      inscripcion: F.campo({ id: 'entidad-inscripcion', etiqueta: 'N.º de inscripción en el Registro de Fundaciones',
        valor: ent.inscripcion, atributos: { autocomplete: 'off', maxlength: MAX_CORTO } }),
      email: F.campo({ id: 'entidad-email', etiqueta: 'Email de contacto', tipo: 'email', valor: ent.email,
        atributos: { autocomplete: 'email', maxlength: MAX_CORTO } }),
      mision: F.campo({ id: 'entidad-mision', etiqueta: 'Misión', tipo: 'textarea', valor: ent.mision, completo: true,
        ayuda: 'Se muestra en la Portada.', atributos: { rows: 4, maxlength: MAX_LARGO } }),
      direccion: F.campo({ id: 'entidad-direccion', etiqueta: 'Dirección', valor: ent.direccion, obligatorio: true,
        completo: true, atributos: { autocomplete: 'street-address', maxlength: MAX_CORTO } }),
      cp: F.campo({ id: 'entidad-cp', etiqueta: 'Código postal', valor: ent.cp, obligatorio: true,
        ayuda: '5 dígitos. Al escribirlo se propone la provincia.',
        atributos: { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 5 } }),
      localidad: F.campo({ id: 'entidad-localidad', etiqueta: 'Localidad', valor: ent.localidad, obligatorio: true,
        atributos: { autocomplete: 'address-level2', maxlength: MAX_CORTO } }),
      provincia: F.campo({ id: 'entidad-provincia', etiqueta: 'Provincia', tipo: 'select', valor: ent.provincia,
        obligatorio: true, opciones: opcionesProvincia(ent.provincia) }),
      firmanteNombre: F.campo({ id: 'entidad-firmante-nombre', etiqueta: 'Nombre de la persona firmante',
        valor: ent.firmanteNombre, atributos: { autocomplete: 'name', maxlength: MAX_CORTO } }),
      firmanteCargo: F.campo({ id: 'entidad-firmante-cargo', etiqueta: 'Cargo de la persona firmante',
        valor: ent.firmanteCargo, ayuda: 'Por ejemplo, «Secretaría del Patronato».',
        atributos: { autocomplete: 'organization-title', maxlength: MAX_CORTO } })
    };
    var orden = Object.keys(c);
    var resumen = F.resumen();

    // Código postal válido → se propone la provincia; la persona gestora puede cambiarla.
    c.cp.control.addEventListener('input', function () {
      var r = RS.provincias.porCodigoPostal(F.valor(c.cp));
      if (r.ok && c.provincia.control.value !== r.provincia) {
        c.provincia.control.value = r.provincia;
        RS.ariaLive.info('Provincia propuesta: ' + r.provincia + '.');
      }
    });

    function grupo(leyenda, claves) {
      return dom.el('fieldset', null, [
        dom.el('legend', { texto: leyenda }),
        dom.el('div', { class: 'formulario__rejilla' }, claves.map(function (k) { return c[k].nodo; }))
      ]);
    }

    var form = dom.el('form', { class: 'formulario', novalidate: 'novalidate', 'aria-label': 'Editar ficha de la Entidad' }, [
      dom.el('p', { texto: 'Edita los datos de la entidad y pulsa «Guardar ficha». Los campos marcados con «(obligatorio)» son obligatorios.' }),
      resumen,
      grupo('Datos identificativos', ['denominacion', 'nif', 'inscripcion', 'email', 'mision']),
      grupo('Domicilio social', ['direccion', 'cp', 'localidad', 'provincia']),
      grupo('Persona firmante de los certificados', ['firmanteNombre', 'firmanteCargo']),
      dom.el('div', { class: 'acciones' }, [
        dom.el('button', { type: 'submit', class: 'boton boton--primario', texto: 'Guardar ficha' }),
        dom.el('button', { type: 'button', class: 'boton boton--secundario', texto: 'Cancelar', on: { click: alCancelar } })
      ])
    ]);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var datos = {};
      orden.forEach(function (k) { datos[k] = F.valor(c[k]); });

      F.limpiaErrores(orden.map(function (k) { return c[k]; }), resumen);
      var errores = valida(datos);
      if (errores.length) {
        F.muestraErrores(errores.map(function (e) { return { campo: c[e.campo], mensaje: e.mensaje }; }), resumen,
          { prefijo: 'No se ha podido guardar la ficha' });
        return;
      }
      datos.nif = nifParaGuardar(datos.nif);
      alGuardar(datos);
    });

    dom.anade(main, [dom.el('h1', { texto: 'Ficha de la Entidad' }), form]);
    return { primero: c.denominacion.control };
  }

  /* ---------- Vista ---------- */

  function entidad(main) {
    function consulta(op) {
      dom.limpia(main);
      var r = pintaConsulta(main, RS.store.entidad.get(), op || {});
      r.botonEditar.addEventListener('click', edicion);
      return r;
    }

    function edicion() {
      dom.limpia(main);
      var r = pintaEdicion(main, RS.store.entidad.get(), guarda, cancela);
      r.primero.focus();
    }

    function cancela() {
      consulta().botonEditar.focus();
    }

    function guarda(datos) {
      var r = RS.store.entidad.guarda(datos);
      if (!r || !r.ok) {
        RS.ariaLive.alerta('No se ha podido guardar la ficha: ' + ((r && r.motivo) || 'error desconocido.'));
        return;
      }
      consulta({ guardado: true });
      var h1 = main.querySelector('h1');
      h1.setAttribute('tabindex', '-1');
      h1.focus();
      RS.ariaLive.info('Ficha de la entidad guardada');   // Req 1.4
    }

    consulta();
    return null;   // el router enfoca el <h1>
  }

  entidad.valida = valida;
  entidad.nifParaGuardar = nifParaGuardar;
  entidad.DECLARACION = DECLARACION;

  RS.views.entidad = entidad;
})(window.RS);
