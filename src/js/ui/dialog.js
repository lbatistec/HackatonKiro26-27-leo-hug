/*
 * Diálogo modal accesible (Req 15.8, 13.7, 11.x).
 *
 * Usa el elemento <dialog> con showModal(): el resto de la página queda inerte.
 * Además:
 *  - título asociado con aria-labelledby (y descripción con aria-describedby si es texto);
 *  - el foco va al primer control del diálogo y se mantiene dentro con Tab / Mayús+Tab;
 *  - Escape cierra el diálogo (equivale a «Cancelar»);
 *  - al cerrar, el foco vuelve al elemento que lo abrió.
 * Si el navegador no admite <dialog>, se usa un <div role="dialog" aria-modal="true">.
 *
 * API:
 *   RS.dialog.abre({
 *     titulo: string,                       // obligatorio
 *     contenido: string | Node | Array,     // texto (párrafos separados por línea en blanco) o nodos
 *     textoConfirmar: 'Aceptar',
 *     textoCancelar: 'Cancelar',            // null → diálogo informativo con un solo botón
 *     peligro: false,                       // estilo de acción destructiva en el botón de confirmar
 *     confirmarEscribiendo: 'CONFIRMAR',    // opcional: exige escribir esa palabra (Req 13.7)
 *     onConfirmar: function () {}           // opcional; si devuelve false, el diálogo no se cierra
 *   }) → Promise<boolean>  (true si se confirma, false si se cancela o se pulsa Escape)
 */
