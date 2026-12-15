/*
 * Vista «Portada» (#/inicio) — Req 20.1, 20.2, 20.3, 20.4.
 *
 *  - <h1> con la denominación de la Entidad (leída de la ficha, Req 1.8).
 *  - Misión guardada en la ficha de la Entidad (Req 1.10) y aviso de entidad ficticia.
 *  - Accesos rápidos como enlaces con texto visible a las tareas habituales.
 *  - Resumen del Ejercicio en curso: Donantes con Donaciones en el año, número de
 *    Donaciones e importe total recibido.
 *
 * La ruta vacía o desconocida ya la redirige a #/inicio el router (Req 20.1), y «Inicio» es
 * el primer elemento de la navegación principal en src/index.html (Req 20.5).
 *
 * Todo el texto se asigna con RS.dom (textContent): la misión y la denominación son datos
 * editables y nunca se interpretan como HTML (Req 18.5).
 *
 * API: RS.views.inicio(contenedor) y RS.views.inicio.resumenEjercicio(donaciones, anio)
 */
(function (RS) {
  'use strict';

  var AVISO_FICTICIA = 'Entidad ficticia creada para un prototipo de demostración';

  // Rutas exactas según RS.router.RUTAS.
  var ACCESOS = [
    {
      href: '#/donantes/nuevo',
      texto: 'Dar de alta un donante',
      descripcion: 'Registra una persona física o jurídica con sus datos fiscales.'
    },
    {
      href: '#/donaciones/nueva',
      texto: 'Registrar una donación',
      descripcion: 'Anota una donación en dinero vinculada a un donante.'
    },
    {
      href: '#/certificados',
      texto: 'Emitir un certificado',
      descripcion: 'Genera el certificado fiscal individual o anual (art. 24 de la Ley 49/2002).'
    },
    {
      href: '#/simulador',
      texto: 'Simular deducción IRPF',
      descripcion: 'Calcula la deducción estimada de un donante (art. 19 de la Ley 49/2002).'
    },
    {
      href: '#/modelo182',
      texto: 'Exportar Modelo 182',
      descripcion: 'Prepara la declaración informativa anual de donativos.'
    }
  ];

  /**
   * Resumen de un Ejercicio a partir de una lista de Donaciones (función pura).
   * @param {Array<{donanteId:string, fechaISO:string, centimos:number}>} lista
   * @param {number|string} anio
   * @returns {{ejercicio:number, donantes:number, donaciones:number, centimos:number}}
   */
  function resumenEjercicio(lista, anio) {
    var prefijo = String(anio);
    var donantes = {};
    var numero = 0;
    var total = 0;
    (lista || []).forEach(function (d) {
      if (d && typeof d.fechaISO === 'string' && d.fechaISO.slice(0, 4) === prefijo) {
        numero += 1;
        total += d.centimos;
        donantes[d.donanteId] = true;
      }
    });
    return {
      ejercicio: Number(prefijo),
      donantes: Object.keys(donantes).length,
      donaciones: numero,
      centimos: total
    };
  }

  function formatoNumero(n) {
    return new Intl.NumberFormat('es-ES').format(n);
  }

  function tarjetaAcceso(acceso) {
    var el = RS.dom.el;
    return el('li', { class: 'tarjeta tarjeta--enlace' }, [
      el('h3', { class: 'tarjeta__titulo' },
        el('a', { href: acceso.href, texto: acceso.texto })),
      el('p', { texto: acceso.descripcion })
    ]);
  }

  function tarjetaCifra(etiqueta, valor) {
    var el = RS.dom.el;
    return el('li', { class: 'tarjeta' }, [
      el('p', { class: 'tarjeta__etiqueta', texto: etiqueta }),
      el('p', { class: 'cifra', texto: valor })
    ]);
  }

  function vista(main) {
    var dom = RS.dom;
    var el = dom.el;
    var entidad = RS.store.entidad.get();
    var anio = new Date().getFullYear();
    var resumen = resumenEjercicio(RS.store.donaciones.lista({ ejercicio: anio }), anio);

    var idAccesos = dom.uid('inicio-accesos');
    var idResumen = dom.uid('inicio-resumen');

    var hijosResumen = [
      el('h2', { id: idResumen, texto: 'Resumen del ejercicio ' + anio }),
      el('ul', { class: 'rejilla rejilla--3 lista-limpia' }, [
        tarjetaCifra('Donantes con donaciones', formatoNumero(resumen.donantes)),
        tarjetaCifra('Donaciones registradas', formatoNumero(resumen.donaciones)),
        tarjetaCifra('Importe total recibido', RS.importe.formateaEuros(resumen.centimos))
      ])
    ];
    // Enlaces con aspecto de botón: área táctil mínima de 44 × 44 px (Req 17.5).
    if (resumen.donaciones === 0) {
      hijosResumen.push(el('p', { class: 'mensaje-vacio', texto: 'Todavía no hay donaciones registradas en ' + anio + '.' }));
    }
    hijosResumen.push(el('p', { class: 'acciones' }, [
      el('a', { class: 'boton boton--secundario', href: '#/donaciones', texto: 'Ver el histórico de donaciones' })
    ]));

    dom.anade(main, [
      el('div', { class: 'portada' }, [
        el('h1', { tabindex: '-1', texto: entidad.denominacion || 'Fundación Raíces Solidarias' }),
        entidad.mision ? el('p', { class: 'portada__mision', texto: entidad.mision }) : null,
        el('p', { class: 'aviso aviso--info' }, [
          el('span', { class: 'distintivo-demo', texto: 'Ficticia' }),
          ' ',
          AVISO_FICTICIA + '.'
        ])
      ]),
      el('section', { class: 'seccion', 'aria-labelledby': idAccesos }, [
        el('h2', { id: idAccesos, texto: 'Accesos rápidos' }),
        el('ul', { class: 'rejilla rejilla--auto lista-limpia' }, ACCESOS.map(tarjetaAcceso))
      ]),
      el('section', { class: 'seccion', 'aria-labelledby': idResumen }, hijosResumen)
    ]);
  }

  vista.resumenEjercicio = resumenEjercicio;
  vista.ACCESOS = ACCESOS;
  vista.AVISO_FICTICIA = AVISO_FICTICIA;

  RS.views.inicio = vista;
})(window.RS);
