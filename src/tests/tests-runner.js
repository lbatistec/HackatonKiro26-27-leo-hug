/*
 * Autocomprobación del Runner de pruebas (tarea 2.1, Req 18.7).
 * Verifica las aserciones, la aleatoriedad reproducible, el bucle de propiedades con
 * reducción de contraejemplos y la validez de los generadores frente a validadores de
 * referencia escritos aquí, independientes del código de la aplicación.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var gen = T.gen;
  var ref = T.ref;

  /* Validador de referencia mínimo (algoritmo del design.md) para comprobar los generadores. */
  function esNifValidoRef(s) {
    if (/^[0-9]{8}[A-Z]$/.test(s)) {
      return s.charAt(8) === ref.letraDni(s.slice(0, 8));
    }
    if (/^[XYZ][0-9]{7}[A-Z]$/.test(s)) {
      return s.charAt(8) === ref.letraDni({ X: '0', Y: '1', Z: '2' }[s.charAt(0)] + s.slice(1, 8));
    }
    if (/^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/.test(s)) {
      return ref.controlesCifValidos(s.charAt(0), s.slice(1, 8)).indexOf(s.charAt(8)) >= 0;
    }
    return false;
  }

  T.suite('Runner › aserciones', function () {
    T.it('eq compara en profundidad objetos, arrays, Map, Set y arrays tipados', function () {
      T.eq({ a: [1, { b: 'x' }] }, { a: [1, { b: 'x' }] });
      T.eq(new Map([['k', [1, 2]]]), new Map([['k', [1, 2]]]));
      T.eq(new Set([1, 'dos']), new Set(['dos', 1]));
      T.eq(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]));
      T.eq(NaN, NaN);
      T.ok(!T.iguales({ a: 1 }, { a: 1, b: undefined }), 'claves distintas');
      T.ok(!T.iguales([1, 2], [2, 1]), 'orden de arrays');
      T.ok(!T.iguales(new Uint8Array([1]), [1]), 'tipos distintos');
    });

    T.it('eq lanza un error que muestra el valor esperado y el obtenido', function () {
      var error = T.throws(function () { T.eq({ n: 1 }, { n: 2 }, 'importe'); });
      T.ok(/importe/.test(error.message) && /n: 2/.test(error.message) && /n: 1/.test(error.message), error.message);
    });

    T.it('ok, ne, close y falla se comportan como se espera', function () {
      T.ok(true);
      T.ne(1, 2);
      T.close(0.1 + 0.2, 0.3);
      T.throws(function () { T.ok(0); });
      T.throws(function () { T.ne('a', 'a'); });
      T.throws(function () { T.close(1, 1.1, 0.01); });
      T.throws(function () { T.falla('motivo'); }, /motivo/);
    });

    T.it('throws comprueba el mensaje y el tipo de error, y falla si no se lanza nada', function () {
      T.throws(function () { throw new TypeError('tipo malo'); }, TypeError);
      T.throws(function () { throw new Error('mensaje concreto'); }, /concreto/);
      T.throws(function () { T.throws(function () { /* no lanza */ }); });
      T.throws(function () { T.throws(function () { throw new Error('a'); }, /b/); });
    });

    T.it('rechaza espera el rechazo de una promesa (pruebas asíncronas)', async function () {
      await T.rechaza(function () { return Promise.reject(new Error('rechazada')); }, /rechazada/);
      var error = await T.rechaza(function () { return T.rechaza(function () { return Promise.resolve(1); }); });
      T.ok(/rechazara/.test(error.message), error.message);
    });

    T.it('formatea muestra cadenas entre comillas, Map y referencias circulares', function () {
      T.eq(T.formatea('a"b'), '"a\\"b"');
      T.eq(T.formatea([1, 'x', null, undefined]), '[1, "x", null, undefined]');
      T.eq(T.formatea(new Map([['a', 1]])), 'Map {"a" => 1}');
      var circular = { nombre: 'c' };
      circular.yo = circular;
      T.eq(T.formatea(circular), '{nombre: "c", yo: [referencia circular]}');
    });
  });

  T.suite('Runner › aleatoriedad y propiedades', function () {
    T.it('la misma semilla produce la misma secuencia y otra semilla, otra distinta', function () {
      var a = T.creaAleatorio(12345);
      var b = T.creaAleatorio(12345);
      var c = T.creaAleatorio(54321);
      var sa = [];
      var sb = [];
      var sc = [];
      for (var i = 0; i < 50; i++) { sa.push(a.real()); sb.push(b.real()); sc.push(c.real()); }
      T.eq(sa, sb);
      T.ne(sa, sc);
      T.ok(sa.every(function (x) { return x >= 0 && x < 1; }), 'valores en [0, 1)');
    });

    T.it('la semilla de cada propiedad deriva de la global y del nombre, de forma estable', function () {
      T.eq(T.derivaSemilla(7, 'suite', 'caso'), T.derivaSemilla(7, 'suite', 'caso'));
      T.ne(T.derivaSemilla(7, 'suite', 'caso'), T.derivaSemilla(8, 'suite', 'caso'));
      T.ne(T.derivaSemilla(7, 'suite', 'caso'), T.derivaSemilla(7, 'suite', 'otro'));
    });

    T.it('la configuración expone una semilla entera de 32 bits', function () {
      T.ok(Number.isInteger(T.config.semilla) && T.config.semilla >= 0 && T.config.semilla <= 4294967295);
      T.eq(T.MIN_ITERACIONES, 100);
    });

    T.it('una propiedad que se cumple se evalúa exactamente n veces', async function () {
      var llamadas = 0;
      var res = await T.compruebaPropiedad(gen.int(0, 9), function () { llamadas++; return true; }, { n: 150, semilla: 1 });
      T.ok(res.ok);
      T.eq(llamadas, 150);
    });

    T.it('una propiedad falsa se reduce al contraejemplo mínimo', async function () {
      var res = await T.compruebaPropiedad(gen.int(0, 1000), function (x) { return x < 50; }, { semilla: 99 });
      T.ok(!res.ok, 'debe fallar');
      T.eq(res.contraejemplo, 50);
      T.ok(res.original >= 50);
    });

    T.it('los contraejemplos de una tupla se reducen y los argumentos se pasan separados', async function () {
      var res = await T.compruebaPropiedad([gen.int(0, 100), gen.int(0, 100)], function (a, b) {
        T.ok(a + b < 100, 'suma ' + (a + b));
      }, { semilla: 3 });
      T.ok(!res.ok, 'debe fallar');
      T.eq(res.contraejemplo[0] + res.contraejemplo[1], 100);
      T.ok(/suma 100/.test(res.error.message), res.error.message);
    });

    T.it('las listas y los textos se reducen a la entrada mínima que falla', async function () {
      var resLista = await T.compruebaPropiedad(gen.lista(gen.int(0, 100), { min: 0, max: 20 }), function (xs) {
        return xs.indexOf(7) < 0 && xs.length < 3;
      }, { semilla: 5 });
      T.ok(!resLista.ok);
      T.ok(resLista.contraejemplo.length === 3 || T.iguales(resLista.contraejemplo, [7]),
        'contraejemplo ' + T.formatea(resLista.contraejemplo));
      var resTexto = await T.compruebaPropiedad(gen.texto({ min: 0, max: 30, alfabeto: 'ab<' }), function (s) {
        return s.indexOf('<') < 0;
      }, { semilla: 8 });
      T.ok(!resTexto.ok);
      T.eq(resTexto.contraejemplo, '<');
    });

    T.it('con la misma semilla una propiedad falla con la misma entrada original', async function () {
      var g = gen.texto({ min: 0, max: 15 });
      var f = function (s) { return s.length < 12; };
      var r1 = await T.compruebaPropiedad(g, f, { semilla: 2024 });
      var r2 = await T.compruebaPropiedad(g, f, { semilla: 2024 });
      T.ok(!r1.ok && !r2.ok);
      T.eq(r1.original, r2.original);
      T.eq(r1.iteracion, r2.iteracion);
    });

    T.it('una excepción o un false dentro de la propiedad cuentan como fallo', async function () {
      var r1 = await T.compruebaPropiedad(gen.bool(), function () { throw new Error('explota'); }, { semilla: 1 });
      var r2 = await T.compruebaPropiedad(gen.bool(), function () { return false; }, { semilla: 1 });
      T.ok(!r1.ok && /explota/.test(r1.error.message));
      T.ok(!r2.ok && /false/.test(r2.error.message));
    });

    T.it('las propiedades asíncronas se esperan antes de decidir el resultado', async function () {
      var res = await T.compruebaPropiedad(gen.nat(10), function (x) {
        return new Promise(function (resolver) { setTimeout(function () { resolver(x !== 4); }, 0); });
      }, { semilla: 11, n: 100 });
      T.ok(!res.ok);
      T.eq(res.contraejemplo, 4);
    });

    // prop() eleva n por debajo del mínimo a 100 iteraciones (se comprueba en el caso siguiente).
    var evaluaciones = 0;
    T.prop('prop() ejecuta al menos 100 iteraciones aunque se pidan menos', gen.bool(), function () {
      evaluaciones++;
    }, 10);
    T.it('la propiedad anterior se evaluó 100 veces', function () {
      T.eq(evaluaciones, 100);
    });

    T.it('banco() devuelve un contenedor vacío dentro del documento', function () {
      var b = T.banco();
      b.appendChild(document.createElement('p'));
      var b2 = T.banco();
      T.ok(b === b2 && document.body.contains(b2));
      T.eq(b2.childNodes.length, 0);
    });
  });

  T.suite('Runner › generadores básicos', function () {
    T.prop('int y nat respetan el rango y devuelven enteros', [gen.int(-5, 5), gen.nat(3)], function (a, b) {
      return Number.isInteger(a) && a >= -5 && a <= 5 && Number.isInteger(b) && b >= 0 && b <= 3;
    });

    T.it('int genera los dos extremos del rango', async function () {
      var vistos = {};
      await T.compruebaPropiedad(gen.int(-3, 3), function (x) { vistos[x] = true; }, { n: 300, semilla: 4 });
      T.ok(vistos[-3] && vistos[3], 'extremos ' + T.formatea(Object.keys(vistos)));
    });

    T.prop('centimos genera enteros en [1, 99.999.999]', gen.centimos(), function (c) {
      return Number.isInteger(c) && c >= 1 && c <= 99999999;
    }, 500);

    T.prop('texto respeta la longitud y el alfabeto', gen.texto({ min: 2, max: 6, alfabeto: 'añ€' }), function (s) {
      var cs = Array.from(s);
      return cs.length >= 2 && cs.length <= 6 && cs.every(function (c) { return 'añ€'.indexOf(c) >= 0; });
    });

    T.prop('lista respeta la longitud mínima y máxima', gen.lista(gen.bool(), { min: 1, max: 4 }), function (xs) {
      return Array.isArray(xs) && xs.length >= 1 && xs.length <= 4;
    });

    T.prop('fechaISO genera fechas reales del rango y no futuras', gen.fechaISO({ desde: 2020 }), function (f) {
      var d = new Date(f + 'T00:00:00Z');
      var hoy = new Date();
      return /^\d{4}-\d{2}-\d{2}$/.test(f) && d.toISOString().slice(0, 10) === f &&
        Number(f.slice(0, 4)) >= 2020 && d.getTime() <= Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    });
  });

  T.suite('Runner › generadores de NIF', function () {
    T.it('las referencias reproducen ejemplos conocidos de DNI, NIE y CIF', function () {
      T.eq(ref.letraDni(12345678), 'Z');
      T.eq(ref.letraDni('01234567'), 'L');       // NIE X1234567L
      T.eq(ref.digitoControlCif('1234567'), 4);  // B12345674
      T.eq(ref.controlCif('B', '1234567'), '4');
      T.eq(ref.controlCif('P', '1234567'), 'D'); // P1234567D
      T.eq(ref.controlesCifValidos('G', '0000000'), ['0', 'J']);
      T.eq(Object.keys(ref.PROVINCIAS).length, 52);
    });

    T.prop('nifValido("DNI") genera DNI con su letra de control', gen.nifValido('DNI'), function (s) {
      return /^[0-9]{8}[A-Z]$/.test(s) && s.charAt(8) === ref.letraDni(s.slice(0, 8));
    });

    T.prop('nifValido("NIE") genera NIE con prefijo X/Y/Z y letra correcta', gen.nifValido('NIE'), function (s) {
      return /^[XYZ][0-9]{7}[A-Z]$/.test(s) && esNifValidoRef(s);
    });

    T.prop('nifValido("juridica") genera CIF con carácter de control aceptado', gen.nifValido('juridica'), function (s) {
      return /^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/.test(s) && esNifValidoRef(s);
    });

    T.prop('nifValido() sin tipo siempre es válido y está normalizado', gen.nifValido(), function (s) {
      return esNifValidoRef(s) && s === s.toUpperCase() && !/[\s-]/.test(s);
    }, 300);

    T.prop('nifInvalido() nunca es válido y no contiene separadores ni minúsculas', gen.nifInvalido(), function (s) {
      return !esNifValidoRef(s) && s === s.toUpperCase() && !/[\s-]/.test(s);
    }, 300);

    T.prop('nifInvalido({modo:"control"}) conserva la estructura y solo cambia el control',
      gen.nifInvalido({ tipo: 'CIF', modo: 'control' }), function (s) {
        return /^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/.test(s) && !esNifValidoRef(s);
      });

    T.prop('codigoPostal genera 5 dígitos con prefijo de provincia 01-52', gen.codigoPostal(), function (cp) {
      return /^[0-9]{5}$/.test(cp) && Object.prototype.hasOwnProperty.call(ref.PROVINCIAS, cp.slice(0, 2));
    });
  });

  T.suite('Runner › generadores de datos de la aplicación', function () {
    T.prop('historialDonaciones: fechas ordenadas, registros AAAA-NNNN correlativos y datos válidos',
      gen.historialDonaciones({ donanteIds: ['a', 'b'], max: 15 }), function (lista) {
        var porAnio = {};
        var ahora = new Date();
        var hoy = ahora.getFullYear() + '-' + String(ahora.getMonth() + 1).padStart(2, '0') + '-' +
          String(ahora.getDate()).padStart(2, '0');
        lista.forEach(function (d, i) {
          if (i > 0) { T.ok(lista[i - 1].fechaISO <= d.fechaISO, 'orden por fecha'); }
          var anio = d.fechaISO.slice(0, 4);
          porAnio[anio] = (porAnio[anio] || 0) + 1;
          T.eq(d.registro, anio + '-' + String(porAnio[anio]).padStart(4, '0'));
          T.ok(Number.isInteger(d.centimos) && d.centimos > 0, 'céntimos positivos');
          T.ok(ref.FORMAS_PAGO.indexOf(d.formaPago) >= 0, 'forma de pago');
          T.ok(d.donanteId === 'a' || d.donanteId === 'b', 'donante');
          T.ok(d.fechaISO <= hoy || d.fechaISO.slice(0, 4) > hoy.slice(0, 4), 'fecha no futura');
          T.eq(d.consentimiento.version, '1.0');
        });
      });

    T.prop('estado: NIF únicos, referencias válidas, contadores coherentes y JSON sin pérdidas',
      gen.estado(), function (e) {
        T.eq(e.version, 1);
        T.eq(JSON.parse(JSON.stringify(e)), e, 'round-trip JSON');
        var nifs = e.donantes.map(function (d) { return d.nif; });
        T.eq(new Set(nifs).size, nifs.length, 'NIF únicos');
        T.ok(nifs.every(esNifValidoRef), 'NIF válidos');
        var ids = new Set(e.donantes.map(function (d) { return d.id; }));
        T.ok(e.donaciones.every(function (d) { return ids.has(d.donanteId); }), 'donanteId existente');
        var registros = e.donaciones.map(function (d) { return d.registro; });
        T.eq(new Set(registros).size, registros.length, 'registros únicos');
        var certificados = {};
        e.donaciones.forEach(function (d) {
          if (d.certificado) {
            var anio = d.fechaISO.slice(0, 4);
            certificados[anio] = (certificados[anio] || 0) + 1;
            T.ok(/^CERT-\d{4}-\d{4}$/.test(d.certificado.codigo), 'código de certificado');
          }
        });
        T.eq(e.contadores.certificadoPorEjercicio, certificados, 'contadores de certificados');
        e.donantes.forEach(function (d) {
          T.eq(d.provincia, ref.PROVINCIAS[d.cp.slice(0, 2)]);
          T.ok(/@example\.(org|com|net)$/.test(d.email), 'email ficticio');
          T.ok(d.tipoPersona === 'fisica' ? !!d.nombre && !('razonSocial' in d) : !!d.razonSocial, 'campos por tipo');
        });
      });
  });
})(window.RS);