(function (RS) {
  'use strict';

  var SELECTOR_ENFOCABLE = [
    'a[href]', 'area[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])', 'textarea:not([disabled])', 'summary',
    '[tabindex]:not([tabindex="-1"])', '[contenteditable="true"]'
  ].join(',');

  function enfocables(contenedor) {
    return Array.prototype.filter.call(contenedor.querySelectorAll(SELECTOR_ENFOCABLE), function (n) {
      return !n.hidden && n.getClientRects().length > 0;
    });
  }

  function soportaDialog() {
    return typeof window.HTMLDialogElement === 'function' &&
      typeof document.createElement('dialog').showModal === 'function';
  }

  function construyeContenido(dom, contenido) {
    var cont = dom.el('div', { class: 'dialogo__contenido', id: dom.uid('dialogo-contenido') });
    var soloTexto = true;
    var partes = Array.isArray(contenido) ? contenido : [contenido];
    partes.forEach(function (parte) {
      if (parte === null || parte === undefined || parte === false) {
        return;
      }
      if (typeof parte === 'string') {
        parte.split(/\n\s*\n/).forEach(function (parrafo) {
          if (parrafo.trim()) {
            cont.appendChild(dom.el('p', { texto: parrafo.trim() }));
          }
        });
      } else {
        soloTexto = false;
        dom.anade(cont, parte);
      }
    });
    return { nodo: cont, soloTexto: soloTexto };
  }

  function abre(opciones) {
    var dom = RS.dom;
    var o = opciones || {};
    if (!o.titulo) {
      return Promise.reject(new Error('RS.dialog.abre: falta el título'));
    }
    var textoConfirmar = o.textoConfirmar || 'Aceptar';
    var textoCancelar = o.textoCancelar === undefined ? 'Cancelar' : o.textoCancelar;
    var disparador = o.disparador || document.activeElement;
    var nativo = soportaDialog();

    var idTitulo = dom.uid('dialogo-titulo');
    var titulo = dom.el('h2', { class: 'dialogo__titulo', id: idTitulo, texto: o.titulo });
    var contenido = construyeContenido(dom, o.contenido);

    // Campo para confirmar escribiendo una palabra (p. ej. «CONFIRMAR»).
    var campoPalabra = null;
    var errorPalabra = null;
    var bloquePalabra = null;
    if (o.confirmarEscribiendo) {
      var idCampo = dom.uid('dialogo-confirmacion');
      var idError = idCampo + '-error';
      campoPalabra = dom.el('input', {
        id: idCampo, type: 'text', class: 'campo__control', autocomplete: 'off',
        spellcheck: 'false', 'aria-required': 'true'
      });
      errorPalabra = dom.el('p', { id: idError, class: 'campo__error', hidden: true });
      bloquePalabra = dom.el('div', { class: 'campo' }, [
        dom.el('label', { for: idCampo, class: 'campo__etiqueta' },
          'Escribe ' + o.confirmarEscribiendo + ' para continuar'),
        campoPalabra,
        errorPalabra
      ]);
    }

    var botonCancelar = textoCancelar === null ? null :
      dom.el('button', { type: 'button', class: 'boton boton--secundario', texto: textoCancelar });
    var botonConfirmar = dom.el('button', {
      type: 'button',
      class: o.peligro ? 'boton boton--peligro' : 'boton boton--primario',
      texto: textoConfirmar
    });
    var acciones = dom.el('div', { class: 'dialogo__acciones' }, [botonCancelar, botonConfirmar]);

    var dialogo = nativo
      ? dom.el('dialog', { class: 'dialogo', 'aria-labelledby': idTitulo })
      : dom.el('div', {
        class: 'dialogo dialogo--sin-soporte', role: 'dialog', 'aria-modal': 'true',
        'aria-labelledby': idTitulo, tabindex: '-1'
      });
    if (contenido.soloTexto && contenido.nodo.firstChild) {
      dialogo.setAttribute('aria-describedby', contenido.nodo.id);
    }
    dom.anade(dialogo, [titulo, contenido.nodo, bloquePalabra, acciones]);

    return new Promise(function (resolver, rechazar) {
      var cerrado = false;
      var ocupado = false;

      function cierra(resultado, error) {
        if (cerrado) {
          return;
        }
        cerrado = true;
        document.removeEventListener('keydown', alPulsarTecla, true);
        if (nativo && dialogo.open) {
          dialogo.close();
        }
        if (dialogo.parentNode) {
          dialogo.parentNode.removeChild(dialogo);
        }
        // Devolución del foco al elemento que abrió el diálogo (Req 15.8).
        if (disparador && typeof disparador.focus === 'function' && document.contains(disparador)) {
          disparador.focus();
        }
        if (error) {
          rechazar(error);
        } else {
          resolver(resultado);
        }
      }

      function muestraErrorPalabra(mensaje) {
        dom.setText(errorPalabra, mensaje);
        errorPalabra.hidden = false;
        campoPalabra.setAttribute('aria-invalid', 'true');
        campoPalabra.setAttribute('aria-describedby', errorPalabra.id);
        campoPalabra.focus();
        if (RS.ariaLive) {
          RS.ariaLive.alerta(mensaje);
        }
      }

      function confirma() {
        if (ocupado) {
          return;
        }
        if (campoPalabra && campoPalabra.value.trim() !== o.confirmarEscribiendo) {
          muestraErrorPalabra('Para continuar escribe exactamente ' + o.confirmarEscribiendo + '.');
          return;
        }
        if (typeof o.onConfirmar !== 'function') {
          cierra(true);
          return;
        }
        ocupado = true;
        var resultado;
        try {
          resultado = o.onConfirmar();
        } catch (e) {
          cierra(false, e);
          return;
        }
        Promise.resolve(resultado).then(function (r) {
          ocupado = false;
          if (r !== false) {
            cierra(true);
          }
        }, function (e) {
          cierra(false, e);
        });
      }

      // Escape cierra; Tab y Mayús+Tab no salen del diálogo.
      function alPulsarTecla(evento) {
        if (cerrado) {
          return;
        }
        if (evento.key === 'Escape' || evento.key === 'Esc') {
          evento.preventDefault();
          evento.stopPropagation();
          cierra(false);
          return;
        }
        if (evento.key === 'Tab') {
          var lista = enfocables(dialogo);
          if (lista.length === 0) {
            evento.preventDefault();
            return;
          }
          var primero = lista[0];
          var ultimo = lista[lista.length - 1];
          var activo = document.activeElement;
          if (evento.shiftKey && (activo === primero || !dialogo.contains(activo))) {
            evento.preventDefault();
            ultimo.focus();
          } else if (!evento.shiftKey && (activo === ultimo || !dialogo.contains(activo))) {
            evento.preventDefault();
            primero.focus();
          }
        }
      }

      botonConfirmar.addEventListener('click', confirma);
      if (botonCancelar) {
        botonCancelar.addEventListener('click', function () { cierra(false); });
      }
      if (campoPalabra) {
        campoPalabra.addEventListener('keydown', function (evento) {
          if (evento.key === 'Enter') {
            evento.preventDefault();
            confirma();
          }
        });
      }
      if (nativo) {
        // El evento «cancel» del <dialog> (Escape) se gestiona como «Cancelar».
        dialogo.addEventListener('cancel', function (evento) {
          evento.preventDefault();
          cierra(false);
        });
      }
      document.addEventListener('keydown', alPulsarTecla, true);

      document.body.appendChild(dialogo);
      if (nativo) {
        dialogo.showModal();
      }
      // Foco al primer control (Cancelar va antes que Confirmar: opción segura por defecto).
      var lista = enfocables(dialogo);
      (lista[0] || dialogo).focus();
    });
  }

  RS.dialog = { abre: abre };
})(window.RS);
