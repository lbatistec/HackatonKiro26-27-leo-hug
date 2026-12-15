/*
 * Datos sintéticos iniciales (RS.datos) — Req 14.2 a 14.8, 1.1, 20.2.
 *
 * Todos los datos son INVENTADOS para la demostración: nombres claramente ficticios,
 * direcciones inexistentes, emails en dominios reservados (example.org / example.com)
 * y NIF ficticios con carácter de control válido calculado (DNI/NIE 99xxxxxx, rango
 * no asignado en la práctica). Cada registro lleva esDemo: true.
 *
 * Van embebidos en JavaScript porque bajo file:// no se puede hacer fetch de un JSON
 * local. data/datos-sinteticos.json es solo una copia legible para la entrega.
 *
 * Las fechas son relativas al año de referencia (por defecto el año actual) y nunca
 * son futuras: las del año en curso se recortan a la fecha de hoy si aún no ha llegado.
 *
 * Contenido: 5 donantes (4 personas físicas, 1 jurídica) y 10 donaciones.
 *  - Lucía Ejemplo Ficticia es Donante recurrente en el año actual (N): dona 200 € en
 *    N-2, 300 € en N-1 y 300 € en N (N-1 ≥ N-2 > 0 y N-2 ≥ N-3 = 0) (Req 14.4).
 *  - Hay al menos una donación de cada forma de pago y varias marcadas como
 *    recurrentes (Req 14.5).
 *
 * API: RS.datos.iniciales({anioRef?, hoy?}) -> estado completo (objeto nuevo en cada llamada)
 *      anioRef: año de referencia (N). hoy: fecha tope «AAAA-MM-DD» (por defecto, hoy si
 *      anioRef es el año actual; 31 de diciembre de anioRef en otro caso).
 */
