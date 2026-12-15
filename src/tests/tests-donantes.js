/*
 * Pruebas de ejemplo del listado y la búsqueda de Donantes (#/donantes) — tarea 8.1,
 * Req 3.1 a 3.8, 3.10, 17.4.
 *
 * Usan el localStorage real; el Runner respalda las claves «rs.» y las restaura al terminar.
 * La búsqueda por NIF completo sobre el Store ya la cubre la Property 7 (tests-store.js);
 * aquí se comprueba la vista.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var CLAVE = RS.schema.CLAVES.estado;
  var vista = RS.views.donantes;

  function storeLimpio() {
    localStorage.removeItem(CLAVE);
    RS.store.init();
  }

  function espera(ms) {
    return new Promise(function (resolver) { setTimeout(resolver, ms); });
  }

  function textoDe(nodo) {
    return (nodo.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function monta() {
    var banco = T.banco();
    vista(banco, {});
    return banco;
  }

  function busca(banco, consulta) {
    var campo = banco.querySelector('#donantes-buscar');
    campo.value = consulta;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    return campo;
  }

  /** Fila (<tr>) del cuerpo de la tabla cuyo enlace de perfil apunta al id indicado. */
  function filaDe(banco, id) {
    var enlace = banco.querySelector('tbody a[href="#/donantes/' + encodeURIComponent(id) + '"]');
    return enlace ? enlace.closest('tr') : null;
  }

  function celda(fila, etiqueta) {
    return fila.querySelector('[data-label="' + etiqueta + '"]');
  }

  function nombresFilas(banco) {
    return Array.prototype.map.call(banco.querySelectorAll('tbody th[scope="row"] a'), textoDe);
  }

  T.suite('Listado de Donantes (#/donantes)', function () {

    T.it('muestra un único <h1>, el enlace «Nuevo donante» y una fila por Donante con sus columnas (Req 3.1)', function () {
      storeLimpio();
      var banco = monta();
      T.eq(banco.querySelectorAll('h1').length, 1);
      T.eq(textoDe(banco.querySelector('h1')), 'Donantes');
      var nuevo = Array.prototype.filter.call(banco.querySelectorAll('a'), function (a) {
        return textoDe(a) === 'Nuevo donante';
      })[0];
      T.ok(nuevo, 'falta el enlace «Nuevo donante»');
      T.eq(nuevo.getAttribute('href'), '#/donantes/nuevo');
      T.eq(banco.querySelectorAll('tbody tr').length, RS.store.donantes.lista().length);
      var cabeceras = Array.prototype.map.call(banco.querySelectorAll('thead th'), textoDe);
      T.eq(cabeceras, ['Nombre o razón social', 'Tipo', 'NIF', 'Email', 'Localidad', 'Donaciones', 'Importe total', 'Acciones']);
      T.ok(banco.querySelector('table.tabla--tarjetas caption'), 'tabla con <caption> y clase de tarjetas');
    });

    T.it('el nombre enlaza al perfil y la fila muestra tipo, localidad, nº de donaciones e importe total', function () {
      storeLimpio();
      var banco = monta();
      var fila = filaDe(banco, 'demo-donante-1');
      T.ok(fila, 'fila de Lucía');
      var sumas = vista.totales(RS.store.donaciones.lista({ donanteId: 'demo-donante-1' }))['demo-donante-1'];
      T.eq(textoDe(celda(fila, 'Tipo')), 'Persona física');
      T.eq(textoDe(celda(fila, 'Localidad')), 'Zaragoza');
      T.eq(textoDe(celda(fila, 'Donaciones')), String(sumas.numero));
      T.eq(textoDe(celda(fila, 'Importe total')), RS.importe.formateaEuros(sumas.centimos));
      T.eq(textoDe(celda(filaDe(banco, 'demo-donante-4'), 'Tipo')), 'Persona jurídica');
    });

    T.it('NIF y email aparecen enmascarados por defecto (Req 3.2, 3.3)', function () {
      storeLimpio();
      var banco = monta();
      var fila = filaDe(banco, 'demo-donante-1');
      T.eq(textoDe(celda(fila, 'NIF')), '****0001C');
      T.eq(textoDe(celda(fila, 'Email')), 'l*****@example.org');
      T.ok(textoDe(banco).indexOf('99000001C') < 0, 'el NIF completo no aparece en la página');
      T.ok(textoDe(banco).indexOf('lucia.ejemplo@example.org') < 0, 'el email completo no aparece');
    });

    T.it('«Mostrar datos» revela NIF y email, cambia a «Ocultar datos» y actualiza aria-pressed (Req 3.4, 3.5)', function () {
      storeLimpio();
      var banco = monta();
      var fila = filaDe(banco, 'demo-donante-1');
      var boton = fila.querySelector('button');
      T.eq(boton.getAttribute('aria-pressed'), 'false');
      T.eq(RS.a11yCheck.nombreAccesible(boton), 'Mostrar datos de Lucía Ejemplo Ficticia');
      boton.click();
      T.eq(boton.getAttribute('aria-pressed'), 'true');
      T.eq(RS.a11yCheck.nombreAccesible(boton), 'Ocultar datos de Lucía Ejemplo Ficticia');
      T.eq(textoDe(celda(fila, 'NIF')), '99000001C');
      T.eq(textoDe(celda(fila, 'Email')), 'lucia.ejemplo@example.org');
      // Solo cambia esa fila.
      T.eq(textoDe(celda(filaDe(banco, 'demo-donante-2'), 'NIF')), '****0002K');
      boton.click();
      T.eq(boton.getAttribute('aria-pressed'), 'false');
      T.eq(textoDe(celda(fila, 'NIF')), '****0001C');
      T.eq(textoDe(celda(fila, 'Email')), 'l*****@example.org');
    });

    T.it('el estado «Mostrar datos» no persiste: al volver a abrir la vista todo está enmascarado', function () {
      storeLimpio();
      var banco = monta();
      filaDe(banco, 'demo-donante-1').querySelector('button').click();
      banco = monta();
      T.eq(textoDe(celda(filaDe(banco, 'demo-donante-1'), 'NIF')), '****0001C');
    });

    T.it('marca los Donantes sintéticos con el distintivo «Dato de demostración» (Req 3.10)', function () {
      storeLimpio();
      var banco = monta();
      T.eq(banco.querySelectorAll('tbody .distintivo-demo').length, RS.store.donantes.lista().length);
      T.eq(textoDe(banco.querySelector('tbody .distintivo-demo')), 'Dato de demostración');
    });

    T.it('busca por NIF completo aunque se muestre enmascarado, sin conservar espacios ni mayúsculas (Req 3.6)', function () {
      storeLimpio();
      var banco = monta();
      busca(banco, '99000001c');
      T.eq(nombresFilas(banco), ['Lucía Ejemplo Ficticia']);
      busca(banco, 'b 9900-0010');
      T.eq(nombresFilas(banco), ['Semillas Imaginarias S. L.']);
      T.eq(textoDe(celda(filaDe(banco, 'demo-donante-4'), 'NIF')), '****00010', 'sigue enmascarado');
    });

    T.it('busca por nombre, razón social y localidad sin distinguir tildes ni mayúsculas (Req 3.6)', function () {
      storeLimpio();
      var banco = monta();
      busca(banco, 'LUCIA');
      T.eq(nombresFilas(banco), ['Lucía Ejemplo Ficticia']);
      busca(banco, 'semillas imaginarias');
      T.eq(nombresFilas(banco), ['Semillas Imaginarias S. L.']);
      busca(banco, 'huesca');
      T.eq(nombresFilas(banco), ['Hortensio Demo Ejemplo']);
    });

    T.it('al filtrar no se vuelve a crear el campo de búsqueda: conserva el foco y el texto', function () {
      storeLimpio();
      var banco = monta();
      var campo = banco.querySelector('#donantes-buscar');
      campo.focus();
      busca(banco, 'zarag');
      T.ok(banco.querySelector('#donantes-buscar') === campo, 'mismo nodo de búsqueda');
      T.ok(document.activeElement === campo, 'el foco sigue en el campo');
      T.eq(campo.value, 'zarag');
    });

    T.it('sin resultados muestra «No hay donantes que coincidan con la búsqueda» (Req 3.8)', function () {
      storeLimpio();
      var banco = monta();
      busca(banco, 'zzz-no-existe');
      T.eq(banco.querySelectorAll('table').length, 0);
      T.eq(textoDe(banco.querySelector('#donantes-resultados .mensaje-vacio')), 'No hay donantes que coincidan con la búsqueda');
    });

    T.it('anuncia el recuento por la región aria-live «polite» al cambiar el resultado (Req 3.7)', async function () {
      storeLimpio();
      var banco = monta();
      var region = function () { return document.getElementById('aviso-polite').textContent; };
      busca(banco, 'ficticia');
      await espera(150);
      T.eq(region(), '2 donantes encontrados');
      T.eq(textoDe(banco.querySelector('#donantes-recuento')), '2 donantes encontrados');
      busca(banco, 'hortensio');
      await espera(150);
      T.eq(region(), '1 donante encontrado');
      busca(banco, 'qqqq');
      await espera(150);
      T.eq(region(), 'No hay donantes que coincidan con la búsqueda');
    });

    T.it('un Donante anonimizado se muestra como tal y sin botón «Mostrar datos»', function () {
      storeLimpio();
      RS.store.donantes.anonimiza('demo-donante-5');
      var banco = monta();
      var fila = filaDe(banco, 'demo-donante-5');
      T.ok(fila, 'la fila sigue en el listado');
      T.ok(textoDe(fila).indexOf('Donante anonimizado n.º 1') >= 0, 'nombre genérico');
      T.eq(textoDe(celda(fila, 'NIF')), 'Anonimizado');
      T.eq(fila.querySelectorAll('button').length, 0);
    });

    T.it('los datos se muestran como texto aunque contengan marcas HTML', function () {
      storeLimpio();
      var r = RS.store.donantes.crea({
        tipoPersona: 'juridica', razonSocial: '<img src=x onerror=alert(1)>Prueba <b>SL</b>',
        nif: 'B99000028', direccion: 'Calle Inexistente, 1', cp: '50005', localidad: '<i>Zaragoza</i>',
        provincia: 'Zaragoza', email: 'prueba@example.org', consentimiento: true
      });
      T.ok(r.ok, r.motivo || 'alta de prueba');
      var banco = monta();
      T.eq(banco.querySelectorAll('tbody img, tbody b, tbody i').length, 0);
      T.ok(textoDe(banco).indexOf('<img src=x onerror=alert(1)>Prueba <b>SL</b>') >= 0);
    });

    T.it('el listado no tiene incidencias de accesibilidad, tampoco tras filtrar o mostrar datos', function () {
      storeLimpio();
      var banco = monta();
      T.eq(RS.a11yCheck(banco, { exigeH1: true }).length, 0, 'vista inicial');
      banco.querySelector('tbody button').click();
      T.eq(RS.a11yCheck(banco, { exigeH1: true }).length, 0, 'con datos visibles');
      busca(banco, 'qqqq');
      T.eq(RS.a11yCheck(banco, { exigeH1: true }).length, 0, 'sin resultados');
    });
  });
})(window.RS);
