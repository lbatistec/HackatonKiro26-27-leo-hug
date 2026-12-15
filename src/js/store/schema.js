/*
 * Esquema del estado persistido (RS.schema).
 *
 * Define el prefijo y la versión de las claves de localStorage (Req 14.1), valida la
 * forma de un estado importado o leído del almacenamiento (Req 14.11, 18.6), lo sanea
 * (solo campos conocidos, sin caracteres de control) y aplica las migraciones entre
 * versiones del esquema (Req 14.13).
 *
 * No accede al DOM ni a localStorage: lo usa RS.store.
 *
 * API (window.RS.schema):
 *   PREFIJO, VERSION, CLAVES {estado, a11y}, claveEstado(version)
 *   FORMAS_PAGO, TIPOS_PERSONA, DESTINO_POR_DEFECTO, LIMITE_TEXTO
 *   valida(obj)  -> {ok:boolean, errores:string[]}
 *   sanea(obj)   -> copia con solo los campos conocidos (requiere valida(obj).ok)
 *   migra(obj)   -> {ok:true, estado, desde} | {ok:false, motivo}
 *   esFechaISO(txt), esInstanteISO(txt), limpiaTexto(txt)
 */
(function (RS) {
  'use strict';

  var PREFIJO = 'rs.';
  var VERSION = 1;

  function claveEstado(version) {
    return PREFIJO + 'estado.v' + version;
  }

  var CLAVES = Object.freeze({
    estado: claveEstado(VERSION),
    a11y: PREFIJO + 'a11y.v1'
  });

  var FORMAS_PAGO = Object.freeze(['transferencia', 'tarjeta', 'bizum', 'domiciliacion']);
  var TIPOS_PERSONA = Object.freeze(['fisica', 'juridica']);
  var DESTINO_POR_DEFECTO = 'Fines generales de la Fundación Raíces Solidarias';

  // Longitud máxima admitida para cualquier texto (evita ficheros importados desmesurados).
  var LIMITE_TEXTO = 5000;

  var CAMPOS_ENTIDAD = ['denominacion', 'nif', 'mision', 'direccion', 'cp', 'localidad',
    'provincia', 'email', 'inscripcion', 'firmanteNombre', 'firmanteCargo'];
  var CAMPOS_DONANTE_COMUNES = ['nif', 'direccion', 'cp', 'localidad', 'provincia', 'email'];

  var RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
  var RE_INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
  var RE_REGISTRO = /^\d{4}-\d{4}$/;
  var RE_CERTIFICADO = /^CERT-\d{4}-\d{4,}$/;
  var RE_ANIO = /^\d{4}$/;
  // Caracteres de control salvo tabulador, salto de línea y retorno de carro.
  var RE_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

  /* ---------- Utilidades ---------- */

  function esObjeto(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function tiene(obj, clave) {
    return Object.prototype.hasOwnProperty.call(obj, clave);
  }

  function esEnteroNoNegativo(v) {
    return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  }

  /** Fecha de calendario «AAAA-MM-DD» existente (no comprueba si es futura). */
  function esFechaISO(txt) {
    if (typeof txt !== 'string') {
      return false;
    }
    var m = RE_FECHA.exec(txt);
    if (!m) {
      return false;
    }
    var anio = Number(m[1]);
    var mes = Number(m[2]);
    var dia = Number(m[3]);
    if (anio < 1900 || mes < 1 || mes > 12 || dia < 1) {
      return false;
    }
    return dia <= new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  }

  /** Marca de tiempo ISO 8601 con hora (p. ej. «2025-03-01T10:00:00.000Z»). */
  function esInstanteISO(txt) {
    return typeof txt === 'string' && RE_INSTANTE.test(txt) && !isNaN(Date.parse(txt));
  }

  /** Elimina los caracteres de control (conserva tabuladores y saltos de línea). */
  function limpiaTexto(txt) {
    return String(txt).replace(RE_CONTROL, '');
  }

  /* ---------- Validación ---------- */

  function Validador() {
    this.errores = [];
  }

  Validador.prototype.error = function (ruta, mensaje) {
    if (this.errores.length < 50) {
      this.errores.push(ruta + ': ' + mensaje);
    }
  };

  Validador.prototype.texto = function (obj, clave, ruta, opcional) {
    if (!tiene(obj, clave)) {
      if (!opcional) {
        this.error(ruta + '.' + clave, 'falta el campo');
      }
      return;
    }
    var v = obj[clave];
    if (typeof v !== 'string') {
      this.error(ruta + '.' + clave, 'debe ser un texto');
    } else if (v.length > LIMITE_TEXTO) {
      this.error(ruta + '.' + clave, 'supera los ' + LIMITE_TEXTO + ' caracteres');
    }
  };

  Validador.prototype.booleano = function (obj, clave, ruta) {
    if (typeof obj[clave] !== 'boolean') {
      this.error(ruta + '.' + clave, 'debe ser verdadero o falso');
    }
  };

  Validador.prototype.consentimiento = function (c, ruta) {
    if (!esObjeto(c)) {
      this.error(ruta, 'falta el registro de consentimiento');
      return;
    }
    if (c.aceptado !== true) {
      this.error(ruta + '.aceptado', 'debe ser verdadero');
    }
    if (!esInstanteISO(c.fecha)) {
      this.error(ruta + '.fecha', 'debe ser una marca de tiempo ISO 8601');
    }
    this.texto(c, 'version', ruta);
  };

  function validaEntidad(v, e) {
    if (!esObjeto(e)) {
      v.error('entidad', 'debe ser un objeto');
      return;
    }
    CAMPOS_ENTIDAD.forEach(function (c) { v.texto(e, c, 'entidad'); });
    v.booleano(e, 'regimenLey49', 'entidad');
    v.booleano(e, 'esDemo', 'entidad');
  }

  function validaDonante(v, d, ruta) {
    if (!esObjeto(d)) {
      v.error(ruta, 'debe ser un objeto');
      return;
    }
    if (typeof d.id !== 'string' || d.id === '') {
      v.error(ruta + '.id', 'debe ser un texto no vacío');
    }
    if (TIPOS_PERSONA.indexOf(d.tipoPersona) === -1) {
      v.error(ruta + '.tipoPersona', 'debe ser «fisica» o «juridica»');
    } else if (d.tipoPersona === 'fisica') {
      v.texto(d, 'nombre', ruta);
      v.texto(d, 'apellido1', ruta);
      v.texto(d, 'apellido2', ruta, true);
    } else {
      v.texto(d, 'razonSocial', ruta);
    }
    CAMPOS_DONANTE_COMUNES.forEach(function (c) { v.texto(d, c, ruta); });
    if (!esInstanteISO(d.fechaAlta)) {
      v.error(ruta + '.fechaAlta', 'debe ser una marca de tiempo ISO 8601');
    }
    v.consentimiento(d.consentimiento, ruta + '.consentimiento');
    v.booleano(d, 'esDemo', ruta);
    v.booleano(d, 'anonimizado', ruta);
  }

  function validaDonacion(v, d, ruta) {
    if (!esObjeto(d)) {
      v.error(ruta, 'debe ser un objeto');
      return;
    }
    if (typeof d.id !== 'string' || d.id === '') {
      v.error(ruta + '.id', 'debe ser un texto no vacío');
    }
    if (typeof d.registro !== 'string' || !RE_REGISTRO.test(d.registro)) {
      v.error(ruta + '.registro', 'debe tener el formato AAAA-NNNN');
    }
    if (typeof d.donanteId !== 'string' || d.donanteId === '') {
      v.error(ruta + '.donanteId', 'debe ser un texto no vacío');
    }
    if (!esFechaISO(d.fechaISO)) {
      v.error(ruta + '.fechaISO', 'debe ser una fecha válida AAAA-MM-DD');
    }
    if (!(esEnteroNoNegativo(d.centimos) && d.centimos > 0)) {
      v.error(ruta + '.centimos', 'debe ser un número entero de céntimos mayor que 0');
    }
    if (FORMAS_PAGO.indexOf(d.formaPago) === -1) {
      v.error(ruta + '.formaPago', 'debe ser una de: ' + FORMAS_PAGO.join(', '));
    }
    v.booleano(d, 'recurrente', ruta);
    v.texto(d, 'destino', ruta);
    v.texto(d, 'observaciones', ruta, true);
    v.consentimiento(d.consentimiento, ruta + '.consentimiento');
    if (tiene(d, 'certificado')) {
      var c = d.certificado;
      if (!esObjeto(c)) {
        v.error(ruta + '.certificado', 'debe ser un objeto');
      } else {
        if (typeof c.codigo !== 'string' || !RE_CERTIFICADO.test(c.codigo)) {
          v.error(ruta + '.certificado.codigo', 'debe tener el formato CERT-AAAA-NNNN');
        }
        if (!esInstanteISO(c.fechaExpedicion)) {
          v.error(ruta + '.certificado.fechaExpedicion', 'debe ser una marca de tiempo ISO 8601');
        }
      }
    }
    v.booleano(d, 'esDemo', ruta);
  }

  function validaContadores(v, c) {
    if (!esObjeto(c)) {
      v.error('contadores', 'debe ser un objeto');
      return;
    }
    if (!esObjeto(c.certificadoPorEjercicio)) {
      v.error('contadores.certificadoPorEjercicio', 'debe ser un objeto');
    } else {
      Object.keys(c.certificadoPorEjercicio).forEach(function (anio) {
        if (!RE_ANIO.test(anio) || !esEnteroNoNegativo(c.certificadoPorEjercicio[anio])) {
          v.error('contadores.certificadoPorEjercicio.' + anio, 'debe ser un año con un entero no negativo');
        }
      });
    }
    if (!esEnteroNoNegativo(c.anonimo)) {
      v.error('contadores.anonimo', 'debe ser un entero no negativo');
    }
  }

  /** Comprobaciones entre registros: identificadores únicos, referencias y correlativos. */
  function validaCoherencia(v, obj) {
    var idsDonantes = {};
    var nifs = {};
    obj.donantes.forEach(function (d, i) {
      if (!esObjeto(d) || typeof d.id !== 'string') {
        return;
      }
      if (tiene(idsDonantes, d.id)) {
        v.error('donantes[' + i + '].id', 'identificador repetido');
      }
      idsDonantes[d.id] = true;
      var nif = (RS.nif && typeof d.nif === 'string') ? RS.nif.normaliza(d.nif) : '';
      if (nif !== '' && !d.anonimizado) {
        if (tiene(nifs, nif)) {
          v.error('donantes[' + i + '].nif', 'NIF repetido');
        }
        nifs[nif] = true;
      }
    });
    var idsDonaciones = {};
    var registros = {};
    obj.donaciones.forEach(function (d, i) {
      if (!esObjeto(d)) {
        return;
      }
      var ruta = 'donaciones[' + i + ']';
      if (typeof d.id === 'string') {
        if (tiene(idsDonaciones, d.id)) {
          v.error(ruta + '.id', 'identificador repetido');
        }
        idsDonaciones[d.id] = true;
      }
      if (typeof d.donanteId === 'string' && !tiene(idsDonantes, d.donanteId)) {
        v.error(ruta + '.donanteId', 'no corresponde a ningún donante');
      }
      if (typeof d.registro === 'string') {
        if (tiene(registros, d.registro)) {
          v.error(ruta + '.registro', 'número de registro repetido');
        }
        registros[d.registro] = true;
        if (typeof d.fechaISO === 'string' && d.registro.slice(0, 4) !== d.fechaISO.slice(0, 4)) {
          v.error(ruta + '.registro', 'el ejercicio del registro no coincide con la fecha');
        }
      }
    });
  }

  /**
   * Valida la forma completa de un estado de la versión actual del esquema.
   * @param {*} obj
   * @returns {{ok:boolean, errores:string[]}}
   */
  function valida(obj) {
    var v = new Validador();
    if (!esObjeto(obj)) {
      v.error('estado', 'debe ser un objeto JSON');
      return { ok: false, errores: v.errores };
    }
    if (obj.version !== VERSION) {
      v.error('version', 'se esperaba la versión ' + VERSION + ' del esquema');
    }
    validaEntidad(v, obj.entidad);
    if (!Array.isArray(obj.donantes)) {
      v.error('donantes', 'debe ser una lista');
    } else {
      obj.donantes.forEach(function (d, i) { validaDonante(v, d, 'donantes[' + i + ']'); });
    }
    if (!Array.isArray(obj.donaciones)) {
      v.error('donaciones', 'debe ser una lista');
    } else {
      obj.donaciones.forEach(function (d, i) { validaDonacion(v, d, 'donaciones[' + i + ']'); });
    }
    validaContadores(v, obj.contadores);
    if (Array.isArray(obj.donantes) && Array.isArray(obj.donaciones)) {
      validaCoherencia(v, obj);
    }
    return { ok: v.errores.length === 0, errores: v.errores };
  }

  /* ---------- Saneado ---------- */

  function copiaTextos(origen, destino, campos) {
    campos.forEach(function (c) {
      if (tiene(origen, c)) {
        destino[c] = limpiaTexto(origen[c]);
      }
    });
    return destino;
  }

  function saneaConsentimiento(c) {
    return { aceptado: true, fecha: c.fecha, version: limpiaTexto(c.version) };
  }

  function saneaDonante(d) {
    var s = { id: limpiaTexto(d.id), tipoPersona: d.tipoPersona };
    if (d.tipoPersona === 'fisica') {
      copiaTextos(d, s, ['nombre', 'apellido1', 'apellido2']);
    } else {
      copiaTextos(d, s, ['razonSocial']);
    }
    copiaTextos(d, s, CAMPOS_DONANTE_COMUNES);
    s.fechaAlta = d.fechaAlta;
    s.consentimiento = saneaConsentimiento(d.consentimiento);
    s.esDemo = d.esDemo;
    s.anonimizado = d.anonimizado;
    return s;
  }

  function saneaDonacion(d) {
    var s = {
      id: limpiaTexto(d.id),
      registro: d.registro,
      donanteId: limpiaTexto(d.donanteId),
      fechaISO: d.fechaISO,
      centimos: d.centimos,
      formaPago: d.formaPago,
      recurrente: d.recurrente,
      destino: limpiaTexto(d.destino)
    };
    copiaTextos(d, s, ['observaciones']);
    s.consentimiento = saneaConsentimiento(d.consentimiento);
    if (tiene(d, 'certificado')) {
      s.certificado = { codigo: d.certificado.codigo, fechaExpedicion: d.certificado.fechaExpedicion };
    }
    s.esDemo = d.esDemo;
    return s;
  }

  /**
   * Devuelve una copia saneada del estado: solo campos conocidos, textos sin caracteres
   * de control y sin propiedades ajenas al esquema. Para estados válidos, los valores
   * conservados son idénticos a los originales.
   * @param {Object} obj Estado que ha superado valida().
   * @returns {Object}
   */
  function sanea(obj) {
    var e = obj.entidad;
    var entidad = copiaTextos(e, {}, CAMPOS_ENTIDAD);
    entidad.regimenLey49 = e.regimenLey49;
    entidad.esDemo = e.esDemo;
    var certificadoPorEjercicio = {};
    Object.keys(obj.contadores.certificadoPorEjercicio).forEach(function (anio) {
      certificadoPorEjercicio[anio] = obj.contadores.certificadoPorEjercicio[anio];
    });
    return {
      version: VERSION,
      entidad: entidad,
      donantes: obj.donantes.map(saneaDonante),
      donaciones: obj.donaciones.map(saneaDonacion),
      contadores: { certificadoPorEjercicio: certificadoPorEjercicio, anonimo: obj.contadores.anonimo }
    };
  }

  /* ---------- Migraciones ---------- */

  // MIGRACIONES[n] transforma un estado de la versión n en uno de la versión n + 1.
  // La versión 1 es la primera publicada: aún no hay migraciones. Ejemplo para el futuro:
  //   MIGRACIONES[1] = function (e) { e.version = 2; ...; return e; };
  var MIGRACIONES = {};

  /**
   * Lleva un estado de una versión anterior del esquema a la actual.
   * @param {*} obj Estado ya parseado.
   * @returns {{ok:true, estado:Object, desde:number}|{ok:false, motivo:string}}
   */
  function migra(obj) {
    if (!esObjeto(obj) || !Number.isSafeInteger(obj.version) || obj.version < 1) {
      return { ok: false, motivo: 'Los datos no indican una versión de esquema reconocible.' };
    }
    if (obj.version > VERSION) {
      return { ok: false, motivo: 'Los datos son de una versión del esquema (' + obj.version +
        ') más moderna que la de esta aplicación (' + VERSION + ').' };
    }
    var desde = obj.version;
    var actual = JSON.parse(JSON.stringify(obj));
    while (actual.version < VERSION) {
      var paso = MIGRACIONES[actual.version];
      if (typeof paso !== 'function') {
        return { ok: false, motivo: 'No hay migración disponible desde la versión ' + actual.version + ' del esquema.' };
      }
      actual = paso(actual);
    }
    return { ok: true, estado: actual, desde: desde };
  }

  RS.schema = Object.freeze({
    PREFIJO: PREFIJO,
    VERSION: VERSION,
    CLAVES: CLAVES,
    FORMAS_PAGO: FORMAS_PAGO,
    TIPOS_PERSONA: TIPOS_PERSONA,
    DESTINO_POR_DEFECTO: DESTINO_POR_DEFECTO,
    LIMITE_TEXTO: LIMITE_TEXTO,
    claveEstado: claveEstado,
    valida: valida,
    sanea: sanea,
    migra: migra,
    esFechaISO: esFechaISO,
    esInstanteISO: esInstanteISO,
    limpiaTexto: limpiaTexto
  });
})(window.RS);
