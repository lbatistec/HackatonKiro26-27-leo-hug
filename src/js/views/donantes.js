/*
 * Vista «Donantes» (#/donantes): listado y búsqueda con enmascaramiento
 * — Req 3.1 a 3.8, 3.10, 17.4.
 *
 *  - Tabla semántica (RS.formato.tablaOTarjetas) con nombre o razón social (enlace al
 *    perfil), tipo de persona, NIF y email enmascarados, localidad, número de Donaciones
 *    e importe total. Por debajo de 768 px la hoja de estilos la convierte en tarjetas.
 *  - Botón «Mostrar datos» / «Ocultar datos» por fila, con aria-pressed y nombre accesible
 *    «Mostrar datos de <nombre>». El estado es solo de la vista: no se guarda.
 *  - Búsqueda por nombre, razón social, NIF completo o localidad sin distinguir mayúsculas
 *    ni tildes (RS.store.donantes.busca). Al escribir solo se vuelve a pintar el bloque de
 *    resultados: el campo de búsqueda conserva el foco y la posición del cursor.
 *  - Recuento visible y anunciado por la región aria-live «polite» cuando cambia el resultado.
 *  - Distintivo «Dato de demostración» en los Donantes de los Datos sintéticos.
 *  - Los Donantes anonimizados se muestran como tales y sin botón para mostrar datos.
 *
 * Todo el texto se asigna con RS.dom (textContent): ningún dato se interpreta como HTML.
 *
 * API: RS.views.donantes(contenedor, params) → devuelve el <h1>.
 *      Auxiliares expuestos para las pruebas: nombreDe(d), textoRecuento(n), totales(lista),
 *      MENSAJES.
 */
