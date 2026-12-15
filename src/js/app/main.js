/*
 * Arranque de la aplicación (Req 14.12, 15.7, 20.1).
 *
 * Orden: Store (datos y preferencias) → Barra de accesibilidad → navegación → router.
 * Cada paso tolera que su módulo aún no exista o falle, para que el cascarón de la
 * aplicación siga siendo usable (p. ej. mientras el Store es un fichero provisional).
 */
(function (RS) {
  'use strict';

  function avisaError(mensaje, error) {
    if (window.console && console.error) {
      console.error(mensaje, error);
    }
    if (RS.ariaLive) {
      RS.ariaLive.alerta(mensaje);
    }
  }

  function iniciaStore() {
    if (!RS.store || typeof RS.store.init !== 'function') {
      return;
    }
    try {
      RS.store.init();
      if (RS.store.modoMemoria && RS.ariaLive) {
        RS.ariaLive.alerta('El almacenamiento local no está disponible: los cambios no se conservarán al cerrar la página.');
      }
    } catch (e) {
      avisaError('No se han podido cargar los datos guardados.', e);
    }
  }

  function inicia(nombre, modulo) {
    if (!modulo || typeof modulo.init !== 'function') {
      return;
    }
    try {
      modulo.init();
    } catch (e) {
      avisaError('No se ha podido iniciar ' + nombre + '.', e);
    }
  }

  function arranca() {
    iniciaStore();
    inicia('la barra de accesibilidad', RS.accesibilidad);
    inicia('la navegación', RS.nav);
    inicia('el enrutado de la aplicación', RS.router);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', arranca);
  } else {
    arranca();
  }
})(window.RS);
