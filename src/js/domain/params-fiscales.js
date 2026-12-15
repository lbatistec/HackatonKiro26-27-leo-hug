/*
 * Parámetros fiscales y de configuración (RS.params).
 *
 * Único punto de configuración de los tipos, umbrales y límites fiscales
 * (Req 9.11) y de la versión vigente de la Política de privacidad (Req 12.7).
 * Para actualizar un tipo basta con cambiarlo aquí: la lógica de cálculo
 * (irpf.js, sociedades.js, modelo182.js) lee siempre estos valores.
 *
 * Los importes se expresan en céntimos (enteros) y los tipos en tanto por uno.
 * Valores vigentes desde el ejercicio 2024 (Ley 49/2002, arts. 19 y 20,
 * en la redacción del Real Decreto-ley 6/2023).
 */
(function (RS) {
  'use strict';

  // Congela un objeto y todos sus objetos anidados para evitar cambios accidentales.
  function congela(obj) {
    Object.keys(obj).forEach(function (clave) {
      var valor = obj[clave];
      if (valor && typeof valor === 'object') {
        congela(valor);
      }
    });
    return Object.freeze(obj);
  }

  RS.params = congela({
    // Impuesto sobre la Renta de las Personas Físicas (art. 19 Ley 49/2002).
    IRPF: {
      UMBRAL: 25000,                // 250 € en céntimos: tramo con el tipo bajo.
      TIPO_BAJO: 0.80,              // 80 % de los primeros 250 €.
      TIPO_RESTO: 0.40,             // 40 % del importe que exceda de 250 €.
      TIPO_RESTO_RECURRENTE: 0.45,  // 45 % si el Donante es recurrente (art. 19.1).
      LIMITE_BASE_LIQUIDABLE: 0.10  // 10 % de la base liquidable (art. 69.1 Ley 35/2006).
    },
    // Impuesto sobre Sociedades (art. 20 Ley 49/2002), solo a título informativo.
    IS: {
      TIPO: 0.40,                   // 40 % de la base de deducción.
      TIPO_RECURRENTE: 0.50,        // 50 % si la persona jurídica es recurrente.
      LIMITE_BASE_IMPONIBLE: 0.15   // 15 % de la base imponible del período.
    },
    // Clave del Modelo 182 para donativos acogidos al art. 19/20 de la Ley 49/2002.
    CLAVE_182: 'A',
    // Versión vigente de la Política de privacidad (Req 12.7).
    VERSION_POLITICA: '1.0'
  });
})(window.RS);
