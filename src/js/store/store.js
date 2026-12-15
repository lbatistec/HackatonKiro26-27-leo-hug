/*
 * Persistencia y estado de la aplicación (RS.store) — Req 14, 18.6, 4.10, 13.
 *
 * - Mantiene el estado en memoria y lo guarda en localStorage bajo la clave
 *   versionada RS.schema.CLAVES.estado («rs.estado.v1») (Req 14.1).
 * - Si no hay datos guardados, siembra los Datos sintéticos (RS.datos) (Req 14.2).
 * - Si localStorage no está disponible o se llena, pasa a «modo memoria»: todo sigue
 *   funcionando, pero los cambios no se conservan al cerrar (Req 14.12).
 * - Si los datos guardados son de una versión anterior, intenta migrarlos. Si no es
 *   posible (o están dañados), NO los borra: trabaja con los Datos sintéticos en memoria
 *   sin escribir nada hasta que la persona usuaria confirme reset() o importe un
 *   fichero válido (Req 14.13). estadoCarga describe lo ocurrido.
 * - Importación JSON validada y saneada con RS.schema; si falla, el estado no cambia
 *   (Req 14.11, 18.6).
 * - Número de registro correlativo «AAAA-NNNN» por ejercicio (Req 4.10).
 * - Emite eventos de cambio a los suscriptores de onCambio(cb).
 *
 * Las operaciones de escritura devuelven {ok:true, ...} o {ok:false, codigo, motivo}.
 * Las lecturas devuelven siempre copias: modificar el resultado no altera el estado.
 */
