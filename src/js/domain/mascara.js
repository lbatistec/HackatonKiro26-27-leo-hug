/*
 * Dominio: enmascarado de datos personales en listados (Req 3.2, 3.3).
 *
 * Funciones puras, sin DOM. Se usan solo para mostrar; los datos completos se
 * conservan en el Store y la búsqueda se hace sobre ellos (Req 3.6).
 *
 * API (window.RS.mascara):
 *   nif(nif)     -> "****5678A"   (4 últimos dígitos + carácter de control; resto, asteriscos)
 *   email(email) -> "l*****@example.org" (primer carácter del usuario + asteriscos + dominio)
 */
(function (RS) {
  'use strict';

  // Número fijo de asteriscos del email: no revela la longitud del usuario.
  var ASTERISCOS_EMAIL = '*****';
  // Caracteres visibles al final del NIF: 4 dígitos + carácter de control.
  var VISIBLES_NIF = 5;

  function repite(car, n) {
    var s = '';
    for (var i = 0; i < n; i++) s += car;
    return s;
  }

  /**
   * Normalización local (equivalente a RS.nif.normaliza) para no depender
   * del orden de carga: quita el sufijo de demostración, espacios y guiones,
   * y pasa a mayúsculas.
   */
  function normalizaNif(txt) {
    return String(txt)
      .replace(/\s*-\s*FICTICIO\s*$/i, '')
      .replace(/[\s\u00A0-]+/g, '')
      .toUpperCase();
  }

  /**
   * Enmascara un NIF conservando su longitud: los 5 últimos caracteres
   * (4 dígitos + control) visibles y el resto como asteriscos.
   * Si el valor es demasiado corto para ocultar algo, se oculta entero.
   * @param {string} valor
   * @returns {string}
   */
  function nif(valor) {
    if (valor === null || valor === undefined) return '';
    var s = normalizaNif(valor);
    if (s.length <= VISIBLES_NIF) return repite('*', s.length);
    return repite('*', s.length - VISIBLES_NIF) + s.slice(-VISIBLES_NIF);
  }

  /**
   * Enmascara un email: primer carácter del usuario, asteriscos y dominio completo.
   * Si no tiene «@», se oculta por completo.
   * @param {string} valor
   * @returns {string}
   */
  function email(valor) {
    if (valor === null || valor === undefined) return '';
    var s = String(valor).trim();
    if (s === '') return '';
    var arroba = s.lastIndexOf('@');
    if (arroba === -1) return ASTERISCOS_EMAIL;
    var usuario = s.slice(0, arroba);
    var dominio = s.slice(arroba + 1);
    return usuario.charAt(0) + ASTERISCOS_EMAIL + '@' + dominio;
  }

  RS.mascara = {
    nif: nif,
    email: email
  };
})(window.RS);
