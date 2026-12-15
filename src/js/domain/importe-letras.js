/*
 * Importe en letras (Req 6.5, 8.4).
 *
 * Convierte un importe expresado en céntimos (entero) a su lectura en español
 * de España, tal como aparece en los certificados fiscales:
 *   123456      -> «mil doscientos treinta y cuatro euros con cincuenta y seis céntimos»
 *   100         -> «un euro»
 *   2100        -> «veintiún euros»
 *   10100       -> «ciento un euros»
 *   100000000   -> «un millón de euros»
 *   50          -> «cero euros con cincuenta céntimos»
 *   0           -> «cero euros»
 *
 * Criterios aplicados:
 * - Se usa siempre la forma apocopada ante sustantivo masculino: «un», «veintiún»,
 *   «treinta y un» (euros, céntimos, mil, millones).
 * - «cien» para 100 exacto y «ciento» cuando le siguen decenas o unidades.
 * - «mil» (nunca «un mil»), «veintiún mil», «un millón», «dos millones».
 * - Si la parte en euros es un número exacto de millones se escribe «de euros».
 * - Si no hay céntimos se omite la parte «con … céntimos».
 * - Rango admitido: de 0 a 99.999.999.999 céntimos (999.999.999,99 €).
 *
 * deLetras es el parser inverso de respaldo, pensado solo para las pruebas de
 * propiedad (round-trip). Es estricto: rechaza formas no apocopadas («uno euros»),
 * «un mil», «cien» seguido de unidades, concordancias de número incorrectas, etc.
 *
 * Módulo de dominio puro: no usa DOM ni almacenamiento.
 */