(function (RS) {
  'use strict';

  var schema = RS.schema;
  var CLAVE_PRUEBA = schema.PREFIJO + '__prueba__';
  var RE_CLAVE_ESTADO = /^rs\.estado\.v(\d+)$/;
  var RE_CERT = /^CERT-(\d{4})-(\d+)$/;

  var almacen = null;          // Storage utilizable o null (modo memoria)
  var almacenDetectado = false;
  var modoMemoria = false;
  var bloqueoEscritura = false; // hay datos guardados que no se pueden usar: no sobrescribir
  var estadoCarga = null;
  var estado = null;
  var a11yMemoria = null;
  var oyentes = [];

  /* ---------- Utilidades ---------- */

  function clona(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }

  function tiene(obj, clave) {
    return Object.prototype.hasOwnProperty.call(obj, clave);
  }

  function dos(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function hoyISO() {
    var d = new Date();
    return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  }

  function ahoraISO() {
    return new Date().toISOString();
  }

  function rellena4(n) {
    var s = String(n);
    return s.length >= 4 ? s : ('0000' + s).slice(-4);
  }

  /** Texto introducido por la persona usuaria: sin caracteres de control y sin espacios sobrantes. */
  function texto(v) {
    if (v === null || v === undefined) {
      return '';
    }
    return schema.limpiaTexto(v).trim().slice(0, schema.LIMITE_TEXTO);
  }

  function falla(codigo, motivo) {
    return { ok: false, codigo: codigo, motivo: motivo };
  }

  /** Identificador aleatorio con forma de UUID v4. */
  function nuevoId(existentes) {
    var id;
    do {
      var b = new Uint8Array(16);
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        window.crypto.getRandomValues(b);
      } else {
        for (var i = 0; i < 16; i++) { b[i] = Math.floor(Math.random() * 256); }
      }
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      var h = Array.prototype.map.call(b, function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
      id = h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    } while (existentes && existentes.some(function (x) { return x.id === id; }));
    return id;
  }

  /** Pliega un texto para búsquedas: minúsculas y sin tildes ni diéresis. */
  function pliega(v) {
    return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function avisa(mensaje) {
    if (RS.ariaLive && typeof RS.ariaLive.alerta === 'function') {
      try { RS.ariaLive.alerta(mensaje); } catch (e) { /* sin región de avisos */ }
    }
  }

  /* ---------- Almacenamiento ---------- */

  function pruebaAlmacen(candidato) {
    try {
      if (!candidato) {
        return null;
      }
      candidato.setItem(CLAVE_PRUEBA, '1');
      candidato.removeItem(CLAVE_PRUEBA);
      return candidato;
    } catch (e) {
      return null;
    }
  }

  function localStorageNavegador() {
    try {
      return window.localStorage;
    } catch (e) {
      return null; // acceso denegado (p. ej. cookies bloqueadas)
    }
  }

  function detectaAlmacen(opciones) {
    var candidato = (opciones && tiene(opciones, 'almacen')) ? opciones.almacen : localStorageNavegador();
    almacen = pruebaAlmacen(candidato);
    modoMemoria = !almacen;
    almacenDetectado = true;
  }

  function aseguraAlmacen() {
    if (!almacenDetectado) {
      detectaAlmacen();
    }
  }

  function lee(clave) {
    if (!almacen) {
      return null;
    }
    try {
      return almacen.getItem(clave);
    } catch (e) {
      return null;
    }
  }

  function pasaAModoMemoria() {
    almacen = null;
    if (!modoMemoria) {
      modoMemoria = true;
      avisa('El almacenamiento local no está disponible o está lleno: los cambios no se conservarán al cerrar el navegador.');
      emite({ tipo: 'modoMemoria' });
    }
  }

  function escribe(clave, valor) {
    if (!almacen) {
      return false;
    }
    try {
      almacen.setItem(clave, valor);
      return true;
    } catch (e) {
      pasaAModoMemoria();
      return false;
    }
  }

  function persiste() {
    if (bloqueoEscritura || !almacen) {
      return false;
    }
    return escribe(schema.CLAVES.estado, JSON.stringify(estado));
  }

  /** Busca datos guardados con una versión de esquema anterior a la actual. */
  function buscaVersionAnterior() {
    if (!almacen) {
      return null;
    }
    var mejor = null;
    try {
      for (var i = 0; i < almacen.length; i++) {
        var clave = almacen.key(i);
        var m = clave && RE_CLAVE_ESTADO.exec(clave);
        if (m && Number(m[1]) < schema.VERSION && (!mejor || Number(m[1]) > mejor.version)) {
          mejor = { clave: clave, version: Number(m[1]) };
        }
      }
    } catch (e) {
      return null;
    }
    return mejor;
  }

  /**
   * Convierte texto JSON en un estado válido de la versión actual (migrando si hace falta).
   * @returns {{ok:true, estado:Object, desde:number}|{ok:false, errores:string[]}}
   */
  function interpreta(textoJson) {
    var obj;
    try {
      obj = JSON.parse(textoJson);
    } catch (e) {
      return { ok: false, errores: ['El contenido no es JSON válido.'] };
    }
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, errores: ['El JSON no contiene un objeto de datos de la aplicación.'] };
    }
    var desde = obj.version;
    if (obj.version !== schema.VERSION) {
      var m = schema.migra(obj);
      if (!m.ok) {
        return { ok: false, errores: [m.motivo] };
      }
      obj = m.estado;
    }
    var v = schema.valida(obj);
    if (!v.ok) {
      return { ok: false, errores: v.errores };
    }
    return { ok: true, estado: schema.sanea(obj), desde: desde };
  }

  function semilla() {
    return RS.datos.iniciales();
  }

  function carga() {
    if (!almacen) {
      estado = semilla();
      return { origen: 'memoria' };
    }
    var guardado = lee(schema.CLAVES.estado);
    if (guardado === null) {
      var antigua = buscaVersionAnterior();
      if (antigua) {
        var r = interpreta(lee(antigua.clave));
        if (r.ok) {
          estado = r.estado;
          persiste(); // la clave antigua se conserva intacta
          return { origen: 'migrado', desde: antigua.version, clave: antigua.clave };
        }
        estado = semilla();
        bloqueoEscritura = true;
        return { origen: 'incompatible', clave: antigua.clave, motivo: r.errores.join(' ') };
      }
      estado = semilla();
      persiste();
      return { origen: 'semilla' };
    }
    var res = interpreta(guardado);
    if (res.ok) {
      estado = res.estado;
      return { origen: 'guardado' };
    }
    estado = semilla();
    bloqueoEscritura = true;
    return { origen: 'incompatible', clave: schema.CLAVES.estado, motivo: res.errores.join(' ') };
  }

  /**
   * Inicializa el Store: detecta el almacenamiento y carga (o siembra) los datos.
   * @param {{almacen?: Storage|null}} [opciones] almacen permite indicar otro objeto
   *        con la interfaz de Storage (o null para forzar el modo memoria).
   */
  function init(opciones) {
    bloqueoEscritura = false;
    detectaAlmacen(opciones);
    estadoCarga = carga();
    if (estadoCarga.origen === 'incompatible') {
      avisa('Los datos guardados no se pueden usar con esta versión. Se muestran los datos de demostración; ' +
        'tus datos no se han borrado. Puedes restablecer los datos de demostración desde la sección «Datos».');
    }
    emite({ tipo: 'init', origen: estadoCarga.origen });
  }

  function asegura() {
    if (!estado) {
      init();
    }
  }

  /* ---------- Eventos ---------- */

  function emite(evento) {
    oyentes.slice().forEach(function (cb) {
      try {
        cb(evento);
      } catch (e) {
        if (window.console && console.error) {
          console.error('Error en un suscriptor de RS.store.onCambio', e);
        }
      }
    });
  }

  /**
   * Suscribe una función a los cambios del estado.
   * @param {function({tipo:string})} cb
   * @returns {function()} Función para cancelar la suscripción.
   */
  function onCambio(cb) {
    if (typeof cb !== 'function') {
      throw new TypeError('onCambio: se esperaba una función');
    }
    oyentes.push(cb);
    return function () {
      oyentes = oyentes.filter(function (f) { return f !== cb; });
    };
  }

  function cambia(evento) {
    persiste();
    emite(evento);
  }

  /* ---------- Consentimiento ---------- */

  function versionPolitica() {
    return (RS.params && RS.params.VERSION_POLITICA) || '1.0';
  }

  /** Construye el registro de consentimiento a partir de lo recibido (true u objeto). */
  function consentimientoDe(valor) {
    if (valor === true) {
      return { aceptado: true, fecha: ahoraISO(), version: versionPolitica() };
    }
    if (valor && typeof valor === 'object' && valor.aceptado === true) {
      return {
        aceptado: true,
        fecha: schema.esInstanteISO(valor.fecha) ? valor.fecha : ahoraISO(),
        version: texto(valor.version) || versionPolitica()
      };
    }
    return null;
  }

  /* ---------- Entidad ---------- */

  var CAMPOS_ENTIDAD = ['denominacion', 'nif', 'mision', 'direccion', 'cp', 'localidad',
    'provincia', 'email', 'inscripcion', 'firmanteNombre', 'firmanteCargo'];

  var entidad = {
    get: function () {
      asegura();
      return clona(estado.entidad);
    },
    /** Guarda los campos recibidos de la ficha (el resto se conserva). */
    guarda: function (ficha) {
      asegura();
      if (!ficha || typeof ficha !== 'object') {
        return falla('DATOS_INVALIDOS', 'No se han recibido los datos de la ficha.');
      }
      var nueva = clona(estado.entidad);
      CAMPOS_ENTIDAD.forEach(function (c) {
        if (tiene(ficha, c)) {
          nueva[c] = texto(ficha[c]);
        }
      });
      nueva.regimenLey49 = true;
      estado.entidad = nueva;
      cambia({ tipo: 'entidad' });
      return { ok: true, entidad: clona(nueva) };
    }
  };

  /* ---------- Donantes ---------- */

  function buscaDonante(id) {
    for (var i = 0; i < estado.donantes.length; i++) {
      if (estado.donantes[i].id === id) {
        return estado.donantes[i];
      }
    }
    return null;
  }

  function existeNif(nif, exceptoId) {
    asegura();
    var n = RS.nif.normaliza(nif);
    if (n === '') {
      return false;
    }
    return estado.donantes.some(function (d) {
      return d.id !== exceptoId && !d.anonimizado && RS.nif.normaliza(d.nif) === n;
    });
  }

  /** Construye un donante a partir de los datos del formulario sobre una base opcional. */
  function construyeDonante(datos, base) {
    var d = base ? clona(base) : {};
    var tipo = tiene(datos, 'tipoPersona') ? datos.tipoPersona : d.tipoPersona;
    if (schema.TIPOS_PERSONA.indexOf(tipo) === -1) {
      return falla('TIPO_PERSONA', 'Indica si el donante es persona física o jurídica.');
    }
    d.tipoPersona = tipo;
    var campos = tipo === 'fisica' ? ['nombre', 'apellido1', 'apellido2'] : ['razonSocial'];
    ['nombre', 'apellido1', 'apellido2', 'razonSocial'].forEach(function (c) {
      if (campos.indexOf(c) === -1) {
        delete d[c];
      }
    });
    campos.concat(['direccion', 'cp', 'localidad', 'provincia', 'email']).forEach(function (c) {
      if (tiene(datos, c)) {
        d[c] = texto(datos[c]);
      } else if (!tiene(d, c) && c !== 'apellido2') {
        d[c] = '';
      }
    });
    if (tipo === 'fisica' && d.apellido2 === '') {
      delete d.apellido2;
    }
    if (tiene(datos, 'nif')) {
      d.nif = RS.nif.normaliza(datos.nif);
    }
    var faltan = tipo === 'fisica' ? (!d.nombre || !d.apellido1) : !d.razonSocial;
    if (faltan) {
      return falla('DATOS_INCOMPLETOS', tipo === 'fisica'
        ? 'Faltan el nombre o el primer apellido.' : 'Falta la razón social.');
    }
    var v = RS.nif.valida(d.nif || '', tipo);
    if (!v.ok) {
      return falla('NIF_INVALIDO', v.motivo);
    }
    return { ok: true, donante: d };
  }

  var donantes = {
    lista: function () {
      asegura();
      return clona(estado.donantes);
    },
    porId: function (id) {
      asegura();
      var d = buscaDonante(id);
      return d ? clona(d) : null;
    },
    /** true si otro Donante (no anonimizado) tiene el mismo NIF normalizado (Req 2.9). */
    existeNif: existeNif,
    /**
     * Filtra por nombre, razón social, NIF completo o localidad, sin distinguir
     * mayúsculas ni tildes (Req 3.6). Consulta vacía: todos.
     */
    busca: function (consulta) {
      asegura();
      var q = pliega(consulta).trim();
      if (q === '') {
        return clona(estado.donantes);
      }
      var qNif = pliega(RS.nif.normaliza(consulta));
      return clona(estado.donantes.filter(function (d) {
        var nombre = pliega([d.nombre, d.apellido1, d.apellido2].filter(Boolean).join(' '));
        if (nombre.indexOf(q) !== -1 || pliega(d.razonSocial).indexOf(q) !== -1 ||
            pliega(d.localidad).indexOf(q) !== -1) {
          return true;
        }
        return qNif !== '' && pliega(RS.nif.normaliza(d.nif)).indexOf(qNif) !== -1;
      }));
    },
    /** Alta de Donante (Req 2.15): id único, fecha de alta y consentimiento. */
    crea: function (datos) {
      asegura();
      if (!datos || typeof datos !== 'object') {
        return falla('DATOS_INVALIDOS', 'No se han recibido los datos del donante.');
      }
      var r = construyeDonante(datos, null);
      if (!r.ok) {
        return r;
      }
      if (existeNif(r.donante.nif)) {
        return falla('NIF_DUPLICADO', 'Ya hay un donante registrado con este NIF.');
      }
      var consentimiento = consentimientoDe(datos.consentimiento);
      if (!consentimiento) {
        return falla('CONSENTIMIENTO', 'Debes aceptar la Política de privacidad para continuar');
      }
      var d = r.donante;
      var nuevo = { id: nuevoId(estado.donantes), tipoPersona: d.tipoPersona };
      Object.keys(d).forEach(function (c) {
        if (c !== 'tipoPersona') { nuevo[c] = d[c]; }
      });
      nuevo.fechaAlta = ahoraISO();
      nuevo.consentimiento = consentimiento;
      nuevo.esDemo = false;
      nuevo.anonimizado = false;
      estado.donantes.push(nuevo);
      cambia({ tipo: 'donante', accion: 'crea', id: nuevo.id });
      return { ok: true, donante: clona(nuevo) };
    },
    /**
     * Edición con las mismas validaciones que el alta. El consentimiento original se
     * conserva salvo que haya cambiado la versión de la Política de privacidad y se
     * acepte la nueva (Req 2.16).
     */
    actualiza: function (id, datos) {
      asegura();
      var actual = buscaDonante(id);
      if (!actual) {
        return falla('NO_ENCONTRADO', 'No existe el donante indicado.');
      }
      if (actual.anonimizado) {
        return falla('ANONIMIZADO', 'El donante está anonimizado y no se puede editar.');
      }
      var r = construyeDonante(datos || {}, actual);
      if (!r.ok) {
        return r;
      }
      if (existeNif(r.donante.nif, id)) {
        return falla('NIF_DUPLICADO', 'Ya hay un donante registrado con este NIF.');
      }
      var d = r.donante;
      if (actual.consentimiento.version !== versionPolitica()) {
        var nuevo = consentimientoDe(datos && datos.consentimiento);
        if (nuevo && nuevo.version === versionPolitica()) {
          d.consentimiento = nuevo;
        }
      }
      var i = estado.donantes.indexOf(actual);
      estado.donantes[i] = d;
      cambia({ tipo: 'donante', accion: 'actualiza', id: id });
      return { ok: true, donante: clona(d) };
    },
    /** Eliminación completa del Donante y de sus Donaciones (Req 13.5). */
    elimina: function (id) {
      asegura();
      if (!buscaDonante(id)) {
        return falla('NO_ENCONTRADO', 'No existe el donante indicado.');
      }
      var antes = estado.donaciones.length;
      estado.donantes = estado.donantes.filter(function (d) { return d.id !== id; });
      estado.donaciones = estado.donaciones.filter(function (d) { return d.donanteId !== id; });
      cambia({ tipo: 'donante', accion: 'elimina', id: id });
      return { ok: true, donacionesEliminadas: antes - estado.donaciones.length };
    },
    /**
     * Anonimización irreversible (Req 13.5): datos identificativos sustituidos por valores
     * genéricos; se conservan fechas e importes de sus Donaciones.
     */
    anonimiza: function (id) {
      asegura();
      var actual = buscaDonante(id);
      if (!actual) {
        return falla('NO_ENCONTRADO', 'No existe el donante indicado.');
      }
      if (actual.anonimizado) {
        return falla('ANONIMIZADO', 'El donante ya estaba anonimizado.');
      }
      estado.contadores.anonimo += 1;
      var generico = 'Donante anonimizado n.º ' + estado.contadores.anonimo;
      var d = { id: actual.id, tipoPersona: actual.tipoPersona };
      if (actual.tipoPersona === 'fisica') {
        d.nombre = generico;
        d.apellido1 = '';
      } else {
        d.razonSocial = generico;
      }
      d.nif = '';
      d.direccion = '';
      d.cp = '';
      d.localidad = '';
      d.provincia = '';
      d.email = '';
      d.fechaAlta = actual.fechaAlta;
      d.consentimiento = actual.consentimiento;
      d.esDemo = actual.esDemo;
      d.anonimizado = true;
      estado.donantes[estado.donantes.indexOf(actual)] = d;
      // Las observaciones pueden contener datos personales: se eliminan.
      estado.donaciones.forEach(function (don) {
        if (don.donanteId === id) { delete don.observaciones; }
      });
      cambia({ tipo: 'donante', accion: 'anonimiza', id: id });
      return { ok: true, donante: clona(d) };
    }
  };

  /* ---------- Donaciones ---------- */

  function buscaDonacion(id) {
    for (var i = 0; i < estado.donaciones.length; i++) {
      if (estado.donaciones[i].id === id) {
        return estado.donaciones[i];
      }
    }
    return null;
  }

  /** Siguiente número de registro del ejercicio: mayor que todos los existentes (Req 4.10). */
  function siguienteCorrelativo(ejercicio) {
    asegura();
    var anio = String(ejercicio);
    var max = 0;
    estado.donaciones.forEach(function (d) {
      if (d.registro.slice(0, 4) === anio) {
        max = Math.max(max, Number(d.registro.slice(5)));
      }
    });
    return anio + '-' + rellena4(max + 1);
  }

  /** Valida y aplica los campos editables de una Donación sobre una base. */
  function construyeDonacion(datos, base) {
    var d = base ? clona(base) : {};
    if (tiene(datos, 'donanteId')) { d.donanteId = datos.donanteId; }
    if (tiene(datos, 'fechaISO')) { d.fechaISO = datos.fechaISO; }
    if (tiene(datos, 'centimos')) { d.centimos = datos.centimos; }
    if (tiene(datos, 'formaPago')) { d.formaPago = datos.formaPago; }
    if (tiene(datos, 'recurrente')) { d.recurrente = datos.recurrente === true; }
    if (tiene(datos, 'destino')) { d.destino = texto(datos.destino); }
    if (tiene(datos, 'observaciones')) {
      var obs = texto(datos.observaciones);
      if (obs) { d.observaciones = obs; } else { delete d.observaciones; }
    }
    if (typeof d.recurrente !== 'boolean') { d.recurrente = false; }
    if (!d.destino) { d.destino = schema.DESTINO_POR_DEFECTO; }

    var donante = buscaDonante(d.donanteId);
    if (!donante) {
      return falla('DONANTE_NO_ENCONTRADO', 'Selecciona un donante existente.');
    }
    if (donante.anonimizado) {
      return falla('ANONIMIZADO', 'El donante está anonimizado: no se le pueden asociar donaciones.');
    }
    if (!schema.esFechaISO(d.fechaISO) || d.fechaISO > hoyISO()) {
      return falla('FECHA_INVALIDA', 'La fecha debe ser válida y no posterior a hoy.');
    }
    if (!(Number.isSafeInteger(d.centimos) && d.centimos > 0)) {
      return falla('IMPORTE_INVALIDO', 'El importe debe ser mayor que 0 y tener como máximo 2 decimales.');
    }
    if (schema.FORMAS_PAGO.indexOf(d.formaPago) === -1) {
      return falla('FORMA_PAGO', 'Selecciona una forma de pago válida.');
    }
    return { ok: true, donacion: d };
  }

  function ordenaDesc(a, b) {
    if (a.fechaISO !== b.fechaISO) {
      return a.fechaISO < b.fechaISO ? 1 : -1;
    }
    return a.registro < b.registro ? 1 : (a.registro > b.registro ? -1 : 0);
  }

  var donaciones = {
    /**
     * Donaciones ordenadas por fecha descendente (Req 5.5).
     * @param {{donanteId?:string, ejercicio?:(number|string)}} [filtro]
     */
    lista: function (filtro) {
      asegura();
      var f = filtro || {};
      var anio = (f.ejercicio === undefined || f.ejercicio === null || f.ejercicio === '') ? null : String(f.ejercicio);
      return clona(estado.donaciones.filter(function (d) {
        return (!f.donanteId || d.donanteId === f.donanteId) && (!anio || d.fechaISO.slice(0, 4) === anio);
      }).sort(ordenaDesc));
    },
    porId: function (id) {
      asegura();
      var d = buscaDonacion(id);
      return d ? clona(d) : null;
    },
    /** Ejercicios con al menos una Donación, del más reciente al más antiguo (Req 5.3). */
    ejercicios: function (donanteId) {
      asegura();
      var anios = {};
      estado.donaciones.forEach(function (d) {
        if (!donanteId || d.donanteId === donanteId) { anios[d.fechaISO.slice(0, 4)] = true; }
      });
      return Object.keys(anios).map(Number).sort(function (a, b) { return b - a; });
    },
    siguienteCorrelativo: siguienteCorrelativo,
    /** Registro de Donación (Req 4.10): id, correlativo por ejercicio y consentimiento. */
    crea: function (datos) {
      asegura();
      if (!datos || typeof datos !== 'object') {
        return falla('DATOS_INVALIDOS', 'No se han recibido los datos de la donación.');
      }
      var r = construyeDonacion(datos, null);
      if (!r.ok) {
        return r;
      }
      var consentimiento = consentimientoDe(datos.consentimiento);
      if (!consentimiento) {
        return falla('CONSENTIMIENTO', 'Debes aceptar la Política de privacidad para continuar');
      }
      var d = r.donacion;
      var nueva = {
        id: nuevoId(estado.donaciones),
        registro: siguienteCorrelativo(d.fechaISO.slice(0, 4)),
        donanteId: d.donanteId,
        fechaISO: d.fechaISO,
        centimos: d.centimos,
        formaPago: d.formaPago,
        recurrente: d.recurrente,
        destino: d.destino
      };
      if (d.observaciones) { nueva.observaciones = d.observaciones; }
      nueva.consentimiento = consentimiento;
      nueva.esDemo = false;
      estado.donaciones.push(nueva);
      cambia({ tipo: 'donacion', accion: 'crea', id: nueva.id });
      return { ok: true, donacion: clona(nueva) };
    },
    /** Edición: si cambia el ejercicio, se asigna un nuevo correlativo en el nuevo ejercicio. */
    actualiza: function (id, datos) {
      asegura();
      var actual = buscaDonacion(id);
      if (!actual) {
        return falla('NO_ENCONTRADO', 'No existe la donación indicada.');
      }
      var r = construyeDonacion(datos || {}, actual);
      if (!r.ok) {
        return r;
      }
      var d = r.donacion;
      if (d.fechaISO.slice(0, 4) !== actual.registro.slice(0, 4)) {
        d.registro = siguienteCorrelativo(d.fechaISO.slice(0, 4));
      }
      estado.donaciones[estado.donaciones.indexOf(actual)] = d;
      cambia({ tipo: 'donacion', accion: 'actualiza', id: id });
      return { ok: true, donacion: clona(d) };
    },
    elimina: function (id) {
      asegura();
      var actual = buscaDonacion(id);
      if (!actual) {
        return falla('NO_ENCONTRADO', 'No existe la donación indicada.');
      }
      estado.donaciones = estado.donaciones.filter(function (d) { return d.id !== id; });
      cambia({ tipo: 'donacion', accion: 'elimina', id: id });
      return { ok: true, teniaCertificado: !!actual.certificado };
    }
  };

  /* ---------- Certificados ---------- */

  function contadorCertificado(anio) {
    var c = estado.contadores.certificadoPorEjercicio;
    return tiene(c, anio) ? c[anio] : 0;
  }

  /** Reserva el siguiente código «CERT-AAAA-NNNN» del ejercicio (sin guardar en sí). */
  function reservaCodigo(ejercicio) {
    var anio = String(ejercicio);
    var n = contadorCertificado(anio) + 1;
    estado.contadores.certificadoPorEjercicio[anio] = n;
    return 'CERT-' + anio + '-' + rellena4(n);
  }

  var certificados = {
    /** Reserva y devuelve un código nuevo (p. ej. para el Certificado anual). */
    nuevoCodigo: function (ejercicio) {
      asegura();
      if (!/^\d{4}$/.test(String(ejercicio))) {
        throw new TypeError('nuevoCodigo: ejercicio no válido');
      }
      var codigo = reservaCodigo(ejercicio);
      cambia({ tipo: 'certificado', accion: 'codigo', codigo: codigo });
      return codigo;
    },
    /**
     * Registra en la Donación la emisión del certificado (Req 6.11). Si no se indica
     * código, reutiliza el ya emitido o reserva uno nuevo del ejercicio de la Donación.
     */
    registra: function (donacionId, datos) {
      asegura();
      var d = buscaDonacion(donacionId);
      if (!d) {
        return falla('NO_ENCONTRADO', 'No existe la donación indicada.');
      }
      var donante = buscaDonante(d.donanteId);
      if (!donante || donante.anonimizado) {
        return falla('ANONIMIZADO', 'No se pueden emitir certificados de donantes anonimizados.');
      }
      var o = datos || {};
      var codigo = typeof o.codigo === 'string' && RE_CERT.test(o.codigo) ? o.codigo
        : (d.certificado ? d.certificado.codigo : reservaCodigo(d.fechaISO.slice(0, 4)));
      var m = RE_CERT.exec(codigo);
      if (Number(m[2]) > contadorCertificado(m[1])) {
        estado.contadores.certificadoPorEjercicio[m[1]] = Number(m[2]);
      }
      d.certificado = {
        codigo: codigo,
        fechaExpedicion: schema.esInstanteISO(o.fechaExpedicion) ? o.fechaExpedicion : ahoraISO()
      };
      cambia({ tipo: 'certificado', accion: 'registra', id: donacionId });
      return { ok: true, certificado: clona(d.certificado) };
    }
  };

  /* ---------- Exportación ---------- */

  function campoCsv(v) {
    var s = v === null || v === undefined ? '' : String(v);
    // Evita la inyección de fórmulas al abrir el CSV en una hoja de cálculo.
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[;"\r\n]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function filaCsv(valores) {
    return valores.map(campoCsv).join(';');
  }

  function decimalComa(centimos) {
    var c = Math.abs(centimos);
    return (centimos < 0 ? '-' : '') + Math.floor(c / 100) + ',' + dos(c % 100);
  }

  function datosDonante(id) {
    var d = buscaDonante(id);
    if (!d) {
      return null;
    }
    return {
      formato: 'Fundación Raíces Solidarias · portabilidad de datos (art. 20 RGPD)',
      exportado: ahoraISO(),
      donante: clona(d),
      consentimiento: clona(d.consentimiento),
      donaciones: clona(estado.donaciones.filter(function (x) { return x.donanteId === id; }).sort(ordenaDesc))
    };
  }

  var exporta = {
    /** Todo el estado en JSON con sangría (Req 14.9). */
    json: function () {
      asegura();
      return JSON.stringify(estado, null, 2);
    },
    /** Datos de un Donante, sus Donaciones y su consentimiento en JSON (Req 13.2). */
    jsonDonante: function (id) {
      asegura();
      var datos = datosDonante(id);
      return datos ? JSON.stringify(datos, null, 2) : null;
    },
    /** Mismos datos en CSV UTF-8 con BOM y separador punto y coma (Req 13.3). */
    csvDonante: function (id) {
      asegura();
      var datos = datosDonante(id);
      if (!datos) {
        return null;
      }
      var d = datos.donante;
      var lineas = [
        filaCsv(['campo', 'valor']),
        filaCsv(['id', d.id]),
        filaCsv(['tipoPersona', d.tipoPersona])
      ];
      ['nombre', 'apellido1', 'apellido2', 'razonSocial', 'nif', 'direccion', 'cp', 'localidad',
        'provincia', 'email', 'fechaAlta'].forEach(function (c) {
        if (tiene(d, c)) { lineas.push(filaCsv([c, d[c]])); }
      });
      lineas.push(filaCsv(['consentimiento.fecha', d.consentimiento.fecha]));
      lineas.push(filaCsv(['consentimiento.version', d.consentimiento.version]));
      lineas.push('');
      lineas.push(filaCsv(['registro', 'fecha', 'importe_eur', 'forma_pago', 'recurrente', 'destino',
        'observaciones', 'certificado', 'fecha_expedicion', 'consentimiento_fecha', 'consentimiento_version']));
      datos.donaciones.forEach(function (x) {
        lineas.push(filaCsv([x.registro, x.fechaISO, decimalComa(x.centimos), x.formaPago,
          x.recurrente ? 'sí' : 'no', x.destino, x.observaciones || '',
          x.certificado ? x.certificado.codigo : '', x.certificado ? x.certificado.fechaExpedicion : '',
          x.consentimiento.fecha, x.consentimiento.version]));
      });
      return '\uFEFF' + lineas.join('\r\n') + '\r\n';
    }
  };

  /* ---------- Importación ---------- */

  var importa = {
    /**
     * Sustituye todos los datos por los del JSON, validado y saneado (Req 14.11, 18.6).
     * Si el contenido no es válido, el estado no cambia.
     * @returns {{ok:true}|{ok:false, errores:string[]}}
     */
    json: function (textoJson) {
      asegura();
      if (typeof textoJson !== 'string') {
        return { ok: false, errores: ['No se ha recibido el contenido del fichero.'] };
      }
      var r = interpreta(textoJson);
      if (!r.ok) {
        return { ok: false, errores: r.errores };
      }
      estado = r.estado;
      bloqueoEscritura = false;
      cambia({ tipo: 'importa' });
      return { ok: true };
    }
  };

  /* ---------- Preferencias de accesibilidad ---------- */

  var a11y = {
    get: function () {
      aseguraAlmacen();
      if (!almacen) {
        return clona(a11yMemoria);
      }
      var t = lee(schema.CLAVES.a11y);
      if (t === null) {
        return null;
      }
      try {
        return JSON.parse(t);
      } catch (e) {
        return null;
      }
    },
    guarda: function (prefs) {
      aseguraAlmacen();
      var p = {
        altoContraste: !!(prefs && prefs.altoContraste === true),
        escalaTexto: prefs && isFinite(Number(prefs.escalaTexto)) ? Number(prefs.escalaTexto) : 100
      };
      a11yMemoria = p;
      escribe(schema.CLAVES.a11y, JSON.stringify(p));
    }
  };

  /* ---------- Restablecer y otros ---------- */

  /** Sustituye todos los datos por los Datos sintéticos iniciales (Req 14.10). */
  function reset() {
    aseguraAlmacen();
    estado = semilla();
    bloqueoEscritura = false;
    cambia({ tipo: 'reset' });
  }

  function getEstado() {
    asegura();
    return clona(estado);
  }

  /** true mientras exista algún registro sintético (distintivo de la cabecera, Req 14.8). */
  function hayDatosDemo() {
    asegura();
    return estado.entidad.esDemo === true ||
      estado.donantes.some(function (d) { return d.esDemo; }) ||
      estado.donaciones.some(function (d) { return d.esDemo; });
  }

  var api = {
    init: init,
    getEstado: getEstado,
    entidad: entidad,
    donantes: donantes,
    donaciones: donaciones,
    certificados: certificados,
    export: exporta,
    import: importa,
    a11y: a11y,
    reset: reset,
    hayDatosDemo: hayDatosDemo,
    onCambio: onCambio
  };

  Object.defineProperty(api, 'modoMemoria', {
    enumerable: true,
    get: function () { aseguraAlmacen(); return modoMemoria; }
  });
  /** {origen:'semilla'|'guardado'|'migrado'|'incompatible'|'memoria', motivo?, clave?, desde?} */
  Object.defineProperty(api, 'estadoCarga', {
    enumerable: true,
    get: function () { return clona(estadoCarga); }
  });
  /** true si hay datos guardados que no se pueden usar y no se sobrescriben sin confirmación. */
  Object.defineProperty(api, 'bloqueoEscritura', {
    enumerable: true,
    get: function () { return bloqueoEscritura; }
  });

  RS.store = Object.freeze(api);
})(window.RS);
