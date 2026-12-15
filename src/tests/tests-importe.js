/*
 * Pruebas de importes, importe en letras y enmascarado (tarea 4.3).
 * Propiedades de corrección 6, 8, 9 y 10 del design.md y ejemplos concretos.
 *
 * Módulos bajo prueba: RS.importe (js/domain/importe.js),
 * RS.importeLetras (js/domain/importe-letras.js) y RS.mascara (js/domain/mascara.js).
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var gen = T.gen;

  function repite(car, n) {
    var s = '';
    for (var i = 0; i < n; i++) { s += car; }
    return s;
  }

  function rellena(n, longitud) {
    var s = String(n);
    while (s.length < longitud) { s = '0' + s; }
    return s;
  }

  /** Agrupa los dígitos de un entero no negativo en miles con el separador indicado. */
  function conMiles(euros, sep) {
    var s = String(euros);
    var salida = '';
    for (var i = s.length; i > 0; i -= 3) {
      var grupo = s.slice(Math.max(0, i - 3), i);
      salida = salida === '' ? grupo : grupo + sep + salida;
    }
    return salida;
  }

  /* ---------- Generadores específicos ---------- */

  /**
   * NIF válido escrito «como lo teclearía una persona»: con espacios o guiones
   * intercalados, en minúsculas y, a veces, con el sufijo « - FICTICIO».
   * Devuelve {escrito, normalizado} para comparar con un valor esperado independiente.
   */
  var gNifEscrito = gen.generador(function (r) {
    var normalizado = gen.nifValido()(r);
    var escrito = '';
    for (var i = 0; i < normalizado.length; i++) {
      var c = normalizado.charAt(i);
      escrito += r.bool(0.3) ? c.toLowerCase() : c;
      if (i < normalizado.length - 1 && r.bool(0.15)) { escrito += r.elige([' ', '-', ' - ']); }
    }
    if (r.bool(0.2)) { escrito += ' - FICTICIO'; }
    if (r.bool(0.2)) { escrito = '  ' + escrito + ' '; }
    return { escrito: escrito, normalizado: normalizado };
  });

  /** Importe válido como partes: euros enteros y céntimos (0..99). */
  var gPartesImporte = gen.registro({
    euros: gen.nat(99999999),
    cent: gen.nat(99)
  });

  /** Entradas que el parser de importe debe rechazar (Req 4.6). */
  var gImporteInvalido = gen.generador(function (r) {
    var tipo = r.elige(['vacio', 'noNumerico', 'cero', 'negativo', 'decimales']);
    switch (tipo) {
      case 'vacio':
        return { tipo: tipo, txt: r.elige(['', ' ', '   ', '\t', ' €', '€']) };
      case 'noNumerico': {
        // Al menos una letra o símbolo no admitido entre dígitos válidos.
        var intrusos = 'abcdefxyzABCXYZ+-*/#%$&eEñÑ'.split('');
        var base = String(r.entero(0, 99999));
        var pos = r.entero(0, base.length);
        return { tipo: tipo, txt: base.slice(0, pos) + r.elige(intrusos) + base.slice(pos) + (r.bool() ? ',' + rellena(r.entero(0, 99), 2) : '') };
      }
      case 'cero': {
        var ceros = repite('0', r.entero(1, 4));
        var sufijo = r.elige(['', ',0', ',00', '.0', '.00']);
        return { tipo: tipo, txt: ceros + sufijo + (r.bool(0.3) ? ' €' : '') };
      }
      case 'negativo': {
        var c = r.entero(1, 99999999);
        return { tipo: tipo, txt: '-' + RS.importe.formateaEuros(c).replace(' €', '') };
      }
      default: {
        // Más de 2 decimales: 3 a 6 cifras tras el último separador.
        var euros = String(r.entero(0, 999999));
        var nDec = r.entero(3, 6);
        var dec = '';
        for (var i = 0; i < nDec; i++) { dec += String(r.entero(0, 9)); }
        return { tipo: tipo, txt: euros + r.elige([',', '.']) + dec };
      }
    }
  });

  /* ---------- Ejemplos concretos ---------- */

  T.suite('Importes › ejemplos', function () {
    T.it('formateaEuros usa miles con punto, coma decimal y sufijo « €»', function () {
      T.eq(RS.importe.formateaEuros(123456), '1.234,56 €');
      T.eq(RS.importe.formateaEuros(5), '0,05 €');
      T.eq(RS.importe.formateaEuros(100000000), '1.000.000,00 €');
      T.throws(function () { RS.importe.formateaEuros(1.5); }, TypeError);
    });

    T.it('parseaEuros acepta coma o punto decimal, miles y « €» final', function () {
      T.eq(RS.importe.parseaEuros('1.234,56 €'), { ok: true, centimos: 123456 });
      T.eq(RS.importe.parseaEuros('1,234.56'), { ok: true, centimos: 123456 });
      T.eq(RS.importe.parseaEuros('12,5'), { ok: true, centimos: 1250 });
      T.eq(RS.importe.parseaEuros('25'), { ok: true, centimos: 2500 });
    });

    T.it('parseaEuros rechaza «1.234» por ambigua y los importes no positivos', function () {
      T.eq(RS.importe.parseaEuros('1.234').ok, false);
      T.eq(RS.importe.parseaEuros('0,00').ok, false);
      T.eq(RS.importe.parseaEuros('').ok, false);
      T.eq(RS.importe.parseaEuros('1,234,56').ok, false);
    });

    T.it('aLetras lee importes en español de España', function () {
      T.eq(RS.importeLetras.aLetras(123456), 'mil doscientos treinta y cuatro euros con cincuenta y seis céntimos');
      T.eq(RS.importeLetras.aLetras(100), 'un euro');
      T.eq(RS.importeLetras.aLetras(2100), 'veintiún euros');
      T.eq(RS.importeLetras.aLetras(10000), 'cien euros');
      T.eq(RS.importeLetras.aLetras(100000000), 'un millón de euros');
      T.eq(RS.importeLetras.aLetras(1), 'cero euros con un céntimo');
      T.throws(function () { RS.importeLetras.aLetras(-1); }, RangeError);
      T.throws(function () { RS.importeLetras.aLetras(RS.importeLetras.MAX_CENTIMOS + 1); }, RangeError);
    });

    T.it('mascara oculta el NIF y el email salvo la cola visible', function () {
      T.eq(RS.mascara.nif('12345678Z'), '****5678Z');
      T.eq(RS.mascara.nif('12 345 678-z'), '****5678Z');
      T.eq(RS.mascara.nif('G00000000 - FICTICIO'), '****00000');
      T.eq(RS.mascara.nif('1234'), '****');
      T.eq(RS.mascara.email('lucia@example.org'), 'l*****@example.org');
      T.eq(RS.mascara.email('sin-arroba'), '*****');
    });
  });

  /* ---------- Propiedades ---------- */

  T.suite('Importes › propiedades', function () {
    // Feature: raices-solidarias-donaciones, Property 6: El enmascarado conserva solo la cola visible
    // **Validates: Requirements 3.2, 3.3**
    T.prop('Propiedad 6: el enmascarado conserva solo la cola visible (NIF y email)',
      [gNifEscrito, gen.email()],
      function (nifEscrito, email) {
        var n = nifEscrito.normalizado;
        var nifMascara = RS.mascara.nif(nifEscrito.escrito);
        T.eq(nifMascara, repite('*', n.length - 5) + n.slice(-5), 'NIF ' + JSON.stringify(nifEscrito.escrito));
        T.eq(nifMascara.length, n.length, 'el NIF enmascarado conserva la longitud');

        var arroba = email.lastIndexOf('@');
        var usuario = email.slice(0, arroba);
        var dominio = email.slice(arroba + 1);
        var emailMascara = RS.mascara.email(email);
        T.eq(emailMascara, usuario.charAt(0) + '*****@' + dominio, 'email ' + JSON.stringify(email));
        // El número de asteriscos es fijo: no revela la longitud del usuario.
        T.eq(emailMascara.indexOf('@'), 6);
      });

    // Feature: raices-solidarias-donaciones, Property 8: El importe hace round-trip entre céntimos y texto español
    // **Validates: Requirements 4.7, 4.12, 6.5**
    T.prop('Propiedad 8: el importe hace round-trip entre céntimos y texto español',
      [gen.centimos(1, 99999999999), gPartesImporte],
      function (centimos, partes) {
        // 1) formatear y volver a parsear devuelve los mismos céntimos.
        var texto = RS.importe.formateaEuros(centimos);
        T.eq(RS.importe.parseaEuros(texto), { ok: true, centimos: centimos }, 'round-trip de ' + texto);

        // 2) el mismo valor con coma o con punto decimal (con y sin miles) da los mismos céntimos.
        var esperado = partes.euros * 100 + partes.cent;
        if (esperado === 0) { return; }
        var cent = rellena(partes.cent, 2);
        var variantes = [
          partes.euros + ',' + cent,
          partes.euros + '.' + cent,
          conMiles(partes.euros, '.') + ',' + cent,
          conMiles(partes.euros, ',') + '.' + cent
        ];
        variantes.forEach(function (v) {
          T.eq(RS.importe.parseaEuros(v), { ok: true, centimos: esperado }, 'variante ' + v);
        });
      });

    // Feature: raices-solidarias-donaciones, Property 9: El parser de importe rechaza entradas inválidas
    // **Validates: Requirements 4.6**
    T.prop('Propiedad 9: el parser de importe rechaza entradas inválidas',
      gImporteInvalido,
      function (caso) {
        var res = RS.importe.parseaEuros(caso.txt);
        T.eq(res.ok, false, caso.tipo + ' ' + JSON.stringify(caso.txt));
        T.ok(!('centimos' in res), 'no produce céntimos');
        T.ok(typeof res.motivo === 'string' && res.motivo.length > 0, 'indica el motivo');
      });

    // Feature: raices-solidarias-donaciones, Property 10: El importe en letras hace round-trip
    // **Validates: Requirements 6.5**
    T.prop('Propiedad 10: el importe en letras hace round-trip',
      gen.centimos(0, RS.importeLetras.MAX_CENTIMOS),
      function (centimos) {
        var letras = RS.importeLetras.aLetras(centimos);
        T.ok(/^[a-záéíóúñ ]+$/.test(letras), 'solo letras minúsculas y espacios: ' + letras);
        T.eq(RS.importeLetras.deLetras(letras), { ok: true, centimos: centimos }, letras);
      });
  });
})(window.RS);
