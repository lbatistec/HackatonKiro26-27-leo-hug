/*
 * Tabla de provincias por código postal (Req 2.10, 2.11).
 *
 * Los dos primeros dígitos de un código postal español coinciden con el código
 * INE de la provincia (01–52). Los nombres son los oficiales del INE, en su forma
 * bilingüe cuando procede, ordenados de forma natural («Illes Balears» en lugar
 * de «Balears, Illes»).
 *
 * Capa de dominio: funciones puras, sin acceso al DOM ni a localStorage.
 *
 * API:
 *   RS.provincias.porCodigoPostal(cp) -> {ok:true, codigo:"01".."52", provincia}
 *                                      | {ok:false, motivo}
 *   RS.provincias.lista()             -> [{codigo, provincia}, ...] (52 entradas,
 *                                        ordenadas por código; para un <select>)
 */
(function (RS) {
  'use strict';

  // Índice 0 -> código "01", índice 51 -> código "52".
  var NOMBRES = [
    'Araba/Álava',            // 01
    'Albacete',               // 02
    'Alicante/Alacant',       // 03
    'Almería',                // 04
    'Ávila',                  // 05
    'Badajoz',                // 06
    'Illes Balears',          // 07
    'Barcelona',              // 08
    'Burgos',                 // 09
    'Cáceres',                // 10
    'Cádiz',                  // 11
    'Castellón/Castelló',     // 12
    'Ciudad Real',            // 13
    'Córdoba',                // 14
    'A Coruña',               // 15
    'Cuenca',                 // 16
    'Girona',                 // 17
    'Granada',                // 18
    'Guadalajara',            // 19
    'Gipuzkoa',               // 20
    'Huelva',                 // 21
    'Huesca',                 // 22
    'Jaén',                   // 23
    'León',                   // 24
    'Lleida',                 // 25
    'La Rioja',               // 26
    'Lugo',                   // 27
    'Madrid',                 // 28
    'Málaga',                 // 29
    'Murcia',                 // 30
    'Navarra',                // 31
    'Ourense',                // 32
    'Asturias',               // 33
    'Palencia',               // 34
    'Las Palmas',             // 35
    'Pontevedra',             // 36
    'Salamanca',              // 37
    'Santa Cruz de Tenerife', // 38
    'Cantabria',              // 39
    'Segovia',                // 40
    'Sevilla',                // 41
    'Soria',                  // 42
    'Tarragona',              // 43
    'Teruel',                 // 44
    'Toledo',                 // 45
    'Valencia/València',      // 46
    'Valladolid',             // 47
    'Bizkaia',                // 48
    'Zamora',                 // 49
    'Zaragoza',               // 50
    'Ceuta',                  // 51
    'Melilla'                 // 52
  ];

  var CP_REGEX = /^[0-9]{5}$/;

  function codigoDeIndice(i) {
    var n = i + 1;
    return (n < 10 ? '0' : '') + n;
  }

  /**
   * Devuelve la provincia correspondiente a un código postal.
   * El código postal debe ser exactamente 5 dígitos (sin espacios: la vista
   * recorta la entrada antes de llamar) y su prefijo debe estar entre 01 y 52.
   */
  function porCodigoPostal(cp) {
    if (typeof cp !== 'string' || !CP_REGEX.test(cp)) {
      return { ok: false, motivo: 'El código postal debe tener 5 dígitos' };
    }
    var prefijo = parseInt(cp.slice(0, 2), 10);
    if (prefijo < 1 || prefijo > NOMBRES.length) {
      return {
        ok: false,
        motivo: 'Los dos primeros dígitos del código postal no corresponden a una provincia española (01 a 52)'
      };
    }
    return { ok: true, codigo: cp.slice(0, 2), provincia: NOMBRES[prefijo - 1] };
  }

  /** Lista completa de provincias ordenada por código (copia nueva en cada llamada). */
  function lista() {
    return NOMBRES.map(function (nombre, i) {
      return { codigo: codigoDeIndice(i), provincia: nombre };
    });
  }

  RS.provincias = Object.freeze({
    porCodigoPostal: porCodigoPostal,
    lista: lista
  });
})(window.RS);
