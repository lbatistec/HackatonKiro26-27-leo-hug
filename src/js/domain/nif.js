/*
 * Validación y normalización del NIF (RS.nif).
 *
 * Funciones puras, sin DOM ni almacenamiento.
 *  - DNI: 8 dígitos + letra de control (Req 2.7).
 *  - NIE: X, Y o Z + 7 dígitos + letra de control (Req 2.7).
 *  - CIF (NIF de persona jurídica): letra de organización + 7 dígitos +
 *    carácter de control, que según la letra de organización es un dígito,
 *    una letra o cualquiera de los dos (Req 2.7, 1.6).
 *  - Normalización: mayúsculas, sin espacios ni guiones y sin el Sufijo de
 *    demostración « - FICTICIO» (Req 2.13).
 *  - Valor reservado de demostración «G00000000 - FICTICIO»: su parte
 *    G00000000 tiene formato y carácter de control válidos (Req 1.9).
 *
 * Los mensajes de error distinguen «formato incorrecto» de «carácter de
 * control incorrecto» (Req 2.8).
 */
(function (RS) {
  'use strict';

  var TABLA_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
  var LETRAS_CONTROL_CIF = 'JABCDEFGHI';   // índice = dígito de control
  var PREFIJO_NIE = { X: '0', Y: '1', Z: '2' };

  // Carácter de control del CIF según la letra de organización.
  var CIF_SOLO_DIGITO = 'ABEH';
  var CIF_SOLO_LETRA = 'NPQRSW';
  // El resto de letras admitidas (C, D, F, G, J, U, V) aceptan dígito o letra.

  var RE_DNI = /^[0-9]{8}[A-Z]$/;
  var RE_NIE = /^[XYZ][0-9]{7}[A-Z]$/;
  var RE_CIF = /^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/;

  // Sufijo de demostración al final del texto, con espacios opcionales.
  var RE_SUFIJO_DEMO = /\s*-\s*FICTICIO\s*$/;
  // Espacios en blanco y guiones (incluidos los guiones tipográficos Unicode).
  var RE_SEPARADORES = /[\s\-\u2010-\u2015\u2212]/g;

  var NIF_DEMO_ENTIDAD = 'G00000000';

  var MENSAJES = {
    FORMATO_FISICA: 'Formato de NIF incorrecto: introduce un DNI (8 dígitos y letra) o un NIE (X, Y o Z, 7 dígitos y letra).',
    CONTROL_FISICA: 'Carácter de control incorrecto: la letra del NIF no corresponde a sus dígitos.',
    FORMATO_JURIDICA: 'Formato de NIF incorrecto: introduce una letra de organización, 7 dígitos y un carácter de control.',
    CONTROL_JURIDICA: 'Carácter de control incorrecto: el último carácter del NIF no corresponde a sus dígitos.',
    VACIO: 'Formato de NIF incorrecto: el NIF está vacío.',
    // Mensaje específico de la ficha de la Entidad (Req 1.6).
    ENTIDAD: 'El NIF de la entidad debe tener formato de persona jurídica (letra + 7 dígitos + carácter de control)'
  };

  /**
   * Normaliza un NIF: mayúsculas, sin Sufijo de demostración, espacios ni guiones.
   * Es idempotente: normaliza(normaliza(x)) === normaliza(x).
   * @param {*} txt
   * @returns {string}
   */
  function normaliza(txt) {
    if (txt === null || txt === undefined) {
      return '';
    }
    var s = String(txt).toUpperCase();
    s = s.replace(RE_SUFIJO_DEMO, '');
    return s.replace(RE_SEPARADORES, '');
  }

  /**
   * Indica si el texto es el Valor reservado de demostración de la Entidad
   * («G00000000 - FICTICIO», admitiendo variaciones de espacios y mayúsculas).
   * @param {*} txt
   * @returns {boolean}
   */
  function esDemoEntidad(txt) {
    if (typeof txt !== 'string') {
      return false;
    }
    var s = txt.toUpperCase();
    return RE_SUFIJO_DEMO.test(s) && normaliza(s) === NIF_DEMO_ENTIDAD;
  }

  /**
   * Letra de control de DNI/NIE para un número de hasta 8 dígitos.
   * @param {number|string} numero
   * @returns {string}
   */
  function letraDni(numero) {
    var n = typeof numero === 'number' ? numero : parseInt(String(numero), 10);
    if (!isFinite(n) || n < 0 || Math.floor(n) !== n) {
      throw new TypeError('letraDni: se esperaba un número entero no negativo');
    }
    return TABLA_DNI.charAt(n % 23);
  }

  /**
   * Dígito de control (0-9) del CIF a partir de sus 7 dígitos centrales.
   * @param {string} digitos7
   * @returns {number}
   */
  function digitoControlCif(digitos7) {
    var d = String(digitos7);
    if (!/^[0-9]{7}$/.test(d)) {
      throw new TypeError('controlCif: se esperaban 7 dígitos');
    }
    var pares = 0;
    var impares = 0;
    for (var i = 0; i < 7; i++) {
      var v = d.charCodeAt(i) - 48;
      if (i % 2 === 0) {
        // Posiciones impares (1.ª, 3.ª, 5.ª y 7.ª): doble y suma de sus cifras.
        var doble = v * 2;
        impares += Math.floor(doble / 10) + (doble % 10);
      } else {
        // Posiciones pares (2.ª, 4.ª y 6.ª): suma directa.
        pares += v;
      }
    }
    return (10 - ((pares + impares) % 10)) % 10;
  }

  /**
   * Caracteres de control admitidos para un CIF según su letra de organización.
   * @param {string} letra
   * @param {string} digitos7
   * @returns {string[]}
   */
  function controlesCifValidos(letra, digitos7) {
    var c = digitoControlCif(digitos7);
    var digito = String(c);
    var letraControl = LETRAS_CONTROL_CIF.charAt(c);
    var org = String(letra).toUpperCase();
    if (CIF_SOLO_DIGITO.indexOf(org) !== -1) {
      return [digito];
    }
    if (CIF_SOLO_LETRA.indexOf(org) !== -1) {
      return [letraControl];
    }
    return [digito, letraControl];
  }

  /**
   * Carácter de control canónico del CIF: letra para las organizaciones que
   * usan letra (N, P, Q, R, S, W) y dígito en el resto.
   * @param {string} letra
   * @param {string} digitos7
   * @returns {string}
   */
  function controlCif(letra, digitos7) {
    var org = String(letra).toUpperCase();
    var c = digitoControlCif(digitos7);
    return CIF_SOLO_LETRA.indexOf(org) !== -1 ? LETRAS_CONTROL_CIF.charAt(c) : String(c);
  }

  function resultado(ok, tipo, nif, error, motivo) {
    var r = { ok: ok, tipo: tipo, nif: nif };
    if (!ok) {
      r.error = error;   // 'formato' | 'control'
      r.motivo = motivo; // mensaje en español listo para mostrar
    }
    return r;
  }

  function validaFisica(s) {
    if (RE_DNI.test(s)) {
      var okDni = s.charAt(8) === letraDni(s.slice(0, 8));
      return resultado(okDni, 'DNI', s, 'control', MENSAJES.CONTROL_FISICA);
    }
    if (RE_NIE.test(s)) {
      var numero = PREFIJO_NIE[s.charAt(0)] + s.slice(1, 8);
      var okNie = s.charAt(8) === letraDni(numero);
      return resultado(okNie, 'NIE', s, 'control', MENSAJES.CONTROL_FISICA);
    }
    return resultado(false, null, s, 'formato', MENSAJES.FORMATO_FISICA);
  }

  function validaJuridica(s) {
    if (RE_CIF.test(s)) {
      var admitidos = controlesCifValidos(s.charAt(0), s.slice(1, 8));
      var okCif = admitidos.indexOf(s.charAt(8)) !== -1;
      return resultado(okCif, 'CIF', s, 'control', MENSAJES.CONTROL_JURIDICA);
    }
    return resultado(false, null, s, 'formato', MENSAJES.FORMATO_JURIDICA);
  }

  /**
   * Valida un NIF según el tipo de persona.
   * @param {*} txt Texto introducido (se normaliza antes de validar).
   * @param {'fisica'|'juridica'} [tipoPersona] Si se omite, se deduce por la
   *        primera letra (dígito o X/Y/Z → física; resto → jurídica).
   * @returns {{ok:boolean, tipo:('DNI'|'NIE'|'CIF'|null), nif:string,
   *            error?:('formato'|'control'), motivo?:string}}
   */
  function valida(txt, tipoPersona) {
    var s = normaliza(txt);
    var tipo = tipoPersona;
    if (tipo !== 'fisica' && tipo !== 'juridica') {
      tipo = /^[0-9XYZ]/.test(s) ? 'fisica' : 'juridica';
    }
    if (s === '') {
      return resultado(false, null, s, 'formato', MENSAJES.VACIO);
    }
    return tipo === 'fisica' ? validaFisica(s) : validaJuridica(s);
  }

  RS.nif = Object.freeze({
    NIF_DEMO_ENTIDAD: NIF_DEMO_ENTIDAD,
    MENSAJES: Object.freeze(MENSAJES),
    normaliza: normaliza,
    esDemoEntidad: esDemoEntidad,
    letraDni: letraDni,
    controlCif: controlCif,
    controlesCifValidos: controlesCifValidos,
    valida: valida
  });
})(window.RS);