(function (RS) {
  'use strict';

  var MENSAJES = {
    sinResultados: 'No hay donantes que coincidan con la búsqueda',
    sinDonantes: 'Todavía no hay donantes registrados.',
    demo: 'Dato de demostración',
    anonimizado: 'Anonimizado',
    datosAnonimizados: 'Datos anonimizados',
    mostrar: 'Mostrar datos',
    ocultar: 'Ocultar datos',
    avisoMascara: 'El NIF y el email se muestran enmascarados. Usa «Mostrar datos» solo cuando lo necesites.'
  };

  var TIPOS = { fisica: 'Persona física', juridica: 'Persona jurídica' };

  /** Nombre visible del Donante: nombre y apellidos o razón social. */
  function nombreDe(d) {
    if (!d) {
      return '';
    }
    if (d.tipoPersona === 'juridica') {
      return String(d.razonSocial || '').trim();
    }
    return [d.nombre, d.apellido1, d.apellido2].filter(Boolean).join(' ').trim();
  }

  /** «1 donante encontrado» / «N donantes encontrados». */
  function textoRecuento(n) {
    return n === 1 ? '1 donante encontrado' : new Intl.NumberFormat('es-ES').format(n) + ' donantes encontrados';
  }

  /**
   * Número de Donaciones e importe total por Donante (función pura).
   * @param {Array<{donanteId:string, centimos:number}>} lista
   * @returns {Object<string, {numero:number, centimos:number}>}
   */
  function totales(lista) {
    var porDonante = {};
    (lista || []).forEach(function (x) {
      if (!x) { return; }
      var t = porDonante[x.donanteId] || (porDonante[x.donanteId] = { numero: 0, centimos: 0 });
      t.numero += 1;
      t.centimos += x.centimos;
    });
    return porDonante;
  }

  function hrefPerfil(d) {
    return '#/donantes/' + encodeURIComponent(d.id);
  }

  /**
   * Prepara los nodos de una fila. Los nodos del NIF, del email y del botón se crean
   * aquí para poder alternar su contenido sin volver a pintar la tabla.
   */
  function preparaFila(d, sumas, visibles) {
    var el = RS.dom.el;
    var nombre = nombreDe(d);
    var t = sumas[d.id] || { numero: 0, centimos: 0 };
    var fila = { donante: d, nombre: nombre, totales: t };

    fila.celdaNombre = [
      el('a', { href: hrefPerfil(d), class: 'donantes__perfil', texto: nombre || 'Donante sin nombre' }),
      d.esDemo ? [' ', el('span', { class: 'distintivo-demo', texto: MENSAJES.demo })] : null,
      d.anonimizado ? [' ', el('span', { class: 'distintivo', texto: MENSAJES.anonimizado })] : null
    ];

    if (d.anonimizado) {
      fila.nif = el('span', { class: 'donantes__anonimo', texto: MENSAJES.anonimizado });
      fila.email = el('span', { class: 'donantes__anonimo', texto: MENSAJES.anonimizado });
      fila.acciones = el('span', { class: 'donantes__anonimo', texto: MENSAJES.datosAnonimizados });
      return fila;
    }

    fila.nif = el('span', { class: 'donantes__nif' });
    fila.email = el('span', { class: 'donantes__email' });
    var textoBoton = el('span');
    fila.boton = el('button', {
      type: 'button',
      class: 'boton boton--secundario donantes__mostrar',
      'aria-pressed': 'false',
      on: {
        click: function () {
          visibles[d.id] = !visibles[d.id];
          aplicaVisibilidad(fila, textoBoton, visibles[d.id]);
        }
      }
    }, [textoBoton, el('span', { class: 'visualmente-oculto', texto: ' de ' + nombre })]);
    fila.acciones = fila.boton;
    aplicaVisibilidad(fila, textoBoton, !!visibles[d.id]);
    return fila;
  }

  /** Muestra los datos completos o enmascarados de una fila y actualiza el botón (Req 3.4). */
  function aplicaVisibilidad(fila, textoBoton, visible) {
    var d = fila.donante;
    var dom = RS.dom;
    dom.setText(fila.nif, visible ? (d.nif || '') : RS.mascara.nif(d.nif || ''));
    dom.setText(fila.email, visible ? (d.email || '') : RS.mascara.email(d.email || ''));
    dom.setText(textoBoton, visible ? MENSAJES.ocultar : MENSAJES.mostrar);
    fila.boton.setAttribute('aria-pressed', visible ? 'true' : 'false');
  }

  function tabla(filas) {
    return RS.formato.tablaOTarjetas({
      caption: 'Donantes registrados',
      captionOculto: true,
      id: 'tabla-donantes',
      clase: 'tabla--donantes',
      filas: filas,
      columnas: [
        { etiqueta: 'Nombre o razón social', cabeceraFila: true, valor: function (f) { return f.celdaNombre; } },
        { etiqueta: 'Tipo', valor: function (f) { return TIPOS[f.donante.tipoPersona] || ''; } },
        { etiqueta: 'NIF', valor: function (f) { return f.nif; } },
        { etiqueta: 'Email', valor: function (f) { return f.email; } },
        { etiqueta: 'Localidad', valor: function (f) { return f.donante.localidad || ''; } },
        { etiqueta: 'Donaciones', clase: 'numero', valor: function (f) { return new Intl.NumberFormat('es-ES').format(f.totales.numero); } },
        { etiqueta: 'Importe total', clase: 'importe', valor: function (f) { return RS.importe.formateaEuros(f.totales.centimos); } },
        { etiqueta: 'Acciones', clase: 'tabla__celda-acciones', valor: function (f) { return f.acciones; } }
      ]
    });
  }

  function vista(main) {
    var dom = RS.dom;
    var el = dom.el;
    var visibles = {};      // id → true si se muestran sus datos completos (no persiste)
    var ultimaFirma = null; // ids del último resultado, para anunciar solo los cambios

    var idBuscar = 'donantes-buscar';
    var idAyuda = 'donantes-buscar-ayuda';
    var idResultados = 'donantes-resultados';

    var h1 = el('h1', { tabindex: '-1', texto: 'Donantes' });
    var recuento = el('p', { id: 'donantes-recuento', class: 'donantes__recuento' });
    var resultados = el('div', { id: idResultados });
    var campo = el('input', {
      id: idBuscar,
      type: 'search',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-describedby': idAyuda,
      'aria-controls': idResultados
    });

    function pinta(anunciar) {
      var lista = RS.store.donantes.busca(campo.value);
      var firma = lista.map(function (d) { return d.id; }).join('|');
      var sumas = totales(RS.store.donaciones.lista());
      var hayConsulta = campo.value.trim() !== '';
      var mensaje;

      dom.limpia(resultados);
      if (lista.length === 0 && !hayConsulta) {
        mensaje = MENSAJES.sinDonantes;
        dom.anade(resultados, el('p', { class: 'mensaje-vacio' }, [
          MENSAJES.sinDonantes + ' ',
          el('a', { href: '#/donantes/nuevo', texto: 'Dar de alta un donante' })
        ]));
      } else if (lista.length === 0) {
        mensaje = MENSAJES.sinResultados;
        dom.anade(resultados, el('p', { class: 'mensaje-vacio', texto: MENSAJES.sinResultados }));
      } else {
        mensaje = textoRecuento(lista.length);
        dom.anade(resultados, tabla(lista.map(function (d) { return preparaFila(d, sumas, visibles); })));
      }
      dom.setText(recuento, lista.length === 0 ? '' : textoRecuento(lista.length));
      recuento.hidden = lista.length === 0;

      if (anunciar && firma !== ultimaFirma && RS.ariaLive) {
        RS.ariaLive.info(mensaje);
      }
      ultimaFirma = firma;
    }

    campo.addEventListener('input', function () { pinta(true); });

    dom.anade(main, [
      h1,
      el('p', { class: 'acciones' }, [
        el('a', { class: 'boton boton--primario', href: '#/donantes/nuevo', texto: 'Nuevo donante' })
      ]),
      el('div', { class: 'buscador', role: 'search' }, [
        el('label', { for: idBuscar, class: 'campo__etiqueta', texto: 'Buscar donantes' }),
        campo,
        el('p', { id: idAyuda, class: 'campo__ayuda', texto: 'Por nombre, razón social, NIF completo o localidad. No distingue mayúsculas ni tildes.' })
      ]),
      el('p', { class: 'campo__ayuda', texto: MENSAJES.avisoMascara }),
      recuento,
      resultados
    ]);

    pinta(false);
    return h1;
  }

  vista.MENSAJES = MENSAJES;
  vista.nombreDe = nombreDe;
  vista.textoRecuento = textoRecuento;
  vista.totales = totales;

  RS.views = RS.views || {};
  RS.views.donantes = vista;
})(window.RS);
