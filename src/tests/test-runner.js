/*
 * Runner de pruebas propio (Req 18.7). Sin librerías: motor de aserciones, bucle de
 * pruebas de propiedad con semilla reproducible, reducción de contraejemplos y generadores.
 *
 * API pública (window.RS.test):
 *   suite(nombre, fn)               Agrupa casos. fn es síncrona y solo registra casos.
 *   it(nombre, fn)                  Caso de ejemplo. fn puede ser async (devolver una promesa).
 *   prop(nombre, gen, fn, n=100)    Prueba de propiedad: n ≥ 100 entradas generadas con gen.
 *                                   gen puede ser un generador, un array de generadores
 *                                   (fn recibe los valores como argumentos) o un objeto de
 *                                   generadores (fn recibe un objeto). La propiedad falla si
 *                                   fn lanza o devuelve false; entonces se reduce la entrada
 *                                   y se muestra el contraejemplo mínimo encontrado.
 *   eq, ne, ok, throws, rechaza, close, falla   Aserciones (también en RS.test.assert).
 *   gen.*                           Generadores (ver más abajo).
 *   ref.*                           Implementaciones de referencia independientes del código
 *                                   de la aplicación (letra DNI, control CIF, provincias).
 *   banco()                         Contenedor limpio del DOM para renderizar vistas en pruebas.
 *   ejecuta(opciones)               Ejecuta lo registrado; lo invoca tests-ui.js.
 *
 * Semilla: se toma de ?semilla=<entero 0..4294967295> o se elige al azar. Cada propiedad
 * deriva su propia semilla de la global y de su nombre, de modo que el mismo enlace
 * ?semilla=N reproduce exactamente los mismos contraejemplos aunque se añadan pruebas nuevas.
 * Filtro opcional: ?filtro=texto ejecuta solo los casos cuyo nombre o suite lo contienen.
 *
 * Un generador es una función (r) => valor, donde r es la fuente aleatoria con los métodos
 * real(), entero(min, max), bool(p) y elige(array). Opcionalmente tiene .reduce(valor), que
 * devuelve candidatos «más pequeños» para reducir contraejemplos.
 */
