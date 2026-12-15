/*
 * Router por hash (Req 15.7, 20.1).
 *
 * Funciona bajo file:// sin servidor: las rutas viven en location.hash con la forma
 * «#/segmento/segmento». Solo se tratan como rutas los hashes que empiezan por «#/»;
 * cualquier otro (p. ej. «#contenido», el destino del enlace «Saltar al contenido»)
 * se ignora para no romper los anclajes de la página.
 *
 *  - Hash vacío («», «#», «#/») o ruta desconocida → se sustituye por «#/inicio».
 *  - Cada cambio de vista: limpia <main id="contenido">, invoca la vista, actualiza
 *    document.title («<Vista> – Fundación Raíces Solidarias»), marca el enlace activo con
 *    aria-current="page" (RS.nav.render), mueve el foco al <h1> y anuncia el cambio
 *    por la región aria-live «polite».
 *  - Si la vista todavía no existe, se muestra su <h1> y el aviso «Sección en construcción».
 *
 * Contrato con las vistas (js/views/*.js):
 *   RS.views.<nombre> = function (contenedor, params) { … }
 *   - contenedor: el <main>, ya vacío. La vista debe crear un único <h1>.
 *   - params: parámetros de la ruta (p. ej. { id: "…" }) ya decodificados.
 *   - Puede devolver el elemento que debe recibir el foco inicial; si no, el foco va al <h1>.
 *
 * API: RS.router.init(), RS.router.navega(ruta), RS.router.refresca(),
 *      RS.router.parsea(hash), RS.router.enlace(path, consulta?), RS.router.rutaActual(),
 *      RS.router.RUTAS
 */
