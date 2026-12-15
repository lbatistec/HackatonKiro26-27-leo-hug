/*
 * Vista «Perfil del donante» (#/donantes/:id) — Req 3.9, 5.6, 12.6 (y 13.9 para anonimizados).
 *
 *  - Un único <h1> con el nombre y apellidos o la razón social.
 *  - Datos completos del Donante (es la ficha individual del Gestor: NIF y email sin
 *    enmascarar), tipo de persona, domicilio fiscal, fecha de alta y distintivo
 *    «Dato de demostración» si procede de los Datos sintéticos (Req 3.10).
 *  - Fecha y versión del Consentimiento registrado (Req 12.6), con RS.consentimiento.describe.
 *  - Acciones: editar, registrar donación, certificado anual y simulador IRPF (solo personas
 *    físicas). Los enlaces de preselección siguen la convención de RS.router.enlace:
 *      #/donaciones/nueva?donante=<id>, #/certificados?donante=<id>, #/simulador?donante=<id>
 *  - Histórico propio agrupado por Ejercicio (año descendente), con una tabla por año que se
 *    transforma en tarjetas en < 768 px y el total de cada año (Req 5.6).
 *  - Sección de derechos RGPD con un punto de enganche para la tarea 11.2 (ver más abajo).
 *
 * Donante anonimizado: se muestra como «Donante anonimizado n.º X», sin datos personales y
 * sin acciones de edición, donación, certificado ni simulador (Req 13.9). Se conservan las
 * fechas e importes del histórico para la contabilidad agregada.
 *
 * Punto de enganche RGPD (tarea 11.2):
 *   RS.views.donantePerfil.seccionRgpd = function (contenedor, donante) { … }
 *   - contenedor: <section> que ya contiene su <h2> «Derechos de protección de datos (RGPD)».
 *   - donante: copia del Donante mostrado (puede estar anonimizado).
 *   La implementación por defecto solo muestra un texto informativo, sin botones.
 *   js/views/rgpd.js se carga después de este fichero y puede sustituirla.
 *
 * Todo el texto se asigna con RS.dom (textContent), nunca con innerHTML (Req 18.5).
 *
 * API: RS.views.donantePerfil(contenedor, params)
 *      RS.views.donantePerfil.agrupaPorEjercicio(donaciones) -> [{ejercicio, donaciones, centimos}]
 *      RS.views.donantePerfil.nombreVisible(donante), fechaCorta(fechaISO), FORMAS_PAGO
 *      RS.views.donantePerfil.seccionRgpd (sustituible)
 */
