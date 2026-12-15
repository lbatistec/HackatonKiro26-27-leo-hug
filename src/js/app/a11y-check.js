/*
 * Auto-chequeo de accesibilidad propio (Req 18.8). Sin librerías externas.
 *
 * Uso desde la consola del navegador (con src/index.html abierto):
 *   RS.a11yCheck()                    → lista de incidencias de todo el documento
 *   RS.a11yCheck(nodo)                → solo el subárbol de «nodo»
 *   RS.a11yCheck.informa()            → además, la muestra en la consola como tabla
 *   RS.a11yCheck.nombreAccesible(el)  → nombre accesible calculado de un elemento
 * Abriendo index.html?a11y=1 se muestra, además, un resumen accesible al final de la
 * página que se actualiza en cada cambio de vista (desactivado por defecto).
 *
 * Cada incidencia es un objeto:
 *   { regla, criterioWCAG, nivel, elemento, selector, mensaje }
 *
 * Reglas comprobadas (todas de nivel A en WCAG 2.1):
 *   html-lang            <html> sin atributo lang válido (3.1.1)
 *   img-alt              <img>, <input type="image"> o <area> sin alt (1.1.1)
 *   img-nombre           elemento con role="img" sin nombre accesible (1.1.1)
 *   svg-nombre           <svg role="img"> sin <title>, aria-label ni aria-labelledby (1.1.1)
 *   campo-etiqueta       campo de formulario sin <label> ni nombre accesible (1.3.1, 4.1.2)
 *   boton-nombre         botón sin nombre accesible (4.1.2)
 *   enlace-nombre        enlace sin nombre accesible (2.4.4, 4.1.2)
 *   h1-multiple          más de un <h1> (1.3.1)
 *   h1-ausente           ningún <h1> (solo si se pide con opciones.exigeH1)
 *   salto-encabezado     se salta un nivel de encabezado, p. ej. de <h1> a <h3> (1.3.1)
 *   id-duplicado         dos o más elementos con el mismo id (4.1.1)
 *   referencia-rota      aria-labelledby, aria-describedby, aria-controls, aria-owns,
 *                        aria-activedescendant, aria-errormessage, aria-details o
 *                        <label for> apuntan a un id inexistente (1.3.1, 4.1.2)
 *
 * Se ignoran los elementos ocultos: con atributo hidden, aria-hidden="true",
 * display:none o visibility:hidden (propios o heredados), y el panel del propio chequeo.
 * Es una comprobación automática parcial: no sustituye a la checklist manual de src/README.md.
 */
