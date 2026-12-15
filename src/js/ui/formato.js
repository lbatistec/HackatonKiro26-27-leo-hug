/*
 * Formateo para pantalla: tablas de datos que se transforman en tarjetas (Req 15.12, 17.4).
 *
 * Genera una tabla semántica (<caption>, <th scope="col">, <th scope="row">) y añade
 * a cada celda el atributo data-label con la etiqueta de su columna. En anchos < 768 px
 * la hoja de estilos convierte cada fila en una tarjeta y muestra la etiqueta con
 * ::before { content: attr(data-label) }.
 *
 * API:
 *   RS.formato.tablaOTarjetas({
 *     caption: 'Donantes registrados',      // obligatorio (título de la tabla)
 *     captionOculto: false,                 // true → caption solo para lectores de pantalla
 *     columnas: [{
 *       etiqueta: 'Nombre',                 // texto de la cabecera y del data-label
 *       clave: 'nombre',                    // propiedad de la fila a mostrar, o bien…
 *       valor: function (fila, indice) {},  // …función que devuelve texto, número, nodo o array
 *       cabeceraFila: false,                // true → celda <th scope="row">
 *       clase: 'tabla__celda--importe'      // clase opcional de la celda
 *     }],
 *     filas: [],
 *     clase: 'tabla--donantes',             // clase adicional opcional de la tabla
 *     id: 'tabla-donantes',                 // id opcional de la tabla
 *     vacio: 'No hay donantes…'             // opcional: si no hay filas, devuelve un párrafo con ese texto
 *   }) → HTMLElement
 */
(function (RS) {
  'use strict';

  function valorCelda(columna, fila, indice) {
    if (typeof columna.valor === 'function') {
      return columna.valor(fila, indice);
    }
    if (columna.clave && fila) {
      return fila[columna.clave];
    }
    return '';
  }

  function tablaOTarjetas(config) {
    var dom = RS.dom;
    var c = config || {};
    var columnas = c.columnas || [];
    var filas = c.filas || [];

    if (!c.caption) {
      throw new Error('RS.formato.tablaOTarjetas: falta el caption de la tabla');
    }
    if (filas.length === 0 && c.vacio) {
      return dom.el('p', { class: 'mensaje-vacio', texto: c.vacio });
    }

    var caption = dom.el('caption', { class: c.captionOculto ? 'tabla__caption visualmente-oculto' : 'tabla__caption' }, c.caption);

    var cabecera = dom.el('thead', null, dom.el('tr', null, columnas.map(function (col) {
      return dom.el('th', { scope: 'col', class: col.clase }, col.etiqueta);
    })));

    var cuerpo = dom.el('tbody', null, filas.map(function (fila, i) {
      return dom.el('tr', null, columnas.map(function (col) {
        var valor = valorCelda(col, fila, i);
        if (valor === null || valor === undefined) {
          valor = '';
        }
        var etiquetaCelda = col.cabeceraFila ? 'th' : 'td';
        return dom.el(etiquetaCelda, {
          scope: col.cabeceraFila ? 'row' : null,
          class: col.clase,
          'data-label': col.etiqueta
        }, valor);
      }));
    }));

    var tabla = dom.el('table', {
      class: ['tabla', 'tabla--tarjetas', c.clase],
      id: c.id
    }, [caption, cabecera, cuerpo]);

    return dom.el('div', { class: 'tabla-contenedor' }, tabla);
  }

  RS.formato = {
    tablaOTarjetas: tablaOTarjetas
  };
})(window.RS);
