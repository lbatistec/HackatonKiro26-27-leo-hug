/*
 * Barra de accesibilidad (Req 16.1–16.8).
 *
 * - «Alto contraste»: atributo data-tema="alto-contraste" | "normal" en <html>
 *   y estado reflejado con aria-pressed (Req 16.2).
 * - «Aumentar texto» / «Reducir texto»: tamaño base del texto entre 100 % y 200 %
 *   en pasos de 25 %, mediante el atributo data-escala-texto de <html>; base.css lo
 *   convierte en font-size (las hojas de estilo usan rem). Se anuncia el tamaño actual (Req 16.3).
 * - Preferencias en el Almacenamiento local con la clave «rs.a11y.v1»:
 *   { altoContraste: bool, escalaTexto: 100..200 } (Req 16.4). Si existe
 *   RS.store.a11y.get()/guarda(prefs) se usa; si no, localStorage directamente.
 * - «Leer en voz alta»: Web Speech API con voz es-ES si está disponible; lee la
 *   selección o, si no la hay, el contenido de <main>. Mientras lee, el botón pasa a
 *   «Detener lectura»; la lectura se detiene al pulsarlo o al cambiar de vista (Req 16.5, 16.6).
 *   Sin Web Speech API, el botón queda deshabilitado y se explica el motivo (Req 16.7).
 *
 * API: RS.accesibilidad.init(), altoContraste(on), cambiaTexto(delta),
 *      leeEnVoz(), detieneVoz(), preferencias()
 */