(function (global) {
  'use strict';

  var RS = global.RS = global.RS || {};

  var MIN_ITERACIONES = 100;
  var LIMITE_CASO_MS = 15000;
  var MAX_PASOS_REDUCCION = 1000;   // evaluaciones máximas al reducir un contraejemplo
  var MAX_LONGITUD_DETALLE = 4000;
  var SEMILLA_MAXIMA = 4294967295;

  /* ===================================================================
   * Aleatoriedad reproducible
   * =================================================================== */

  /** Hash de 32 bits (FNV-1a) para derivar semillas a partir de texto. */
  function hash32(texto) {
    var h = 0x811c9dc5;
    var s = String(texto);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  /** Fuente aleatoria determinista (mulberry32) a partir de una semilla de 32 bits. */
  function creaAleatorio(semilla) {
    var estado = semilla >>> 0;
    function real() {
      estado = (estado + 0x6D2B79F5) >>> 0;
      var t = estado;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      real: real,
      entero: function (min, max) { return min + Math.floor(real() * (max - min + 1)); },
      bool: function (p) { return real() < (p === undefined ? 0.5 : p); },
      elige: function (valores) { return valores[Math.floor(real() * valores.length)]; }
    };
  }

  function derivaSemilla(semilla) {
    var partes = Array.prototype.slice.call(arguments, 1);
    return hash32(String(semilla) + '|' + partes.join('|'));
  }

  function leeConfiguracion() {
    var params;
    try {
      params = new URLSearchParams(global.location ? global.location.search : '');
    } catch (e) {
      params = new URLSearchParams('');
    }
    var crudo = params.get('semilla');
    var semilla = null;
    var semillaInvalida = false;
    if (crudo !== null && crudo !== '') {
      if (/^\d{1,10}$/.test(crudo) && Number(crudo) <= SEMILLA_MAXIMA) {
        semilla = Number(crudo);
      } else {
        semillaInvalida = true;
      }
    }
    if (semilla === null) {
      semilla = Math.floor(Math.random() * (SEMILLA_MAXIMA + 1)) >>> 0;
    }
    return {
      semilla: semilla,
      semillaInvalida: semillaInvalida,
      semillaCruda: crudo,
      filtro: (params.get('filtro') || '').trim(),
      MIN_ITERACIONES: MIN_ITERACIONES
    };
  }

  /* ===================================================================
   * Formateo de valores y comparación profunda
   * =================================================================== */

  function formatea(valor) {
    var texto = formateaInterno(valor, 0, []);
    if (texto.length > MAX_LONGITUD_DETALLE) {
      texto = texto.slice(0, MAX_LONGITUD_DETALLE) + ' … (recortado)';
    }
    return texto;
  }

  function formateaInterno(v, profundidad, vistos) {
    if (typeof v === 'string') { return JSON.stringify(v); }
    if (v === undefined) { return 'undefined'; }
    if (typeof v === 'number') { return Object.is(v, -0) ? '-0' : String(v); }
    if (typeof v === 'bigint') { return String(v) + 'n'; }
    if (typeof v === 'symbol') { return v.toString(); }
    if (typeof v === 'function') { return '[función ' + (v.name || 'anónima') + ']'; }
    if (v === null || typeof v !== 'object') { return String(v); }
    if (vistos.indexOf(v) >= 0) { return '[referencia circular]'; }
    if (profundidad > 8) { return '…'; }
    var sub = vistos.concat([v]);
    var f = function (x) { return formateaInterno(x, profundidad + 1, sub); };
    if (v instanceof Error) { return v.name + ': ' + v.message; }
    if (v instanceof Date) { return 'Date(' + (isNaN(v.getTime()) ? 'inválida' : v.toISOString()) + ')'; }
    if (v instanceof RegExp) { return String(v); }
    if (typeof Map !== 'undefined' && v instanceof Map) {
      var pares = [];
      v.forEach(function (x, k) { pares.push(f(k) + ' => ' + f(x)); });
      return 'Map {' + pares.join(', ') + '}';
    }
    if (typeof Set !== 'undefined' && v instanceof Set) {
      var elementos = [];
      v.forEach(function (x) { elementos.push(f(x)); });
      return 'Set {' + elementos.join(', ') + '}';
    }
    if (ArrayBuffer.isView(v)) {
      var lista = Array.prototype.slice.call(v, 0, 64);
      return v.constructor.name + '(' + v.length + ') [' + lista.join(', ') + (v.length > 64 ? ', …' : '') + ']';
    }
    if (typeof Node !== 'undefined' && v instanceof Node) {
      return '<' + String(v.nodeName).toLowerCase() + '>';
    }
    if (Array.isArray(v)) { return '[' + v.map(f).join(', ') + ']'; }
    return '{' + Object.keys(v).map(function (k) { return k + ': ' + f(v[k]); }).join(', ') + '}';
  }

  function iguales(a, b) {
    return igualesInterno(a, b, []);
  }

  function igualesInterno(a, b, pila) {
    if (Object.is(a, b)) { return true; }
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) { return false; }
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) { return false; }
    for (var i = 0; i < pila.length; i++) {
      if (pila[i][0] === a && pila[i][1] === b) { return true; }
    }
    var sub = pila.concat([[a, b]]);
    if (a instanceof Date) { return a.getTime() === b.getTime(); }
    if (a instanceof RegExp) { return String(a) === String(b); }
    if (ArrayBuffer.isView(a)) {
      if (a.length !== b.length) { return false; }
      for (var j = 0; j < a.length; j++) { if (!Object.is(a[j], b[j])) { return false; } }
      return true;
    }
    if (a instanceof Map) {
      if (a.size !== b.size) { return false; }
      var okMap = true;
      a.forEach(function (valor, clave) {
        if (okMap && (!b.has(clave) || !igualesInterno(valor, b.get(clave), sub))) { okMap = false; }
      });
      return okMap;
    }
    if (a instanceof Set) {
      if (a.size !== b.size) { return false; }
      var restantes = Array.from(b);
      return Array.from(a).every(function (x) {
        var pos = restantes.findIndex(function (y) { return igualesInterno(x, y, sub); });
        if (pos < 0) { return false; }
        restantes.splice(pos, 1);
        return true;
      });
    }
    if (Array.isArray(a)) {
      if (a.length !== b.length) { return false; }
      for (var k = 0; k < a.length; k++) { if (!igualesInterno(a[k], b[k], sub)) { return false; } }
      return true;
    }
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) { return false; }
    return ka.every(function (clave) {
      return Object.prototype.hasOwnProperty.call(b, clave) && igualesInterno(a[clave], b[clave], sub);
    });
  }

  /* ===================================================================
   * Aserciones
   * =================================================================== */

  function FalloAsercion(mensaje) {
    var e = new Error(mensaje);
    e.name = 'FalloAsercion';
    return e;
  }

  function prefijo(mensaje) { return mensaje ? mensaje + ': ' : ''; }

  var assert = {
    /** Igualdad profunda (objetos, arrays, Map, Set, Date, arrays tipados). */
    eq: function (actual, esperado, mensaje) {
      if (!iguales(actual, esperado)) {
        throw FalloAsercion(prefijo(mensaje) + 'se esperaba ' + formatea(esperado) + ' y se obtuvo ' + formatea(actual));
      }
    },
    ne: function (actual, noEsperado, mensaje) {
      if (iguales(actual, noEsperado)) {
        throw FalloAsercion(prefijo(mensaje) + 'no se esperaba ' + formatea(noEsperado));
      }
    },
    ok: function (valor, mensaje) {
      if (!valor) {
        throw FalloAsercion(prefijo(mensaje) + 'se esperaba un valor verdadero y se obtuvo ' + formatea(valor));
      }
    },
    /** fn debe lanzar. esperado opcional: RegExp sobre el mensaje o constructor del error. */
    throws: function (fn, esperado, mensaje) {
      var lanzado = false;
      var error;
      try { fn(); } catch (e) { lanzado = true; error = e; }
      if (!lanzado) { throw FalloAsercion(prefijo(mensaje) + 'se esperaba que lanzara un error'); }
      compruebaError(error, esperado, mensaje);
      return error;
    },
    /** Versión asíncrona de throws: la promesa devuelta por fn debe rechazarse. */
    rechaza: async function (fn, esperado, mensaje) {
      var rechazada = false;
      var error;
      try { await fn(); } catch (e) { rechazada = true; error = e; }
      if (!rechazada) { throw FalloAsercion(prefijo(mensaje) + 'se esperaba que la promesa se rechazara'); }
      compruebaError(error, esperado, mensaje);
      return error;
    },
    /** Igualdad numérica con tolerancia absoluta (por defecto 1e-9). */
    close: function (actual, esperado, tolerancia, mensaje) {
      var tol = tolerancia === undefined ? 1e-9 : tolerancia;
      if (typeof actual !== 'number' || typeof esperado !== 'number' || !(Math.abs(actual - esperado) <= tol)) {
        throw FalloAsercion(prefijo(mensaje) + 'se esperaba ' + formatea(esperado) + ' ± ' + tol + ' y se obtuvo ' + formatea(actual));
      }
    },
    falla: function (mensaje) {
      throw FalloAsercion(mensaje || 'Fallo explícito');
    }
  };

  function compruebaError(error, esperado, mensaje) {
    if (!esperado) { return; }
    if (esperado instanceof RegExp) {
      var texto = error && error.message !== undefined ? error.message : String(error);
      if (!esperado.test(texto)) {
        throw FalloAsercion(prefijo(mensaje) + 'el mensaje de error ' + formatea(texto) + ' no cumple ' + String(esperado));
      }
    } else if (typeof esperado === 'function' && !(error instanceof esperado)) {
      throw FalloAsercion(prefijo(mensaje) + 'se esperaba un error de tipo ' + (esperado.name || 'desconocido') + ' y se obtuvo ' + formatea(error));
    }
  }

  /* ===================================================================
   * Generadores
   * =================================================================== */

  function generador(generar, reducir) {
    var g = function (r) { return generar(r); };
    g.reduce = reducir || null;
    return g;
  }

  function limita(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function rellena(n, longitud) { var s = String(n); while (s.length < longitud) { s = '0' + s; } return s; }
  function unicos(lista, excluido) {
    var salida = [];
    lista.forEach(function (x) {
      if (!iguales(x, excluido) && !salida.some(function (y) { return iguales(x, y); })) { salida.push(x); }
    });
    return salida;
  }

  function reduceEntero(objetivo) {
    return function (v) {
      if (v === objetivo) { return []; }
      var mitad = objetivo + Math.trunc((v - objetivo) / 2);
      var paso = v > objetivo ? v - 1 : v + 1;
      return unicos([objetivo, mitad, paso], v);
    };
  }

  function compruebaRango(min, max, quien) {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
      throw new RangeError(quien + ': rango no válido [' + min + ', ' + max + ']');
    }
  }

  /** Entero en [min, max] con sesgo hacia los extremos y hacia valores pequeños. */
  function int(min, max) {
    if (min === undefined) { min = -1000000; }
    if (max === undefined) { max = 1000000; }
    compruebaRango(min, max, 'gen.int');
    var objetivo = min > 0 ? min : (max < 0 ? max : 0);
    return generador(function (r) {
      var p = r.real();
      if (p < 0.05) { return min; }
      if (p < 0.10) { return max; }
      if (p < 0.25) { return limita(objetivo + r.entero(-10, 10), min, max); }
      return r.entero(min, max);
    }, reduceEntero(objetivo));
  }

  /** Natural en [0, max]. */
  function nat(max) {
    return int(0, max === undefined ? 1000000 : max);
  }

  /**
   * Importe en céntimos (entero) en [min, max]; por defecto [1, 99.999.999] = hasta 999.999,99 €.
   * Distribución logarítmica con sesgo hacia importes pequeños, euros enteros y el umbral de 250 €.
   */
  function centimos(min, max) {
    if (min === undefined) { min = 1; }
    if (max === undefined) { max = 99999999; }
    compruebaRango(min, max, 'gen.centimos');
    if (min < 0) { throw new RangeError('gen.centimos: el mínimo no puede ser negativo'); }
    return generador(function (r) {
      var p = r.real();
      if (p < 0.05) { return min; }
      if (p < 0.10) { return max; }
      if (p < 0.20) { return r.entero(min, Math.min(max, min + 99)); }
      if (p < 0.35 && min <= 25100 && max >= 24900) {
        return limita(25000 + r.entero(-100, 100), min, max);
      }
      if (p < 0.45) {
        var euros = r.entero(Math.ceil(min / 100), Math.floor(max / 100));
        if (euros * 100 >= min && euros * 100 <= max) { return euros * 100; }
      }
      var bajo = Math.log(min + 1);
      var alto = Math.log(max + 1);
      return limita(Math.floor(Math.exp(bajo + r.real() * (alto - bajo))) - 1, min, max);
    }, reduceEntero(min));
  }

  function bool() {
    return generador(function (r) { return r.bool(); }, function (v) { return v ? [false] : []; });
  }

  function elige(valores) {
    if (!Array.isArray(valores) || valores.length === 0) { throw new RangeError('gen.elige: se necesita un array no vacío'); }
    return generador(function (r) { return r.elige(valores); }, function (v) {
      return valores.indexOf(v) > 0 ? [valores[0]] : [];
    });
  }

  function constante(valor) {
    return generador(function () { return valor; });
  }

  function unoDe() {
    var gens = Array.prototype.slice.call(arguments);
    return generador(function (r) { return r.elige(gens)(r); });
  }

  function mapa(gen, f) {
    var g = normalizaGen(gen);
    return generador(function (r) { return f(g(r), r); });
  }

  function filtra(gen, predicado, intentos) {
    var g = normalizaGen(gen);
    var max = intentos || 1000;
    return generador(function (r) {
      for (var i = 0; i < max; i++) {
        var v = g(r);
        if (predicado(v)) { return v; }
      }
      throw new Error('gen.filtra: ningún valor cumplió el predicado tras ' + max + ' intentos');
    }, g.reduce ? function (v) { return g.reduce(v).filter(predicado); } : null);
  }

  function tupla() {
    var gens = Array.prototype.slice.call(arguments).map(normalizaGen);
    var g = generador(function (r) {
      return gens.map(function (x) { return x(r); });
    }, function (v) {
      var candidatos = [];
      gens.forEach(function (x, i) {
        if (!x.reduce) { return; }
        x.reduce(v[i]).forEach(function (c) {
          var copia = v.slice();
          copia[i] = c;
          candidatos.push(copia);
        });
      });
      return candidatos;
    });
    g.esTupla = true;
    return g;
  }

  function registro(forma) {
    var claves = Object.keys(forma);
    var gens = {};
    claves.forEach(function (k) { gens[k] = normalizaGen(forma[k]); });
    return generador(function (r) {
      var obj = {};
      claves.forEach(function (k) { obj[k] = gens[k](r); });
      return obj;
    }, function (v) {
      var candidatos = [];
      claves.forEach(function (k) {
        if (!gens[k].reduce) { return; }
        gens[k].reduce(v[k]).forEach(function (c) {
          var copia = Object.assign({}, v);
          copia[k] = c;
          candidatos.push(copia);
        });
      });
      return candidatos;
    });
  }

  /** Array de valores de gen con longitud en [min, max] (opciones {min, max}; por defecto 0..10). */
  function lista(gen, opciones) {
    var g = normalizaGen(gen);
    var o = opciones || {};
    var min = o.min === undefined ? 0 : o.min;
    var max = o.max === undefined ? 10 : o.max;
    compruebaRango(min, max, 'gen.lista');
    return generador(function (r) {
      var n = r.bool(0.1) ? min : r.entero(min, max);
      var salida = [];
      for (var i = 0; i < n; i++) { salida.push(g(r)); }
      return salida;
    }, function (v) {
      var candidatos = [];
      if (v.length > min) {
        candidatos.push(v.slice(0, min));
        var mitad = Math.max(min, Math.floor(v.length / 2));
        if (mitad < v.length) { candidatos.push(v.slice(0, mitad)); candidatos.push(v.slice(v.length - mitad)); }
        for (var i = 0; i < v.length && i < 20; i++) { candidatos.push(v.slice(0, i).concat(v.slice(i + 1))); }
      }
      if (g.reduce) {
        for (var j = 0; j < v.length && j < 10; j++) {
          g.reduce(v[j]).forEach(function (c) {
            var copia = v.slice();
            copia[j] = c;
            candidatos.push(copia);
          });
        }
      }
      return candidatos;
    });
  }

  var ALFABETOS = {
    digitos: '0123456789',
    minusculas: 'abcdefghijklmnopqrstuvwxyz',
    mayusculas: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    espanol: 'abcdefghijklmnñopqrstuvwxyzABCDEFGHIJKLMNÑOPQRSTUVWXYZáéíóúüÁÉÍÓÚÜ ',
    html: '<>&"\'/=',
    // Caracteres generales: letras, dígitos, tildes, signos españoles, puntuación y HTML.
    general: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 áéíóúüñÁÉÍÓÚÜÑ¿¡€ºª.,;:-_()/\\<>&"\'\t\n',
    // Incluye caracteres fuera de WinAnsi y fuera del plano básico (para pruebas de sustitución).
    unicode: 'aZ09 ñ€áÜ<>&"ΩЖłŁ中文✓😀\u00A0\u2014\u2026'
  };

  /** Cadena con longitud en [min, max] (opciones {min, max, alfabeto}; por defecto 0..20, alfabeto general). */
  function texto(opciones) {
    var o = opciones || {};
    var min = o.min === undefined ? 0 : o.min;
    var max = o.max === undefined ? 20 : o.max;
    compruebaRango(min, max, 'gen.texto');
    var caracteres = Array.from(o.alfabeto === undefined ? ALFABETOS.general : o.alfabeto);
    if (caracteres.length === 0) { throw new RangeError('gen.texto: alfabeto vacío'); }
    return generador(function (r) {
      var n = r.bool(0.1) ? min : r.entero(min, max);
      var salida = '';
      for (var i = 0; i < n; i++) { salida += r.elige(caracteres); }
      return salida;
    }, function (v) {
      var cs = Array.from(v);
      var candidatos = [];
      if (cs.length > min) {
        candidatos.push(cs.slice(0, min).join(''));
        var mitad = Math.max(min, Math.floor(cs.length / 2));
        candidatos.push(cs.slice(0, mitad).join(''));
        candidatos.push(cs.slice(cs.length - mitad).join(''));
        for (var i = 0; i < cs.length && i < 20; i++) {
          candidatos.push(cs.slice(0, i).concat(cs.slice(i + 1)).join(''));
        }
      }
      for (var j = 0; j < cs.length && j < 20; j++) {
        if (cs[j] !== caracteres[0]) {
          var copia = cs.slice();
          copia[j] = caracteres[0];
          candidatos.push(copia.join(''));
        }
      }
      return unicos(candidatos, v);
    });
  }

  /** Fecha «AAAA-MM-DD» válida entre los años indicados; opcionalmente no posterior a hastaFecha. */
  function fechaISO(opciones) {
    var o = opciones || {};
    var anioActual = new Date().getFullYear();
    var desde = o.desde === undefined ? anioActual - 3 : o.desde;
    var hasta = o.hasta === undefined ? anioActual : o.hasta;
    var tope = o.hastaFecha === undefined ? hoyISO() : o.hastaFecha;
    compruebaRango(desde, hasta, 'gen.fechaISO');
    return generador(function (r) {
      var anio = r.entero(desde, hasta);
      var mes = r.entero(1, 12);
      var dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
      var fecha = rellena(anio, 4) + '-' + rellena(mes, 2) + '-' + rellena(r.entero(1, dias), 2);
      if (tope && fecha > tope && tope.slice(0, 4) >= rellena(desde, 4)) { return tope; }
      return fecha;
    });
  }

  function hoyISO() {
    var d = new Date();
    return rellena(d.getFullYear(), 4) + '-' + rellena(d.getMonth() + 1, 2) + '-' + rellena(d.getDate(), 2);
  }

  /* ---------- Referencias independientes (algoritmos del design.md) ---------- */

  var TABLA_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
  var LETRAS_ORGANIZACION_CIF = 'ABCDEFGHJNPQRSUVW';
  var LETRAS_CONTROL_CIF = 'JABCDEFGHI';
  var CIF_SOLO_LETRA = 'NPQRSW';   // el control debe ser letra
  var CIF_SOLO_DIGITO = 'ABEH';    // el control debe ser dígito
  var PREFIJO_NIE = { X: '0', Y: '1', Z: '2' };

  /** Letra de control de DNI/NIE para un número entero (o cadena numérica). */
  function letraDni(numero) {
    return TABLA_DNI.charAt(Number(numero) % 23);
  }

  /** Dígito de control (0-9) de un CIF a partir de sus 7 dígitos centrales. */
  function digitoControlCif(digitos7) {
    var s = String(digitos7);
    var pares = 0;
    var impares = 0;
    for (var i = 0; i < 7; i++) {
      var d = Number(s.charAt(i));
      if (i % 2 === 0) {           // posiciones 1, 3, 5, 7
        var doble = d * 2;
        impares += Math.floor(doble / 10) + (doble % 10);
      } else {                     // posiciones 2, 4, 6
        pares += d;
      }
    }
    return (10 - ((pares + impares) % 10)) % 10;
  }

  /** Caracteres de control aceptables para un CIF según su letra de organización. */
  function controlesCifValidos(letra, digitos7) {
    var d = digitoControlCif(digitos7);
    var comoLetra = LETRAS_CONTROL_CIF.charAt(d);
    if (CIF_SOLO_LETRA.indexOf(letra) >= 0) { return [comoLetra]; }
    if (CIF_SOLO_DIGITO.indexOf(letra) >= 0) { return [String(d)]; }
    return [String(d), comoLetra];
  }

  /** Carácter de control canónico de un CIF (letra si la organización la exige; si no, dígito). */
  function controlCif(letra, digitos7) {
    return controlesCifValidos(letra, digitos7)[0];
  }

  /** Códigos INE de provincia (prefijo del código postal 01–52). */
  var PROVINCIAS = {
    '01': 'Araba/Álava', '02': 'Albacete', '03': 'Alicante/Alacant', '04': 'Almería', '05': 'Ávila',
    '06': 'Badajoz', '07': 'Illes Balears', '08': 'Barcelona', '09': 'Burgos', '10': 'Cáceres',
    '11': 'Cádiz', '12': 'Castellón/Castelló', '13': 'Ciudad Real', '14': 'Córdoba', '15': 'A Coruña',
    '16': 'Cuenca', '17': 'Girona', '18': 'Granada', '19': 'Guadalajara', '20': 'Gipuzkoa',
    '21': 'Huelva', '22': 'Huesca', '23': 'Jaén', '24': 'León', '25': 'Lleida',
    '26': 'La Rioja', '27': 'Lugo', '28': 'Madrid', '29': 'Málaga', '30': 'Murcia',
    '31': 'Navarra', '32': 'Ourense', '33': 'Asturias', '34': 'Palencia', '35': 'Las Palmas',
    '36': 'Pontevedra', '37': 'Salamanca', '38': 'Santa Cruz de Tenerife', '39': 'Cantabria', '40': 'Segovia',
    '41': 'Sevilla', '42': 'Soria', '43': 'Tarragona', '44': 'Teruel', '45': 'Toledo',
    '46': 'Valencia/València', '47': 'Valladolid', '48': 'Bizkaia', '49': 'Zamora', '50': 'Zaragoza',
    '51': 'Ceuta', '52': 'Melilla'
  };

  /* ---------- Generadores de NIF ---------- */

  function dni() {
    return generador(function (r) {
      var numero = r.entero(0, 99999999);
      return rellena(numero, 8) + letraDni(numero);
    });
  }

  function nie() {
    return generador(function (r) {
      var pref = r.elige(['X', 'Y', 'Z']);
      var digitos = rellena(r.entero(0, 9999999), 7);
      return pref + digitos + letraDni(PREFIJO_NIE[pref] + digitos);
    });
  }

  function cif() {
    return generador(function (r) {
      var letra = r.elige(LETRAS_ORGANIZACION_CIF.split(''));
      var digitos = rellena(r.entero(0, 9999999), 7);
      return letra + digitos + r.elige(controlesCifValidos(letra, digitos));
    });
  }

  function leeTipo(opciones) {
    if (typeof opciones === 'string') { return opciones; }
    return opciones && opciones.tipo;
  }

  /**
   * NIF válido, normalizado (mayúsculas, sin espacios ni guiones).
   * tipo: 'DNI' | 'NIE' | 'CIF' | 'fisica' (DNI o NIE) | 'juridica' (CIF) | sin indicar (cualquiera).
   */
  function nifValido(opciones) {
    var tipo = leeTipo(opciones);
    var gDni = dni();
    var gNie = nie();
    var gCif = cif();
    return generador(function (r) {
      switch (tipo) {
        case 'DNI': return gDni(r);
        case 'NIE': return gNie(r);
        case 'CIF': case 'juridica': return gCif(r);
        case 'fisica': return r.bool(0.75) ? gDni(r) : gNie(r);
        default: {
          var p = r.real();
          return p < 0.5 ? gDni(r) : (p < 0.7 ? gNie(r) : gCif(r));
        }
      }
    });
  }

  var FORMATOS_INVALIDOS = [
    function () { return ''; },
    function (r) { var n = rellena(r.entero(0, 9999999), 7); return n + letraDni(n); },          // 7 dígitos
    function (r) { var n = rellena(r.entero(0, 999999999), 9); return n + letraDni(n); },        // 9 dígitos
    function (r) { return rellena(r.entero(0, 99999999), 8) + String(r.entero(0, 9)); },          // control numérico
    function (r) {                                                                               // letra intercalada
      var n = rellena(r.entero(0, 99999999), 8);
      var pos = r.entero(1, 6);
      return n.slice(0, pos) + r.elige('ABCDEFGH'.split('')) + n.slice(pos + 1) + letraDni(n);
    },
    function (r) { return r.elige(['I', 'O', 'T']) + rellena(r.entero(0, 9999999), 7) + r.elige('ABCDEFGHJ'.split('')); },
    function (r) { return rellena(r.entero(0, 99999999), 8) + r.elige(['#', '*', '.', '?']); },
    function (r) { return r.elige(LETRAS_ORGANIZACION_CIF.split('')) + rellena(r.entero(0, 9999999), 7) + r.elige(['K', 'Z', 'X']); }
  ];

  /**
   * NIF inválido para cualquier tipo de persona (siempre en mayúsculas y sin separadores,
   * de modo que la normalización no lo convierta en válido).
   * modo: 'control' (estructura correcta y carácter de control erróneo) | 'formato' | sin indicar (mezcla).
   * tipo: como en nifValido; solo afecta al modo 'control'.
   */
  function nifInvalido(opciones) {
    var o = typeof opciones === 'string' ? { tipo: opciones } : (opciones || {});
    var valido = nifValido(o.tipo);
    return generador(function (r) {
      var modo = o.modo || (r.bool(0.7) ? 'control' : 'formato');
      if (modo === 'formato') { return r.elige(FORMATOS_INVALIDOS)(r); }
      var nif = valido(r);
      var cuerpo = nif.slice(0, 8);
      var aceptados;
      var alternativas;
      if (LETRAS_ORGANIZACION_CIF.indexOf(nif.charAt(0)) >= 0) {
        var d = digitoControlCif(nif.slice(1, 8));
        aceptados = [String(d), LETRAS_CONTROL_CIF.charAt(d)];
        alternativas = ('0123456789' + LETRAS_CONTROL_CIF).split('');
      } else {
        aceptados = [nif.charAt(8)];
        alternativas = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      }
      return cuerpo + r.elige(alternativas.filter(function (c) { return aceptados.indexOf(c) < 0; }));
    });
  }

  /* ---------- Generadores de datos de la aplicación ---------- */

  var NOMBRES = ['Lucía', 'Marcos', 'Nadia', 'Hortensio', 'Aurora', 'Bruno', 'Celia', 'Dámaso', 'Elena', 'Fermín'];
  var APELLIDOS = ['Ejemplo', 'Ficticia', 'Prueba', 'Inventado', 'Muestra', 'Demo', 'Imaginario', 'Simulado'];
  var RAZONES = ['Semillas Imaginarias', 'Huertos Ficticios', 'Raíz Demo', 'Cosechas Inventadas', 'Brotes de Prueba'];
  var FORMAS_SOCIALES = ['S. L.', 'S. A.', 'S. Coop.'];
  var LOCALIDADES = ['Zaragoza', 'Huesca', 'Teruel', 'Localidad Ficticia', 'Villa de Ejemplo'];
  var FORMAS_PAGO = ['transferencia', 'tarjeta', 'bizum', 'domiciliacion'];
  var DESTINO_POR_DEFECTO = 'Fines generales de la Fundación Raíces Solidarias';
  var DOMINIOS_EMAIL = ['example.org', 'example.com', 'example.net'];

  function codigoPostal() {
    return generador(function (r) {
      var prefijoCp = r.bool(0.1) ? 50 : r.entero(1, 52);
      return rellena(prefijoCp, 2) + rellena(r.entero(0, 999), 3);
    });
  }

  function email() {
    var primero = ALFABETOS.minusculas.split('');
    var resto = (ALFABETOS.minusculas + ALFABETOS.digitos + '._').split('');
    return generador(function (r) {
      var usuario = r.elige(primero);
      var n = r.entero(0, 11);
      for (var i = 0; i < n; i++) { usuario += r.elige(resto); }
      return usuario + '@' + r.elige(DOMINIOS_EMAIL);
    });
  }

  function id() {
    var hex = '0123456789abcdef'.split('');
    return generador(function (r) {
      var partes = [8, 4, 4, 4, 12].map(function (n) {
        var s = '';
        for (var i = 0; i < n; i++) { s += r.elige(hex); }
        return s;
      });
      return partes.join('-');
    });
  }

  function instanteISO(r, fecha) {
    return fecha + 'T' + rellena(r.entero(8, 20), 2) + ':' + rellena(r.entero(0, 59), 2) + ':' +
      rellena(r.entero(0, 59), 2) + '.000Z';
  }

  /** Donante con la forma del modelo de datos (opciones {tipoPersona, nif, esDemo}). */
  function donante(opciones) {
    var o = opciones || {};
    var gId = id();
    var gFisica = nifValido('fisica');
    var gJuridica = nifValido('juridica');
    var gCp = codigoPostal();
    var gEmail = email();
    var gFecha = fechaISO();
    return generador(function (r) {
      var tipo = o.tipoPersona || (r.bool(0.75) ? 'fisica' : 'juridica');
      var cp = gCp(r);
      var alta = gFecha(r);
      var d = { id: gId(r), tipoPersona: tipo };
      if (tipo === 'fisica') {
        d.nombre = r.elige(NOMBRES);
        d.apellido1 = r.elige(APELLIDOS);
        d.apellido2 = r.elige(APELLIDOS);
      } else {
        d.razonSocial = r.elige(RAZONES) + ' ' + r.elige(FORMAS_SOCIALES);
      }
      d.nif = o.nif || (tipo === 'fisica' ? gFisica(r) : gJuridica(r));
      d.direccion = 'Calle Ficticia ' + r.entero(1, 200);
      d.cp = cp;
      d.localidad = r.elige(LOCALIDADES);
      d.provincia = PROVINCIAS[cp.slice(0, 2)];
      d.email = gEmail(r);
      d.fechaAlta = instanteISO(r, alta);
      d.consentimiento = { aceptado: true, fecha: d.fechaAlta, version: '1.0' };
      d.esDemo = o.esDemo === undefined ? r.bool() : o.esDemo;
      d.anonimizado = false;
      return d;
    });
  }

  /** Asigna el número de registro «AAAA-NNNN» correlativo por ejercicio, en orden de fecha. */
  function asignaRegistros(donaciones) {
    donaciones.sort(function (a, b) { return a.fechaISO < b.fechaISO ? -1 : (a.fechaISO > b.fechaISO ? 1 : 0); });
    var contadores = {};
    donaciones.forEach(function (d) {
      var anio = d.fechaISO.slice(0, 4);
      contadores[anio] = (contadores[anio] || 0) + 1;
      d.registro = anio + '-' + rellena(contadores[anio], 4);
    });
    return donaciones;
  }

  function creaDonacion(r, gens, donanteId, fecha) {
    var d = {
      id: gens.id(r),
      registro: '',
      donanteId: donanteId,
      fechaISO: fecha,
      centimos: gens.centimos(r),
      formaPago: r.elige(FORMAS_PAGO),
      recurrente: r.bool(0.3),
      destino: r.bool(0.8) ? DESTINO_POR_DEFECTO : 'Proyecto de prueba: ' + gens.texto(r)
    };
    if (r.bool(0.3)) { d.observaciones = gens.texto(r); }
    d.consentimiento = { aceptado: true, fecha: instanteISO(r, fecha), version: '1.0' };
    d.esDemo = r.bool();
    return d;
  }

  /**
   * Historial de donaciones ordenado por fecha, con número de registro correlativo por ejercicio.
   * Opciones: {donanteId | donanteIds, desde, hasta (años), min, max (nº de donaciones), centimos (generador)}.
   * Por defecto: un donante 'donante-1', años [actual-3, actual] sin fechas futuras, 0..12 donaciones.
   */
  function historialDonaciones(opciones) {
    var o = opciones || {};
    var anioActual = new Date().getFullYear();
    var ids = o.donanteIds || [o.donanteId || 'donante-1'];
    var gens = {
      id: id(),
      centimos: o.centimos || centimos(1, 2000000),
      texto: texto({ min: 1, max: 30 }),
      fecha: fechaISO({ desde: o.desde === undefined ? anioActual - 3 : o.desde, hasta: o.hasta === undefined ? anioActual : o.hasta })
    };
    var min = o.min === undefined ? 0 : o.min;
    var max = o.max === undefined ? 12 : o.max;
    compruebaRango(min, max, 'gen.historialDonaciones');
    return generador(function (r) {
      var n = r.entero(min, max);
      var donaciones = [];
      for (var i = 0; i < n; i++) {
        donaciones.push(creaDonacion(r, gens, r.elige(ids), gens.fecha(r)));
      }
      return asignaRegistros(donaciones);
    });
  }

  function entidadFicticia(r, gTexto) {
    return {
      denominacion: 'Fundación Raíces Solidarias',
      nif: 'G00000000 - FICTICIO',
      mision: 'Misión de prueba: ' + gTexto(r),
      direccion: 'Calle de las Raíces Ficticias, 0',
      cp: '50001',
      localidad: 'Zaragoza',
      provincia: 'Zaragoza',
      email: 'contacto@example.org',
      inscripcion: 'RF-ARA-0000-FICTICIO',
      firmanteNombre: 'Aurora Ejemplo Ficticia',
      firmanteCargo: 'Secretaría del Patronato',
      regimenLey49: true,
      esDemo: true
    };
  }

  /**
   * Estado completo y coherente con el modelo de datos persistido (rs.estado.v1):
   * NIF únicos, donaciones que referencian donantes existentes, registros correlativos únicos
   * por ejercicio y contadores de certificados coherentes. Serializable a JSON sin pérdidas.
   * Opciones: {anioRef (por defecto el año actual), minDonantes 0, maxDonantes 6, maxDonaciones 20}.
   */
  function estado(opciones) {
    var o = opciones || {};
    var anioRef = o.anioRef === undefined ? new Date().getFullYear() : o.anioRef;
    var minDonantes = o.minDonantes === undefined ? 0 : o.minDonantes;
    var maxDonantes = o.maxDonantes === undefined ? 6 : o.maxDonantes;
    var maxDonaciones = o.maxDonaciones === undefined ? 20 : o.maxDonaciones;
    compruebaRango(minDonantes, maxDonantes, 'gen.estado');
    var gDonante = donante();
    var gTexto = texto({ min: 0, max: 40 });
    var gens = {
      id: id(),
      centimos: centimos(1, 2000000),
      texto: texto({ min: 1, max: 30 }),
      fecha: fechaISO({ desde: anioRef - 3, hasta: anioRef })
    };
    return generador(function (r) {
      var nDonantes = r.entero(minDonantes, maxDonantes);
      var donantes = [];
      var nifs = {};
      var ids = {};
      var intentos = 0;
      while (donantes.length < nDonantes && intentos < nDonantes * 20) {
        intentos++;
        var d = gDonante(r);
        if (nifs[d.nif] || ids[d.id]) { continue; }
        nifs[d.nif] = true;
        ids[d.id] = true;
        donantes.push(d);
      }
      var donaciones = [];
      if (donantes.length > 0) {
        var nDonaciones = r.entero(0, maxDonaciones);
        for (var i = 0; i < nDonaciones; i++) {
          donaciones.push(creaDonacion(r, gens, r.elige(donantes).id, gens.fecha(r)));
        }
      }
      asignaRegistros(donaciones);
      var certificadoPorEjercicio = {};
      donaciones.forEach(function (don) {
        if (r.bool(0.3)) {
          var ejercicio = don.fechaISO.slice(0, 4);
          certificadoPorEjercicio[ejercicio] = (certificadoPorEjercicio[ejercicio] || 0) + 1;
          don.certificado = {
            codigo: 'CERT-' + ejercicio + '-' + rellena(certificadoPorEjercicio[ejercicio], 4),
            fechaExpedicion: instanteISO(r, don.fechaISO)
          };
        }
      });
      return {
        version: 1,
        entidad: entidadFicticia(r, gTexto),
        donantes: donantes,
        donaciones: donaciones,
        contadores: { certificadoPorEjercicio: certificadoPorEjercicio, anonimo: 0 }
      };
    });
  }

  function normalizaGen(gen) {
    if (typeof gen === 'function') { return gen; }
    if (Array.isArray(gen)) { return tupla.apply(null, gen); }
    if (gen && typeof gen === 'object') { return registro(gen); }
    throw new TypeError('Generador no válido: se esperaba una función, un array o un objeto de generadores');
  }

  /* ===================================================================
   * Registro de suites y casos
   * =================================================================== */

  var suites = [];
  var suiteActual = null;

  function suite(nombre, fn) {
    var s = { nombre: suiteActual ? suiteActual.nombre + ' › ' + nombre : String(nombre), casos: [], errorDefinicion: null };
    suites.push(s);
    var anterior = suiteActual;
    suiteActual = s;
    try {
      var devuelto = fn();
      if (devuelto && typeof devuelto.then === 'function') {
        s.errorDefinicion = new Error('La función de la suite debe ser síncrona: registra los casos con it/prop y pon el código asíncrono dentro de ellos');
      }
    } catch (e) {
      s.errorDefinicion = e;
    } finally {
      suiteActual = anterior;
    }
    return s;
  }

  function suiteDestino() {
    if (suiteActual) { return suiteActual; }
    var general = suites.filter(function (s) { return s.nombre === 'General'; })[0];
    if (!general) {
      general = { nombre: 'General', casos: [], errorDefinicion: null };
      suites.push(general);
    }
    return general;
  }

  function it(nombre, fn) {
    suiteDestino().casos.push({ tipo: 'ejemplo', nombre: String(nombre), fn: fn });
  }

  function prop(nombre, gen, fn, n) {
    var caso = { tipo: 'propiedad', nombre: String(nombre), fn: fn, n: Math.max(MIN_ITERACIONES, Math.floor(n) || MIN_ITERACIONES) };
    try {
      caso.gen = normalizaGen(gen);
    } catch (e) {
      caso.errorDefinicion = e;
    }
    suiteDestino().casos.push(caso);
  }

  /* ===================================================================
   * Ejecución
   * =================================================================== */

  function conLimite(promesa, ms, descripcion) {
    var temporizador;
    var limite = new Promise(function (_, rechazar) {
      temporizador = setTimeout(function () {
        rechazar(new Error(descripcion + ' superó el tiempo límite de ' + ms + ' ms'));
      }, ms);
    });
    return Promise.race([promesa, limite]).finally(function () { clearTimeout(temporizador); });
  }

  function clona(valor) {
    if (typeof structuredClone === 'function') {
      try { return structuredClone(valor); } catch (e) { /* valor no clonable: se usa tal cual */ }
    }
    return valor;
  }

  async function evalua(fn, valor, esTupla) {
    try {
      var copia = clona(valor);
      var resultado = esTupla ? fn.apply(null, copia) : fn(copia);
      if (resultado && typeof resultado.then === 'function') { resultado = await resultado; }
      if (resultado === false) { return { ok: false, error: new Error('La propiedad devolvió false') }; }
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e };
    }
  }

  async function reduce(gen, valor, fallo, fn) {
    var actual = valor;
    var errorActual = fallo.error;
    var pasos = 0;
    var intentos = 0;
    if (!gen.reduce) { return { valor: actual, error: errorActual, pasos: 0 }; }
    var mejorado = true;
    while (mejorado && intentos < MAX_PASOS_REDUCCION) {
      mejorado = false;
      var candidatos;
      try { candidatos = gen.reduce(actual) || []; } catch (e) { break; }
      for (var i = 0; i < candidatos.length && intentos < MAX_PASOS_REDUCCION; i++) {
        intentos++;
        var res = await evalua(fn, candidatos[i], gen.esTupla);
        if (!res.ok) {
          actual = candidatos[i];
          errorActual = res.error;
          pasos++;
          mejorado = true;
          break;
        }
      }
    }
    return { valor: actual, error: errorActual, pasos: pasos };
  }

  /**
   * Ejecuta una propiedad de forma aislada (también la usa la autocomprobación del runner).
   * Devuelve {ok, iteraciones, semilla} o, si falla, además {iteracion, original, contraejemplo,
   * reducciones, error}.
   */
  async function compruebaPropiedad(gen, fn, opciones) {
    var o = opciones || {};
    var g = normalizaGen(gen);
    var n = Math.max(1, Math.floor(o.n) || MIN_ITERACIONES);
    var semilla = (o.semilla === undefined ? configuracion.semilla : o.semilla) >>> 0;
    var r = creaAleatorio(semilla);
    for (var i = 0; i < n; i++) {
      var valor;
      try {
        valor = g(r);
      } catch (e) {
        return { ok: false, iteraciones: n, iteracion: i + 1, semilla: semilla, errorGenerador: true, error: e };
      }
      var original = clona(valor);
      var res = await evalua(fn, valor, g.esTupla);
      if (!res.ok) {
        var reducido = await reduce(g, original, res, fn);
        return {
          ok: false, iteraciones: n, iteracion: i + 1, semilla: semilla,
          original: original, contraejemplo: reducido.valor, reducciones: reducido.pasos, error: reducido.error
        };
      }
    }
    return { ok: true, iteraciones: n, semilla: semilla };
  }

  function mensajeError(e) {
    if (e === undefined) { return 'Error desconocido'; }
    if (e && typeof e === 'object' && 'message' in e) {
      return (e.name && e.name !== 'Error' && e.name !== 'FalloAsercion' ? e.name + ': ' : '') + e.message;
    }
    return formatea(e);
  }

  function describeFallo(caso, res) {
    if (caso.tipo !== 'propiedad' || (!('contraejemplo' in res) && !res.errorGenerador)) {
      return mensajeError(res.error);
    }
    if (res.errorGenerador) {
      return 'El generador falló en la iteración ' + res.iteracion + ': ' + mensajeError(res.error);
    }
    var lineas = [
      'Contraejemplo: ' + formatea(res.contraejemplo),
      'Error: ' + mensajeError(res.error),
      'Falló en la iteración ' + res.iteracion + ' de ' + res.iteraciones +
        (res.reducciones ? '; reducido en ' + res.reducciones + ' paso(s) desde ' + formatea(res.original) : '') + '.'
    ];
    return lineas.join('\n');
  }

  function coincideFiltro(filtro, nombreSuite, nombreCaso) {
    if (!filtro) { return true; }
    var f = filtro.toLowerCase();
    return nombreSuite.toLowerCase().indexOf(f) >= 0 || nombreCaso.toLowerCase().indexOf(f) >= 0;
  }

  /* Copia de seguridad del almacenamiento de la aplicación (claves «rs.»): las pruebas pueden
   * usar localStorage y, bajo file://, comparten origen con src/index.html. */
  function respaldaAlmacen() {
    try {
      var copia = {};
      for (var i = 0; i < localStorage.length; i++) {
        var clave = localStorage.key(i);
        if (clave && clave.indexOf('rs.') === 0) { copia[clave] = localStorage.getItem(clave); }
      }
      return copia;
    } catch (e) {
      return null;
    }
  }

  function restauraAlmacen(copia) {
    if (!copia) { return; }
    try {
      var claves = [];
      for (var i = 0; i < localStorage.length; i++) { claves.push(localStorage.key(i)); }
      claves.forEach(function (clave) {
        if (clave && clave.indexOf('rs.') === 0 && !Object.prototype.hasOwnProperty.call(copia, clave)) {
          localStorage.removeItem(clave);
        }
      });
      Object.keys(copia).forEach(function (clave) { localStorage.setItem(clave, copia[clave]); });
    } catch (e) { /* almacenamiento no disponible: nada que restaurar */ }
  }

  /** Contenedor limpio para renderizar vistas durante una prueba (se vacía al terminar). */
  function banco() {
    var nodo = document.getElementById('banco-pruebas');
    if (!nodo) {
      nodo = document.createElement('div');
      nodo.id = 'banco-pruebas';
      nodo.className = 'banco-pruebas';
      document.body.appendChild(nodo);
    }
    while (nodo.firstChild) { nodo.removeChild(nodo.firstChild); }
    return nodo;
  }

  function limpiaBanco() {
    var nodo = document.getElementById('banco-pruebas');
    if (nodo) { while (nodo.firstChild) { nodo.removeChild(nodo.firstChild); } }
  }

  function cede() { return new Promise(function (resolver) { setTimeout(resolver, 0); }); }

  /**
   * Ejecuta todas las suites registradas en orden.
   * opciones: {semilla, filtro, alResultado(resultadoCaso, resultadoSuite)}.
   * Devuelve {semilla, filtro, total, pasadas, fallidas, ms, suites:[{nombre, casos:[...]}]}.
   */
  async function ejecuta(opciones) {
    var o = opciones || {};
    var semilla = (o.semilla === undefined ? configuracion.semilla : o.semilla) >>> 0;
    var filtro = o.filtro === undefined ? configuracion.filtro : o.filtro;
    var inicio = performance.now();
    var resumen = { semilla: semilla, filtro: filtro, total: 0, pasadas: 0, fallidas: 0, ms: 0, suites: [] };
    var respaldo = respaldaAlmacen();
    try {
      for (var i = 0; i < suites.length; i++) {
        var s = suites[i];
        var rs = { nombre: s.nombre, casos: [], pasadas: 0, fallidas: 0 };
        var casos = s.casos.slice();
        if (s.errorDefinicion) {
          casos.unshift({ tipo: 'ejemplo', nombre: 'Definición de la suite', errorDefinicion: s.errorDefinicion });
        }
        casos = casos.filter(function (c) { return c.errorDefinicion || coincideFiltro(filtro, s.nombre, c.nombre); });
        if (casos.length === 0) { continue; }
        resumen.suites.push(rs);
        for (var j = 0; j < casos.length; j++) {
          var caso = casos[j];
          var t0 = performance.now();
          var res;
          if (caso.errorDefinicion) {
            res = { ok: false, error: caso.errorDefinicion };
          } else if (caso.tipo === 'ejemplo') {
            try {
              await conLimite(Promise.resolve().then(caso.fn), LIMITE_CASO_MS, 'La prueba');
              res = { ok: true };
            } catch (e) {
              res = { ok: false, error: e };
            }
          } else {
            try {
              res = await conLimite(
                compruebaPropiedad(caso.gen, caso.fn, { n: caso.n, semilla: derivaSemilla(semilla, s.nombre, caso.nombre) }),
                LIMITE_CASO_MS * 4, 'La propiedad');
            } catch (e) {
              res = { ok: false, error: e };
            }
          }
          var resultado = {
            suite: s.nombre,
            nombre: caso.nombre,
            tipo: caso.tipo,
            ok: res.ok,
            iteraciones: caso.tipo === 'propiedad' ? caso.n : undefined,
            ms: Math.round(performance.now() - t0),
            detalle: res.ok ? '' : describeFallo(caso, res),
            contraejemplo: res.contraejemplo
          };
          rs.casos.push(resultado);
          resumen.total++;
          if (res.ok) { resumen.pasadas++; rs.pasadas++; } else { resumen.fallidas++; rs.fallidas++; }
          if (typeof o.alResultado === 'function') {
            try { o.alResultado(resultado, rs); } catch (e) { /* la interfaz no debe romper la ejecución */ }
          }
          limpiaBanco();
          await cede();
        }
      }
    } finally {
      restauraAlmacen(respaldo);
      limpiaBanco();
    }
    resumen.ms = Math.round(performance.now() - inicio);
    RS.test.resultados = resumen;
    return resumen;
  }

  /* ===================================================================
   * Exportación
   * =================================================================== */

  var configuracion = leeConfiguracion();

  RS.test = {
    config: configuracion,
    suite: suite,
    it: it,
    prop: prop,
    assert: assert,
    eq: assert.eq,
    ne: assert.ne,
    ok: assert.ok,
    throws: assert.throws,
    rechaza: assert.rechaza,
    close: assert.close,
    falla: assert.falla,
    iguales: iguales,
    formatea: formatea,
    gen: {
      generador: generador,
      int: int,
      nat: nat,
      centimos: centimos,
      bool: bool,
      elige: elige,
      constante: constante,
      unoDe: unoDe,
      mapa: mapa,
      filtra: filtra,
      tupla: tupla,
      registro: registro,
      lista: lista,
      texto: texto,
      fechaISO: fechaISO,
      dni: dni,
      nie: nie,
      cif: cif,
      nifValido: nifValido,
      nifInvalido: nifInvalido,
      codigoPostal: codigoPostal,
      email: email,
      id: id,
      donante: donante,
      historialDonaciones: historialDonaciones,
      estado: estado
    },
    ALFABETOS: ALFABETOS,
    ref: {
      TABLA_DNI: TABLA_DNI,
      LETRAS_ORGANIZACION_CIF: LETRAS_ORGANIZACION_CIF,
      LETRAS_CONTROL_CIF: LETRAS_CONTROL_CIF,
      letraDni: letraDni,
      digitoControlCif: digitoControlCif,
      controlesCifValidos: controlesCifValidos,
      controlCif: controlCif,
      PROVINCIAS: PROVINCIAS,
      FORMAS_PAGO: FORMAS_PAGO,
      DESTINO_POR_DEFECTO: DESTINO_POR_DEFECTO
    },
    creaAleatorio: creaAleatorio,
    derivaSemilla: derivaSemilla,
    compruebaPropiedad: compruebaPropiedad,
    banco: banco,
    ejecuta: ejecuta,
    suites: suites,
    resultados: null,
    MIN_ITERACIONES: MIN_ITERACIONES
  };
})(window);