(function (RS) {
  'use strict';

  var VERSION_POLITICA = (RS.params && RS.params.VERSION_POLITICA) || '1.0';
  var DESTINO = 'Fines generales de la Fundación Raíces Solidarias';

  function dos(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function hoyLocalISO() {
    var d = new Date();
    return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  }

  var ENTIDAD = {
    denominacion: 'Fundación Raíces Solidarias',
    nif: 'G00000000 - FICTICIO',
    mision: 'Promover la inclusión social y la seguridad alimentaria en los barrios de Zaragoza ' +
      'mediante huertos comunitarios, un banco de semillas y talleres de cocina saludable para ' +
      'familias en situación de vulnerabilidad.',
    direccion: 'Calle de los Huertos Imaginarios, 0, bajo',
    cp: '50099',
    localidad: 'Zaragoza',
    provincia: 'Zaragoza',
    email: 'contacto@raicessolidarias.example.org',
    // N.º de inscripción en el Registro de Fundaciones de Aragón (ficticio).
    inscripcion: 'RF-ARA-0000-FICTICIO',
    firmanteNombre: 'Marta Ejemplo Inventada',
    firmanteCargo: 'Secretaría del Patronato',
    regimenLey49: true,
    esDemo: true
  };

  // NIF ficticios con carácter de control válido:
  //   99000001 mod 23 = 20 -> C · 99000002 -> K · 99000003 -> E · 99000004 -> T
  //   NIE Y9000005 -> 19000005 mod 23 = 4 -> G
  //   CIF B9900001: dígito de control 0 (B usa dígito)
  var DONANTES = [
    {
      id: 'demo-donante-1', tipoPersona: 'fisica',
      nombre: 'Lucía', apellido1: 'Ejemplo', apellido2: 'Ficticia',
      nif: '99000001C', direccion: 'Calle de la Acelga Inventada, 12, 3.º B',
      cp: '50001', localidad: 'Zaragoza', provincia: 'Zaragoza',
      email: 'lucia.ejemplo@example.org'
    },
    {
      id: 'demo-donante-2', tipoPersona: 'fisica',
      nombre: 'Marcos', apellido1: 'Prueba', apellido2: 'Inventado',
      nif: '99000002K', direccion: 'Avenida del Tomate Imaginario, 7',
      cp: '50002', localidad: 'Zaragoza', provincia: 'Zaragoza',
      email: 'marcos.prueba@example.com'
    },
    {
      id: 'demo-donante-3', tipoPersona: 'fisica',
      nombre: 'Nadia', apellido1: 'Muestra', apellido2: 'Ficticia',
      nif: 'Y9000005G', direccion: 'Plaza de las Semillas Ficticias, 3, 1.º A',
      cp: '50003', localidad: 'Zaragoza', provincia: 'Zaragoza',
      email: 'nadia.muestra@example.org'
    },
    {
      id: 'demo-donante-4', tipoPersona: 'juridica',
      razonSocial: 'Semillas Imaginarias S. L.',
      nif: 'B99000010', direccion: 'Polígono Industrial Inexistente, nave 0',
      cp: '50014', localidad: 'Zaragoza', provincia: 'Zaragoza',
      email: 'administracion@semillasimaginarias.example.com'
    },
    {
      id: 'demo-donante-5', tipoPersona: 'fisica',
      nombre: 'Hortensio', apellido1: 'Demo', apellido2: 'Ejemplo',
      nif: '99000004T', direccion: 'Camino del Huerto de Mentira, 5',
      cp: '22099', localidad: 'Huesca', provincia: 'Huesca',
      email: 'hortensio.demo@example.org'
    }
  ];

  // Donaciones: [donante, desplazamiento de año respecto a N, «MM-DD», céntimos, forma, recurrente, observaciones]
  var DONACIONES = [
    ['demo-donante-1', -2, '03-15', 20000, 'transferencia', false, ''],
    ['demo-donante-1', -1, '03-15', 15000, 'domiciliacion', true, 'Cuota semestral domiciliada.'],
    ['demo-donante-1', -1, '09-15', 15000, 'domiciliacion', true, 'Cuota semestral domiciliada.'],
    ['demo-donante-1', 0, '01-10', 30000, 'tarjeta', false, ''],
    ['demo-donante-2', -1, '06-20', 5000, 'bizum', false, ''],
    ['demo-donante-2', 0, '02-05', 2500, 'bizum', true, 'Aportación mensual por Bizum.'],
    ['demo-donante-3', -1, '11-30', 100000, 'transferencia', false, 'Campaña de invierno del banco de semillas.'],
    ['demo-donante-4', -1, '05-10', 250000, 'transferencia', false, 'Patrocinio de los talleres de cocina saludable.'],
    ['demo-donante-4', 0, '01-20', 150000, 'transferencia', false, ''],
    ['demo-donante-5', 0, '02-14', 6000, 'tarjeta', false, '']
  ];

  /** Marca de tiempo ISO de la fecha a las 10:00 UTC, sin superar el instante actual. */
  function instante(fecha) {
    var iso = fecha + 'T10:00:00.000Z';
    var ahora = new Date().toISOString();
    return iso > ahora ? ahora : iso;
  }

  /**
   * Construye el estado inicial de demostración.
   * @param {{anioRef?:number, hoy?:string}} [opciones]
   * @returns {Object} Estado con la forma de rs.estado.v1.
   */
  function iniciales(opciones) {
    var o = opciones || {};
    var hoy = hoyLocalISO();
    var anioActual = Number(hoy.slice(0, 4));
    var anioRef = Number.isSafeInteger(o.anioRef) ? o.anioRef : anioActual;
    var tope = typeof o.hoy === 'string' ? o.hoy : (anioRef === anioActual ? hoy : anioRef + '-12-31');

    var donaciones = DONACIONES.map(function (fila, i) {
      var fecha = (anioRef + fila[1]) + '-' + fila[2];
      if (fecha > tope) {
        fecha = tope;   // nunca fechas futuras
      }
      var d = {
        id: 'demo-donacion-' + dos(i + 1),
        registro: '',
        donanteId: fila[0],
        fechaISO: fecha,
        centimos: fila[3],
        formaPago: fila[4],
        recurrente: fila[5],
        destino: DESTINO
      };
      if (fila[6]) {
        d.observaciones = fila[6];
      }
      d.consentimiento = { aceptado: true, fecha: instante(fecha), version: VERSION_POLITICA };
      d.esDemo = true;
      return d;
    });

    // Correlativo de registro «AAAA-NNNN» por ejercicio, en orden de fecha (orden estable).
    var orden = donaciones.map(function (d, i) { return i; });
    orden.sort(function (a, b) {
      var fa = donaciones[a].fechaISO;
      var fb = donaciones[b].fechaISO;
      return fa < fb ? -1 : (fa > fb ? 1 : a - b);
    });
    var contadores = {};
    orden.forEach(function (i) {
      var anio = donaciones[i].fechaISO.slice(0, 4);
      contadores[anio] = (contadores[anio] || 0) + 1;
      donaciones[i].registro = anio + '-' + ('000' + contadores[anio]).slice(-4);
    });

    var donantes = DONANTES.map(function (base) {
      var d = JSON.parse(JSON.stringify(base));
      // Fecha de alta: la de su primera donación.
      var primera = donaciones.filter(function (x) { return x.donanteId === d.id; })
        .map(function (x) { return x.fechaISO; }).sort()[0] || tope;
      d.fechaAlta = instante(primera);
      d.consentimiento = { aceptado: true, fecha: d.fechaAlta, version: VERSION_POLITICA };
      d.esDemo = true;
      d.anonimizado = false;
      return d;
    });

    return {
      version: 1,
      entidad: JSON.parse(JSON.stringify(ENTIDAD)),
      donantes: donantes,
      donaciones: donaciones,
      contadores: { certificadoPorEjercicio: {}, anonimo: 0 }
    };
  }

  RS.datos = Object.freeze({
    iniciales: iniciales
  });
})(window.RS);
