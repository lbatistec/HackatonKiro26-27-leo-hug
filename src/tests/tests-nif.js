/*
 * Pruebas de NIF y provincias (tarea 3.3): propiedades 1 a 5 y casos de ejemplo.
 *
 * Las propiedades contrastan RS.nif y RS.provincias con las implementaciones de
 * referencia independientes de RS.test.ref (tabla de letras del DNI, cálculo del
 * carácter de control del CIF y tabla de 52 provincias), no con el propio módulo.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var gen = T.gen;
  var ref = T.ref;

  var PREFIJO_NIE = { X: '0', Y: '1', Z: '2' };
  // Caracteres que encajan con la estructura del CIF en la posición de control.
  var CONTROLES_CIF_ESTRUCTURALES = '0123456789ABCDEFGHIJ'.split('');
  // Separadores que la normalización debe eliminar (incluye guiones tipográficos).
  var SEPARADORES = [' ', '  ', '-', '\t', '\u00A0', '\u2010', '\u2013', '\u2014', '\u2212'];

  function rellena(n, longitud) {
    var s = String(n);
    while (s.length < longitud) { s = '0' + s; }
    return s;
  }

  /** Reescribe un NIF con espacios y guiones intercalados y mayúsculas/minúsculas aleatorias. */
  function variante() {
    return gen.generador(function (r) {
      var nif = gen.nifValido()(r);
      var salida = r.bool(0.3) ? r.elige(SEPARADORES) : '';
      for (var i = 0; i < nif.length; i++) {
        var c = nif.charAt(i);
        salida += r.bool() ? c.toLowerCase() : c;
        if (r.bool(0.3)) { salida += r.elige(SEPARADORES); }
      }
      return [nif, salida];
    });
  }

  /** Texto arbitrario con separadores, minúsculas y, a veces, el Sufijo de demostración. */
  function textoConSufijo() {
    var alfabeto = T.ALFABETOS.general + '-\u2010\u2013\u2212\u00A0';
    var base = gen.texto({ min: 0, max: 15, alfabeto: alfabeto });
    var sufijos = [' - FICTICIO', ' - ficticio', '-FICTICIO', '  -  Ficticio  ', ' - FICTICIO - FICTICIO'];
    return gen.generador(function (r) {
      var s = base(r);
      return r.bool(0.4) ? s + r.elige(sufijos) : s;
    });
  }

  /** Códigos postales no válidos: longitud distinta de 5, prefijo 00 o 53–99, o caracteres no numéricos. */
  function codigoPostalInvalido() {
    var digitos = T.ALFABETOS.digitos;
    return gen.unoDe(
      gen.mapa(gen.int(0, 4), function (n, r) {
        var s = '';
        for (var i = 0; i < n; i++) { s += r.elige(digitos.split('')); }
        return s;
      }),
      gen.mapa(gen.int(6, 9), function (n, r) {
        var s = '';
        for (var i = 0; i < n; i++) { s += r.elige(digitos.split('')); }
        return s;
      }),
      gen.mapa(gen.int(0, 999), function (resto) { return '00' + rellena(resto, 3); }),
      gen.mapa(gen.tupla(gen.int(53, 99), gen.int(0, 999)), function (t) {
        return rellena(t[0], 2) + rellena(t[1], 3);
      }),
      gen.mapa(gen.tupla(gen.codigoPostal(), gen.int(0, 4)), function (t, r) {
        // CP válido con un carácter sustituido por otro no numérico (o con espacios alrededor).
        var cp = t[0];
        var pos = t[1];
        var c = r.elige(['A', 'o', ' ', '-', '.', 'º']);
        return r.bool(0.2) ? ' ' + cp : cp.slice(0, pos) + c + cp.slice(pos + 1);
      })
    );
  }

  T.suite('NIF › propiedades', function () {
    /*
     * Feature: raices-solidarias-donaciones, Property 1: La letra de control del DNI/NIE se valida de forma exacta
     * **Validates: Requirements 2.7**
     */
    T.prop('Property 1: la letra de control del DNI/NIE se valida de forma exacta',
      [gen.int(0, 99999999), gen.elige(['DNI', 'X', 'Y', 'Z'])],
      function (numero, clase) {
        var cuerpo;
        var correcta;
        if (clase === 'DNI') {
          cuerpo = rellena(numero, 8);
          correcta = ref.letraDni(numero);
        } else {
          var digitos = rellena(numero % 10000000, 7);
          cuerpo = clase + digitos;
          correcta = ref.letraDni(PREFIJO_NIE[clase] + digitos);
        }
        var tipoEsperado = clase === 'DNI' ? 'DNI' : 'NIE';

        var bueno = RS.nif.valida(cuerpo + correcta, 'fisica');
        T.ok(bueno.ok, 'debe aceptar ' + cuerpo + correcta);
        T.eq(bueno.tipo, tipoEsperado);
        T.eq(bueno.nif, cuerpo + correcta);

        ref.TABLA_DNI.split('').forEach(function (letra) {
          if (letra === correcta) { return; }
          var malo = RS.nif.valida(cuerpo + letra, 'fisica');
          T.ok(!malo.ok, 'debe rechazar ' + cuerpo + letra);
          T.eq(malo.error, 'control', 'error de ' + cuerpo + letra);
          T.eq(malo.tipo, tipoEsperado);
        });
      }, 200);

    /*
     * Feature: raices-solidarias-donaciones, Property 2: La validación de CIF comprueba el carácter de control
     * **Validates: Requirements 2.7**
     */
    T.prop('Property 2: la validación de CIF comprueba el carácter de control',
      [gen.elige(ref.LETRAS_ORGANIZACION_CIF.split('')), gen.int(0, 9999999)],
      function (letra, numero) {
        var digitos = rellena(numero, 7);
        var esperados = ref.controlesCifValidos(letra, digitos);
        T.eq(RS.nif.controlesCifValidos(letra, digitos).slice().sort(), esperados.slice().sort(),
          'controles admitidos para ' + letra + digitos);

        esperados.forEach(function (control) {
          var r = RS.nif.valida(letra + digitos + control, 'juridica');
          T.ok(r.ok, 'debe aceptar ' + letra + digitos + control);
          T.eq(r.tipo, 'CIF');
        });

        CONTROLES_CIF_ESTRUCTURALES.forEach(function (control) {
          if (esperados.indexOf(control) >= 0) { return; }
          var r = RS.nif.valida(letra + digitos + control, 'juridica');
          T.ok(!r.ok, 'debe rechazar ' + letra + digitos + control);
          T.eq(r.error, 'control', 'error de ' + letra + digitos + control);
        });
      }, 200);

    /*
     * Feature: raices-solidarias-donaciones, Property 3: La normalización de NIF es idempotente
     * **Validates: Requirements 2.13**
     */
    T.prop('Property 3: la normalización de NIF es idempotente', textoConSufijo(), function (txt) {
      var una = RS.nif.normaliza(txt);
      T.eq(RS.nif.normaliza(una), una, 'normaliza(normaliza(x))');
      T.ok(!/[\s\-\u2010-\u2015\u2212]/.test(una), 'sin espacios ni guiones: ' + JSON.stringify(una));
      T.eq(una, una.toUpperCase(), 'sin minúsculas');
      T.ok(!/-\s*FICTICIO\s*$/.test(una), 'sin Sufijo de demostración');
    });

    /*
     * Feature: raices-solidarias-donaciones, Property 4: NIF equivalentes se detectan como duplicados
     * **Validates: Requirements 2.9**
     * El Store aún no expone una detección de duplicados: se comprueba que todas las
     * reescrituras comparten la misma clave tras normalizar, que es la que se compara.
     */
    T.prop('Property 4: NIF equivalentes se detectan como duplicados', variante(), function (par) {
      var original = par[0];
      var reescrito = par[1];
      T.eq(RS.nif.normaliza(reescrito), RS.nif.normaliza(original), 'clave de ' + JSON.stringify(reescrito));
      T.eq(RS.nif.normaliza(reescrito), original);
      var v = RS.nif.valida(reescrito);
      T.ok(v.ok, 'la reescritura sigue siendo válida');
      T.eq(v.nif, original);
    });
  });

  T.suite('Provincias › propiedades', function () {
    /*
     * Feature: raices-solidarias-donaciones, Property 5: El código postal determina la provincia
     * **Validates: Requirements 2.10, 2.11**
     */
    T.prop('Property 5: el código postal determina la provincia',
      [gen.codigoPostal(), codigoPostalInvalido()],
      function (valido, invalido) {
        var r = RS.provincias.porCodigoPostal(valido);
        T.ok(r.ok, 'debe aceptar ' + valido);
        T.eq(r.codigo, valido.slice(0, 2));
        T.eq(r.provincia, ref.PROVINCIAS[valido.slice(0, 2)]);

        var m = RS.provincias.porCodigoPostal(invalido);
        T.ok(!m.ok, 'debe rechazar ' + JSON.stringify(invalido));
        T.ok(typeof m.motivo === 'string' && m.motivo.length > 0, 'con motivo');
        T.ok(m.provincia === undefined, 'sin provincia propuesta');
      }, 200);
  });

  T.suite('NIF › ejemplos', function () {
    T.it('acepta DNI, NIE y CIF conocidos', function () {
      T.eq(RS.nif.valida('12345678Z', 'fisica'), { ok: true, tipo: 'DNI', nif: '12345678Z' });
      T.eq(RS.nif.valida('X1234567L', 'fisica'), { ok: true, tipo: 'NIE', nif: 'X1234567L' });
      T.eq(RS.nif.valida('B12345674', 'juridica'), { ok: true, tipo: 'CIF', nif: 'B12345674' });
      T.eq(RS.nif.valida('Q1234567D', 'juridica'), { ok: true, tipo: 'CIF', nif: 'Q1234567D' });
    });

    T.it('distingue formato incorrecto de carácter de control incorrecto', function () {
      var control = RS.nif.valida('12345678A', 'fisica');
      T.eq(control.error, 'control');
      T.eq(control.motivo, RS.nif.MENSAJES.CONTROL_FISICA);
      var formato = RS.nif.valida('1234567Z', 'fisica');
      T.eq(formato.error, 'formato');
      T.eq(formato.motivo, RS.nif.MENSAJES.FORMATO_FISICA);
      T.eq(RS.nif.valida('', 'fisica').error, 'formato');
      T.eq(RS.nif.valida('B12345675', 'juridica').error, 'control');
      T.eq(RS.nif.valida('B1234567K', 'juridica').error, 'formato');
    });

    T.it('aplica el formato según el tipo de persona', function () {
      T.eq(RS.nif.valida('B12345674', 'fisica').error, 'formato');
      T.eq(RS.nif.valida('12345678Z', 'juridica').error, 'formato');
      T.eq(RS.nif.valida('12345678Z').tipo, 'DNI');
      T.eq(RS.nif.valida('B12345674').tipo, 'CIF');
    });

    T.it('respeta el carácter de control exigido por la letra de organización', function () {
      T.ok(!RS.nif.valida('A1234567D', 'juridica').ok, 'A exige dígito');
      T.ok(!RS.nif.valida('Q12345674', 'juridica').ok, 'Q exige letra');
      T.ok(RS.nif.valida('G12345674', 'juridica').ok, 'G admite dígito');
      T.ok(RS.nif.valida('G1234567D', 'juridica').ok, 'G admite letra');
    });

    T.it('normaliza espacios, guiones, minúsculas y el Sufijo de demostración', function () {
      T.eq(RS.nif.normaliza(' 12 345 678-z '), '12345678Z');
      T.eq(RS.nif.normaliza('x-1234567-l'), 'X1234567L');
      T.eq(RS.nif.normaliza('G00000000 - FICTICIO'), 'G00000000');
      T.eq(RS.nif.normaliza(null), '');
      T.eq(RS.nif.valida('12 345 678-z', 'fisica').nif, '12345678Z');
    });

    T.it('reconoce y valida el Valor reservado de demostración de la Entidad', function () {
      T.ok(RS.nif.esDemoEntidad('G00000000 - FICTICIO'));
      T.ok(RS.nif.esDemoEntidad('g00000000 - ficticio'));
      T.ok(!RS.nif.esDemoEntidad('G00000000'));
      T.ok(!RS.nif.esDemoEntidad('B12345674 - FICTICIO'));
      T.eq(RS.nif.valida('G00000000 - FICTICIO', 'juridica'), { ok: true, tipo: 'CIF', nif: 'G00000000' });
    });
  });

  T.suite('Provincias › ejemplos', function () {
    T.it('propone la provincia de códigos postales conocidos', function () {
      T.eq(RS.provincias.porCodigoPostal('50001'), { ok: true, codigo: '50', provincia: 'Zaragoza' });
      T.eq(RS.provincias.porCodigoPostal('01001').provincia, 'Araba/Álava');
      T.eq(RS.provincias.porCodigoPostal('28013').provincia, 'Madrid');
      T.eq(RS.provincias.porCodigoPostal('52001').provincia, 'Melilla');
    });

    T.it('rechaza longitudes y prefijos fuera de rango', function () {
      ['00123', '53000', '99999', '5000', '500011', '', ' 50001', '5000A'].forEach(function (cp) {
        T.ok(!RS.provincias.porCodigoPostal(cp).ok, 'debe rechazar ' + JSON.stringify(cp));
      });
      T.ok(!RS.provincias.porCodigoPostal(50001).ok, 'debe rechazar un número');
      T.ok(!RS.provincias.porCodigoPostal(null).ok, 'debe rechazar null');
    });

    T.it('la lista contiene las 52 provincias de la tabla oficial, en orden', function () {
      var lista = RS.provincias.lista();
      T.eq(lista.length, 52);
      lista.forEach(function (p, i) {
        T.eq(p.codigo, rellena(i + 1, 2));
        T.eq(p.provincia, ref.PROVINCIAS[p.codigo]);
      });
    });
  });
})(window.RS);