(function (RS) {
  'use strict';

  var MAX_CENTIMOS = 99999999999; // 999.999.999,99 €

  // Índice = valor (1..29). Formas apocopadas: «un», «veintiún».
  var UNIDADES = [
    '', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
    'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete',
    'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés',
    'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'
  ];
  // Índice = decena (3..9).
  var DECENAS = [
    '', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'
  ];
  // Índice = centena (1..9). El 100 exacto es «cien» (ver grupo()).
  var CENTENAS = [
    '', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos',
    'seiscientos', 'setecientos', 'ochocientos', 'novecientos'
  ];

  /** Lee en letras un grupo de 1 a 999. */
  function grupo(n) {
    var c = Math.floor(n / 100);
    var r = n % 100;
    if (c === 1 && r === 0) { return 'cien'; }
    var partes = [];
    if (c > 0) { partes.push(CENTENAS[c]); }
    if (r > 0) {
      if (r < 30) {
        partes.push(UNIDADES[r]);
      } else {
        var d = Math.floor(r / 10);
        var u = r % 10;
        partes.push(u > 0 ? DECENAS[d] + ' y ' + UNIDADES[u] : DECENAS[d]);
      }
    }
    return partes.join(' ');
  }

  /** Lee en letras un entero de 0 a 999.999.999. */
  function entero(n) {
    if (n === 0) { return 'cero'; }
    var millones = Math.floor(n / 1000000);
    var miles = Math.floor(n / 1000) % 1000;
    var resto = n % 1000;
    var partes = [];
    if (millones > 0) { partes.push(millones === 1 ? 'un millón' : grupo(millones) + ' millones'); }
    if (miles > 0) { partes.push(miles === 1 ? 'mil' : grupo(miles) + ' mil'); }
    if (resto > 0) { partes.push(grupo(resto)); }
    return partes.join(' ');
  }

  /**
   * Convierte céntimos (entero entre 0 y 99.999.999.999) a letras.
   * Lanza RangeError si la entrada no es un entero dentro del rango.
   */
  function aLetras(centimos) {
    if (!Number.isSafeInteger(centimos) || centimos < 0 || centimos > MAX_CENTIMOS) {
      throw new RangeError('El importe debe ser un número entero de céntimos entre 0 y ' + MAX_CENTIMOS + '.');
    }
    var euros = Math.floor(centimos / 100);
    var cts = centimos % 100;
    var texto = entero(euros);
    if (euros >= 1000000 && euros % 1000000 === 0) {
      texto += ' de euros';
    } else {
      texto += euros === 1 ? ' euro' : ' euros';
    }
    if (cts > 0) {
      texto += ' con ' + entero(cts) + (cts === 1 ? ' céntimo' : ' céntimos');
    }
    return texto;
  }

  // ---------------------------------------------------------------------------
  // Parser inverso de respaldo (solo para pruebas)
  // ---------------------------------------------------------------------------

  function mapa(lista, factor) {
    var m = Object.create(null);
    for (var i = 0; i < lista.length; i++) {
      if (lista[i]) { m[lista[i]] = i * factor; }
    }
    return m;
  }
  var V_UNIDADES = mapa(UNIDADES, 1);
  var V_DECENAS = mapa(DECENAS, 10);
  var V_CENTENAS = mapa(CENTENAS, 100);

  function falla(motivo) {
    var e = new Error(motivo);
    e.esParseo = true;
    throw e;
  }

  function esDecenaOUnidad(tok) {
    return tok !== undefined && (tok in V_UNIDADES || tok in V_DECENAS);
  }

  /** Lee un grupo 1..999 a partir de tk[i]. Devuelve null si no empieza un grupo. */
  function leeGrupo(tk, i) {
    var j = i;
    var v = 0;
    var tok = tk[j];
    if (tok === 'cien') {
      if (esDecenaOUnidad(tk[j + 1])) { falla('«cien» no puede ir seguido de decenas o unidades'); }
      return { valor: 100, i: j + 1 };
    }
    if (tok !== undefined && tok in V_CENTENAS) {
      v = V_CENTENAS[tok];
      j++;
      if (tok === 'ciento' && !esDecenaOUnidad(tk[j])) { falla('«ciento» debe ir seguido de decenas o unidades'); }
    }
    tok = tk[j];
    if (tok !== undefined && tok in V_UNIDADES) {
      v += V_UNIDADES[tok];
      j++;
    } else if (tok !== undefined && tok in V_DECENAS) {
      v += V_DECENAS[tok];
      j++;
      if (tk[j] === 'y') {
        var u = tk[j + 1];
        if (u === undefined || !(u in V_UNIDADES) || V_UNIDADES[u] > 9) {
          falla('Tras «y» se espera una unidad');
        }
        v += V_UNIDADES[u];
        j += 2;
      }
    }
    if (j === i) { return null; }
    return { valor: v, i: j };
  }

  /** Lee un entero 0..999.999.999 a partir de tk[i]. */
  function leeEntero(tk, i) {
    if (tk[i] === 'cero') { return { valor: 0, i: i + 1 }; }
    var total = 0;
    var j = i;
    var g = leeGrupo(tk, j);
    var sig = g ? tk[g.i] : tk[j];

    if (g && (sig === 'millón' || sig === 'millones')) {
      if (sig === 'millón' && g.valor !== 1) { falla('«millón» solo admite «un»'); }
      if (sig === 'millones' && g.valor < 2) { falla('«millones» exige un valor mayor que uno'); }
      total += g.valor * 1000000;
      j = g.i + 1;
      g = leeGrupo(tk, j);
      sig = g ? tk[g.i] : tk[j];
    }
    if (sig === 'mil') {
      if (g && g.valor === 1) { falla('«un mil» no es válido; se dice «mil»'); }
      total += (g ? g.valor : 1) * 1000;
      j = (g ? g.i : j) + 1;
      g = leeGrupo(tk, j);
    }
    if (g) {
      total += g.valor;
      j = g.i;
    }
    if (j === i) { falla('Se esperaba un número en letras'); }
    return { valor: total, i: j };
  }

  /**
   * Parser inverso de aLetras (solo para pruebas).
   * Devuelve { ok: true, centimos } o { ok: false, motivo }.
   */
  function deLetras(texto) {
    try {
      var tk = String(texto).trim().split(/\s+/);
      var n = leeEntero(tk, 0);
      var euros = n.valor;
      var j = n.i;

      if (euros >= 1000000 && euros % 1000000 === 0) {
        if (tk[j] !== 'de' || tk[j + 1] !== 'euros') { falla('Se esperaba «de euros»'); }
        j += 2;
      } else {
        var nombreEuros = euros === 1 ? 'euro' : 'euros';
        if (tk[j] !== nombreEuros) { falla('Se esperaba «' + nombreEuros + '»'); }
        j++;
      }

      var cts = 0;
      if (j < tk.length) {
        if (tk[j] !== 'con') { falla('Se esperaba «con»'); }
        var m = leeEntero(tk, j + 1);
        cts = m.valor;
        if (cts < 1 || cts > 99) { falla('Los céntimos deben estar entre 1 y 99'); }
        var nombreCts = cts === 1 ? 'céntimo' : 'céntimos';
        if (tk[m.i] !== nombreCts) { falla('Se esperaba «' + nombreCts + '»'); }
        j = m.i + 1;
        if (j !== tk.length) { falla('Texto sobrante tras los céntimos'); }
      }
      return { ok: true, centimos: euros * 100 + cts };
    } catch (e) {
      if (e && e.esParseo) { return { ok: false, motivo: e.message }; }
      throw e;
    }
  }

  RS.importeLetras = {
    MAX_CENTIMOS: MAX_CENTIMOS,
    aLetras: aLetras,
    deLetras: deLetras
  };
})(window.RS);
