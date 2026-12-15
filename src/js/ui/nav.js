/*
 * Navegación principal (Req 15.15, 17.3).
 *
 * - Menú hamburguesa para anchos < 768 px: el botón .nav-principal__conmutador
 *   controla #menu-principal mediante aria-expanded / aria-controls.
 *   Se cierra con Escape (devolviendo el foco al botón), al elegir un enlace
 *   y al pasar a anchos ≥ 768 px.
 * - Indica la vista activa con aria-current="page" (también en los enlaces legales del pie).
 *
 * Estado visual: el único estado es aria-expanded del botón. layout.css oculta la lista
 * en móvil con «.nav-principal__conmutador[aria-expanded="false"] + .nav-principal__lista»
 * (el botón debe ir inmediatamente antes de la lista en el HTML).
 *
 * API: RS.nav.init(), RS.nav.render(rutaActiva), RS.nav.abre(), RS.nav.cierra(devolverFoco?)
 */
(function (RS) {
  'use strict';

  var CONSULTA_ESCRITORIO = '(min-width: 768px)';
  var nav = null;
  var boton = null;
  var lista = null;
  var iniciado = false;

  function estaAbierto() {
    return Boolean(boton) && boton.getAttribute('aria-expanded') === 'true';
  }

  function abre() {
    if (!boton) {
      return;
    }
    boton.setAttribute('aria-expanded', 'true');
  }

  function cierra(devolverFoco) {
    if (!boton) {
      return;
    }
    var estabaAbierto = estaAbierto();
    boton.setAttribute('aria-expanded', 'false');
    if (devolverFoco && estabaAbierto) {
      boton.focus();
    }
  }

  function init() {
    if (iniciado) {
      return;
    }
    nav = document.querySelector('.nav-principal');
    boton = nav && nav.querySelector('.nav-principal__conmutador');
    lista = boton && document.getElementById(boton.getAttribute('aria-controls'));
    if (!nav || !boton || !lista) {
      return;
    }
    iniciado = true;

    boton.setAttribute('aria-expanded', 'false');
    boton.addEventListener('click', function () {
      if (estaAbierto()) {
        cierra(false);
      } else {
        abre();
      }
    });

    // Escape cierra el menú y devuelve el foco al botón.
    nav.addEventListener('keydown', function (evento) {
      if ((evento.key === 'Escape' || evento.key === 'Esc') && estaAbierto()) {
        evento.preventDefault();
        cierra(true);
      }
    });

    // Al elegir un destino, el menú se pliega (el router moverá el foco al <h1>).
    lista.addEventListener('click', function (evento) {
      if (evento.target.closest && evento.target.closest('a')) {
        cierra(false);
      }
    });

    // Al pasar a tableta/escritorio, el menú deja de ser desplegable.
    if (window.matchMedia) {
      var mq = window.matchMedia(CONSULTA_ESCRITORIO);
      var alCambiar = function (e) {
        if (e.matches) {
          cierra(false);
        }
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', alCambiar);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(alCambiar);
      }
    }
  }

  /** Convierte «#/donantes/abc», «/donantes/abc» o «donantes/abc» en «donantes/abc». */
  function normalizaRuta(ruta) {
    return String(ruta || '').replace(/^#?\/?/, '').replace(/\/+$/, '');
  }

  /**
   * Marca con aria-current="page" el enlace correspondiente a la ruta activa.
   * Un enlace «#/donantes» se marca para «donantes», «donantes/nuevo» y «donantes/:id».
   */
  function render(rutaActiva) {
    var ruta = normalizaRuta(rutaActiva) || 'inicio';
    var enlaces = document.querySelectorAll('.nav-principal a[href^="#/"], .pie__legal a[href^="#/"]');
    Array.prototype.forEach.call(enlaces, function (enlace) {
      var destino = normalizaRuta(enlace.getAttribute('href'));
      var activo = ruta === destino || ruta.indexOf(destino + '/') === 0;
      if (activo) {
        enlace.setAttribute('aria-current', 'page');
      } else {
        enlace.removeAttribute('aria-current');
      }
    });
    cierra(false);
  }

  RS.nav = {
    init: init,
    render: render,
    abre: abre,
    cierra: cierra
  };
})(window.RS);