(function (RS) {
  'use strict';

  var dom = RS.dom;
  var SIN_INDICAR = 'Sin indicar';

  var FORMAS_PAGO = {
    transferencia: 'Transferencia bancaria',
    tarjeta: 'Tarjeta',
    bizum: 'Bizum',
    domiciliacion: 'Domiciliación bancaria'
  };

  var TIPOS_PERSONA = { fisica: 'Persona física', juridica: 'Persona jurídica' };

  var TEXTOS = {
    noExiste: 'No existe el donante indicado. Puede que se haya eliminado.',
    anonimizado: 'Los datos identificativos de este donante se han anonimizado de forma irreversible. ' +
      'Se conservan las fechas e importes de sus donaciones para la contabilidad agregada, pero no se ' +
      'pueden emitir certificados ni incluirlo en el Modelo 182.',
    sinDonaciones: 'Este donante todavía no tiene donaciones registradas.',
    juridicaSimulador: 'El simulador IRPF solo se aplica a personas físicas. Las personas jurídicas ' +
      'deducen sus donativos en el Impuesto sobre Sociedades (art. 20 de la Ley 49/2002).',
    rgpd: 'Desde esta sección se atenderán las solicitudes de portabilidad (exportar los datos del ' +
      'donante en JSON y CSV) y de supresión o anonimización. Estas acciones estarán disponibles ' +
      'próximamente.',
    rgpdAnonimizado: 'Este donante ya está anonimizado: no quedan datos identificativos que exportar.'
  };

  /* ---------- Lógica pura ---------- */

  /** Nombre y apellidos (persona física) o razón social (persona jurídica). */
  function nombreVisible(d) {
    if (!d) {
      return '';
    }
    if (d.tipoPersona === 'juridica') {
      return String(d.razonSocial || '').trim();
    }
    return [d.nombre, d.apellido1, d.apellido2].filter(function (p) {
      return p && String(p).trim();
    }).join(' ');
  }

  /** «AAAA-MM-DD» → «dd/mm/aaaa». */
  function fechaCorta(fechaISO) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fechaISO || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  /**
   * Agrupa Donaciones por Ejercicio: años de más reciente a más antiguo, donaciones de cada
   * año por fecha descendente y total del año en céntimos.
   */
  function agrupaPorEjercicio(lista) {
    var grupos = {};
    (lista || []).forEach(function (d) {
      var anio = Number(String(d.fechaISO).slice(0, 4));
      if (!grupos[anio]) {
        grupos[anio] = { ejercicio: anio, donaciones: [], centimos: 0 };
      }
      grupos[anio].donaciones.push(d);
      grupos[anio].centimos += d.centimos;
    });
    return Object.keys(grupos).map(Number).sort(function (a, b) { return b - a; }).map(function (anio) {
      var g = grupos[anio];
      g.donaciones.sort(function (a, b) {
        if (a.fechaISO !== b.fechaISO) { return a.fechaISO < b.fechaISO ? 1 : -1; }
        return a.registro < b.registro ? 1 : (a.registro > b.registro ? -1 : 0);
      });
      return g;
    });
  }

  /* ---------- Piezas de interfaz ---------- */

  function filaDato(termino, valor) {
    var v = String(valor === null || valor === undefined ? '' : valor).trim();
    return [dom.el('dt', { texto: termino }), dom.el('dd', { texto: v || SIN_INDICAR })];
  }

  function seccion(titulo, hijos, clase) {
    var id = dom.uid('perfil-sec');
    return dom.el('section', { class: ['seccion', clase], 'aria-labelledby': id }, [
      dom.el('h2', { id: id, texto: titulo }),
      hijos
    ]);
  }

  function fechaAlta(iso) {
    var fh = RS.consentimiento.fechaHora(iso);
    return fh ? fh.slice(0, 10) : '';
  }

  function seccionDatos(d) {
    var filas = [filaDato('Tipo de persona', TIPOS_PERSONA[d.tipoPersona])];
    if (d.tipoPersona === 'juridica') {
      filas.push(filaDato('Razón social', d.razonSocial));
    } else {
      filas.push(filaDato('Nombre', d.nombre));
      filas.push(filaDato('Primer apellido', d.apellido1));
      filas.push(filaDato('Segundo apellido', d.apellido2));
    }
    filas.push(filaDato('NIF', d.nif));           // completo: ficha individual del Gestor
    filas.push(filaDato('Email', d.email));
    filas.push(filaDato('Fecha de alta', fechaAlta(d.fechaAlta)));
    return seccion('Datos del donante', dom.el('dl', { class: 'datos' }, filas));
  }

  function seccionDomicilio(d) {
    return seccion('Domicilio fiscal', dom.el('dl', { class: 'datos' }, [
      filaDato('Dirección', d.direccion),
      filaDato('Código postal', d.cp),
      filaDato('Localidad', d.localidad),
      filaDato('Provincia', d.provincia)
    ]));
  }

  function seccionConsentimiento(d) {
    return seccion('Consentimiento', [
      dom.el('p', { texto: RS.consentimiento.describe(d.consentimiento) })   // Req 12.6
    ]);
  }

  function enlaceBoton(href, texto, primario) {
    return dom.el('li', null, dom.el('a', {
      class: ['boton', primario ? 'boton--primario' : 'boton--secundario'],
      href: href,
      texto: texto
    }));
  }

  function seccionAcciones(d) {
    var id = d.id;
    var lista = [
      enlaceBoton('#/donantes/' + encodeURIComponent(id) + '/editar', 'Editar datos', true),
      enlaceBoton(RS.router.enlace('donaciones/nueva', { donante: id }), 'Registrar donación'),
      enlaceBoton(RS.router.enlace('certificados', { donante: id }), 'Certificado anual')
    ];
    if (d.tipoPersona === 'fisica') {
      lista.push(enlaceBoton(RS.router.enlace('simulador', { donante: id }), 'Simular deducción IRPF'));
    }
    lista.push(enlaceBoton('#/donantes', 'Volver al listado de donantes'));
    return seccion('Acciones', [
      dom.el('ul', { class: 'acciones lista-limpia' }, lista),
      d.tipoPersona === 'juridica' ? dom.el('p', { class: 'aviso aviso--info', texto: TEXTOS.juridicaSimulador }) : null
    ]);
  }

  function enlaceCertificado(donacion) {
    return dom.el('a', { href: '#/certificados/' + encodeURIComponent(donacion.id) }, [
      'Ver certificado',
      dom.el('span', { class: 'visualmente-oculto', texto: ' de la donación ' + donacion.registro })
    ]);
  }

  function tablaEjercicio(grupo, anonimizado) {
    var columnas = [
      { etiqueta: 'N.º de registro', clave: 'registro', cabeceraFila: true },
      { etiqueta: 'Fecha', valor: function (f) { return fechaCorta(f.fechaISO); } },
      { etiqueta: 'Importe', clase: 'importe', valor: function (f) { return RS.importe.formateaEuros(f.centimos); } },
      { etiqueta: 'Forma de pago', valor: function (f) { return FORMAS_PAGO[f.formaPago] || f.formaPago; } },
      { etiqueta: 'Recurrente', valor: function (f) { return f.recurrente ? 'Sí' : 'No'; } }
    ];
    if (!anonimizado) {
      columnas.push({ etiqueta: 'Certificado', clase: 'tabla__celda-acciones', valor: enlaceCertificado });
    }
    return RS.formato.tablaOTarjetas({
      caption: 'Donaciones del ejercicio ' + grupo.ejercicio,
      captionOculto: true,
      columnas: columnas,
      filas: grupo.donaciones,
      clase: 'tabla--perfil'
    });
  }

  function seccionHistorico(d, donaciones) {
    var grupos = agrupaPorEjercicio(donaciones);
    if (!grupos.length) {
      return seccion('Histórico de donaciones', dom.el('p', { class: 'mensaje-vacio', texto: TEXTOS.sinDonaciones }));
    }
    var total = grupos.reduce(function (s, g) { return s + g.centimos; }, 0);
    var n = donaciones.length;
    var hijos = [
      dom.el('p', { class: 'perfil__resumen', texto: n + (n === 1 ? ' donación' : ' donaciones') +
        ' · Importe total: ' + RS.importe.formateaEuros(total) })
    ];
    grupos.forEach(function (g) {
      var idAnio = dom.uid('perfil-ejercicio');
      hijos.push(dom.el('section', { class: 'perfil__ejercicio', 'aria-labelledby': idAnio, data: { ejercicio: g.ejercicio } }, [
        dom.el('h3', { id: idAnio, texto: 'Ejercicio ' + g.ejercicio }),
        tablaEjercicio(g, d.anonimizado),
        dom.el('p', { class: 'desglose__total perfil__total' },
          'Total del ejercicio ' + g.ejercicio + ': ' + RS.importe.formateaEuros(g.centimos))
      ]));
    });
    return seccion('Histórico de donaciones', hijos);
  }

  /** Implementación por defecto del punto de enganche RGPD: solo texto, sin botones. */
  function seccionRgpdPorDefecto(contenedor, donante) {
    dom.anade(contenedor, dom.el('p', { texto: donante.anonimizado ? TEXTOS.rgpdAnonimizado : TEXTOS.rgpd }));
  }

  function seccionRgpd(d) {
    var sec = seccion('Derechos de protección de datos (RGPD)', null, 'perfil__rgpd');
    var gancho = typeof perfil.seccionRgpd === 'function' ? perfil.seccionRgpd : seccionRgpdPorDefecto;
    gancho(sec, RS.store.donantes.porId(d.id) || d);
    return sec;
  }

  function avisoNoExiste(main) {
    dom.anade(main, [
      dom.el('h1', { texto: 'Perfil del donante' }),
      dom.el('div', { class: 'aviso aviso--advertencia' }, [
        dom.el('p', { texto: TEXTOS.noExiste }),
        dom.el('p', null, dom.el('a', { href: '#/donantes', texto: 'Volver al listado de donantes' }))
      ])
    ]);
  }

  /* ---------- Vista ---------- */

  function perfil(main, params) {
    var id = params && params.id;
    var d = id ? RS.store.donantes.porId(id) : null;
    if (!d) {
      avisoNoExiste(main);
      return null;
    }
    var donaciones = RS.store.donaciones.lista({ donanteId: d.id });
    var nombre = nombreVisible(d) || 'Donante sin nombre';

    var cabecera = dom.el('p', { class: 'perfil__tipo' }, [
      TIPOS_PERSONA[d.tipoPersona] || '',
      d.esDemo ? ' ' : null,
      d.esDemo ? dom.el('span', { class: 'distintivo-demo', texto: 'Dato de demostración' }) : null
    ]);

    if (d.anonimizado) {
      dom.anade(main, [
        dom.el('h1', { texto: nombre }),
        cabecera,
        dom.el('div', { class: 'aviso aviso--info' }, dom.el('p', { texto: TEXTOS.anonimizado })),
        seccionHistorico(d, donaciones),
        seccionRgpd(d),
        dom.el('p', { class: 'acciones' },
          dom.el('a', { class: 'boton boton--secundario', href: '#/donantes', texto: 'Volver al listado de donantes' }))
      ]);
      return null;
    }

    dom.anade(main, [
      dom.el('h1', { texto: nombre }),
      cabecera,
      seccionAcciones(d),
      seccionDatos(d),
      seccionDomicilio(d),
      seccionConsentimiento(d),
      seccionHistorico(d, donaciones),
      seccionRgpd(d)
    ]);
    return null;   // el router enfoca el <h1>
  }

  perfil.agrupaPorEjercicio = agrupaPorEjercicio;
  perfil.nombreVisible = nombreVisible;
  perfil.fechaCorta = fechaCorta;
  perfil.FORMAS_PAGO = FORMAS_PAGO;
  perfil.TEXTOS = TEXTOS;
  perfil.seccionRgpd = seccionRgpdPorDefecto;

  RS.views.donantePerfil = perfil;
})(window.RS);
