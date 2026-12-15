/*
 * Pruebas de ejemplo del formulario de alta y edición de Donantes (tarea 7.2, Req 2.1 a 2.17).
 *
 * Usan el localStorage real; el Runner respalda las claves «rs.» y las restaura al terminar.
 * La navegación al perfil se intercepta sustituyendo RS.router.navega durante cada prueba
 * (se restaura siempre), para que el Runner no cambie de hash.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var CLAVE = RS.schema.CLAVES.estado;
  var vista = RS.views.donanteForm;
  var C = RS.consentimiento;

  function storeLimpio() {
    localStorage.removeItem(CLAVE);
    RS.store.init();
  }

  function espera(ms) {
    return new Promise(function (resolver) { setTimeout(resolver, ms); });
  }

  /** DNI ficticio válido a partir de un número de 8 dígitos (rango 99xxxxxx). */
  function dni(n) {
    return String(n) + RS.nif.letraDni(n);
  }

  /** Renderiza la vista interceptando la navegación. Devuelve utilidades de la prueba. */
  function monta(params) {
    var banco = T.banco();
    var rutas = [];
    var original = RS.router.navega;
    RS.router.navega = function (r) { rutas.push(r); };
    vista(banco, params || {});
    function q(sel) { return banco.querySelector(sel); }
    return {
      banco: banco,
      q: q,
      rutas: rutas,
      restaura: function () { RS.router.navega = original; },
      pon: function (id, valor) {
        var el = q('#' + id);
        el.value = valor;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      },
      tipo: function (t) {
        var r = q('#donante-tipo-' + t);
        r.checked = true;
        r.dispatchEvent(new Event('change', { bubbles: true }));
      },
      acepta: function () { q('#donante-consentimiento').checked = true; },
      envia: function () {
        q('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      }
    };
  }

  function rellenaFisica(f, nif) {
    f.pon('donante-nombre', 'Aurora');
    f.pon('donante-apellido1', 'Prueba');
    f.pon('donante-apellido2', 'Inventada');
    f.pon('donante-nif', nif);
    f.pon('donante-direccion', 'Calle Inexistente, 1');
    f.pon('donante-cp', '50005');
    f.pon('donante-localidad', 'Zaragoza');
    f.pon('donante-email', 'aurora.prueba@example.org');
  }

  function datosFisica(extra) {
    var d = {
      tipoPersona: 'fisica', nombre: 'Aurora', apellido1: 'Prueba', apellido2: '', nif: dni(99000123),
      direccion: 'Calle Inexistente, 1', cp: '50005', localidad: 'Zaragoza', provincia: 'Zaragoza',
      email: 'aurora@example.org'
    };
    Object.keys(extra || {}).forEach(function (k) { d[k] = extra[k]; });
    return d;
  }

  function campos(errores) {
    return errores.map(function (e) { return e.campo; });
  }

  T.suite('Alta y edición de Donantes › validación (RS.views.donanteForm.valida)', function () {
    T.it('datos válidos de persona física y jurídica no tienen errores (Req 2.7)', function () {
      T.eq(vista.valida(datosFisica()), []);
      T.eq(vista.valida(datosFisica({ nif: 'y9000005-g' })), [], 'NIE con minúsculas y guion');
      T.eq(vista.valida({
        tipoPersona: 'juridica', razonSocial: 'Huertas Ficticias S. L.', nif: 'B99000010',
        direccion: 'Polígono Inexistente, 0', cp: '50014', localidad: 'Zaragoza', provincia: 'Zaragoza',
        email: 'admin@example.com'
      }), []);
    });

    T.it('obligatorios vacíos según el tipo, en el orden del formulario (Req 2.2, 2.3, 2.4)', function () {
      var vacio = { nombre: '', apellido1: ' ', razonSocial: '', nif: '', direccion: '', cp: '', localidad: '', provincia: '', email: '' };
      vacio.tipoPersona = 'fisica';
      T.eq(campos(vista.valida(vacio)), ['nombre', 'apellido1', 'nif', 'direccion', 'cp', 'localidad', 'provincia', 'email']);
      vacio.tipoPersona = 'juridica';
      T.eq(campos(vista.valida(vacio)), ['razonSocial', 'nif', 'direccion', 'cp', 'localidad', 'provincia', 'email']);
    });

    T.it('NIF: distingue formato incorrecto y carácter de control incorrecto (Req 2.7, 2.8)', function () {
      var malControl = '99000123' + (RS.nif.letraDni(99000123) === 'A' ? 'B' : 'A');
      T.eq(vista.valida(datosFisica({ nif: malControl })), [{ campo: 'nif', mensaje: RS.nif.MENSAJES.CONTROL_FISICA }]);
      T.eq(vista.valida(datosFisica({ nif: '1234' })), [{ campo: 'nif', mensaje: RS.nif.MENSAJES.FORMATO_FISICA }]);
      // Un CIF no es válido para una persona física, ni un DNI para una jurídica.
      T.eq(campos(vista.valida(datosFisica({ nif: 'B99000010' }))), ['nif']);
      T.eq(campos(vista.valida(datosFisica({ tipoPersona: 'juridica', razonSocial: 'X', nif: dni(99000123) }))), ['nif']);
    });

    T.it('NIF duplicado: usa el NIF normalizado para consultar (Req 2.9)', function () {
      var consultado = null;
      var e = vista.valida(datosFisica({ nif: ' 99000001-c ' }), {
        existeNif: function (n) { consultado = n; return true; }
      });
      T.eq(consultado, '99000001C');
      T.eq(e, [{ campo: 'nif', mensaje: vista.MENSAJES.duplicado }]);
    });

    T.it('código postal fuera de rango o mal formado y email inválido (Req 2.10, 2.12)', function () {
      ['5000', '500011', '00123', '53001', 'ab123'].forEach(function (cp) {
        T.eq(campos(vista.valida(datosFisica({ cp: cp }))), ['cp'], cp);
      });
      ['aurora', 'aurora@', 'a@b', 'a b@example.org'].forEach(function (m) {
        T.eq(vista.valida(datosFisica({ email: m })), [{ campo: 'email', mensaje: vista.MENSAJES.emailFormato }], m);
      });
    });
  });

  T.suite('Alta y edición de Donantes › vista #/donantes/nuevo', function () {
    T.it('estructura: un <h1>, selector en <fieldset>/<legend>, aviso de NIF ficticio y sin datos innecesarios (Req 2.1, 2.5, 2.6, 2.17)', function () {
      storeLimpio();
      var f = monta();
      try {
        T.eq(f.banco.querySelectorAll('h1').length, 1);
        var radio = f.q('#donante-tipo-fisica');
        T.eq(radio.type, 'radio');
        T.eq(radio.checked, true, 'persona física por defecto');
        var fs = radio.closest('fieldset');
        T.ok(fs && /Tipo de persona/.test(fs.querySelector('legend').textContent), 'fieldset con legend');
        T.eq(f.q('label[for="donante-tipo-juridica"]').textContent, 'Persona jurídica');
        var nif = f.q('#donante-nif');
        T.eq(nif.getAttribute('aria-required'), 'true');
        T.eq(f.q('#' + nif.getAttribute('aria-describedby')).textContent, vista.AVISO_NIF);
        T.ok(/\(obligatorio\)/.test(f.q('label[for="donante-nif"]').textContent), 'marca visible de obligatorio');
        T.eq(f.q('#donante-apellido2').hasAttribute('aria-required'), false, 'segundo apellido opcional');
        T.eq(f.q('form').noValidate, true);
        // Minimización: ningún campo de teléfono, nacimiento ni datos bancarios.
        var nombres = Array.prototype.map.call(f.banco.querySelectorAll('input, select, textarea'), function (x) { return x.name; });
        T.eq(nombres.filter(function (n) { return /tel|nacim|iban|banc|cuenta/i.test(n); }), []);
        T.eq(f.banco.querySelectorAll('input[type="tel"], input[type="date"]').length, 0);
      } finally { f.restaura(); }
    });

    T.it('la casilla de Consentimiento aparece desmarcada al abrir y la capa informativa va antes del envío (Req 2.14, 12.3)', function () {
      storeLimpio();
      var f = monta();
      try {
        var casilla = f.q('#donante-consentimiento');
        T.eq(casilla.checked, false);
        var boton = f.q('button[type="submit"]');
        T.ok(f.q('.rgpd-capa').compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING, 'capa antes del botón');
      } finally { f.restaura(); }
    });

    T.it('cambiar de tipo muestra u oculta los campos sin perder lo escrito; los ocultos no se validan (Req 2.2, 2.3)', function () {
      storeLimpio();
      var f = monta();
      try {
        T.eq(f.q('#donante-razon-social').closest('[hidden]') !== null, true, 'razón social oculta al inicio');
        f.pon('donante-nombre', 'Aurora');
        f.pon('donante-nif', 'B99000010');
        f.tipo('juridica');
        T.ok(f.q('#donante-nombre').closest('[hidden]'), 'nombre oculto');
        T.eq(f.q('#donante-razon-social').closest('[hidden]'), null, 'razón social visible');
        T.eq(f.q('#donante-nif').value, 'B99000010', 'se conserva el NIF');
        f.envia();
        T.eq(f.q('#donante-nombre').hasAttribute('aria-invalid'), false, 'nombre oculto sin validar');
        T.eq(f.q('#donante-razon-social').getAttribute('aria-invalid'), 'true');
        T.ok(document.activeElement === f.q('#donante-razon-social'), 'foco al primer campo erróneo visible');
        f.tipo('fisica');
        T.eq(f.q('#donante-nombre').value, 'Aurora', 'se conserva el nombre');
      } finally { f.restaura(); }
    });

    T.it('alta válida de persona física: NIF normalizado, id, fecha de alta, Consentimiento y paso al perfil (Req 2.13, 2.15)', async function () {
      storeLimpio();
      var antes = RS.store.donantes.lista().length;
      var f = monta();
      try {
        rellenaFisica(f, ' 99000123-' + RS.nif.letraDni(99000123).toLowerCase());
        f.acepta();
        f.envia();
        var lista = RS.store.donantes.lista();
        T.eq(lista.length, antes + 1);
        var d = lista[lista.length - 1];
        T.eq(d.nif, dni(99000123));
        T.eq(d.tipoPersona, 'fisica');
        T.eq(d.apellido2, 'Inventada');
        T.eq(d.provincia, 'Zaragoza', 'provincia propuesta por el CP');
        T.ok(d.id && RS.schema.esInstanteISO(d.fechaAlta), 'id y fecha de alta');
        T.eq(d.consentimiento.aceptado, true);
        T.eq(d.consentimiento.version, C.version());
        T.ok(RS.schema.esInstanteISO(d.consentimiento.fecha), 'marca ISO 8601');
        T.eq(f.rutas, ['#/donantes/' + encodeURIComponent(d.id)]);
        await espera(700);
        T.eq(document.getElementById('aviso-polite').textContent, 'Donante dado de alta correctamente');
      } finally { f.restaura(); }
    });

    T.it('alta válida de persona jurídica sin campos de persona física (Req 2.3)', function () {
      storeLimpio();
      var f = monta();
      try {
        f.tipo('juridica');
        f.pon('donante-razon-social', 'Huertas Ficticias S. L.');
        f.pon('donante-direccion', 'Polígono Inexistente, 0');
        f.pon('donante-cp', '50014');
        f.pon('donante-localidad', 'Zaragoza');
        f.pon('donante-email', 'admin@huertas.example.com');
        f.acepta();
        var control = RS.nif.controlCif('Q', '2800000');
        f.pon('donante-nif', 'q2800000-' + control.toLowerCase());
        f.envia();
        var d = RS.store.donantes.lista().filter(function (x) { return x.razonSocial === 'Huertas Ficticias S. L.'; })[0];
        T.ok(d, 'guardado');
        T.eq(d.tipoPersona, 'juridica');
        T.eq(d.nif, 'Q2800000' + control);
        T.eq(d.nombre, undefined);
        T.eq(f.rutas.length, 1);
      } finally { f.restaura(); }
    });

    T.it('NIF con carácter de control incorrecto: error asociado, foco y no se guarda (Req 2.8)', function () {
      storeLimpio();
      var antes = RS.store.donantes.lista().length;
      var f = monta();
      try {
        var mala = RS.nif.letraDni(99000123) === 'A' ? 'B' : 'A';
        rellenaFisica(f, '99000123' + mala);
        f.acepta();
        f.envia();
        var nif = f.q('#donante-nif');
        T.eq(nif.getAttribute('aria-invalid'), 'true');
        T.eq(f.q('#donante-nif-error').textContent, RS.nif.MENSAJES.CONTROL_FISICA);
        T.ok(/donante-nif-error/.test(nif.getAttribute('aria-describedby')));
        T.ok(document.activeElement === nif);
        T.eq(f.q('.resumen-errores').hidden, false);
        T.eq(RS.store.donantes.lista().length, antes, 'no se guarda');
        T.eq(f.rutas, []);
      } finally { f.restaura(); }
    });

    T.it('NIF duplicado escrito con espacios, guiones y minúsculas: se impide el alta (Req 2.9)', function () {
      storeLimpio();
      var antes = RS.store.donantes.lista().length;
      var f = monta();
      try {
        rellenaFisica(f, ' 9900 0001-c ');   // NIF de Lucía Ejemplo Ficticia (datos sintéticos)
        f.acepta();
        f.envia();
        T.eq(f.q('#donante-nif-error').textContent, vista.MENSAJES.duplicado);
        T.eq(RS.store.donantes.lista().length, antes);
      } finally { f.restaura(); }
    });

    T.it('código postal: propone la provincia y rechaza los prefijos fuera de 01–52 (Req 2.10, 2.11)', function () {
      storeLimpio();
      var f = monta();
      try {
        f.pon('donante-cp', '22001');
        T.eq(f.q('#donante-provincia').value, 'Huesca', 'provincia propuesta');
        f.q('#donante-provincia').value = 'Teruel';   // la persona gestora puede cambiarla
        f.pon('donante-nombre', 'Aurora');
        f.pon('donante-cp', '5300');
        T.eq(f.q('#donante-provincia').value, 'Teruel', 'un CP incompleto no cambia la provincia');
        f.pon('donante-cp', '53001');
        f.envia();
        T.eq(f.q('#donante-cp').getAttribute('aria-invalid'), 'true');
        T.ok(/01 a 52/.test(f.q('#donante-cp-error').textContent));
      } finally { f.restaura(); }
    });

    T.it('email inválido y casilla sin marcar: errores en sus campos y no se guarda (Req 2.12, 12.4)', function () {
      storeLimpio();
      var antes = RS.store.donantes.lista().length;
      var f = monta();
      try {
        rellenaFisica(f, dni(99000124));
        f.pon('donante-email', 'aurora@');
        f.envia();
        T.eq(f.q('#donante-email-error').textContent, vista.MENSAJES.emailFormato);
        T.eq(f.q('#donante-consentimiento-error').textContent, C.MENSAJE_ERROR);
        T.eq(f.q('.resumen-errores').querySelectorAll('li').length, 2);
        T.eq(RS.store.donantes.lista().length, antes);
      } finally { f.restaura(); }
    });

    T.it('RS.a11yCheck sin incidencias, al abrir, con errores y como persona jurídica', function () {
      storeLimpio();
      var f = monta();
      try {
        T.eq(RS.a11yCheck(f.banco, { exigeH1: true }), [], 'inicial');
        f.envia();
        T.eq(RS.a11yCheck(f.banco, { exigeH1: true }), [], 'con errores');
        f.tipo('juridica');
        T.eq(RS.a11yCheck(f.banco, { exigeH1: true }), [], 'persona jurídica');
      } finally { f.restaura(); }
    });
  });

  T.suite('Alta y edición de Donantes › vista #/donantes/:id/editar', function () {
    T.it('precarga los datos y conserva el Consentimiento original al guardar (Req 2.16)', async function () {
      storeLimpio();
      var original = RS.store.donantes.porId('demo-donante-1');
      var f = monta({ id: 'demo-donante-1' });
      try {
        T.eq(f.banco.querySelectorAll('h1').length, 1);
        T.eq(f.q('#donante-nombre').value, 'Lucía');
        T.eq(f.q('#donante-nif').value, original.nif);
        T.eq(f.q('#donante-consentimiento'), null, 'versión vigente: no se vuelve a pedir');
        T.ok(f.banco.textContent.indexOf(C.describe(original.consentimiento)) !== -1, 'muestra el registrado');
        T.ok(f.q('.rgpd-capa'), 'capa informativa');
        T.eq(RS.a11yCheck(f.banco, { exigeH1: true }), []);
        f.pon('donante-localidad', 'Utebo');
        f.envia();
        var d = RS.store.donantes.porId('demo-donante-1');
        T.eq(d.localidad, 'Utebo');
        T.eq(d.consentimiento, original.consentimiento, 'Consentimiento intacto');
        T.eq(d.fechaAlta, original.fechaAlta);
        T.eq(f.rutas, ['#/donantes/demo-donante-1']);
        await espera(700);
        T.eq(document.getElementById('aviso-polite').textContent, vista.MENSAJES.edicion);
      } finally { f.restaura(); }
    });

    T.it('su propio NIF no cuenta como duplicado, pero el de otro donante sí (Req 2.9, 2.16)', function () {
      storeLimpio();
      var f = monta({ id: 'demo-donante-1' });
      try {
        f.pon('donante-nif', '99000002k');   // NIF de Marcos Prueba Inventado
        f.envia();
        T.eq(f.q('#donante-nif-error').textContent, vista.MENSAJES.duplicado);
        T.eq(RS.store.donantes.porId('demo-donante-1').nif, '99000001C');
        f.pon('donante-nif', '9900 0001 c');
        f.envia();
        T.eq(f.q('#donante-nif').hasAttribute('aria-invalid'), false);
        T.eq(f.rutas.length, 1);
      } finally { f.restaura(); }
    });

    T.it('si la versión aceptada no es la vigente, exige aceptar la nueva y la registra (Req 2.16)', function () {
      storeLimpio();
      var estado = JSON.parse(RS.store.export.json());
      estado.donantes[0].consentimiento.version = '0.9';
      T.ok(RS.store.import.json(JSON.stringify(estado)).ok, 'importación de prueba');
      var id = estado.donantes[0].id;
      var f = monta({ id: id });
      try {
        var casilla = f.q('#donante-consentimiento');
        T.ok(casilla, 'se pide de nuevo');
        T.eq(casilla.checked, false);
        f.envia();
        T.eq(f.q('#donante-consentimiento-error').textContent, C.MENSAJE_ERROR);
        T.eq(RS.store.donantes.porId(id).consentimiento.version, '0.9');
        f.acepta();
        f.envia();
        T.eq(RS.store.donantes.porId(id).consentimiento.version, C.version());
      } finally { f.restaura(); }
    });

    T.it('donante inexistente o anonimizado: aviso con enlace al listado y sin formulario', function () {
      storeLimpio();
      var f = monta({ id: 'no-existe' });
      try {
        T.eq(f.q('form'), null);
        T.eq(f.q('a[href="#/donantes"]').textContent, 'Volver al listado de donantes');
      } finally { f.restaura(); }
      RS.store.donantes.anonimiza('demo-donante-2');
      var g = monta({ id: 'demo-donante-2' });
      try {
        T.eq(g.q('form'), null);
        T.ok(/anonimizado/.test(g.banco.textContent));
        T.eq(RS.a11yCheck(g.banco, { exigeH1: true }), []);
      } finally { g.restaura(); }
    });
  });
})(window.RS);
