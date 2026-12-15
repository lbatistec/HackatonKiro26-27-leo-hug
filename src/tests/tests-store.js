/*
 * Pruebas de persistencia (RS.schema, RS.store) y de los Datos sintéticos (RS.datos).
 *
 * - Tarea 5.1: pruebas de ejemplo del esquema, el Store y la semilla.
 * - Tarea 5.2: propiedades 7, 20, 21 y 22 (suite «Propiedades de persistencia», al final).
 *
 * Las pruebas de ejemplo usan el localStorage real; el Runner hace copia de las claves «rs.»
 * antes de ejecutar y las restaura al terminar, así que no se pierden los datos de la
 * aplicación. Las propiedades usan un almacén simulado en memoria (almacenMemoria) para no
 * escribir cientos de estados en el localStorage real.
 */
(function (RS) {
  'use strict';

  var T = RS.test;
  var CLAVE = RS.schema.CLAVES.estado;

  function hoyISO() {
    var d = new Date();
    var dos = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  }

  /** Arranca el Store con localStorage vacío para la aplicación. */
  function storeLimpio() {
    localStorage.removeItem(CLAVE);
    RS.store.init();
    return RS.store;
  }

  /** Almacenamiento que rechaza toda escritura (p. ej. navegador sin localStorage o lleno). */
  function almacenQueFalla() {
    return {
      length: 0,
      key: function () { return null; },
      getItem: function () { return null; },
      setItem: function () { throw new Error('QuotaExceededError'); },
      removeItem: function () {}
    };
  }

  function totalesPorAnio(estado, donanteId) {
    var t = {};
    estado.donaciones.forEach(function (d) {
      if (d.donanteId === donanteId) {
        var a = Number(d.fechaISO.slice(0, 4));
        t[a] = (t[a] || 0) + d.centimos;
      }
    });
    return t;
  }

  T.suite('Datos sintéticos (RS.datos)', function () {
    T.it('la semilla cumple el esquema y tiene 5 donantes (≥3 físicas, ≥1 jurídica) y 10 donaciones', function () {
      var e = RS.datos.iniciales();
      T.eq(RS.schema.valida(e), { ok: true, errores: [] });
      T.eq(e.donantes.length, 5);
      T.eq(e.donaciones.length, 10);
      T.ok(e.donantes.filter(function (d) { return d.tipoPersona === 'fisica'; }).length >= 3);
      T.ok(e.donantes.filter(function (d) { return d.tipoPersona === 'juridica'; }).length >= 1);
    });

    T.it('NIF válidos, CP coherentes con la provincia, emails reservados e indicador demo', function () {
      var e = RS.datos.iniciales();
      e.donantes.forEach(function (d) {
        T.ok(RS.nif.valida(d.nif, d.tipoPersona).ok, 'NIF ' + d.nif);
        T.eq(RS.provincias.porCodigoPostal(d.cp).provincia, d.provincia, 'provincia de ' + d.cp);
        T.ok(/@[a-z0-9.]*example\.(org|com)$/.test(d.email), d.email);
        T.ok(d.esDemo === true && d.anonimizado === false);
      });
      T.ok(e.donaciones.every(function (d) { return d.esDemo === true; }));
      T.ok(e.entidad.esDemo && RS.nif.valida(e.entidad.nif, 'juridica').ok);
      T.eq(e.entidad.nif, 'G00000000 - FICTICIO');
      T.ok(/example\.org$/.test(e.entidad.email));
    });

    T.it('todas las formas de pago, al menos una recurrente, sin fechas futuras y correlativos únicos', function () {
      var e = RS.datos.iniciales();
      RS.schema.FORMAS_PAGO.forEach(function (f) {
        T.ok(e.donaciones.some(function (d) { return d.formaPago === f; }), f);
      });
      T.ok(e.donaciones.some(function (d) { return d.recurrente; }));
      var hoy = hoyISO();
      T.ok(e.donaciones.every(function (d) { return d.fechaISO <= hoy; }), 'fechas no futuras');
      var registros = e.donaciones.map(function (d) { return d.registro; });
      T.eq(new Set(registros).size, registros.length);
      e.donaciones.forEach(function (d) { T.eq(d.registro.slice(0, 4), d.fechaISO.slice(0, 4)); });
    });

    T.it('hay un donante físico recurrente en el año actual (regla N-1/N-2/N-3) con donación ese año', function () {
      var e = RS.datos.iniciales();
      var n = new Date().getFullYear();
      var recurrentes = e.donantes.filter(function (d) {
        var t = totalesPorAnio(e, d.id);
        var n1 = t[n - 1] || 0, n2 = t[n - 2] || 0, n3 = t[n - 3] || 0;
        return d.tipoPersona === 'fisica' && (t[n] || 0) > 0 && n1 > 0 && n2 > 0 && n1 >= n2 && n2 >= n3;
      });
      T.ok(recurrentes.length >= 1);
    });

    T.it('con un año de referencia y un tope de fecha, las fechas se recortan al tope', function () {
      var e = RS.datos.iniciales({ anioRef: 2025, hoy: '2025-01-01' });
      T.ok(e.donaciones.every(function (d) { return d.fechaISO <= '2025-01-01'; }));
      T.ok(e.donaciones.some(function (d) { return d.fechaISO === '2025-01-01'; }));
      T.eq(RS.schema.valida(e).ok, true);
    });
  });

  T.suite('Esquema (RS.schema)', function () {
    T.it('usa el prefijo «rs.» y la versión en la clave', function () {
      T.eq(RS.schema.CLAVES.estado, 'rs.estado.v' + RS.schema.VERSION);
      T.eq(RS.schema.CLAVES.a11y, 'rs.a11y.v1');
    });

    T.it('rechaza estados con forma incorrecta y explica el motivo', function () {
      T.eq(RS.schema.valida(null).ok, false);
      var e = RS.datos.iniciales();
      e.donaciones[0].centimos = 12.5;
      e.donaciones[1].donanteId = 'no-existe';
      e.donantes[0].tipoPersona = 'otra';
      var r = RS.schema.valida(e);
      T.eq(r.ok, false);
      T.ok(r.errores.some(function (m) { return /centimos/.test(m); }));
      T.ok(r.errores.some(function (m) { return /no corresponde a ningún donante/.test(m); }));
      T.ok(r.errores.some(function (m) { return /tipoPersona/.test(m); }));
    });

    T.it('el saneado elimina campos desconocidos y caracteres de control', function () {
      var e = RS.datos.iniciales();
      e.extra = '<script>';
      e.donantes[0].intruso = 1;
      e.donantes[0].localidad = 'Zara\u0000goza';
      var s = RS.schema.sanea(e);
      T.ok(!('extra' in s) && !('intruso' in s.donantes[0]));
      T.eq(s.donantes[0].localidad, 'Zaragoza');
    });

    T.it('migra rechaza versiones futuras o sin versión', function () {
      T.eq(RS.schema.migra({ version: RS.schema.VERSION + 1 }).ok, false);
      T.eq(RS.schema.migra({}).ok, false);
    });
  });

  T.suite('Store (RS.store)', function () {
    T.it('init con localStorage vacío carga y guarda los Datos sintéticos', function () {
      var s = storeLimpio();
      T.eq(s.estadoCarga.origen, 'semilla');
      T.eq(s.modoMemoria, false);
      T.eq(s.donantes.lista().length, 5);
      T.eq(s.donaciones.lista().length, 10);
      T.ok(s.hayDatosDemo());
      T.eq(JSON.parse(localStorage.getItem(CLAVE)).version, RS.schema.VERSION);
      RS.store.init();
      T.eq(s.estadoCarga.origen, 'guardado');
    });

    T.it('las lecturas devuelven copias defensivas', function () {
      var s = storeLimpio();
      var lista = s.donantes.lista();
      lista[0].nombre = 'Cambiado';
      T.ne(s.donantes.lista()[0].nombre, 'Cambiado');
    });

    T.it('CRUD de donantes: alta con consentimiento, duplicado, edición, anonimización y eliminación', function () {
      var s = storeLimpio();
      var r = s.donantes.crea({
        tipoPersona: 'fisica', nombre: 'Aurora', apellido1: 'Prueba', nif: '99 000 003-e',
        direccion: 'Calle Inventada, 1', cp: '50005', localidad: 'Zaragoza', provincia: 'Zaragoza',
        email: 'aurora@example.org', consentimiento: true
      });
      T.ok(r.ok, r.motivo);
      T.eq(r.donante.nif, '99000003E');
      T.eq(r.donante.esDemo, false);
      T.eq(r.donante.consentimiento.version, RS.params.VERSION_POLITICA);
      T.ok(RS.schema.esInstanteISO(r.donante.consentimiento.fecha));
      T.eq(s.donantes.crea({ tipoPersona: 'fisica', nombre: 'X', apellido1: 'Y', nif: '99000003e', consentimiento: true }).codigo, 'NIF_DUPLICADO');
      T.eq(s.donantes.crea({ tipoPersona: 'fisica', nombre: 'X', apellido1: 'Y', nif: '99000003A', consentimiento: true }).codigo, 'NIF_INVALIDO');
      T.eq(s.donantes.crea({ tipoPersona: 'fisica', nombre: 'X', apellido1: 'Y', nif: '99000006W' }).codigo, 'CONSENTIMIENTO');
      T.ok(s.donantes.existeNif('99000003-E'));

      var id = r.donante.id;
      var consentimiento = r.donante.consentimiento;
      var u = s.donantes.actualiza(id, { localidad: 'Huesca', cp: '22001', provincia: 'Huesca' });
      T.ok(u.ok, u.motivo);
      T.eq(s.donantes.porId(id).localidad, 'Huesca');
      T.eq(s.donantes.porId(id).consentimiento, consentimiento);

      var a = s.donantes.anonimiza(id);
      T.ok(a.ok);
      T.eq(a.donante.nif, '');
      T.ok(/^Donante anonimizado n\.º \d+$/.test(a.donante.nombre));
      T.eq(s.donantes.actualiza(id, { nombre: 'Otra' }).codigo, 'ANONIMIZADO');

      T.ok(s.donantes.elimina('demo-donante-1').ok);
      T.eq(s.donaciones.lista({ donanteId: 'demo-donante-1' }).length, 0);
      T.eq(RS.schema.valida(s.getEstado()).ok, true);
    });

    T.it('búsqueda sin mayúsculas ni tildes por nombre, localidad y NIF completo', function () {
      var s = storeLimpio();
      T.eq(s.donantes.busca('lucia').map(function (d) { return d.id; }), ['demo-donante-1']);
      T.eq(s.donantes.busca('99000001c').map(function (d) { return d.id; }), ['demo-donante-1']);
      T.eq(s.donantes.busca('HUESCA').length, 1);
      T.eq(s.donantes.busca('').length, 5);
    });

    T.it('donaciones: correlativo por ejercicio, validaciones, orden descendente y eliminación', function () {
      var s = storeLimpio();
      var anio = String(new Date().getFullYear());
      var esperado = s.donaciones.siguienteCorrelativo(anio);
      var r = s.donaciones.crea({
        donanteId: 'demo-donante-2', fechaISO: hoyISO(), centimos: 1234, formaPago: 'bizum',
        recurrente: true, destino: '', consentimiento: true
      });
      T.ok(r.ok, r.motivo);
      T.eq(r.donacion.registro, esperado);
      T.eq(r.donacion.destino, RS.schema.DESTINO_POR_DEFECTO);
      var siguiente = s.donaciones.siguienteCorrelativo(anio);
      T.ok(Number(siguiente.slice(5)) === Number(esperado.slice(5)) + 1);
      T.eq(s.donaciones.siguienteCorrelativo('1999'), '1999-0001');

      T.eq(s.donaciones.crea({ donanteId: 'demo-donante-2', fechaISO: '2999-01-01', centimos: 1, formaPago: 'bizum', consentimiento: true }).codigo, 'FECHA_INVALIDA');
      T.eq(s.donaciones.crea({ donanteId: 'demo-donante-2', fechaISO: hoyISO(), centimos: 0, formaPago: 'bizum', consentimiento: true }).codigo, 'IMPORTE_INVALIDO');
      T.eq(s.donaciones.crea({ donanteId: 'nadie', fechaISO: hoyISO(), centimos: 1, formaPago: 'bizum', consentimiento: true }).codigo, 'DONANTE_NO_ENCONTRADO');
      T.eq(s.donaciones.crea({ donanteId: 'demo-donante-2', fechaISO: hoyISO(), centimos: 1, formaPago: 'cheque', consentimiento: true }).codigo, 'FORMA_PAGO');

      var lista = s.donaciones.lista();
      for (var i = 1; i < lista.length; i++) {
        T.ok(lista[i - 1].fechaISO >= lista[i].fechaISO, 'orden por fecha descendente');
      }
      T.ok(s.donaciones.ejercicios().indexOf(Number(anio)) !== -1);

      var c = s.certificados.registra(r.donacion.id);
      T.ok(c.ok);
      T.eq(c.certificado.codigo, 'CERT-' + anio + '-0001');
      T.eq(s.certificados.registra(r.donacion.id).certificado.codigo, c.certificado.codigo);
      T.eq(s.certificados.nuevoCodigo(anio), 'CERT-' + anio + '-0002');
      T.eq(s.donaciones.elimina(r.donacion.id), { ok: true, teniaCertificado: true });
    });

    T.it('exportar e importar JSON reproduce el estado; un JSON inválido no toca los datos', function () {
      var s = storeLimpio();
      s.entidad.guarda({ mision: 'Misión <b>de prueba</b> & "comillas"' });
      var antes = s.getEstado();
      var json = s.export.json();
      s.reset();
      T.ok(s.import.json(json).ok);
      T.eq(s.getEstado(), antes);

      var r1 = s.import.json('{ no es json');
      T.eq(r1.ok, false);
      T.ok(r1.errores.length > 0);
      var malo = JSON.parse(json);
      malo.donaciones[0].formaPago = 'cheque';
      var r2 = s.import.json(JSON.stringify(malo));
      T.eq(r2.ok, false);
      T.eq(s.getEstado(), antes);
      T.eq(JSON.parse(localStorage.getItem(CLAVE)), antes);
    });

    T.it('portabilidad: JSON y CSV del donante (CSV con BOM, «;» y decimales con coma)', function () {
      var s = storeLimpio();
      var datos = JSON.parse(s.export.jsonDonante('demo-donante-1'));
      T.eq(datos.donante.id, 'demo-donante-1');
      T.eq(datos.donaciones.length, 4);
      var csv = s.export.csvDonante('demo-donante-1');
      T.eq(csv.charAt(0), '\uFEFF');
      T.ok(/;300,00;tarjeta;/.test(csv));
      T.eq(s.export.csvDonante('no-existe'), null);
    });

    T.it('modo memoria si localStorage falla: sigue funcionando sin guardar', function () {
      RS.store.init({ almacen: almacenQueFalla() });
      T.eq(RS.store.modoMemoria, true);
      T.eq(RS.store.estadoCarga.origen, 'memoria');
      T.eq(RS.store.donantes.lista().length, 5);
      var r = RS.store.donaciones.crea({ donanteId: 'demo-donante-3', fechaISO: hoyISO(), centimos: 500, formaPago: 'tarjeta', consentimiento: true });
      T.ok(r.ok);
      T.eq(RS.store.donaciones.lista().length, 11);
      RS.store.a11y.guarda({ altoContraste: true, escalaTexto: 150 });
      T.eq(RS.store.a11y.get(), { altoContraste: true, escalaTexto: 150 });
      RS.store.init({ almacen: null });
      T.eq(RS.store.modoMemoria, true);
    });

    T.it('datos guardados dañados o de versión antigua no migrable: no se sobrescriben hasta reset()', function () {
      localStorage.setItem(CLAVE, '{"dañado": true');
      RS.store.init();
      T.eq(RS.store.estadoCarga.origen, 'incompatible');
      T.eq(RS.store.bloqueoEscritura, true);
      T.eq(RS.store.donantes.lista().length, 5);
      RS.store.entidad.guarda({ mision: 'cambio' });
      T.eq(localStorage.getItem(CLAVE), '{"dañado": true', 'los datos originales se conservan');
      RS.store.reset();
      T.eq(RS.store.bloqueoEscritura, false);
      T.eq(JSON.parse(localStorage.getItem(CLAVE)).donantes.length, 5);

      localStorage.removeItem(CLAVE);
      localStorage.setItem('rs.estado.v0', '{"version":0}');
      RS.store.init();
      T.eq(RS.store.estadoCarga.origen, 'incompatible');
      T.eq(localStorage.getItem(CLAVE), null, 'no se escribe sin confirmación');
      T.eq(localStorage.getItem('rs.estado.v0'), '{"version":0}');
      localStorage.removeItem('rs.estado.v0');
    });

    T.it('reset restablece los Datos sintéticos y onCambio notifica y se puede cancelar', function () {
      var s = storeLimpio();
      var eventos = [];
      var cancela = s.onCambio(function (e) { eventos.push(e.tipo); });
      s.donantes.elimina('demo-donante-5');
      s.reset();
      T.eq(s.donantes.lista().length, 5);
      T.eq(eventos, ['donante', 'reset']);
      cancela();
      s.reset();
      T.eq(eventos.length, 2);
    });

    T.it('preferencias de accesibilidad en la clave rs.a11y.v1', function () {
      storeLimpio();
      RS.store.a11y.guarda({ altoContraste: true, escalaTexto: 125 });
      T.eq(JSON.parse(localStorage.getItem('rs.a11y.v1')), { altoContraste: true, escalaTexto: 125 });
      T.eq(RS.store.a11y.get(), { altoContraste: true, escalaTexto: 125 });
    });
  });

  /* ===================================================================
   * Propiedades de persistencia y correlativo (tarea 5.2)
   * =================================================================== */

  var gen = T.gen;

  /** Almacén con la interfaz de Storage que guarda en memoria (no toca el localStorage real). */
  function almacenMemoria(inicial) {
    var datos = Object.create(null);
    Object.keys(inicial || {}).forEach(function (k) { datos[k] = String(inicial[k]); });
    return {
      get length() { return Object.keys(datos).length; },
      key: function (i) { var k = Object.keys(datos); return i < k.length ? k[i] : null; },
      getItem: function (k) { return k in datos ? datos[k] : null; },
      setItem: function (k, v) { datos[k] = String(v); },
      removeItem: function (k) { delete datos[k]; }
    };
  }

  /** Arranca el Store sobre un almacén simulado que ya contiene el estado indicado. */
  function storeCon(estado) {
    var inicial = {};
    inicial[CLAVE] = JSON.stringify(estado);
    var almacen = almacenMemoria(inicial);
    RS.store.init({ almacen: almacen });
    T.eq(RS.store.estadoCarga.origen, 'guardado', 'el estado generado se carga desde el almacén');
    return almacen;
  }

  /** Deja el Store en modo memoria para que ninguna suite posterior use el almacén simulado. */
  function sueltaStore() {
    RS.store.init({ almacen: null });
  }

  function porId(a, b) {
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  }

  /** Variantes de escritura del mismo NIF completo (Req 2.13: se normaliza antes de comparar). */
  var VARIANTES_NIF = {
    'tal cual': function (nif) { return nif; },
    'minúsculas': function (nif) { return nif.toLowerCase(); },
    'con separadores': function (nif) { return ' ' + nif.slice(0, 2) + ' ' + nif.slice(2, 5) + '-' + nif.slice(5) + ' '; }
  };

  /**
   * Corrupciones que convierten un estado válido (o cualquier texto) en una importación que
   * debe rechazarse. Si el estado no tiene los registros necesarios, se usa otra que sí aplica.
   */
  var CORRUPCIONES = {
    'no es JSON': function (e, txt) { return '{' + txt; },
    'texto aleatorio': function (e, txt) { return txt; },
    'lista en lugar de objeto': function (e) { return JSON.stringify([e]); },
    'versión futura': function (e) { e.version = RS.schema.VERSION + 1; return JSON.stringify(e); },
    'versión 0': function (e) { e.version = 0; return JSON.stringify(e); },
    'sin donantes': function (e) { delete e.donantes; return JSON.stringify(e); },
    'NIF de entidad no textual': function (e) { e.entidad.nif = 123; return JSON.stringify(e); },
    'texto demasiado largo': function (e) { e.entidad.mision = new Array(RS.schema.LIMITE_TEXTO + 2).join('x'); return JSON.stringify(e); },
    'tipo de persona desconocido': function (e) {
      if (!e.donantes.length) { return null; }
      e.donantes[0].tipoPersona = 'otra';
      return JSON.stringify(e);
    },
    'NIF repetido': function (e) {
      if (e.donantes.length < 2) { return null; }
      e.donantes[1].nif = e.donantes[0].nif;
      return JSON.stringify(e);
    },
    'consentimiento no aceptado': function (e) {
      if (!e.donantes.length) { return null; }
      e.donantes[0].consentimiento.aceptado = false;
      return JSON.stringify(e);
    },
    'céntimos no enteros': function (e) {
      if (!e.donaciones.length) { return null; }
      e.donaciones[0].centimos = 1.5;
      return JSON.stringify(e);
    },
    'forma de pago desconocida': function (e) {
      if (!e.donaciones.length) { return null; }
      e.donaciones[0].formaPago = 'cheque';
      return JSON.stringify(e);
    },
    'donación sin donante': function (e) {
      if (!e.donaciones.length) { return null; }
      e.donaciones[0].donanteId = 'no-existe';
      return JSON.stringify(e);
    },
    'fecha inexistente': function (e) {
      if (!e.donaciones.length) { return null; }
      e.donaciones[0].fechaISO = '2025-02-30';
      return JSON.stringify(e);
    }
  };

  /** Fragmentos con marcado e intentos de inyección para la Propiedad 21. */
  var FRAGMENTOS_HTML = [
    '<script>window.__rsXss = 1;</script>',
    '<img src="x" onerror="window.__rsXss = 1">',
    '<svg onload="window.__rsXss = 1"></svg>',
    '<b>negrita</b>', '<a href="javascript:alert(1)">enlace</a>', '<p>', '</div>',
    '<!-- comentario -->', '<![CDATA[x]]>', '&amp;', '&lt;b&gt;', '&#60;i&#62;', '&nbsp;',
    '"', '\'', '`', '<', '>', '&', '<iframe srcdoc="<b>x</b>"></iframe>',
    '<style>body{display:none}</style>', '<input autofocus onfocus="window.__rsXss = 1">'
  ];

  /** Comprueba que el nodo solo contiene texto y que ese texto es exactamente s. */
  function soloTexto(nodo, s, contexto) {
    T.eq(nodo.textContent, s, contexto + ': textContent');
    T.eq(nodo.children.length, 0, contexto + ': no debe haber elementos hijos');
    T.eq(nodo.querySelector('*'), null, contexto + ': no debe haber elementos descendientes');
    Array.prototype.forEach.call(nodo.childNodes, function (h) {
      T.eq(h.nodeType, Node.TEXT_NODE, contexto + ': solo nodos de texto');
    });
  }

  T.suite('Propiedades de persistencia (RS.store, RS.dom)', function () {
    // Feature: raices-solidarias-donaciones, Property 7: La búsqueda encuentra por NIF completo aunque se muestre enmascarado
    // **Validates: Requirements 3.6**
    T.prop('Propiedad 7: la búsqueda encuentra a cada donante por su NIF completo aunque se muestre enmascarado',
      [gen.estado({ minDonantes: 1 }), gen.elige(Object.keys(VARIANTES_NIF))], function (e, variante) {
        storeCon(e);
        try {
          e.donantes.forEach(function (d) {
            var enmascarado = RS.mascara.nif(d.nif);
            T.ne(enmascarado, d.nif, 'el listado muestra el NIF enmascarado');
            T.ok(enmascarado.indexOf('*') !== -1, 'la máscara oculta parte del NIF: ' + enmascarado);
            var consulta = VARIANTES_NIF[variante](d.nif);
            var ids = RS.store.donantes.busca(consulta).map(function (x) { return x.id; });
            T.ok(ids.indexOf(d.id) !== -1, 'buscar «' + consulta + '» devuelve al donante ' + d.id);
          });
        } finally {
          sueltaStore();
        }
      });

    // Feature: raices-solidarias-donaciones, Property 20: La exportación e importación JSON hacen round-trip
    // **Validates: Requirements 14.1, 14.11, 13.2**
    T.prop('Propiedad 20: exportar e importar JSON reproduce el estado; lo inválido se rechaza sin tocar los datos',
      [gen.estado(), gen.estado({ maxDonantes: 4, maxDonaciones: 8 }), gen.elige(Object.keys(CORRUPCIONES)), gen.texto()],
      function (e, otro, corrupcion, txt) {
        var almacen = almacenMemoria();
        RS.store.init({ almacen: almacen });
        try {
          // Importar un estado válido lo deja tal cual en memoria y en «rs.estado.v1».
          var r = RS.store.import.json(JSON.stringify(e));
          T.ok(r.ok, 'importación válida: ' + (r.errores || []).join(' | '));
          T.eq(RS.store.getEstado(), e, 'estado tras importar');
          T.eq(JSON.parse(almacen.getItem(CLAVE)), e, 'estado guardado con la clave versionada');

          // Exportar → restablecer → importar reproduce el mismo estado.
          var json = RS.store.export.json();
          T.eq(JSON.parse(json), e, 'la exportación contiene el estado completo');
          RS.store.reset();
          T.ok(RS.store.import.json(json).ok, 'reimportación de lo exportado');
          T.eq(RS.store.getEstado(), e, 'estado tras el round-trip');

          // Al reabrir la aplicación se recupera el mismo estado del almacenamiento.
          RS.store.init({ almacen: almacen });
          T.eq(RS.store.estadoCarga.origen, 'guardado');
          T.eq(RS.store.getEstado(), e, 'estado tras reiniciar');

          // Portabilidad (art. 20 RGPD): datos del donante, sus donaciones y su consentimiento.
          e.donantes.forEach(function (d) {
            var p = JSON.parse(RS.store.export.jsonDonante(d.id));
            T.eq(p.donante, d, 'portabilidad: donante ' + d.id);
            T.eq(p.consentimiento, d.consentimiento, 'portabilidad: consentimiento');
            var esperadas = e.donaciones.filter(function (x) { return x.donanteId === d.id; }).sort(porId);
            T.eq(p.donaciones.slice().sort(porId), esperadas, 'portabilidad: donaciones de ' + d.id);
          });

          // Una importación inválida se rechaza con motivo y no modifica nada.
          var nombre = corrupcion;
          var malo = CORRUPCIONES[nombre](otro, txt);
          if (malo === null) {
            nombre = 'sin donantes';
            malo = CORRUPCIONES[nombre](otro, txt);
          }
          var antesAlmacen = almacen.getItem(CLAVE);
          var rm = RS.store.import.json(malo);
          T.eq(rm.ok, false, 'se rechaza «' + nombre + '»');
          T.ok(Array.isArray(rm.errores) && rm.errores.length > 0, 'se explica el motivo');
          T.eq(RS.store.getEstado(), e, 'el estado en memoria no cambia');
          T.eq(almacen.getItem(CLAVE), antesAlmacen, 'el estado guardado no cambia');
        } finally {
          sueltaStore();
        }
      });

    // Feature: raices-solidarias-donaciones, Property 21: El renderizado de texto nunca interpreta HTML
    // **Validates: Requirements 18.5**
    T.prop('Propiedad 21: el texto asignado con RS.dom nunca se interpreta como HTML',
      [gen.lista(gen.unoDe(gen.elige(FRAGMENTOS_HTML), gen.texto({ alfabeto: T.ALFABETOS.html + 'ab =' }), gen.texto()), { min: 0, max: 6 }),
        gen.elige(['p', 'span', 'div', 'li', 'td', 'button', 'label', 'h2', 'option', 'textarea'])],
      function (partes, etiqueta) {
        var s = partes.join('');
        var banco = T.banco();
        delete window.__rsXss;

        var a = RS.dom.el(etiqueta, { texto: s });
        banco.appendChild(a);
        soloTexto(a, s, 'el(' + etiqueta + ', {texto})');

        var b = RS.dom.el(etiqueta, null, [s, s]);
        banco.appendChild(b);
        soloTexto(b, s + s, 'el(' + etiqueta + ', null, [texto, texto])');

        var c = RS.dom.el('div', null, [RS.dom.el('b', { texto: 'contenido previo' })]);
        banco.appendChild(c);
        RS.dom.setText(c, s);
        soloTexto(c, s, 'setText sobre un nodo con hijos');
        T.ok(c.childNodes.length <= 1, 'setText deja como mucho un nodo de texto');

        T.eq(window.__rsXss, undefined, 'no se ha ejecutado código inyectado');
      });

    // Feature: raices-solidarias-donaciones, Property 22: El correlativo de registro por Ejercicio es único y creciente
    // **Validates: Requirements 4.10**
    T.prop('Propiedad 22: el correlativo del ejercicio es mayor que los existentes y no se repite',
      [gen.estado({ minDonantes: 1, maxDonaciones: 25 }), gen.int(0, 4), gen.int(1, 5)], function (e, desfase, k) {
        storeCon(e);
        try {
          var anioActual = new Date().getFullYear();
          var anio = desfase === 4 ? 1999 : anioActual - desfase;  // 1999: ejercicio sin donaciones
          var fecha = anio === anioActual ? hoyISO() : anio + '-06-15';
          var usados = e.donaciones
            .filter(function (d) { return d.registro.slice(0, 4) === String(anio); })
            .map(function (d) { return Number(d.registro.slice(5)); });
          var donanteId = e.donantes[0].id;

          for (var i = 0; i < k; i++) {
            var previsto = RS.store.donaciones.siguienteCorrelativo(anio);
            T.ok(/^\d{4}-\d{4}$/.test(previsto) && previsto.slice(0, 4) === String(anio), 'formato AAAA-NNNN: ' + previsto);
            var n = Number(previsto.slice(5));
            T.ok(usados.every(function (u) { return n > u; }), previsto + ' es mayor que todos los existentes ' + JSON.stringify(usados));
            T.eq(RS.store.donaciones.siguienteCorrelativo(anio), previsto, 'consultar no reserva ni cambia el número');

            var r = RS.store.donaciones.crea({
              donanteId: donanteId, fechaISO: fecha, centimos: 100 + i, formaPago: 'bizum', consentimiento: true
            });
            T.ok(r.ok, r.motivo);
            T.eq(r.donacion.registro, previsto, 'la donación recibe el correlativo previsto');
            usados.push(n);
          }

          var registros = RS.store.donaciones.lista().map(function (d) { return d.registro; });
          T.eq(new Set(registros).size, registros.length, 'no hay números de registro repetidos');
          T.ok(RS.schema.valida(RS.store.getEstado()).ok, 'el estado sigue cumpliendo el esquema');
        } finally {
          sueltaStore();
        }
      });
  });
})(window.RS);