(function (RS) {
  'use strict';

  var CLAVE_DEFECTO = 'rs.a11y.v1';
  var ESCALA_MIN = 100;
  var ESCALA_MAX = 200;
  var PASO = 25;
  var TROZO_MAX = 200; // caracteres por enunciado (evita cortes de algunos motores de voz)

  var TEXTO_LEER = 'Leer en voz alta';
  var TEXTO_DETENER = 'Detener lectura';
  var MOTIVO_SIN_VOZ = 'La lectura en voz alta no está disponible porque este navegador no admite la síntesis de voz (Web Speech API).';

  var prefs = { altoContraste: false, escalaTexto: ESCALA_MIN };
  var botones = {};
  var leyendo = false;
  var lectura = 0;
  var iniciado = false;

  /* ---------- Preferencias ---------- */

  function clave() {
    return (RS.schema && RS.schema.CLAVES && RS.schema.CLAVES.a11y) || CLAVE_DEFECTO;
  }

  function ajustaEscala(valor) {
    var n = Number(valor);
    if (!isFinite(n)) {
      return ESCALA_MIN;
    }
    n = Math.round(n / PASO) * PASO;
    return Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, n));
  }

  function sanea(obj) {
    obj = (obj && typeof obj === 'object') ? obj : {};
    return {
      altoContraste: obj.altoContraste === true,
      escalaTexto: ajustaEscala(obj.escalaTexto === undefined ? ESCALA_MIN : obj.escalaTexto)
    };
  }

  function storeA11y() {
    var s = RS.store && RS.store.a11y;
    return (s && typeof s.get === 'function' && typeof s.guarda === 'function') ? s : null;
  }

  function leePrefs() {
    try {
      var s = storeA11y();
      if (s) {
        return sanea(s.get());
      }
      var texto = window.localStorage.getItem(clave());
      return sanea(texto ? JSON.parse(texto) : null);
    } catch (e) {
      // Almacenamiento no disponible o contenido corrupto: valores por defecto.
      return sanea(null);
    }
  }

  function guardaPrefs() {
    try {
      var s = storeA11y();
      if (s) {
        s.guarda({ altoContraste: prefs.altoContraste, escalaTexto: prefs.escalaTexto });
        return;
      }
      window.localStorage.setItem(clave(), JSON.stringify(prefs));
    } catch (e) {
      // Sin almacenamiento: la preferencia se aplica solo en esta sesión.
    }
  }

  /* ---------- Aplicación visual ---------- */

  function aplicaTema() {
    var raiz = document.documentElement;
    raiz.setAttribute('data-tema', prefs.altoContraste ? 'alto-contraste' : 'normal');
    if (botones.contraste) {
      botones.contraste.setAttribute('aria-pressed', prefs.altoContraste ? 'true' : 'false');
    }
  }

  function aplicaEscala() {
    var raiz = document.documentElement;
    // Único mecanismo: base.css traduce data-escala-texto (100/125/150/175/200) en font-size de <html>.
    raiz.setAttribute('data-escala-texto', String(prefs.escalaTexto));
    marcaLimite(botones.aumentar, prefs.escalaTexto >= ESCALA_MAX);
    marcaLimite(botones.reducir, prefs.escalaTexto <= ESCALA_MIN);
  }

  // Se usa aria-disabled (no disabled) para no perder el foco del botón al llegar al límite.
  function marcaLimite(boton, enLimite) {
    if (!boton) {
      return;
    }
    if (enLimite) {
      boton.setAttribute('aria-disabled', 'true');
    } else {
      boton.removeAttribute('aria-disabled');
    }
  }

  function anuncia(mensaje) {
    if (RS.ariaLive) {
      RS.ariaLive.info(mensaje);
    }
  }

  /** Activa (true), desactiva (false) o alterna (sin argumento) el tema de alto contraste. */
  function altoContraste(on) {
    prefs.altoContraste = (on === undefined) ? !prefs.altoContraste : Boolean(on);
    aplicaTema();
    guardaPrefs();
    anuncia(prefs.altoContraste ? 'Alto contraste activado' : 'Alto contraste desactivado');
    return prefs.altoContraste;
  }

  /** Cambia el tamaño del texto en pasos (delta > 0 aumenta, delta < 0 reduce). Devuelve el % actual. */
  function cambiaTexto(delta) {
    var anterior = prefs.escalaTexto;
    var pasos = delta > 0 ? 1 : (delta < 0 ? -1 : 0);
    prefs.escalaTexto = ajustaEscala(anterior + pasos * PASO);
    aplicaEscala();
    guardaPrefs();
    if (prefs.escalaTexto === anterior && pasos !== 0) {
      anuncia(pasos > 0
        ? 'El texto ya tiene el tamaño máximo: ' + ESCALA_MAX + ' %'
        : 'El texto ya tiene el tamaño mínimo: ' + ESCALA_MIN + ' %');
    } else {
      anuncia('Tamaño del texto: ' + prefs.escalaTexto + ' %');
    }
    return prefs.escalaTexto;
  }

  /* ---------- Lectura en voz alta ---------- */

  function vozDisponible() {
    return typeof window.speechSynthesis !== 'undefined' &&
      typeof window.SpeechSynthesisUtterance === 'function';
  }

  function eligeVoz() {
    var voces = window.speechSynthesis.getVoices() || [];
    var exacta = null;
    var espanola = null;
    for (var i = 0; i < voces.length; i++) {
      var idioma = String(voces[i].lang || '').replace('_', '-').toLowerCase();
      if (idioma === 'es-es' && !exacta) {
        exacta = voces[i];
      } else if (idioma.indexOf('es') === 0 && !espanola) {
        espanola = voces[i];
      }
    }
    return exacta || espanola;
  }

  function textoALeer() {
    var seleccion = window.getSelection ? String(window.getSelection() || '').trim() : '';
    if (seleccion) {
      return seleccion;
    }
    var principal = document.getElementById('contenido') || document.querySelector('main');
    if (!principal) {
      return '';
    }
    return String(principal.innerText || principal.textContent || '').trim();
  }

  /** Trocea el texto por frases y, si hace falta, por palabras, en bloques de hasta TROZO_MAX caracteres. */
  function trocea(texto) {
    var frases = texto.replace(/\s+/g, ' ').match(/[^.!?;:]+[.!?;:]*/g) || [];
    var trozos = [];
    var actual = '';
    frases.forEach(function (frase) {
      frase = frase.trim();
      if (!frase) {
        return;
      }
      if ((actual + ' ' + frase).trim().length <= TROZO_MAX) {
        actual = (actual + ' ' + frase).trim();
        return;
      }
      if (actual) {
        trozos.push(actual);
      }
      actual = '';
      frase.split(' ').forEach(function (palabra) {
        if ((actual + ' ' + palabra).trim().length > TROZO_MAX && actual) {
          trozos.push(actual);
          actual = palabra;
        } else {
          actual = (actual + ' ' + palabra).trim();
        }
      });
    });
    if (actual) {
      trozos.push(actual);
    }
    return trozos;
  }

  function marcaLeyendo(estado) {
    leyendo = estado;
    if (botones.voz) {
      RS.dom.setText(botones.voz, estado ? TEXTO_DETENER : TEXTO_LEER);
    }
  }

  /** Lee la selección o el contenido principal. Si ya está leyendo, detiene la lectura. */
  function leeEnVoz() {
    if (!vozDisponible()) {
      anuncia(MOTIVO_SIN_VOZ);
      return false;
    }
    if (leyendo) {
      detieneVoz();
      return false;
    }
    var trozos = trocea(textoALeer());
    if (trozos.length === 0) {
      anuncia('No hay texto que leer');
      return false;
    }
    var sintesis = window.speechSynthesis;
    sintesis.cancel();
    var voz = eligeVoz();
    // Cada lectura tiene su número: los eventos tardíos de una lectura cancelada se ignoran.
    lectura += 1;
    var estaLectura = lectura;
    var termina = function () {
      if (estaLectura === lectura) {
        marcaLeyendo(false);
      }
    };
    marcaLeyendo(true);

    trozos.forEach(function (trozo, i) {
      var enunciado = new window.SpeechSynthesisUtterance(trozo);
      enunciado.lang = voz ? voz.lang : 'es-ES';
      if (voz) {
        enunciado.voice = voz;
      }
      if (i === trozos.length - 1) {
        enunciado.onend = termina;
      }
      enunciado.onerror = termina;
      sintesis.speak(enunciado);
    });
    return true;
  }

  function detieneVoz() {
    lectura += 1;
    if (vozDisponible()) {
      window.speechSynthesis.cancel();
    }
    if (leyendo) {
      marcaLeyendo(false);
      anuncia('Lectura detenida');
    }
  }

  function preparaBotonVoz() {
    var boton = botones.voz;
    if (!boton) {
      return;
    }
    if (vozDisponible()) {
      boton.addEventListener('click', leeEnVoz);
      return;
    }
    // Sin soporte: botón deshabilitado (sigue siendo enfocable) y motivo visible y asociado.
    boton.setAttribute('aria-disabled', 'true');
    var ayuda = document.getElementById('leer-voz-ayuda');
    if (ayuda) {
      RS.dom.setText(ayuda, MOTIVO_SIN_VOZ);
      ayuda.hidden = false;
      boton.setAttribute('aria-describedby', ayuda.id);
    }
    boton.addEventListener('click', function () { anuncia(MOTIVO_SIN_VOZ); });
  }

  /* ---------- Arranque ---------- */

  /** Aplica las preferencias guardadas y conecta la Barra de accesibilidad. Lo invoca main.js. */
  function init() {
    prefs = leePrefs();
    aplicaTema();
    aplicaEscala();
    if (iniciado) {
      return;
    }
    iniciado = true;

    botones.contraste = document.getElementById('btn-alto-contraste');
    botones.aumentar = document.getElementById('btn-aumentar-texto');
    botones.reducir = document.getElementById('btn-reducir-texto');
    botones.voz = document.getElementById('btn-leer-voz');
    aplicaTema();
    aplicaEscala();

    if (botones.contraste) {
      botones.contraste.addEventListener('click', function () { altoContraste(); });
    }
    if (botones.aumentar) {
      botones.aumentar.addEventListener('click', function () { cambiaTexto(1); });
    }
    if (botones.reducir) {
      botones.reducir.addEventListener('click', function () { cambiaTexto(-1); });
    }
    preparaBotonVoz();

    // La lectura se detiene al cambiar de vista y al abandonar la página (Req 16.6).
    window.addEventListener('hashchange', detieneVoz);
    window.addEventListener('pagehide', function () {
      if (vozDisponible()) {
        window.speechSynthesis.cancel();
      }
    });
  }

  RS.accesibilidad = {
    init: init,
    altoContraste: altoContraste,
    cambiaTexto: cambiaTexto,
    leeEnVoz: leeEnVoz,
    detieneVoz: detieneVoz,
    preferencias: function () { return { altoContraste: prefs.altoContraste, escalaTexto: prefs.escalaTexto }; }
  };
})(window.RS);
