/*
 * Anuncios para lectores de pantalla mediante regiones aria-live
 * (Req 3.7, 4.10, 7.7, 9.6, 15.7, 16.3).
 *
 * Usa las regiones declaradas en src/index.html:
 *  - #aviso-polite    (role="status", aria-live="polite")   → RS.ariaLive.info(msg)
 *  - #aviso-assertive (role="alert",  aria-live="assertive") → RS.ariaLive.alerta(msg)
 * Si la página no las tiene (por ejemplo, el Runner de pruebas), las crea.
 */
(function (RS) {
  'use strict';

  var IDS = { polite: 'aviso-polite', assertive: 'aviso-assertive' };
  var temporizadores = {};

  function region(tipo) {
    var nodo = document.getElementById(IDS[tipo]);
    if (!nodo) {
      nodo = document.createElement('div');
      nodo.id = IDS[tipo];
      nodo.className = tipo === 'assertive' ? 'region-aviso region-aviso--alerta' : 'region-aviso';
      nodo.setAttribute('role', tipo === 'assertive' ? 'alert' : 'status');
      nodo.setAttribute('aria-live', tipo);
      nodo.setAttribute('aria-atomic', 'true');
      document.body.appendChild(nodo);
    }
    return nodo;
  }

  /*
   * Se vacía la región y se escribe el mensaje un instante después: así los
   * lectores de pantalla anuncian también un mensaje idéntico al anterior.
   * El texto se asigna con textContent (Req 18.5).
   */
  function anuncia(tipo, mensaje) {
    var nodo = region(tipo);
    var texto = (mensaje === null || mensaje === undefined) ? '' : String(mensaje);
    clearTimeout(temporizadores[tipo]);
    nodo.textContent = '';
    temporizadores[tipo] = setTimeout(function () {
      nodo.textContent = texto;
    }, 60);
  }

  RS.ariaLive = {
    /** Anuncio no urgente: recuentos, confirmaciones, cambios de vista. */
    info: function (mensaje) { anuncia('polite', mensaje); },
    /** Anuncio urgente: errores graves que la persona usuaria debe conocer ya. */
    alerta: function (mensaje) { anuncia('assertive', mensaje); }
  };
})(window.RS);
