/*
 * Pruebas de ejemplo de la capa informativa de protección de datos y de la casilla de
 * Consentimiento reutilizables (tarea 7.1, Req 12.1 a 12.7).
 *
 * Usan el localStorage real; el Runner respalda las claves «rs.» y las restaura al terminar.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var C = RS.consentimiento;
  var F = RS.formulario;
  var CLAVE = RS.schema.CLAVES.estado;

  function storeLimpio() {
    localStorage.removeItem(CLAVE);
    RS.store.init();
    return RS.store;
  }

  function espera(ms) {
    return new Promise(function (resolver) { setTimeout(resolver, ms); });
  }

  /** Formulario mínimo con un campo de texto y el bloque de Consentimiento, como en las vistas. */
  function formularioDePrueba(banco) {
    var nombre = F.campo({ id: 'prueba-rgpd-nombre', etiqueta: 'Nombre', obligatorio: true });
    var consentimiento = C.crea({ id: 'prueba-rgpd-consentimiento' });
    var resumen = F.resumen();
    var enviado = null;
    var form = RS.dom.el('form', { novalidate: 'novalidate', 'aria-label': 'Formulario de prueba' }, [
      resumen, nombre.nodo, consentimiento.nodo,
      RS.dom.el('button', { type: 'submit', class: 'boton boton--primario', texto: 'Guardar' })
    ]);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      F.limpiaErrores([nombre, consentimiento.campo], resumen);
      var errores = [];
      if (!F.valor(nombre)) {
        errores.push({ campo: nombre, mensaje: 'Indica el nombre.' });
      }
      errores = errores.concat(consentimiento.valida());
      if (errores.length) {
        F.muestraErrores(errores, resumen);
        return;
      }
      enviado = { nombre: F.valor(nombre), consentimiento: consentimiento.registro() };
    });
    RS.dom.anade(banco, [RS.dom.el('h1', { texto: 'Prueba de consentimiento' }), form]);
    return {
      form: form, nombre: nombre, consentimiento: consentimiento, resumen: resumen,
      envia: function () { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); },
      enviado: function () { return enviado; }
    };
  }

  T.suite('Consentimiento RGPD (RS.consentimiento)', function () {
    T.it('la versión sale de RS.params.VERSION_POLITICA y aparece en el texto de la casilla (Req 12.2, 12.7)', function () {
      T.eq(C.version(), RS.params.VERSION_POLITICA);
      T.eq(C.textoCasilla(), 'He leído y acepto la Política de privacidad (versión ' + RS.params.VERSION_POLITICA + ')');
      T.eq(C.textoCasilla('2.3'), 'He leído y acepto la Política de privacidad (versión 2.3)');
    });

    T.it('capa informativa: responsable de la ficha, finalidad, base jurídica, destinatarios, derechos y enlace (Req 12.1)', function () {
      storeLimpio();
      var capa = C.capaInformativa();
      var terminos = Array.prototype.map.call(capa.querySelectorAll('dt'), function (dt) { return dt.textContent; });
      T.eq(terminos, ['Responsable', 'Finalidad', 'Base jurídica', 'Destinatarios', 'Derechos', 'Más información']);
      var texto = capa.textContent;
      var ent = RS.store.entidad.get();
      T.ok(texto.indexOf(ent.denominacion) !== -1, 'denominación');
      T.ok(texto.indexOf(ent.nif) !== -1, 'NIF');
      T.ok(texto.indexOf(ent.email) !== -1, 'email');
      T.ok(texto.indexOf('dpo@raicessolidarias.example.org') !== -1, 'DPO');
      T.ok(/6\.1\.a/.test(texto) && /6\.1\.c/.test(texto), 'bases jurídicas');
      T.ok(texto.indexOf('AEAT') !== -1, 'destinatarios');
      T.ok(texto.indexOf('AEPD') !== -1, 'reclamación');
      var enlace = capa.querySelector('a');
      T.eq(enlace.getAttribute('href'), '#/legal/privacidad');
      T.ok(/Política de privacidad completa/.test(enlace.textContent));
    });

    T.it('capa informativa: usa la ficha recibida y no interpreta HTML (Req 18.5)', function () {
      var capa = C.capaInformativa({ entidad: { denominacion: '<b>Entidad</b>', nif: 'B99000010', email: 'a@example.org' } });
      T.eq(capa.querySelectorAll('b').length, 0);
      T.ok(capa.textContent.indexOf('<b>Entidad</b> (NIF B99000010)') !== -1);
    });

    T.it('la casilla está siempre desmarcada al crearse, con <label for> y aria-required (Req 12.2, 12.3)', function () {
      var a = C.crea({ id: 'prueba-c1' });
      T.eq(a.campo.control.type, 'checkbox');
      T.eq(a.marcado(), false);
      a.campo.control.checked = true;
      T.eq(a.marcado(), true);
      var b = C.crea({ id: 'prueba-c1' });
      T.eq(b.marcado(), false, 'un formulario nuevo vuelve a mostrarla desmarcada');
      var label = b.nodo.querySelector('label[for="prueba-c1"]');
      T.ok(label, 'label asociado');
      T.eq(label.textContent.indexOf(C.textoCasilla()), 0);
      T.eq(b.campo.control.getAttribute('aria-required'), 'true');
      T.eq(b.nodo.tagName, 'FIELDSET');
      T.ok(b.nodo.querySelector('legend'), 'legend');
      a.reinicia();
      T.eq(a.marcado(), false, 'reinicia la desmarca');
    });

    T.it('sin marcar: el envío se impide y el error va al resumen, con aria-invalid, aria-describedby, foco y aria-live (Req 12.4)', async function () {
      storeLimpio();
      var banco = T.banco();
      var f = formularioDePrueba(banco);
      f.nombre.control.value = 'Lucía';
      f.envia();
      T.eq(f.enviado(), null, 'no se envía');
      var casilla = f.consentimiento.campo.control;
      T.eq(casilla.getAttribute('aria-invalid'), 'true');
      T.eq(casilla.getAttribute('aria-describedby'), 'prueba-rgpd-consentimiento-error');
      T.eq(banco.querySelector('#prueba-rgpd-consentimiento-error').textContent, C.MENSAJE_ERROR);
      T.eq(C.MENSAJE_ERROR, 'Debes aceptar la Política de privacidad para continuar');
      T.eq(f.resumen.hidden, false);
      T.ok(f.resumen.textContent.indexOf(C.MENSAJE_ERROR) !== -1, 'en el resumen de errores');
      T.ok(document.activeElement === casilla, 'foco en la casilla');
      await espera(120);
      T.ok(document.getElementById('aviso-assertive').textContent.indexOf(C.MENSAJE_ERROR) !== -1, 'anuncio aria-live');

      // Al marcarla se retira el error.
      casilla.checked = true;
      casilla.dispatchEvent(new Event('change', { bubbles: true }));
      T.eq(casilla.hasAttribute('aria-invalid'), false);
      T.eq(banco.querySelector('#prueba-rgpd-consentimiento-error').textContent, '');
    });

    T.it('el error de la casilla se suma a los demás en el orden del formulario', function () {
      storeLimpio();
      var f = formularioDePrueba(T.banco());
      f.envia();
      T.eq(f.resumen.querySelectorAll('li').length, 2);
      T.ok(document.activeElement === f.nombre.control, 'foco al primer campo erróneo');
    });

    T.it('marcada: registro con marca de tiempo ISO 8601 y versión vigente (Req 12.5)', function () {
      storeLimpio();
      var f = formularioDePrueba(T.banco());
      f.nombre.control.value = 'Lucía';
      f.consentimiento.campo.control.checked = true;
      var antes = Date.now();
      f.envia();
      var r = f.enviado().consentimiento;
      T.eq(r.aceptado, true);
      T.eq(r.version, RS.params.VERSION_POLITICA);
      T.ok(RS.schema.esInstanteISO(r.fecha), 'ISO 8601');
      T.ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.fecha), r.fecha);
      T.ok(Date.parse(r.fecha) >= antes - 1000 && Date.parse(r.fecha) <= Date.now() + 1000, 'marca actual');
      T.eq(C.registro(false), null);
      T.eq(C.registro(true, new Date(Date.UTC(2026, 2, 4, 8, 5))),
        { aceptado: true, fecha: '2026-03-04T08:05:00.000Z', version: RS.params.VERSION_POLITICA });
    });

    T.it('el Store conserva la marca de tiempo del componente (una sola marca por aceptación)', function () {
      var s = storeLimpio();
      var registro = C.registro(true, new Date(Date.UTC(2025, 5, 1, 10, 30)));
      var numero = 99000007;
      var r = s.donantes.crea({
        tipoPersona: 'fisica', nombre: 'Aurora', apellido1: 'Prueba', nif: numero + RS.nif.letraDni(numero),
        direccion: 'Calle Inventada, 1', cp: '50005', localidad: 'Zaragoza', provincia: 'Zaragoza',
        email: 'aurora@example.org', consentimiento: registro
      });
      T.ok(r.ok, r.motivo);
      T.eq(r.donante.consentimiento, registro);
    });

    T.it('fechaHora, describe y esVigente para el perfil del Donante (Req 12.6)', function () {
      var iso = new Date(2026, 0, 5, 9, 7).toISOString();   // hora local
      T.eq(C.fechaHora(iso), '05/01/2026 09:07');
      T.eq(C.fechaHora('no es una fecha'), '');
      T.eq(C.fechaHora(undefined), '');
      var r = { aceptado: true, fecha: iso, version: '1.0' };
      T.eq(C.describe(r), 'Aceptado el 05/01/2026 09:07 · Política de privacidad, versión 1.0');
      T.eq(C.describe(null), 'No consta consentimiento registrado.');
      T.eq(C.esVigente({ aceptado: true, fecha: iso, version: RS.params.VERSION_POLITICA }), true);
      T.eq(C.esVigente({ aceptado: true, fecha: iso, version: '0.9' }), false);
      T.eq(C.esVigente(null), false);
    });

    T.it('RS.a11yCheck sin incidencias sobre un formulario con el bloque de Consentimiento', function () {
      storeLimpio();
      var banco = T.banco();
      var f = formularioDePrueba(banco);
      T.eq(RS.a11yCheck(banco, { exigeH1: true }), [], 'estado inicial');
      f.envia();
      T.eq(RS.a11yCheck(banco, { exigeH1: true }), [], 'con errores visibles');
    });
  });
})(window.RS);