(function (RS) {
  'use strict';

  var ATRIBUTO_IGNORAR = 'data-a11y-ignorar';

  var REGLAS = {
    'html-lang': { criterio: '3.1.1 Idioma de la página', nivel: 'A' },
    'img-alt': { criterio: '1.1.1 Contenido no textual', nivel: 'A' },
    'img-nombre': { criterio: '1.1.1 Contenido no textual', nivel: 'A' },
    'svg-nombre': { criterio: '1.1.1 Contenido no textual', nivel: 'A' },
    'campo-etiqueta': { criterio: '1.3.1 Información y relaciones; 4.1.2 Nombre, función, valor', nivel: 'A' },
    'boton-nombre': { criterio: '4.1.2 Nombre, función, valor', nivel: 'A' },
    'enlace-nombre': { criterio: '2.4.4 Propósito de los enlaces; 4.1.2 Nombre, función, valor', nivel: 'A' },
    'h1-multiple': { criterio: '1.3.1 Información y relaciones', nivel: 'A' },
    'h1-ausente': { criterio: '1.3.1 Información y relaciones; 2.4.6 Encabezados y etiquetas', nivel: 'AA' },
    'salto-encabezado': { criterio: '1.3.1 Información y relaciones', nivel: 'A' },
    'id-duplicado': { criterio: '4.1.1 Procesamiento', nivel: 'A' },
    'referencia-rota': { criterio: '1.3.1 Información y relaciones; 4.1.2 Nombre, función, valor', nivel: 'A' }
  };

  var ATRIBUTOS_REFERENCIA = [
    'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns',
    'aria-activedescendant', 'aria-errormessage', 'aria-details', 'aria-flowto'
  ];

  // Roles cuyo nombre puede salir de su contenido (subconjunto de la especificación accname).
  var ROLES_NOMBRE_CONTENIDO = {
    button: true, link: true, heading: true, cell: true, columnheader: true, rowheader: true,
    gridcell: true, menuitem: true, menuitemcheckbox: true, menuitemradio: true, option: true,
    tab: true, treeitem: true, tooltip: true, checkbox: true, radio: true, switch: true, row: true
  };

  var ROLES_CAMPO = {
    textbox: true, searchbox: true, combobox: true, listbox: true, checkbox: true, radio: true,
    switch: true, slider: true, spinbutton: true
  };

  var TIPOS_INPUT_SIN_ETIQUETA = { hidden: true, submit: true, reset: true, button: true, image: true };

  /* ---------------------------------------------------------------
   * Utilidades
   * --------------------------------------------------------------- */

  function limpiaEspacios(texto) {
    return String(texto || '').replace(/\s+/g, ' ').trim();
  }

  function etiqueta(el) {
    return el.localName ? el.localName.toLowerCase() : String(el.nodeName || '').toLowerCase();
  }

  function rolDe(el) {
    var rol = el.getAttribute && el.getAttribute('role');
    return rol ? limpiaEspacios(rol).split(' ')[0].toLowerCase() : '';
  }

  function documentoDe(nodo) {
    return nodo.nodeType === 9 ? nodo : nodo.ownerDocument;
  }

  function porId(doc, id) {
    if (!id) {
      return null;
    }
    if (typeof doc.getElementById === 'function') {
      return doc.getElementById(id);
    }
    return null;
  }

  /** Busca un id primero en el documento y, si la raíz está desconectada, dentro de ella. */
  function buscaId(raiz, id) {
    var doc = documentoDe(raiz);
    var encontrado = porId(doc, id);
    if (!encontrado && (raiz.nodeType === 1 || raiz.nodeType === 11) && typeof raiz.querySelectorAll === 'function') {
      var todos = raiz.querySelectorAll('[id]');
      for (var i = 0; i < todos.length; i++) {
        if (todos[i].id === id) {
          return todos[i];
        }
      }
      if (raiz.id === id) {
        return raiz;
      }
    }
    return encontrado;
  }

  /**
   * ¿Está oculto el elemento para las tecnologías de apoyo?
   * hidden / aria-hidden="true" (propios o de un ancestro), display:none o visibility:hidden.
   */
  function estaOculto(el) {
    if (!el || el.nodeType !== 1) {
      return false;
    }
    if (el.closest && el.closest('[hidden], [aria-hidden="true"], template')) {
      return true;
    }
    var doc = el.ownerDocument;
    var vista = doc && doc.defaultView;
    // Los estilos calculados solo son fiables en elementos conectados a un documento con ventana.
    if (!vista || !el.isConnected) {
      return false;
    }
    if (typeof el.checkVisibility === 'function') {
      return !el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
    }
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var estilo = vista.getComputedStyle(n);
      if (estilo.display === 'none') {
        return true;
      }
      if (n === el && estilo.visibility === 'hidden') {
        return true;
      }
    }
    return false;
  }

  function enPanelIgnorado(el) {
    return Boolean(el.closest && el.closest('[' + ATRIBUTO_IGNORAR + ']'));
  }

  /** Selector CSS legible para localizar el elemento (no necesariamente único). */
  function selectorDe(el) {
    if (!el || el.nodeType !== 1) {
      return '';
    }
    var partes = [];
    var n = el;
    var profundidad = 0;
    while (n && n.nodeType === 1 && profundidad < 5) {
      var parte = etiqueta(n);
      if (n.id) {
        parte += '#' + (window.CSS && CSS.escape ? CSS.escape(n.id) : n.id);
        partes.unshift(parte);
        break;
      }
      var clases = typeof n.className === 'string' ? limpiaEspacios(n.className) : '';
      if (clases) {
        parte += '.' + clases.split(' ').slice(0, 2).join('.');
      }
      var padre = n.parentElement;
      if (padre) {
        var iguales = Array.prototype.filter.call(padre.children, function (h) {
          return h.localName === n.localName;
        });
        if (iguales.length > 1) {
          parte += ':nth-of-type(' + (iguales.indexOf(n) + 1) + ')';
        }
      }
      partes.unshift(parte);
      if (etiqueta(n) === 'body' || etiqueta(n) === 'html') {
        break;
      }
      n = padre;
      profundidad++;
    }
    return partes.join(' > ');
  }

  /* ---------------------------------------------------------------
   * Nombre accesible (aproximación razonable de accname 1.2)
   * --------------------------------------------------------------- */

  function etiquetasDe(control) {
    var lista = [];
    if (control.labels && control.labels.length) {
      lista = Array.prototype.slice.call(control.labels);
    } else {
      // Respaldo para elementos fuera de un documento renderizado.
      var envolvente = control.closest && control.closest('label');
      if (envolvente) {
        lista.push(envolvente);
      }
      if (control.id) {
        var raiz = control.getRootNode ? control.getRootNode() : documentoDe(control);
        if (raiz && raiz.querySelectorAll) {
          Array.prototype.forEach.call(raiz.querySelectorAll('label[for]'), function (l) {
            if (l.getAttribute('for') === control.id && lista.indexOf(l) < 0) {
              lista.push(l);
            }
          });
        }
      }
    }
    return lista;
  }

  function textoDeHijos(el, ctx) {
    var trozos = [];
    for (var hijo = el.firstChild; hijo; hijo = hijo.nextSibling) {
      if (hijo.nodeType === 3) {
        trozos.push(hijo.nodeValue);
      } else if (hijo.nodeType === 1) {
        if (ctx.excluir && ctx.excluir === hijo) {
          continue;
        }
        trozos.push(' ' + calculaNombre(hijo, ctx, true) + ' ');
      }
    }
    return limpiaEspacios(trozos.join(''));
  }

  function valorDeControlIncrustado(el) {
    var t = etiqueta(el);
    if (t === 'input' && !TIPOS_INPUT_SIN_ETIQUETA[(el.type || '').toLowerCase()]) {
      return el.value || '';
    }
    if (t === 'select') {
      var opcion = el.options && el.options[el.selectedIndex];
      return opcion ? opcion.textContent : '';
    }
    if (t === 'textarea') {
      return el.value || '';
    }
    return null;
  }

  /**
   * Calcula el nombre accesible.
   * recursivo: true cuando se recorre el contenido de otro elemento o una referencia.
   */
  function calculaNombre(el, ctx, recursivo) {
    if (!el || el.nodeType !== 1) {
      return '';
    }
    if (ctx.visitados.indexOf(el) >= 0) {
      return '';
    }
    ctx.visitados.push(el);

    // Paso 2A: los nodos ocultos no aportan nombre, salvo que se lleguen por referencia directa.
    if (recursivo && !ctx.porReferencia && estaOculto(el)) {
      return '';
    }
    var t = etiqueta(el);
    var rol = rolDe(el);

    // Paso 2B: aria-labelledby (no se sigue de forma encadenada).
    var ids = el.getAttribute('aria-labelledby');
    if (ids && !ctx.enLabelledby) {
      var partes = limpiaEspacios(ids).split(' ').map(function (id) {
        var ref = buscaId(ctx.raiz, id);
        if (!ref) {
          return '';
        }
        var sub = { raiz: ctx.raiz, visitados: [], enLabelledby: true, porReferencia: true };
        return textoDeHijosOPropio(ref, sub);
      }).filter(Boolean);
      if (partes.length) {
        return limpiaEspacios(partes.join(' '));
      }
    }

    // Paso 2C (control incrustado dentro de otra etiqueta): su valor.
    if (recursivo) {
      var valor = valorDeControlIncrustado(el);
      if (valor !== null) {
        return limpiaEspacios(valor);
      }
    }

    // Paso 2D: aria-label.
    var ariaLabel = limpiaEspacios(el.getAttribute('aria-label'));
    if (ariaLabel) {
      return ariaLabel;
    }

    // Paso 2E: atributos y elementos nativos.
    var nativo = nombreNativo(el, t, ctx);
    if (nativo) {
      return nativo;
    }

    // Paso 2F: contenido, para roles que lo permiten o al recorrer recursivamente.
    var desdeContenido = recursivo || ROLES_NOMBRE_CONTENIDO[rol] ||
      t === 'button' || (t === 'a' && el.hasAttribute('href')) || /^h[1-6]$/.test(t) ||
      t === 'summary' || t === 'label' || t === 'legend' || t === 'caption' ||
      t === 'td' || t === 'th' || t === 'option';
    if (desdeContenido && t !== 'svg' && t !== 'img') {
      var contenido = textoDeHijos(el, ctx);
      if (contenido) {
        return contenido;
      }
    }

    // Paso 2I: title.
    var titulo = limpiaEspacios(el.getAttribute('title'));
    if (titulo) {
      return titulo;
    }
    return '';
  }

  function textoDeHijosOPropio(el, ctx) {
    var ariaLabel = limpiaEspacios(el.getAttribute('aria-label'));
    if (ariaLabel) {
      return ariaLabel;
    }
    return calculaNombre(el, ctx, true);
  }

  function nombreNativo(el, t, ctx) {
    var tipo = (el.getAttribute('type') || '').toLowerCase();
    if (t === 'input') {
      if (tipo === 'image') {
        return limpiaEspacios(el.getAttribute('alt')) || limpiaEspacios(el.getAttribute('value'));
      }
      if (tipo === 'submit' || tipo === 'reset' || tipo === 'button') {
        var valor = limpiaEspacios(el.getAttribute('value'));
        if (valor) {
          return valor;
        }
        if (tipo === 'submit') {
          return 'Enviar';
        }
        if (tipo === 'reset') {
          return 'Restablecer';
        }
        return '';
      }
    }
    if (t === 'input' || t === 'select' || t === 'textarea' || t === 'button' ||
        t === 'meter' || t === 'progress' || t === 'output') {
      var textos = etiquetasDe(el).map(function (l) {
        var sub = { raiz: ctx.raiz, visitados: ctx.visitados.slice(), excluir: el, porReferencia: false };
        return textoDeHijos(l, sub);
      }).filter(Boolean);
      if (textos.length) {
        return limpiaEspacios(textos.join(' '));
      }
    }
    if (t === 'img' || t === 'area') {
      var alt = el.getAttribute('alt');
      if (alt !== null) {
        return limpiaEspacios(alt);
      }
    }
    if (t === 'svg') {
      var tituloSvg = null;
      for (var h = el.firstElementChild; h; h = h.nextElementSibling) {
        if (etiqueta(h) === 'title') {
          tituloSvg = h;
          break;
        }
      }
      if (tituloSvg) {
        return limpiaEspacios(tituloSvg.textContent);
      }
    }
    if (t === 'fieldset') {
      var leyenda = el.querySelector(':scope > legend');
      if (leyenda) {
        return textoDeHijos(leyenda, ctx);
      }
    }
    if (t === 'table') {
      var titulo = el.querySelector(':scope > caption');
      if (titulo) {
        return textoDeHijos(titulo, ctx);
      }
    }
    if (t === 'figure') {
      var pie = el.querySelector(':scope > figcaption');
      if (pie) {
        return textoDeHijos(pie, ctx);
      }
    }
    return '';
  }

  /** Nombre accesible de un elemento (cadena vacía si no tiene). */
  function nombreAccesible(el) {
    if (!el || el.nodeType !== 1) {
      return '';
    }
    var raiz = documentoDe(el);
    return calculaNombre(el, { raiz: el.isConnected ? raiz : el.getRootNode(), visitados: [] }, false);
  }

  /* ---------------------------------------------------------------
   * Reglas
   * --------------------------------------------------------------- */

  function creaIncidencia(regla, el, mensaje) {
    var def = REGLAS[regla];
    return {
      regla: regla,
      criterioWCAG: def.criterio,
      nivel: def.nivel,
      elemento: el || null,
      selector: selectorDe(el),
      mensaje: mensaje
    };
  }

  function nivelEncabezado(el) {
    var t = etiqueta(el);
    if (/^h[1-6]$/.test(t)) {
      var nivelAria = parseInt(el.getAttribute('aria-level'), 10);
      return rolDe(el) && rolDe(el) !== 'heading' ? 0 : (nivelAria >= 1 ? nivelAria : parseInt(t.charAt(1), 10));
    }
    if (rolDe(el) === 'heading') {
      var n = parseInt(el.getAttribute('aria-level'), 10);
      return n >= 1 ? n : 2;
    }
    return 0;
  }

  function describeCampo(el) {
    var t = etiqueta(el);
    var nombre = el.getAttribute('name');
    var desc = '<' + t + (t === 'input' ? ' type="' + ((el.getAttribute('type') || 'text').toLowerCase()) + '"' : '') + '>';
    return nombre ? desc + ' (name="' + nombre + '")' : desc;
  }

  function esCampo(el) {
    var t = etiqueta(el);
    var rol = rolDe(el);
    if (t === 'input') {
      return !TIPOS_INPUT_SIN_ETIQUETA[(el.getAttribute('type') || 'text').toLowerCase()];
    }
    if (t === 'select' || t === 'textarea') {
      return true;
    }
    return Boolean(ROLES_CAMPO[rol]);
  }

  function esBoton(el) {
    var t = etiqueta(el);
    var tipo = (el.getAttribute('type') || '').toLowerCase();
    if (rolDe(el) === 'button') {
      return true;
    }
    if (rolDe(el)) {
      return false;
    }
    return t === 'button' || (t === 'input' && (tipo === 'submit' || tipo === 'reset' || tipo === 'button'));
  }

  function esEnlace(el) {
    if (rolDe(el) === 'link') {
      return true;
    }
    if (rolDe(el)) {
      return false;
    }
    return (etiqueta(el) === 'a' || etiqueta(el) === 'area') && el.hasAttribute('href');
  }

  function compruebaLang(doc, lista) {
    var html = doc.documentElement;
    if (!html) {
      return;
    }
    var lang = limpiaEspacios(html.getAttribute('lang'));
    if (!lang) {
      lista.push(creaIncidencia('html-lang', html, 'El elemento <html> no declara el idioma de la página (atributo lang, p. ej. lang="es").'));
    } else if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang)) {
      lista.push(creaIncidencia('html-lang', html, 'El atributo lang="' + lang + '" de <html> no es un código de idioma válido (p. ej. "es").'));
    }
  }

  function compruebaIds(elementos, lista) {
    var vistos = {};
    elementos.forEach(function (el) {
      var id = el.getAttribute('id');
      if (id === null || id === '') {
        return;
      }
      (vistos[id] = vistos[id] || []).push(el);
    });
    Object.keys(vistos).forEach(function (id) {
      if (vistos[id].length > 1) {
        lista.push(creaIncidencia('id-duplicado', vistos[id][1],
          'El id «' + id + '» está repetido en ' + vistos[id].length + ' elementos; los id deben ser únicos.'));
      }
    });
  }

  function compruebaReferencias(el, raiz, lista) {
    ATRIBUTOS_REFERENCIA.forEach(function (atributo) {
      var valor = el.getAttribute(atributo);
      if (valor === null) {
        return;
      }
      limpiaEspacios(valor).split(' ').filter(Boolean).forEach(function (id) {
        if (!buscaId(raiz, id)) {
          lista.push(creaIncidencia('referencia-rota', el,
            'El atributo ' + atributo + ' apunta al id «' + id + '», que no existe en la página.'));
        }
      });
    });
    if (etiqueta(el) === 'label' && el.hasAttribute('for')) {
      var destino = el.getAttribute('for');
      if (!destino || !buscaId(raiz, destino)) {
        lista.push(creaIncidencia('referencia-rota', el,
          'La etiqueta <label for="' + destino + '"> apunta a un campo inexistente.'));
      }
    }
  }

  function compruebaElemento(el, raiz, lista) {
    var t = etiqueta(el);
    var rol = rolDe(el);
    var esDecorativo = rol === 'presentation' || rol === 'none';

    // Imágenes.
    if (t === 'img' && !esDecorativo) {
      if (!el.hasAttribute('alt') && !nombreAccesible(el)) {
        lista.push(creaIncidencia('img-alt', el,
          'La imagen' + (el.getAttribute('src') ? ' «' + el.getAttribute('src') + '»' : '') +
          ' no tiene atributo alt. Describe su contenido o usa alt="" si es decorativa.'));
      }
    } else if (t === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'image') {
      if (!nombreAccesible(el)) {
        lista.push(creaIncidencia('img-alt', el, 'El botón de imagen <input type="image"> no tiene texto alternativo (alt).'));
      }
    } else if (t === 'area' && el.hasAttribute('href') && !el.hasAttribute('alt') && !nombreAccesible(el)) {
      lista.push(creaIncidencia('img-alt', el, 'La zona de mapa de imagen <area> no tiene texto alternativo (alt).'));
    } else if (t === 'svg' && rol === 'img') {
      if (!nombreAccesible(el)) {
        lista.push(creaIncidencia('svg-nombre', el,
          'El gráfico <svg role="img"> no tiene nombre accesible: añade un <title> como primer hijo, aria-label o aria-labelledby.'));
      }
    } else if (rol === 'img' && !nombreAccesible(el)) {
      lista.push(creaIncidencia('img-nombre', el, 'El elemento con role="img" no tiene nombre accesible (aria-label o aria-labelledby).'));
    }

    // Campos de formulario.
    if (esCampo(el) && !nombreAccesible(el)) {
      lista.push(creaIncidencia('campo-etiqueta', el,
        'El campo ' + describeCampo(el) + ' no tiene <label> asociado (for/id o etiqueta envolvente) ni nombre accesible. El placeholder no sustituye a la etiqueta.'));
    }

    // Botones.
    if (esBoton(el) && !nombreAccesible(el)) {
      lista.push(creaIncidencia('boton-nombre', el,
        'El botón no tiene nombre accesible: añade texto visible, aria-label o aria-labelledby (un icono con aria-hidden no cuenta).'));
    }

    // Enlaces.
    if (esEnlace(el) && !nombreAccesible(el)) {
      lista.push(creaIncidencia('enlace-nombre', el,
        'El enlace' + (el.getAttribute('href') ? ' a «' + el.getAttribute('href') + '»' : '') +
        ' no tiene nombre accesible: añade texto, alt en su imagen o aria-label.'));
    }

    compruebaReferencias(el, raiz, lista);
  }

  function compruebaEncabezados(encabezados, opciones, lista) {
    var h1 = encabezados.filter(function (e) { return e.nivel === 1; });
    if (h1.length > 1) {
      h1.slice(1).forEach(function (e) {
        lista.push(creaIncidencia('h1-multiple', e.el,
          'Hay ' + h1.length + ' encabezados de nivel 1 (<h1>); cada vista debe tener uno solo.'));
      });
    }
    if (h1.length === 0 && opciones.exigeH1) {
      lista.push(creaIncidencia('h1-ausente', opciones.raizElemento,
        'No hay ningún encabezado de nivel 1 (<h1>); cada vista debe tener uno.'));
    }
    var anterior = 0;
    encabezados.forEach(function (e) {
      if (anterior && e.nivel > anterior + 1) {
        lista.push(creaIncidencia('salto-encabezado', e.el,
          'Salto de nivel de encabezado: de <h' + anterior + '> a <h' + e.nivel + '> («' +
          limpiaEspacios(e.el.textContent).slice(0, 60) + '»). No te saltes niveles.'));
      }
      anterior = e.nivel;
    });
  }

  /**
   * Ejecuta el auto-chequeo.
   * raiz: Document o Element (por defecto, document).
   * opciones.exigeH1: comprueba también que haya un <h1> (por defecto, solo si raiz es el documento).
   * Devuelve un array de incidencias (vacío si no se detecta ninguna).
   */
  function a11yCheck(raiz, opciones) {
    raiz = raiz || document;
    opciones = opciones || {};
    if (!raiz || (raiz.nodeType !== 1 && raiz.nodeType !== 9 && raiz.nodeType !== 11)) {
      throw new TypeError('RS.a11yCheck: la raíz debe ser un documento o un elemento del DOM.');
    }
    var doc = documentoDe(raiz);
    var esDocumento = raiz.nodeType === 9;
    var config = {
      exigeH1: opciones.exigeH1 === undefined ? esDocumento : Boolean(opciones.exigeH1),
      raizElemento: esDocumento ? doc.documentElement : raiz
    };
    var lista = [];

    if (esDocumento || raiz === doc.documentElement) {
      compruebaLang(doc, lista);
    }

    var todos = Array.prototype.slice.call(raiz.querySelectorAll('*'));
    if (raiz.nodeType === 1) {
      todos.unshift(raiz);
    }
    todos = todos.filter(function (el) { return !enPanelIgnorado(el); });

    // Los id se comprueban en todos los elementos (también ocultos): una referencia puede apuntar a ellos.
    compruebaIds(todos, lista);

    var encabezados = [];
    todos.forEach(function (el) {
      if (estaOculto(el)) {
        return;
      }
      compruebaElemento(el, raiz, lista);
      var nivel = nivelEncabezado(el);
      if (nivel) {
        encabezados.push({ el: el, nivel: nivel });
      }
    });
    compruebaEncabezados(encabezados, config, lista);
    return lista;
  }

  /** Texto de resumen («N incidencias de accesibilidad: …»). */
  function resumen(incidencias) {
    if (!incidencias.length) {
      return 'Auto-chequeo de accesibilidad: no se han detectado incidencias.';
    }
    var porRegla = {};
    incidencias.forEach(function (i) { porRegla[i.regla] = (porRegla[i.regla] || 0) + 1; });
    return 'Auto-chequeo de accesibilidad: ' + incidencias.length +
      (incidencias.length === 1 ? ' incidencia' : ' incidencias') + ' (' +
      Object.keys(porRegla).map(function (r) { return r + ': ' + porRegla[r]; }).join(', ') + ').';
  }

  /** Ejecuta el chequeo y lo muestra en la consola. Devuelve las incidencias. */
  function informa(raiz, opciones) {
    var incidencias = a11yCheck(raiz, opciones);
    if (window.console) {
      console.info(resumen(incidencias));
      if (incidencias.length && console.table) {
        console.table(incidencias.map(function (i) {
          return { regla: i.regla, criterioWCAG: i.criterioWCAG, nivel: i.nivel, selector: i.selector, mensaje: i.mensaje };
        }));
      }
    }
    return incidencias;
  }

  /* ---------------------------------------------------------------
   * Panel opcional (?a11y=1)
   * --------------------------------------------------------------- */

  var panel = null;

  function creaNodo(tag, clase, texto) {
    var n = document.createElement(tag);
    if (clase) {
      n.className = clase;
    }
    if (texto !== undefined) {
      n.textContent = texto;
    }
    return n;
  }

  function pintaPanel() {
    var incidencias = a11yCheck(document);
    if (!panel) {
      panel = creaNodo('aside', 'aviso aviso--info a11y-panel');
      panel.setAttribute(ATRIBUTO_IGNORAR, '');
      panel.setAttribute('aria-labelledby', 'a11y-panel-titulo');
      document.body.appendChild(panel);
    }
    while (panel.firstChild) {
      panel.removeChild(panel.firstChild);
    }
    panel.className = 'aviso a11y-panel ' + (incidencias.length ? 'aviso--error' : 'aviso--exito');
    var titulo = creaNodo('h2', '', 'Auto-chequeo de accesibilidad');
    titulo.id = 'a11y-panel-titulo';
    var estado = creaNodo('p', '', resumen(incidencias));
    estado.setAttribute('role', 'status');
    panel.appendChild(titulo);
    panel.appendChild(estado);
    if (incidencias.length) {
      var ul = creaNodo('ul');
      incidencias.forEach(function (i) {
        var li = creaNodo('li');
        li.appendChild(creaNodo('strong', '', i.regla + ' (WCAG ' + i.criterioWCAG + ', nivel ' + i.nivel + '): '));
        li.appendChild(document.createTextNode(i.mensaje + ' '));
        li.appendChild(creaNodo('code', '', i.selector));
        ul.appendChild(li);
      });
      panel.appendChild(ul);
    }
    informa(document);
  }

  function activadoPorUrl() {
    try {
      return new URLSearchParams(window.location.search).get('a11y') === '1';
    } catch (e) {
      return false;
    }
  }

  function programaPanel() {
    // Se espera a que el router haya pintado la vista.
    setTimeout(pintaPanel, 100);
  }

  if (typeof window !== 'undefined' && window.document && activadoPorUrl()) {
    if (document.readyState === 'complete') {
      programaPanel();
    } else {
      window.addEventListener('load', programaPanel);
    }
    window.addEventListener('hashchange', programaPanel);
  }

  a11yCheck.nombreAccesible = nombreAccesible;
  a11yCheck.estaOculto = estaOculto;
  a11yCheck.resumen = resumen;
  a11yCheck.informa = informa;
  a11yCheck.REGLAS = REGLAS;
  a11yCheck.ATRIBUTO_IGNORAR = ATRIBUTO_IGNORAR;

  RS.a11yCheck = a11yCheck;
})(window.RS);
