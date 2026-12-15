/*
 * Interfaz del Runner de pruebas (Req 18.7). Debe ser el ÚLTIMO script de tests.html:
 * cuando se carga, todas las suites ya están registradas y las ejecuta.
 *
 * Muestra cada resultado en una lista legible con lector de pantalla (agrupada por suite,
 * con el estado escrito en texto, no solo con color) y anuncia el resumen final en una
 * región aria-live. El contenido se escribe siempre con textContent.
 */
(function (RS) {
  'use strict';

  function el(etiqueta, clase, texto) {
    var nodo = document.createElement(etiqueta);
    if (clase) { nodo.className = clase; }
    if (texto !== undefined) { nodo.textContent = texto; }
    return nodo;
  }

  function enlaceConSemilla(semilla) {
    return 'tests.html?semilla=' + encodeURIComponent(String(semilla));
  }

  function plural(n, singular, plural_) {
    return n + ' ' + (n === 1 ? singular : plural_);
  }

  function preparaControles(cfg) {
    document.getElementById('valor-semilla').textContent = String(cfg.semilla);
    var enlace = document.getElementById('enlace-repetir');
    enlace.href = enlaceConSemilla(cfg.semilla) + (cfg.filtro ? '&filtro=' + encodeURIComponent(cfg.filtro) : '');

    var campo = document.getElementById('campo-semilla');
    campo.value = String(cfg.semilla);

    var aviso = document.getElementById('aviso-semilla');
    if (cfg.semillaInvalida) {
      aviso.textContent = 'La semilla «' + cfg.semillaCruda + '» no es válida (debe ser un entero entre 0 y 4294967295). Se ha usado una semilla aleatoria.';
      aviso.hidden = false;
    }

    var filtro = document.getElementById('info-filtro');
    if (cfg.filtro) {
      filtro.textContent = '';
      filtro.appendChild(document.createTextNode('Filtro activo: solo se ejecutan las pruebas que contienen «' + cfg.filtro + '». '));
      var quitar = el('a', '', 'Ejecutar todas las pruebas');
      quitar.href = enlaceConSemilla(cfg.semilla);
      filtro.appendChild(quitar);
      filtro.hidden = false;
    }

    document.getElementById('form-semilla').addEventListener('submit', function (evento) {
      evento.preventDefault();
      var valor = campo.value.trim();
      var error = document.getElementById('error-semilla');
      if (!/^\d{1,10}$/.test(valor) || Number(valor) > 4294967295) {
        campo.setAttribute('aria-invalid', 'true');
        error.textContent = 'Escribe un número entero entre 0 y 4294967295.';
        error.hidden = false;
        campo.focus();
        return;
      }
      campo.removeAttribute('aria-invalid');
      error.hidden = true;
      window.location.search = '?semilla=' + encodeURIComponent(valor) + (cfg.filtro ? '&filtro=' + encodeURIComponent(cfg.filtro) : '');
    });
  }

  function creaVistaSuites() {
    var contenedor = document.getElementById('resultados');
    var secciones = {};
    var contador = 0;

    function seccion(nombre) {
      if (secciones[nombre]) { return secciones[nombre]; }
      contador++;
      var idTitulo = 'suite-' + contador;
      var sec = el('section', 'suite');
      sec.setAttribute('aria-labelledby', idTitulo);
      var titulo = el('h3', 'suite__titulo');
      titulo.id = idTitulo;
      var nombreNodo = el('span', '', nombre);
      var recuento = el('span', 'suite__recuento');
      titulo.appendChild(nombreNodo);
      titulo.appendChild(document.createTextNode(' '));
      titulo.appendChild(recuento);
      var listaNodo = el('ul', 'lista-resultados');
      sec.appendChild(titulo);
      sec.appendChild(listaNodo);
      contenedor.appendChild(sec);
      secciones[nombre] = { lista: listaNodo, recuento: recuento, seccion: sec };
      return secciones[nombre];
    }

    var nFallo = 0;
    return function alResultado(res, rs) {
      var s = seccion(res.suite);
      var total = rs.pasadas + rs.fallidas;
      s.recuento.textContent = '(' + rs.pasadas + ' de ' + total + (total === 1 ? ' pasada' : ' pasadas') + ')';
      s.seccion.classList.toggle('suite--fallos', rs.fallidas > 0);

      var li = el('li', 'resultado ' + (res.ok ? 'resultado--ok' : 'resultado--fallo'));
      if (!res.ok) {
        nFallo++;
        li.id = 'fallo-' + nFallo;
      }
      li.appendChild(el('span', 'resultado__estado', res.ok ? 'Pasada' : 'Fallida'));
      li.appendChild(document.createTextNode(': '));
      li.appendChild(el('span', 'resultado__nombre', res.nombre));
      var meta = res.tipo === 'propiedad'
        ? 'propiedad, ' + res.iteraciones + ' iteraciones, ' + res.ms + ' ms'
        : 'ejemplo, ' + res.ms + ' ms';
      li.appendChild(el('span', 'resultado__meta', ' (' + meta + ')'));
      if (!res.ok) {
        li.appendChild(el('pre', 'resultado__detalle', res.detalle));
      }
      s.lista.appendChild(li);
    };
  }

  function muestraResumen(resumen) {
    var segundos = (resumen.ms / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 });
    var texto;
    if (resumen.total === 0) {
      texto = resumen.filtro
        ? 'No hay pruebas que coincidan con el filtro «' + resumen.filtro + '».'
        : 'No hay pruebas registradas.';
    } else {
      texto = 'Pruebas terminadas: ' + plural(resumen.total, 'prueba', 'pruebas') + ' en total, ' +
        plural(resumen.pasadas, 'pasada', 'pasadas') + ' y ' + plural(resumen.fallidas, 'fallida', 'fallidas') +
        ', en ' + segundos + ' s. Semilla ' + resumen.semilla + '.';
    }
    var region = document.getElementById('resumen');
    region.classList.toggle('resumen--fallos', resumen.fallidas > 0);
    region.classList.toggle('resumen--ok', resumen.fallidas === 0 && resumen.total > 0);
    region.textContent = texto;

    var listaFallos = document.getElementById('lista-fallos');
    var bloqueFallos = document.getElementById('bloque-fallos');
    listaFallos.textContent = '';
    var n = 0;
    resumen.suites.forEach(function (s) {
      s.casos.forEach(function (c) {
        if (c.ok) { return; }
        n++;
        var li = el('li');
        var a = el('a', '', s.nombre + ' › ' + c.nombre);
        a.href = '#fallo-' + n;
        li.appendChild(a);
        listaFallos.appendChild(li);
      });
    });
    bloqueFallos.hidden = n === 0;

    document.title = (resumen.fallidas > 0 ? '✘ ' : '✔ ') + resumen.pasadas + '/' + resumen.total +
      ' – Pruebas – Fundación Raíces Solidarias';
    document.documentElement.setAttribute('data-pruebas', resumen.fallidas > 0 ? 'fallos' : 'ok');

    if (window.console) {
      console.info('[RS.test] ' + texto);
      resumen.suites.forEach(function (s) {
        s.casos.forEach(function (c) {
          if (!c.ok) { console.error('[RS.test] Fallida: ' + s.nombre + ' › ' + c.nombre + '\n' + c.detalle); }
        });
      });
    }
  }

  function inicia() {
    var cfg = RS.test.config;
    preparaControles(cfg);
    document.documentElement.setAttribute('data-pruebas', 'ejecutando');
    RS.test.ejecuta({ alResultado: creaVistaSuites() })
      .then(muestraResumen)
      .catch(function (e) {
        var region = document.getElementById('resumen');
        region.classList.add('resumen--fallos');
        region.textContent = 'El Runner de pruebas ha fallado: ' + (e && e.message ? e.message : String(e));
        document.documentElement.setAttribute('data-pruebas', 'error');
        if (window.console) { console.error(e); }
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicia);
  } else {
    inicia();
  }
})(window.RS);
