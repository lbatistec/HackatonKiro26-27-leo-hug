/*
 * Pruebas de ejemplo de la Portada (#/inicio) — Req 20.2, 20.3, 20.4 (tarea 6.1).
 * La ausencia de incidencias de accesibilidad de la vista la comprueba tests-a11y.js.
 */
(function (RS) {
  'use strict';

  var T = RS.test;

  function renderiza() {
    RS.store.init(); // el Runner respalda y restaura localStorage al terminar
    var banco = T.banco();
    RS.views.inicio(banco, {});
    return banco;
  }

  function textoDe(nodo) {
    return (nodo.textContent || '').replace(/\s+/g, ' ').trim();
  }

  T.suite('Portada (#/inicio)', function () {

    T.it('resumenEjercicio cuenta donantes distintos, donaciones e importe del año indicado', function () {
      var lista = [
        { donanteId: 'a', fechaISO: '2025-01-10', centimos: 1000 },
        { donanteId: 'a', fechaISO: '2025-06-01', centimos: 2550 },
        { donanteId: 'b', fechaISO: '2025-12-31', centimos: 450 },
        { donanteId: 'c', fechaISO: '2024-12-31', centimos: 99999 }
      ];
      T.eq(RS.views.inicio.resumenEjercicio(lista, 2025),
        { ejercicio: 2025, donantes: 2, donaciones: 3, centimos: 4000 });
      T.eq(RS.views.inicio.resumenEjercicio([], '2030'),
        { ejercicio: 2030, donantes: 0, donaciones: 0, centimos: 0 });
    });

    T.it('muestra un único <h1> con la denominación, la misión y el aviso de entidad ficticia', function () {
      var banco = renderiza();
      var entidad = RS.store.entidad.get();
      var h1s = banco.querySelectorAll('h1');
      T.eq(h1s.length, 1);
      T.eq(textoDe(h1s[0]), entidad.denominacion);
      T.ok(textoDe(banco).indexOf(entidad.mision) >= 0, 'muestra la misión de la ficha');
      T.ok(textoDe(banco).indexOf('Entidad ficticia creada para un prototipo de demostración') >= 0,
        'muestra el aviso de entidad ficticia');
    });

    T.it('ofrece los cinco accesos rápidos como enlaces con texto visible a rutas existentes', function () {
      var banco = renderiza();
      var esperados = [
        ['Dar de alta un donante', '#/donantes/nuevo'],
        ['Registrar una donación', '#/donaciones/nueva'],
        ['Emitir un certificado', '#/certificados'],
        ['Simular deducción IRPF', '#/simulador'],
        ['Exportar Modelo 182', '#/modelo182']
      ];
      var enlaces = Array.prototype.slice.call(banco.querySelectorAll('a'));
      esperados.forEach(function (par) {
        var enlace = enlaces.filter(function (a) { return textoDe(a) === par[0]; })[0];
        T.ok(enlace, 'falta el acceso «' + par[0] + '»');
        T.eq(enlace.getAttribute('href'), par[1]);
        T.eq(RS.router.parsea(par[1]).tipo, 'ruta', par[1] + ' debe ser una ruta del router');
      });
    });

    T.it('el resumen del ejercicio en curso coincide con las donaciones del Store', function () {
      var banco = renderiza();
      var anio = new Date().getFullYear();
      var r = RS.views.inicio.resumenEjercicio(RS.store.donaciones.lista(), anio);
      var cifras = Array.prototype.map.call(banco.querySelectorAll('.cifra'), textoDe);
      T.eq(cifras, [String(r.donantes), String(r.donaciones), RS.importe.formateaEuros(r.centimos)]);
      T.ok(textoDe(banco).indexOf('Resumen del ejercicio ' + anio) >= 0, 'título del resumen con el año');
    });

    T.it('la misión se muestra como texto aunque contenga marcas HTML', function () {
      RS.store.init();
      var original = RS.store.entidad.get().mision;
      RS.store.entidad.guarda({ mision: '<img src=x>Misión <b>de prueba</b>' });
      try {
        var banco = T.banco();
        RS.views.inicio(banco, {});
        T.eq(banco.querySelectorAll('img, b').length, 0, 'no se crean elementos a partir de la misión');
        T.ok(textoDe(banco).indexOf('<img src=x>Misión <b>de prueba</b>') >= 0);
      } finally {
        RS.store.entidad.guarda({ mision: original });
      }
    });
  });
})(window.RS);