(function (RS) {
  'use strict';

  var NOMBRE_SITIO = 'Fundación Raíces Solidarias';
  var RUTA_INICIO = 'inicio';
  var PREFIJO = '#/';

  /*
   * Tabla de rutas. «patron» usa «:nombre» para los parámetros; «fijos» añade
   * parámetros constantes (textos legales). El orden importa: gana la primera coincidencia.
   */
  var RUTAS = [
    { patron: 'inicio', vista: 'inicio', titulo: 'Inicio' },
    { patron: 'entidad', vista: 'entidad', titulo: 'Ficha de la Entidad' },
    { patron: 'donantes', vista: 'donantes', titulo: 'Donantes' },
    { patron: 'donantes/nuevo', vista: 'donanteForm', titulo: 'Nuevo donante' },
    { patron: 'donantes/:id', vista: 'donantePerfil', titulo: 'Perfil del donante' },
    { patron: 'donantes/:id/editar', vista: 'donanteForm', titulo: 'Editar donante' },
    { patron: 'donaciones', vista: 'donaciones', titulo: 'Donaciones' },
    { patron: 'donaciones/nueva', vista: 'donacionForm', titulo: 'Nueva donación' },
    { patron: 'certificados', vista: 'certificados', titulo: 'Certificados' },
    { patron: 'certificados/:donacionId', vista: 'certificado', titulo: 'Certificado de donación' },
    { patron: 'simulador', vista: 'simulador', titulo: 'Simulador IRPF' },
    { patron: 'modelo182', vista: 'modelo182', titulo: 'Modelo 182' },
    { patron: 'datos', vista: 'datos', titulo: 'Datos de demostración' },
    { patron: 'legal/aviso', vista: 'legal', titulo: 'Aviso legal', fijos: { tipo: 'aviso' } },
    { patron: 'legal/privacidad', vista: 'legal', titulo: 'Política de privacidad', fijos: { tipo: 'privacidad' } },
    { patron: 'legal/cookies', vista: 'legal', titulo: 'Política de cookies', fijos: { tipo: 'cookies' } }
  ];

  var actual = null;      // { ruta, path, params } de la vista mostrada
  var iniciado = false;
  var primeraVista = true; // la carga inicial no mueve el foco

  /* ---------- Parseo ---------- */

  function decodifica(segmento) {
    try {
      return decodeURIComponent(segmento);
    } catch (e) {
      return null; // secuencia %XX mal formada: la ruta no coincide
    }
  }

  function coincide(ruta, segmentos) {
    var partes = ruta.patron.split('/');
    if (partes.length !== segmentos.length) {
      return null;
    }
    var params = {};
    for (var i = 0; i < partes.length; i++) {
      if (partes[i].charAt(0) === ':') {
        var valor = decodifica(segmentos[i]);
        if (!valor) {
          return null;
        }
        params[partes[i].slice(1)] = valor;
      } else if (partes[i] !== segmentos[i]) {
        return null;
      }
    }
    var fijos = ruta.fijos || {};
    Object.keys(fijos).forEach(function (k) { params[k] = fijos[k]; });
    return params;
  }

  /**
   * Interpreta un hash. Devuelve:
   *  - { tipo: 'ancla' }                         si no empieza por «#/» (se ignora);
   *  - { tipo: 'vacia' }                         si no indica ruta («», «#», «#/»);
   *  - { tipo: 'desconocida', path }             si no coincide con ninguna ruta;
   *  - { tipo: 'ruta', ruta, path, params, consulta, clave } si coincide.
   *
   * Parámetros de consulta (preselección entre vistas): «#/ruta?clave=valor&otra=valor».
   * Convención del proyecto (tareas 8.2, 9.1, 13.1, 14.2):
   *   #/donaciones/nueva?donante=<id>   formulario de Donación con el Donante preseleccionado
   *   #/certificados?donante=<id>       certificado anual con el Donante preseleccionado
   *   #/simulador?donante=<id>          simulador IRPF en modo «Donante registrado»
   * La vista recibe la consulta mezclada en «params» (params.donante); los parámetros de la
   * ruta («:id») tienen prioridad sobre los de la consulta. Para construir los enlaces usa
   * RS.router.enlace('donaciones/nueva', { donante: id }).
   */
  function parseaConsulta(texto) {
    var consulta = {};
    String(texto || '').split('&').forEach(function (par) {
      if (!par) {
        return;
      }
      var i = par.indexOf('=');
      var clave = decodifica((i >= 0 ? par.slice(0, i) : par).replace(/\+/g, ' '));
      var valor = decodifica((i >= 0 ? par.slice(i + 1) : '').replace(/\+/g, ' '));
      // Solo claves simples: evita «__proto__», «constructor» y similares.
      if (clave && valor !== null && /^[a-z][a-zA-Z0-9]*$/.test(clave) &&
          !Object.prototype.hasOwnProperty.call(Object.prototype, clave)) {
        consulta[clave] = valor;
      }
    });
    return consulta;
  }

  function parsea(hash) {
    var h = String(hash || '');
    if (h === '' || h === '#' || h === PREFIJO) {
      return { tipo: 'vacia' };
    }
    if (h.indexOf(PREFIJO) !== 0) {
      return { tipo: 'ancla' };
    }
    // La consulta («?…») se separa del camino; se descartan las barras sobrantes.
    var resto = h.slice(PREFIJO.length);
    var iq = resto.indexOf('?');
    var textoConsulta = iq >= 0 ? resto.slice(iq + 1) : '';
    var path = (iq >= 0 ? resto.slice(0, iq) : resto).replace(/\/+/g, '/').replace(/^\/|\/$/g, '');
    if (!path) {
      return { tipo: 'vacia' };
    }
    var segmentos = path.split('/');
    for (var i = 0; i < RUTAS.length; i++) {
      var params = coincide(RUTAS[i], segmentos);
      if (params) {
        var consulta = parseaConsulta(textoConsulta);
        var mezcla = {};
        Object.keys(consulta).forEach(function (k) { mezcla[k] = consulta[k]; });
        Object.keys(params).forEach(function (k) { mezcla[k] = params[k]; });
        return {
          tipo: 'ruta', ruta: RUTAS[i], path: path, params: mezcla, consulta: consulta,
          clave: path + (textoConsulta ? '?' + textoConsulta : '')
        };
      }
    }
    return { tipo: 'desconocida', path: path };
  }

  /**
   * Construye el hash de una ruta con parámetros de consulta opcionales.
   * enlace('simulador', { donante: 'abc' }) → «#/simulador?donante=abc».
   */
  function enlace(path, consulta) {
    var base = PREFIJO + String(path || '').replace(/^#?\/?/, '');
    var pares = Object.keys(consulta || {}).filter(function (k) {
      return consulta[k] !== null && consulta[k] !== undefined && consulta[k] !== '';
    }).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(String(consulta[k]));
    });
    return pares.length ? base + '?' + pares.join('&') : base;
  }

  /* ---------- Renderizado ---------- */

  function contenedor() {
    return document.getElementById('contenido') || document.querySelector('main');
  }

  function primerH1(nodo) {
    return nodo.querySelector('h1');
  }

  function renderEnConstruccion(main, ruta) {
    var dom = RS.dom;
    dom.anade(main, [
      dom.el('h1', { texto: ruta.titulo }),
      dom.el('div', { class: 'aviso aviso--info' },
        dom.el('p', { texto: 'Sección en construcción.' }))
    ]);
  }

  function renderError(main, ruta, error) {
    var dom = RS.dom;
    dom.limpia(main);
    dom.anade(main, [
      dom.el('h1', { texto: ruta.titulo }),
      dom.el('div', { class: 'aviso aviso--error' },
        dom.el('p', { texto: 'No se ha podido mostrar esta sección. Vuelve a la portada o recarga la página.' }))
    ]);
    if (window.console && console.error) {
      console.error('Error al mostrar la vista «' + ruta.vista + '»:', error);
    }
    if (RS.ariaLive) {
      RS.ariaLive.alerta('No se ha podido mostrar la sección ' + ruta.titulo + '.');
    }
  }

  function render(destino) {
    var main = contenedor();
    if (!main) {
      return;
    }
    var ruta = destino.ruta;
    actual = { ruta: ruta, path: destino.path, params: destino.params, clave: destino.clave || destino.path };

    if (RS.accesibilidad && typeof RS.accesibilidad.detieneVoz === 'function') {
      RS.accesibilidad.detieneVoz();
    }

    RS.dom.limpia(main);
    var foco = null;
    var vista = RS.views && RS.views[ruta.vista];
    if (typeof vista === 'function') {
      try {
        foco = vista(main, destino.params);
      } catch (e) {
        foco = null;
        renderError(main, ruta, e);
      }
    } else {
      renderEnConstruccion(main, ruta);
    }

    // Un <h1> por vista: si la vista no lo crea, se añade con el título de la ruta.
    var h1 = primerH1(main);
    if (!h1) {
      h1 = RS.dom.el('h1', { texto: ruta.titulo });
      main.insertBefore(h1, main.firstChild);
    }
    h1.setAttribute('tabindex', '-1');

    document.title = ruta.titulo + ' – ' + NOMBRE_SITIO;
    if (RS.nav && typeof RS.nav.render === 'function') {
      RS.nav.render(destino.path);
    }

    // En la carga inicial el foco se deja al principio del documento para que el enlace
    // «Saltar al contenido» siga siendo el primer elemento enfocable (Req 15.3).
    if (!primeraVista) {
      var objetivo = (foco && foco.nodeType === 1 && main.contains(foco)) ? foco : h1;
      objetivo.focus();
      if (RS.ariaLive) {
        RS.ariaLive.info('Vista cargada: ' + ruta.titulo);
      }
    }
    primeraVista = false;
  }

  /* ---------- Navegación ---------- */

  function aInicio() {
    // replace: la ruta vacía o desconocida no queda en el historial. Se muestra la Portada
    // ya; el «hashchange» posterior no la reconstruye porque la ruta coincide.
    window.location.replace(PREFIJO + RUTA_INICIO);
    var destino = parsea(PREFIJO + RUTA_INICIO);
    if (!actual || actual.clave !== destino.clave) {
      render(destino);
    }
  }

  function alCambiarHash() {
    var destino = parsea(window.location.hash);
    if (destino.tipo === 'ancla') {
      // Anclas internas («#contenido»): la vista actual se conserva. Si aún no hay vista
      // (la página se abrió con un ancla), se muestra la Portada sin tocar el hash.
      if (!actual) {
        render(parsea(PREFIJO + RUTA_INICIO));
      }
      return;
    }
    if (destino.tipo !== 'ruta') {
      aInicio();
      return;
    }
    // Volver de un ancla a la misma ruta (y consulta) no debe reconstruir la vista.
    if (actual && actual.clave === destino.clave) {
      return;
    }
    render(destino);
  }

  /** Navega a una ruta («#/donantes», «/donantes» o «donantes»). */
  function navega(ruta) {
    var limpia = String(ruta || '').replace(/^#?\/?/, '');
    var hash = PREFIJO + (limpia || RUTA_INICIO);
    if (window.location.hash === hash) {
      refresca();
    } else {
      window.location.hash = hash;
    }
  }

  /** Vuelve a renderizar la vista actual (p. ej. tras guardar datos). */
  function refresca() {
    var destino = parsea(window.location.hash);
    if (destino.tipo === 'ruta') {
      render(destino);
    } else if (actual) {
      render({ ruta: actual.ruta, path: actual.path, params: actual.params, clave: actual.clave });
    } else {
      alCambiarHash();
    }
  }

  function init() {
    if (iniciado) {
      return;
    }
    iniciado = true;
    window.addEventListener('hashchange', alCambiarHash);
    alCambiarHash();
  }

  RS.router = {
    init: init,
    navega: navega,
    refresca: refresca,
    parsea: parsea,
    enlace: enlace,
    rutaActual: function () {
      return actual ? { vista: actual.ruta.vista, titulo: actual.ruta.titulo, path: actual.path, params: actual.params } : null;
    },
    RUTAS: RUTAS
  };
})(window.RS);
