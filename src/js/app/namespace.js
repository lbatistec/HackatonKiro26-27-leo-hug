/*
 * Espacio de nombres global de la aplicación (Req 18.9).
 * Es el primer script que se carga: el resto de módulos registran su API en window.RS.
 * RS.views reúne las vistas que invoca el router (RS.views.<nombre>(contenedor, params)).
 */
(function (global) {
  'use strict';
  global.RS = global.RS || {};
  global.RS.views = global.RS.views || {};
})(window);
