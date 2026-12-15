/*
 * Pruebas del Auto-chequeo de accesibilidad RS.a11yCheck (Req 18.8, tarea 2.2).
 *
 *  1) Pruebas de ejemplo con fragmentos HTML correctos e incorrectos, montados en
 *     RS.test.banco() (contenedor fuera de pantalla pero con maquetación real).
 *  2) Cada vista registrada en RS.views (según la tabla RS.router.RUTAS) se renderiza en el
 *     banco y se comprueba que el auto-chequeo no encuentra incidencias. Mientras una vista
 *     sea un fichero provisional, solo se informa de que está pendiente.
 *
 * Los fragmentos son HTML estático escrito aquí (no datos de usuario). Se interpretan con
 * DOMParser en un documento inerte y se importan al banco: así no se usa innerHTML.
 */
(function (RS) {
  'use strict';

  var T = RS.test;

  /** Monta un fragmento HTML estático en el banco y devuelve el banco. */
  function monta(html) {
    var banco = T.banco();
    var inerte = new DOMParser().parseFromString('<!DOCTYPE html><body>' + html + '</body>', 'text/html');
    Array.prototype.slice.call(inerte.body.childNodes).forEach(function (n) {
      banco.appendChild(document.importNode(n, true));
    });
    return banco;
  }

  function reglas(incidencias) {
    return incidencias.map(function (i) { return i.regla; });
  }

  function chequea(html, opciones) {
    return RS.a11yCheck(monta(html), opciones);
  }

  /** Comprueba que el fragmento produce exactamente las reglas esperadas (en cualquier orden). */
  function esperaReglas(html, esperadas, mensaje) {
    var obtenidas = reglas(chequea(html)).sort();
    T.eq(obtenidas, esperadas.slice().sort(), mensaje);
  }

  function describe(incidencias) {
    return incidencias.map(function (i) { return i.regla + ' en ' + i.selector + ': ' + i.mensaje; }).join('\n');
  }

  T.suite('Auto-chequeo de accesibilidad (RS.a11yCheck)', function () {

    T.it('está disponible como función global RS.a11yCheck', function () {
      T.ok(typeof RS.a11yCheck === 'function', 'RS.a11yCheck debe ser una función');
      T.ok(typeof RS.a11yCheck.nombreAccesible === 'function', 'expone nombreAccesible');
    });

    T.it('un fragmento correcto no tiene incidencias', function () {
      var incidencias = chequea(
        '<h1>Donantes</h1>' +
        '<p id="a11y-ok-ayuda">Ayuda del formulario.</p>' +
        '<img alt="Logotipo de la Fundación">' +
        '<img alt="">' +
        '<svg role="img" viewBox="0 0 10 10"><title>Hoja</title><circle cx="5" cy="5" r="4"/></svg>' +
        '<h2>Alta</h2>' +
        '<form>' +
        '  <label for="a11y-ok-nombre">Nombre</label>' +
        '  <input id="a11y-ok-nombre" type="text" aria-describedby="a11y-ok-ayuda">' +
        '  <label>Correo electrónico <input type="email"></label>' +
        '  <input type="search" aria-label="Buscar donante">' +
        '  <input type="hidden" name="token">' +
        '  <h3>Pago</h3>' +
        '  <select aria-labelledby="a11y-ok-pago"><option>Bizum</option></select>' +
        '  <span id="a11y-ok-pago">Forma de pago</span>' +
        '  <button type="submit">Guardar</button>' +
        '  <input type="submit">' +
        '  <button type="button" aria-expanded="false" aria-controls="a11y-ok-menu"><span aria-hidden="true">☰</span> Menú</button>' +
        '</form>' +
        '<ul id="a11y-ok-menu"><li><a href="#/inicio">Inicio</a></li>' +
        '<li><a href="#/datos"><img alt="Datos de demostración"></a></li></ul>' +
        '<h2>Otra sección</h2>');
      T.eq(incidencias.length, 0, 'incidencias inesperadas:\n' + describe(incidencias));
    });

    T.it('cada incidencia tiene regla, criterio WCAG, nivel, elemento, selector y mensaje en español', function () {
      var incidencias = chequea('<h1>Vista</h1><img>');
      T.eq(incidencias.length, 1);
      var i = incidencias[0];
      T.eq(i.regla, 'img-alt');
      T.ok(/^1\.1\.1/.test(i.criterioWCAG), 'criterio 1.1.1');
      T.eq(i.nivel, 'A');
      T.ok(i.elemento && i.elemento.localName === 'img', 'elemento img');
      T.ok(/img/.test(i.selector), 'selector con la etiqueta');
      T.ok(/imagen/.test(i.mensaje) && /alt/.test(i.mensaje), 'mensaje explicativo');
    });

    T.it('detecta imágenes sin alt (alt="" y role="presentation" son decorativas)', function () {
      esperaReglas('<img>', ['img-alt']);
      esperaReglas('<img alt="">', []);
      esperaReglas('<img role="presentation">', []);
      esperaReglas('<input type="image">', ['img-alt']);
      esperaReglas('<div role="img"></div>', ['img-nombre']);
      esperaReglas('<div role="img" aria-label="Gráfico de donaciones"></div>', []);
    });

    T.it('detecta SVG con role="img" sin title ni aria-label', function () {
      esperaReglas('<svg role="img" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>', ['svg-nombre']);
      esperaReglas('<svg role="img" aria-label="Hoja" viewBox="0 0 1 1"></svg>', []);
      esperaReglas('<svg role="img" aria-labelledby="a11y-svg-t" viewBox="0 0 1 1"><title id="a11y-svg-t">Hoja</title></svg>', []);
      esperaReglas('<svg aria-hidden="true" role="img" viewBox="0 0 1 1"></svg>', [], 'un SVG oculto se ignora');
    });

    T.it('detecta campos sin <label>; el placeholder no sustituye a la etiqueta', function () {
      esperaReglas('<input type="text">', ['campo-etiqueta']);
      esperaReglas('<input type="text" placeholder="Nombre">', ['campo-etiqueta']);
      esperaReglas('<textarea></textarea>', ['campo-etiqueta']);
      esperaReglas('<select><option>Uno</option></select>', ['campo-etiqueta']);
      esperaReglas('<input type="checkbox">', ['campo-etiqueta']);
      esperaReglas('<div role="textbox" contenteditable="true"></div>', ['campo-etiqueta']);
      esperaReglas('<label for="a11y-c1">Nombre</label><input id="a11y-c1">', []);
      esperaReglas('<label><input type="checkbox"> Acepto la política de privacidad</label>', []);
      esperaReglas('<label for="a11y-c2"></label><input id="a11y-c2">', ['campo-etiqueta'], 'una etiqueta vacía no da nombre');
    });

    T.it('detecta botones sin nombre accesible', function () {
      esperaReglas('<button type="button"></button>', ['boton-nombre']);
      esperaReglas('<button type="button"><span aria-hidden="true">✕</span></button>', ['boton-nombre']);
      esperaReglas('<input type="button">', ['boton-nombre']);
      esperaReglas('<div role="button" tabindex="0"></div>', ['boton-nombre']);
      esperaReglas('<button type="button" aria-label="Cerrar"><span aria-hidden="true">✕</span></button>', []);
      esperaReglas('<button type="button"><img alt="Eliminar donación"></button>', []);
      esperaReglas('<span id="a11y-b1">Exportar CSV</span><button type="button" aria-labelledby="a11y-b1"></button>', []);
      esperaReglas('<button type="button" title="Imprimir"></button>', []);
    });

    T.it('detecta enlaces sin nombre accesible', function () {
      esperaReglas('<a href="#/inicio"></a>', ['enlace-nombre']);
      esperaReglas('<a href="#/inicio"><img alt=""></a>', ['enlace-nombre']);
      esperaReglas('<a href="#/inicio"><img alt="Inicio"></a>', []);
      esperaReglas('<a href="#/inicio" aria-label="Ir a la portada"></a>', []);
      esperaReglas('<a name="ancla"></a>', [], 'un <a> sin href no es un enlace');
    });

    T.it('detecta más de un <h1>', function () {
      esperaReglas('<h1>Uno</h1><h1>Dos</h1>', ['h1-multiple']);
      esperaReglas('<h1>Uno</h1><h1 hidden>Oculto</h1>', [], 'un <h1> oculto no cuenta');
    });

    T.it('detecta saltos de nivel de encabezado', function () {
      esperaReglas('<h1>Título</h1><h3>Sección</h3>', ['salto-encabezado']);
      esperaReglas('<h1>Título</h1><h2>A</h2><h3>A.1</h3><h2>B</h2><h4>B.1.1</h4>', ['salto-encabezado']);
      esperaReglas('<h1>Título</h1><h2>A</h2><h3>A.1</h3><h2>B</h2><h3>B.1</h3>', []);
      esperaReglas('<h1>Título</h1><div role="heading" aria-level="3">Falso h3</div>', ['salto-encabezado']);
    });

    T.it('exigeH1 informa de la ausencia de <h1> solo cuando se pide', function () {
      T.eq(reglas(chequea('<h2>Sin título</h2>')), []);
      T.eq(reglas(chequea('<h2>Sin título</h2>', { exigeH1: true })), ['h1-ausente']);
    });

    T.it('detecta ids duplicados', function () {
      esperaReglas('<p id="a11y-rep">Uno</p><p id="a11y-rep">Dos</p>', ['id-duplicado']);
    });

    T.it('detecta aria-describedby, aria-controls, aria-labelledby y label for que apuntan a ids inexistentes', function () {
      var incidencias = chequea(
        '<label for="a11y-r1">Nombre</label><input id="a11y-r1" aria-describedby="a11y-no-existe">' +
        '<button type="button" aria-controls="a11y-falta" aria-expanded="false">Menú</button>' +
        '<label for="a11y-tampoco">Huérfana</label>');
      T.eq(reglas(incidencias), ['referencia-rota', 'referencia-rota', 'referencia-rota'], describe(incidencias));
      T.ok(/a11y-no-existe/.test(incidencias[0].mensaje), 'el mensaje cita el id inexistente');
      esperaReglas('<input aria-label="Importe" aria-describedby="a11y-ok-1 a11y-ok-2"><p id="a11y-ok-1">Uno</p><p id="a11y-ok-2">Dos</p>', []);
    });

    T.it('ignora elementos ocultos (hidden, aria-hidden="true", display:none)', function () {
      var banco = monta(
        '<h1>Vista</h1>' +
        '<div hidden><img><input type="text"><h1>Otro</h1></div>' +
        '<div aria-hidden="true"><button type="button"></button><h4>Salto</h4></div>' +
        '<div class="a11y-oculto"><a href="#/x"></a></div>' +
        '<p id="a11y-err" hidden></p><input aria-label="Importe" aria-describedby="a11y-err">');
      banco.querySelector('.a11y-oculto').style.display = 'none';
      var incidencias = RS.a11yCheck(banco);
      T.eq(incidencias.length, 0, describe(incidencias));
      // Al volver a mostrarse, el enlace vacío sí se detecta.
      banco.querySelector('.a11y-oculto').style.display = '';
      T.eq(reglas(RS.a11yCheck(banco)), ['enlace-nombre']);
    });

    T.it('comprueba lang en <html> cuando se analiza un documento', function () {
      var sinLang = document.implementation.createHTMLDocument('Prueba');
      sinLang.documentElement.removeAttribute('lang');
      var h1 = sinLang.createElement('h1');
      h1.textContent = 'Título';
      sinLang.body.appendChild(h1);
      T.eq(reglas(RS.a11yCheck(sinLang)), ['html-lang']);
      sinLang.documentElement.setAttribute('lang', 'es');
      T.eq(reglas(RS.a11yCheck(sinLang)), []);
      sinLang.documentElement.setAttribute('lang', 'español');
      T.eq(reglas(RS.a11yCheck(sinLang)), ['html-lang']);
    });

    T.it('calcula el nombre accesible con el orden de prioridad habitual', function () {
      var banco = monta(
        '<span id="a11y-n1">Desde labelledby</span>' +
        '<button id="a11y-b-lb" aria-labelledby="a11y-n1" aria-label="Desde aria-label">Texto</button>' +
        '<button id="a11y-b-al" aria-label="Desde aria-label">Texto</button>' +
        '<button id="a11y-b-tx" title="Título">  Texto   visible </button>' +
        '<button id="a11y-b-ti" title="Título"></button>' +
        '<label for="a11y-i1">Etiqueta for</label><input id="a11y-i1" title="Título">' +
        '<label>Envolvente <input id="a11y-i2"></label>' +
        '<a id="a11y-a1" href="#/x">Ver <img alt="perfil"> <span aria-hidden="true">→</span></a>');
      var n = function (id) { return RS.a11yCheck.nombreAccesible(banco.querySelector('#' + id)); };
      T.eq(n('a11y-b-lb'), 'Desde labelledby');
      T.eq(n('a11y-b-al'), 'Desde aria-label');
      T.eq(n('a11y-b-tx'), 'Texto visible');
      T.eq(n('a11y-b-ti'), 'Título');
      T.eq(n('a11y-i1'), 'Etiqueta for');
      T.eq(n('a11y-i2'), 'Envolvente');
      T.eq(n('a11y-a1'), 'Ver perfil');
    });

    T.it('analiza el subárbol indicado y no el resto de la página', function () {
      var banco = monta('<div class="a11y-zona"><h1>Zona</h1></div><img>');
      T.eq(RS.a11yCheck(banco.querySelector('.a11y-zona')).length, 0);
      T.eq(reglas(RS.a11yCheck(banco)), ['img-alt']);
    });

    T.it('rechaza una raíz que no es un nodo del DOM', function () {
      T.throws(function () { RS.a11yCheck({}); }, TypeError);
    });
  });

  /* ---------------------------------------------------------------
   * Vistas renderizadas
   * --------------------------------------------------------------- */

  /** Parámetros de ejemplo para las rutas con «:id» o «:donacionId», tomados del Store si existe. */
  function parametrosDe(ruta) {
    var params = {};
    Object.keys(ruta.fijos || {}).forEach(function (k) { params[k] = ruta.fijos[k]; });
    var partes = ruta.patron.split('/').filter(function (p) { return p.charAt(0) === ':'; });
    partes.forEach(function (p) {
      var nombre = p.slice(1);
      var valor = 'inexistente';
      try {
        if (nombre === 'id' && RS.store && RS.store.donantes && RS.store.donantes.lista().length) {
          valor = RS.store.donantes.lista()[0].id;
        } else if (nombre === 'donacionId' && RS.store && RS.store.donaciones && RS.store.donaciones.lista().length) {
          valor = RS.store.donaciones.lista()[0].id;
        }
      } catch (e) {
        valor = 'inexistente';
      }
      params[nombre] = valor;
    });
    return params;
  }

  T.suite('Auto-chequeo de accesibilidad › Vistas renderizadas', function () {
    var rutas = (RS.router && RS.router.RUTAS) || [];
    var implementadas = rutas.filter(function (r) {
      return RS.views && typeof RS.views[r.vista] === 'function';
    });
    var pendientes = rutas.filter(function (r) { return implementadas.indexOf(r) < 0; });

    if (!rutas.length) {
      T.it('el router todavía no está disponible: no hay vistas que comprobar', function () {
        T.ok(true);
      });
      return;
    }

    implementadas.forEach(function (ruta) {
      T.it('la vista «' + ruta.titulo + '» (#/' + ruta.patron + ') no tiene incidencias', function () {
        if (RS.store && typeof RS.store.init === 'function') {
          RS.store.init(); // el Runner respalda y restaura localStorage al terminar
        }
        var banco = T.banco();
        RS.views[ruta.vista](banco, parametrosDe(ruta));
        var incidencias = RS.a11yCheck(banco, { exigeH1: true });
        T.eq(incidencias.length, 0, 'incidencias en la vista:\n' + describe(incidencias));
      });
    });

    if (pendientes.length) {
      T.it('vistas pendientes de implementar (se comprobarán cuando existan): ' +
        pendientes.map(function (r) { return '#/' + r.patron; }).join(', '), function () {
        T.ok(true);
      });
    }
  });
})(window.RS);
