/*
 * Pruebas de la ficha de la Entidad (tarea 6.2, Req 1.1 a 1.10) y del patrón de
 * formulario accesible RS.formulario que reutilizan las demás vistas.
 *
 * Usan el localStorage real; el Runner respalda las claves «rs.» y las restaura al terminar.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var CLAVE = RS.schema.CLAVES.estado;
  var vista = RS.views.entidad;

  function storeLimpio() {
    localStorage.removeItem(CLAVE);
    RS.store.init();
  }

  function datosValidos() {
    var e = RS.datos.iniciales().entidad;
    return {
      denominacion: e.denominacion, nif: e.nif, inscripcion: e.inscripcion, email: e.email,
      mision: e.mision, direccion: e.direccion, cp: e.cp, localidad: e.localidad,
      provincia: e.provincia, firmanteNombre: e.firmanteNombre, firmanteCargo: e.firmanteCargo
    };
  }

  function campos(errores) {
    return errores.map(function (e) { return e.campo; });
  }

  function boton(raiz, texto) {
    return Array.prototype.filter.call(raiz.querySelectorAll('button'), function (b) {
      return b.textContent.trim() === texto;
    })[0];
  }

  function envia(form) {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  T.suite('Formulario accesible (RS.formulario)', function () {
    T.it('esEmail acepta usuario@dominio.tld y rechaza formatos incompletos', function () {
      T.ok(RS.formulario.esEmail('contacto@raicessolidarias.example.org'));
      ['', 'sin-arroba.example.org', 'a@b', 'a @b.org', 'a@@b.org', '@b.org', 'a@b.'].forEach(function (s) {
        T.eq(RS.formulario.esEmail(s), false, s);
      });
    });

    T.it('campo obligatorio: label for/id, texto «(obligatorio)», aria-required y error asociado', function () {
      var c = RS.formulario.campo({ id: 'prueba-campo', etiqueta: 'Localidad', obligatorio: true, ayuda: 'Ayuda' });
      T.eq(c.nodo.querySelector('label').getAttribute('for'), 'prueba-campo');
      T.ok(/\(obligatorio\)/.test(c.nodo.querySelector('label').textContent));
      T.eq(c.control.getAttribute('aria-required'), 'true');
      T.eq(c.control.getAttribute('aria-describedby'), 'prueba-campo-ayuda');
      RS.formulario.marcaError(c, 'Indica la localidad.');
      T.eq(c.control.getAttribute('aria-invalid'), 'true');
      T.eq(c.control.getAttribute('aria-describedby'), 'prueba-campo-ayuda prueba-campo-error');
      RS.formulario.quitaError(c);
      T.eq(c.control.hasAttribute('aria-invalid'), false);
      T.eq(c.control.getAttribute('aria-describedby'), 'prueba-campo-ayuda');
    });
  });

  T.suite('Ficha de la Entidad (vista #/entidad)', function () {
    T.it('valida: los datos sintéticos (con «G00000000 - FICTICIO») son válidos', function () {
      T.eq(vista.valida(datosValidos()), []);
    });

    T.it('valida: obligatorios vacíos, en el orden del formulario (Req 1.5)', function () {
      var d = datosValidos();
      ['denominacion', 'nif', 'direccion', 'cp', 'localidad', 'provincia'].forEach(function (k) { d[k] = '  '; });
      T.eq(campos(vista.valida(d)), ['denominacion', 'nif', 'direccion', 'cp', 'localidad', 'provincia']);
    });

    T.it('valida: NIF que no es de persona jurídica o con control erróneo (Req 1.6)', function () {
      ['12345678Z', 'G00000001', 'G0000000', 'X1234567L - FICTICIO'].forEach(function (nif) {
        var d = datosValidos();
        d.nif = nif;
        T.eq(vista.valida(d), [{ campo: 'nif', mensaje: RS.nif.MENSAJES.ENTIDAD }], nif);
      });
      var ok = datosValidos();
      ok.nif = 'b-9900001 0';
      T.eq(vista.valida(ok), []);
    });

    T.it('valida: email con formato incorrecto y código postal fuera de rango', function () {
      var d = datosValidos();
      d.email = 'contacto@';
      d.cp = '53001';
      T.eq(campos(vista.valida(d)), ['email', 'cp']);
    });

    T.it('nifParaGuardar normaliza y conserva el Sufijo de demostración (Req 1.9)', function () {
      T.eq(vista.nifParaGuardar('g-00000000 - ficticio'), 'G00000000 - FICTICIO');
      T.eq(vista.nifParaGuardar(' b 9900001-0 '), 'B99000010');
    });

    T.it('consulta: datos precargados, declaración de la Ley 49/2002 y NIF completo (Req 1.1, 1.2, 1.9)', function () {
      storeLimpio();
      var banco = T.banco();
      vista(banco, {});
      var texto = banco.textContent;
      T.eq(banco.querySelectorAll('h1').length, 1);
      T.ok(texto.indexOf(vista.DECLARACION) !== -1, 'declaración');
      T.ok(texto.indexOf('G00000000 - FICTICIO') !== -1, 'NIF con sufijo');
      T.ok(texto.indexOf('Marta Ejemplo Inventada') !== -1, 'firmante');
      T.ok(texto.indexOf('huertos comunitarios') !== -1, 'misión');
      T.ok(boton(banco, 'Editar ficha'), 'botón Editar ficha');
    });

    T.it('edición: campos vacíos → aria-invalid, mensajes, resumen y foco al primero (Req 1.3, 1.5)', function () {
      storeLimpio();
      var banco = T.banco();
      vista(banco, {});
      boton(banco, 'Editar ficha').click();
      var form = banco.querySelector('form');
      T.ok(form && form.noValidate, 'formulario con novalidate');
      var denominacion = banco.querySelector('#entidad-denominacion');
      T.eq(denominacion.value, 'Fundación Raíces Solidarias');
      T.eq(banco.querySelector('#entidad-nif').value, 'G00000000 - FICTICIO');
      T.ok(document.activeElement === denominacion, 'foco al primer campo al editar');
      T.eq(RS.a11yCheck(banco, { exigeH1: true }), [], 'sin incidencias en modo edición');

      denominacion.value = '';
      banco.querySelector('#entidad-localidad').value = '';
      envia(form);
      T.eq(denominacion.getAttribute('aria-invalid'), 'true');
      T.eq(banco.querySelector('#entidad-localidad').getAttribute('aria-invalid'), 'true');
      T.ok(/entidad-denominacion-error/.test(denominacion.getAttribute('aria-describedby')));
      T.eq(banco.querySelector('#entidad-denominacion-error').textContent, 'Indica la denominación de la entidad.');
      T.eq(banco.querySelector('.resumen-errores').hidden, false);
      T.eq(banco.querySelectorAll('.resumen-errores li').length, 2);
      T.ok(document.activeElement === denominacion, 'foco al primer campo erróneo');
      T.eq(RS.store.entidad.get().denominacion, 'Fundación Raíces Solidarias', 'no se guarda');
    });

    T.it('edición: guardar persiste en el Store y vuelve a la consulta con el <h1> enfocado (Req 1.4, 1.7, 1.10)', function () {
      storeLimpio();
      var banco = T.banco();
      vista(banco, {});
      boton(banco, 'Editar ficha').click();
      banco.querySelector('#entidad-mision').value = 'Nueva misión ficticia de prueba';
      banco.querySelector('#entidad-firmante-cargo').value = 'Presidencia del Patronato';
      banco.querySelector('#entidad-nif').value = 'g00000000 - ficticio';
      envia(banco.querySelector('form'));
      var e = RS.store.entidad.get();
      T.eq(e.mision, 'Nueva misión ficticia de prueba');
      T.eq(e.firmanteCargo, 'Presidencia del Patronato');
      T.eq(e.nif, 'G00000000 - FICTICIO');
      T.eq(JSON.parse(localStorage.getItem(CLAVE)).entidad.mision, 'Nueva misión ficticia de prueba');
      T.eq(banco.querySelector('form'), null, 'vuelve al modo consulta');
      T.ok(document.activeElement === banco.querySelector('h1'));
      T.ok(banco.textContent.indexOf('Ficha de la entidad guardada') !== -1);
    });

    T.it('edición: «Cancelar» descarta los cambios y devuelve el foco a «Editar ficha»', function () {
      storeLimpio();
      var banco = T.banco();
      vista(banco, {});
      boton(banco, 'Editar ficha').click();
      banco.querySelector('#entidad-denominacion').value = 'Otra';
      boton(banco, 'Cancelar').click();
      T.eq(RS.store.entidad.get().denominacion, 'Fundación Raíces Solidarias');
      T.ok(document.activeElement === boton(banco, 'Editar ficha'));
    });
  });
})(window.RS);
