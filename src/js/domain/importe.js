/*
 * Dominio: parseo y formateo de importes en euros (Req 4.6, 4.7, 4.12, 6.5).
 *
 * Funciones puras, sin DOM ni almacenamiento. Los importes se manejan siempre
 * como número entero de céntimos para evitar errores de redondeo (Req 4.7).
 *
 * API (window.RS.importe):
 *   parseaEuros(txt)       -> { ok: true, centimos } | { ok: false, motivo }
 *   formateaEuros(centimos) -> "1.234,56 €"
 *
 * Reglas de parseo (diseño: «el último de ',' o '.' es el decimal; el resto son miles»):
 *   - Se ignoran los espacios exteriores y un símbolo «€» final opcional, de modo que
 *     el texto producido por formateaEuros se puede volver a parsear (round-trip).
 *   - Solo se admiten dígitos, «,» y «.». No se admiten signos, letras ni espacios internos.
 *   - El ÚLTIMO separador que aparezca («,» o «.») es el separador decimal y debe ir
 *     seguido de 1 o 2 dígitos: «12,5» = 12,50 €; «12.50» = 12,50 €.
 *   - Los separadores anteriores al decimal se interpretan como separadores de miles y
 *     se eliminan, pero deben ser el carácter contrario al decimal y formar grupos
 *     exactos de 3 cifras: «1.234,56» y «1,234.56» son válidos; «1.2,50» o «1,234,56» no.
 *   - Regla de ambigüedad: «1.234» (o «1,234») se lee como separador decimal seguido de
 *     3 cifras y se RECHAZA por tener más de 2 decimales, en lugar de adivinar si son
 *     1.234 € o 1,234 €. Así nunca se registra en silencio un importe distinto del que
 *     se quería; la persona usuaria debe escribir «1234», «1.234,00» o «1234,00».
 *   - El importe resultante debe ser mayor que 0 (Req 4.6).
 *
 * Formato de salida: miles con «.», decimales con «,», siempre 2 decimales y sufijo
 * « €». El agrupado de miles se hace a mano y no con Intl.NumberFormat, porque en
 * «es-ES» Intl no agrupa los números de 4 cifras («1234,56 €») y el resultado
 * exigido es «1.234,56 €» de forma determinista en cualquier navegador.
 */
(function (RS) {
  'use strict';

  var MOTIVO = {
    VACIO: 'El importe es obligatorio.',
    NO_NUMERO: 'El importe debe ser un número (por ejemplo, 25,50).',
    DECIMALES: 'El importe no puede tener más de 2 decimales.',
    FORMATO: 'El formato del importe no es válido. Use la coma para los decimales (por ejemplo, 1234,56).',
    NO_POSITIVO: 'El importe debe ser mayor que 0.',
    DEMASIADO_GRANDE: 'El importe es demasiado grande.'
  };

  function error(motivo) {
    return { ok: false, motivo: motivo };
  }

  /**
   * Convierte un texto con un importe en euros a céntimos enteros.
   * @param {string|number} txt
   * @returns {{ok: true, centimos: number} | {ok: false, motivo: string}}
   */
  function parseaEuros(txt) {
    if (txt === null || txt === undefined) return error(MOTIVO.VACIO);
    var t = String(txt).trim();
    // Símbolo de euro final opcional (con o sin espacio, incluido el espacio duro).
    t = t.replace(/[\s\u00A0]*€$/, '').trim();
    if (t === '') return error(MOTIVO.VACIO);
    if (!/^[0-9.,]+$/.test(t)) return error(MOTIVO.NO_NUMERO);
    if (!/[0-9]/.test(t)) return error(MOTIVO.NO_NUMERO);

    var posDecimal = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
    var parteEntera = t;
    var parteDecimal = '';

    if (posDecimal !== -1) {
      var sepDecimal = t.charAt(posDecimal);
      parteEntera = t.slice(0, posDecimal);
      parteDecimal = t.slice(posDecimal + 1);

      if (parteDecimal.length === 0) return error(MOTIVO.FORMATO);
      if (parteDecimal.length > 2) return error(MOTIVO.DECIMALES);

      // Separadores de miles en la parte entera: carácter contrario al decimal
      // y grupos exactos de 3 cifras.
      if (/[.,]/.test(parteEntera)) {
        var sepMiles = sepDecimal === ',' ? '.' : ',';
        if (parteEntera.indexOf(sepDecimal) !== -1) return error(MOTIVO.FORMATO);
        var gruposValidos = new RegExp('^[0-9]{1,3}(\\' + sepMiles + '[0-9]{3})+$');
        if (!gruposValidos.test(parteEntera)) return error(MOTIVO.FORMATO);
        parteEntera = parteEntera.split(sepMiles).join('');
      }
    }

    if (parteEntera === '') parteEntera = '0';           // «,50» = 0,50 €
    if (parteDecimal.length === 1) parteDecimal += '0';  // «12,5» = 12,50 €
    if (parteDecimal === '') parteDecimal = '00';

    var euros = Number(parteEntera);
    var centimos = euros * 100 + Number(parteDecimal);
    if (!Number.isSafeInteger(euros) || !Number.isSafeInteger(centimos)) {
      return error(MOTIVO.DEMASIADO_GRANDE);
    }
    if (centimos <= 0) return error(MOTIVO.NO_POSITIVO);

    return { ok: true, centimos: centimos };
  }

  /**
   * Formatea céntimos enteros al estilo español: «1.234,56 €».
   * @param {number} centimos entero seguro (puede ser 0 o negativo)
   * @returns {string}
   */
  function formateaEuros(centimos) {
    if (typeof centimos !== 'number' || !Number.isSafeInteger(centimos)) {
      throw new TypeError('formateaEuros espera un número entero de céntimos.');
    }
    var signo = centimos < 0 ? '-' : '';
    var abs = Math.abs(centimos);
    var euros = String(Math.floor(abs / 100));
    var cent = String(abs % 100);
    if (cent.length < 2) cent = '0' + cent;

    // Agrupado de miles manual con «.».
    var conMiles = '';
    for (var i = euros.length; i > 0; i -= 3) {
      var grupo = euros.slice(Math.max(0, i - 3), i);
      conMiles = conMiles === '' ? grupo : grupo + '.' + conMiles;
    }

    return signo + conMiles + ',' + cent + ' €';
  }

  RS.importe = {
    parseaEuros: parseaEuros,
    formateaEuros: formateaEuros,
    MOTIVO: MOTIVO
  };
})(window.RS);
