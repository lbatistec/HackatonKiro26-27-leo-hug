/*
 * Utilidades DOM seguras (Req 18.5).
 *
 * Toda la interfaz se construye con estas funciones: el texto se asigna siempre
 * con textContent o nodos de texto, nunca con innerHTML, de modo que los datos
 * introducidos por las personas usuarias (o importados) no se interpretan como HTML.
 *
 * API: RS.dom.el(tag, props?, hijos?), RS.dom.setText(nodo, texto),
 *      RS.dom.limpia(nodo), RS.dom.anade(padre, hijos), RS.dom.uid(prefijo?)
 */
(function (RS) {
  'use strict';

  // Propiedades que se asignan como propiedad del elemento (no como atributo).
  var PROPIEDADES_BOOLEANAS = {
    hidden: true, disabled: true, checked: true, selected: true,
    required: true, readOnly: true, multiple: true, open: true
  };
  var PROPIEDADES_VALOR = { value: true };

  // Claves prohibidas: abrirían la puerta a inyectar HTML o código.
  var PROHIBIDAS = { innerHTML: true, outerHTML: true, insertAdjacentHTML: true, style: true, srcdoc: true };

  // Atributos que contienen URL: solo se aceptan rutas relativas, #hash, blob:, http(s) y mailto.
  var ATRIBUTOS_URL = { href: true, src: true, action: true, formaction: true, xlink_href: true };
  var ESQUEMA_PELIGROSO = /^\s*(javascript|data|vbscript)\s*:/i;

  var contadorId = 0;

  /** Genera un identificador único en el documento, útil para for/id y aria-*. */
  function uid(prefijo) {
    contadorId += 1;
    return (prefijo || 'rs') + '-' + contadorId;
  }

  /** Asigna el texto de un nodo sin interpretar HTML. null/undefined → cadena vacía. */
  function setText(nodo, texto) {
    nodo.textContent = (texto === null || texto === undefined) ? '' : String(texto);
    return nodo;
  }

  /** Elimina todos los hijos de un nodo. */
  function limpia(nodo) {
    while (nodo.firstChild) {
      nodo.removeChild(nodo.firstChild);
    }
    return nodo;
  }

  /**
   * Añade hijos a un nodo. Admite cadenas y números (como nodos de texto),
   * nodos DOM y arrays anidados; ignora null, undefined y false.
   */
  function anade(padre, hijos) {
    if (hijos === null || hijos === undefined || hijos === false) {
      return padre;
    }
    if (Array.isArray(hijos)) {
      for (var i = 0; i < hijos.length; i++) {
        anade(padre, hijos[i]);
      }
      return padre;
    }
    if (typeof hijos === 'string' || typeof hijos === 'number') {
      padre.appendChild(document.createTextNode(String(hijos)));
      return padre;
    }
    if (hijos && typeof hijos.nodeType === 'number') {
      padre.appendChild(hijos);
      return padre;
    }
    // Cualquier otro valor se muestra como texto, nunca como HTML.
    padre.appendChild(document.createTextNode(String(hijos)));
    return padre;
  }

  /**
   * Crea un elemento de forma segura.
   *
   * props admite:
   *  - class / clase: clases CSS (cadena o array)
   *  - texto / text: contenido de texto (textContent)
   *  - on: { evento: manejador }
   *  - data: { clave: valor } → data-clave
   *  - hidden, disabled, checked, selected, required, readOnly, multiple, value: como propiedad
   *  - cualquier otro atributo (id, for, type, href, aria-*, role…): con setAttribute
   * Los valores null, undefined y false se ignoran (salvo en las propiedades booleanas).
   */
  function el(tag, props, hijos) {
    var nodo = document.createElement(tag);
    props = props || {};

    Object.keys(props).forEach(function (clave) {
      var valor = props[clave];

      if (PROHIBIDAS[clave]) {
        throw new Error('RS.dom.el: la propiedad «' + clave + '» no está permitida');
      }
      if (/^on[a-z]+$/i.test(clave)) {
        throw new Error('RS.dom.el: usa la clave «on» para los eventos, no «' + clave + '»');
      }

      if (clave === 'class' || clave === 'clase') {
        if (valor) {
          nodo.className = Array.isArray(valor) ? valor.filter(Boolean).join(' ') : String(valor);
        }
        return;
      }
      if (clave === 'texto' || clave === 'text') {
        setText(nodo, valor);
        return;
      }
      if (clave === 'on') {
        Object.keys(valor || {}).forEach(function (evento) {
          nodo.addEventListener(evento, valor[evento]);
        });
        return;
      }
      if (clave === 'data') {
        Object.keys(valor || {}).forEach(function (k) {
          if (valor[k] !== null && valor[k] !== undefined) {
            nodo.dataset[k] = String(valor[k]);
          }
        });
        return;
      }
      if (PROPIEDADES_BOOLEANAS[clave]) {
        nodo[clave] = Boolean(valor);
        return;
      }
      if (PROPIEDADES_VALOR[clave]) {
        nodo[clave] = (valor === null || valor === undefined) ? '' : String(valor);
        return;
      }
      if (valor === null || valor === undefined || valor === false) {
        return;
      }
      var texto = String(valor);
      if (ATRIBUTOS_URL[clave] && ESQUEMA_PELIGROSO.test(texto)) {
        throw new Error('RS.dom.el: URL no permitida en «' + clave + '»');
      }
      nodo.setAttribute(clave, texto);
    });

    anade(nodo, hijos);
    return nodo;
  }

  RS.dom = {
    el: el,
    setText: setText,
    limpia: limpia,
    anade: anade,
    uid: uid
  };
})(window.RS);
