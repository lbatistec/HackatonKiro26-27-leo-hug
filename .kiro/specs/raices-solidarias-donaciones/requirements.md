# Requirements Document

*Documento de requisitos. Los encabezados estructurales en inglés (`Requirements Document`, `Introduction`, `Glossary`, `Requirements`) los exige el validador de formato de Kiro; el resto del documento está en español de España.*

## Introduction

Este documento recoge los requisitos de la aplicación web de gestión de donaciones dinerarias y emisión de certificados fiscales de la **Fundación Raíces Solidarias**, una ONG **ficticia** con domicilio social en Zaragoza.

La aplicación permite a la persona gestora de la entidad:

- mantener la ficha de la entidad;
- dar de alta y gestionar donantes (personas físicas y jurídicas);
- registrar donaciones en dinero;
- emitir certificados fiscales individuales y anuales conforme al artículo 24 de la Ley 49/2002;
- simular la deducción en el IRPF de cada donante según el artículo 19 de la Ley 49/2002;
- exportar los datos para la declaración informativa del Modelo 182 de la AEAT.

La aplicación funciona íntegramente en el navegador, sin servidor, con persistencia en `localStorage` y datos sintéticos precargados. Debe cumplir WCAG 2.1 AA, ser responsive desde 320 px hasta 1440 px y respetar el RGPD, la LOPDGDD y la LSSI.

### Restricciones técnicas (stack obligatorio)

Por decisión expresa de la persona usuaria, que prevalece sobre cualquier otra indicación de este documento:

- La aplicación se construye **exclusivamente con HTML5, CSS3 y JavaScript vanilla (ES2020+)**. No se usan frameworks, librerías, npm, herramientas de compilación, CDN ni recursos externos (tampoco fuentes web ni iconos remotos).
- La aplicación funciona **solo en local**, abriendo `src/index.html` con doble clic (protocolo `file://`). Por eso no se usan ES modules (`type="module"`) ni `fetch` de ficheros locales: el código se reparte en scripts clásicos cargados en un orden fijo, cada uno envuelto en una IIFE que se registra en un único espacio de nombres global (`window.RS`). Los Datos sintéticos van embebidos en un fichero JavaScript.
- Las mismas carpetas pueden publicarse sin cambios como sitio estático (por ejemplo, GitHub Pages).
- El PDF se genera con un generador PDF propio escrito en JavaScript; las pruebas se ejecutan con un runner de aserciones propio en `src/tests/tests.html`.

### Identidad de la ONG ficticia

La **Fundación Raíces Solidarias** es una entidad inventada para el prototipo. Cualquier parecido con una entidad real es casual. Su identidad sintética es:

| Dato | Valor ficticio |
|---|---|
| Denominación | Fundación Raíces Solidarias |
| NIF | `G00000000 - FICTICIO` (Valor reservado de demostración; ver Requisito 1) |
| Misión | Promover la inclusión social y la seguridad alimentaria en los barrios de Zaragoza mediante huertos comunitarios, un banco de semillas y talleres de cocina saludable para familias en situación de vulnerabilidad. |
| Domicilio social | Calle de los Huertos Imaginarios, 0, bajo · 50099 Zaragoza (Zaragoza) — dirección inexistente |
| Email de contacto | `contacto@raicessolidarias.example.org` |
| Inscripción | Registro de Fundaciones de Aragón (ficticio), n.º `RF-ARA-0000-FICTICIO` |
| Persona firmante | Marta Ejemplo Inventada, Secretaría del Patronato |
| Delegado de protección de datos | DPO Ficticio Raíces Solidarias · `dpo@raicessolidarias.example.org` |

Estos valores se usan como Datos sintéticos de la ficha de la Entidad (Requisito 1), del Aviso legal y de la Política de privacidad (Requisito 11) y de la Portada (Requisito 20).

### Prioridades

| Prioridad | Significado | Requisitos |
|---|---|---|
| **P1 – Núcleo obligatorio** | Debe funcionar sí o sí antes de abordar cualquier mejora. | 1 a 7, 11 a 18, 20 |
| **P2 – Mejora y desafío** | Se implementa solo cuando todo el núcleo funciona. | 8, 9, 10, 19 (parcial) |

### Marco normativo de referencia

- **Ley 49/2002**, de 23 de diciembre, de régimen fiscal de las entidades sin fines lucrativos y de los incentivos fiscales al mecenazgo, en la redacción dada por el **Real Decreto-ley 6/2023**, de 19 de diciembre (tipos de deducción aplicables desde el ejercicio 2024):
  - Art. 16: entidades beneficiarias del mecenazgo.
  - Art. 17: donativos deducibles; carácter irrevocable, puro y simple.
  - Art. 19: deducción en la cuota del IRPF.
  - Art. 20: deducción en la cuota del Impuesto sobre Sociedades.
  - Art. 24: justificación de los donativos (contenido de la certificación).
- **Real Decreto 1270/2003**, Reglamento de la Ley 49/2002 (art. 6, declaración informativa de donativos).
- **Modelo 182** de la AEAT: declaración informativa de donativos, donaciones y aportaciones recibidas.
- **RGPD** (Reglamento UE 2016/679), **LOPDGDD** (Ley Orgánica 3/2018) y **LSSI** (Ley 34/2002).
- **WCAG 2.1** nivel AA.

> Los textos legales, cálculos fiscales y formatos de exportación de esta aplicación son **orientativos** y forman parte de un prototipo de hackathon. No sustituyen el asesoramiento profesional ni las especificaciones oficiales vigentes de la AEAT.

## Glossary

*Glosario.*

- **Sistema**: la aplicación web de la Fundación Raíces Solidarias que se especifica en este documento, construida solo con HTML, CSS y JavaScript vanilla y ejecutada en local desde `src/index.html`.
- **Gestor**: persona usuaria de la aplicación que actúa en nombre de la entidad. Es el único rol del prototipo.
- **Entidad**: la Fundación Raíces Solidarias, entidad donataria ficticia.
- **Donante**: persona física o jurídica que realiza donaciones a la Entidad.
- **Persona física / Persona jurídica**: naturaleza del Donante. Determina los campos de identificación y el impuesto aplicable (IRPF o Impuesto sobre Sociedades).
- **NIF**: Número de Identificación Fiscal. Engloba DNI, NIE y NIF de personas jurídicas (antiguo CIF).
- **Donación**: entrega dineraria, irrevocable, pura y simple de un Donante a la Entidad, con fecha, importe y forma de pago.
- **Donación recurrente**: Donación marcada por el Gestor como periódica (por ejemplo, una cuota mensual domiciliada). Es un dato descriptivo de la Donación.
- **Donante recurrente (a efectos fiscales)**: Donante que cumple la condición del art. 19.1 de la Ley 49/2002 para el tipo incrementado. Lo calcula el Sistema a partir del histórico; no depende de la marca de Donación recurrente.
- **Ejercicio**: año natural fiscal (1 de enero a 31 de diciembre).
- **Certificado individual**: certificado fiscal de una única Donación.
- **Certificado anual**: certificado fiscal que agrupa todas las Donaciones de un Donante en un Ejercicio.
- **Simulador IRPF**: calculadora de la deducción estimada en el IRPF de un Donante persona física.
- **Modelo 182**: declaración informativa anual de donativos que la Entidad presenta ante la AEAT.
- **Consentimiento**: aceptación expresa de la Política de Privacidad, con marca de tiempo (ISO 8601) y versión de la política aceptada.
- **Anonimización**: sustitución irreversible de los datos identificativos de un Donante por valores genéricos, conservando los importes y fechas de sus Donaciones para la contabilidad agregada.
- **Datos sintéticos**: datos ficticios generados para la demostración, sin correspondencia con personas o entidades reales.
- **Almacenamiento local**: `localStorage` del navegador, único mecanismo de persistencia del Sistema.
- **Barra de accesibilidad**: conjunto de controles en la cabecera para alto contraste, tamaño de texto y lectura en voz alta.
- **Valor reservado de demostración**: NIF de la Entidad `G00000000 - FICTICIO`, formado por un NIF de persona jurídica con formato y carácter de control válidos (`G00000000`) seguido del Sufijo de demostración.
- **Sufijo de demostración**: texto literal ` - FICTICIO` que puede seguir al NIF de la Entidad para señalar que es ficticio. No forma parte del NIF a efectos de validación ni de exportación.
- **Portada**: vista de inicio (`#/inicio`) con la misión de la Entidad y accesos rápidos a las tareas habituales.
- **Espacio de nombres global**: objeto único `window.RS` en el que se registran todos los módulos JavaScript del Sistema.
- **Generador PDF**: módulo JavaScript propio del Sistema que escribe ficheros PDF 1.4 sin librerías externas.
- **Runner de pruebas**: página `src/tests/tests.html` con un mini motor de aserciones propio que ejecuta las pruebas automatizadas en el navegador.
- **Auto-chequeo de accesibilidad**: script propio del Sistema que inspecciona el DOM y lista incidencias de accesibilidad básicas.

---

## Requirements

*Requisitos.*

### Requisito 1: Ficha de la Entidad (P1)

**Historia de usuario:** Como Gestor, quiero consultar y editar los datos identificativos y fiscales de la Entidad, para que todos los certificados se emitan con la información correcta de la donataria.

#### Criterios de aceptación

1. EL Sistema DEBERÁ precargar la ficha de la Entidad con los datos sintéticos de la tabla «Identidad de la ONG ficticia»: denominación «Fundación Raíces Solidarias», NIF «G00000000 - FICTICIO», misión, domicilio social en Zaragoza (dirección inexistente, código postal 50099, localidad Zaragoza y provincia Zaragoza), email de contacto en `example.org`, número de inscripción ficticio en el Registro de Fundaciones y declaración de acogida al régimen fiscal de la Ley 49/2002.
2. EL Sistema DEBERÁ mostrar en la vista de la ficha la declaración expresa: «La entidad está acogida al régimen fiscal especial del Título II de la Ley 49/2002 y se encuentra incluida entre las entidades beneficiarias del mecenazgo reguladas en el artículo 16 de dicha ley».
3. CUANDO el Gestor active el botón «Editar ficha», EL Sistema DEBERÁ mostrar un formulario con todos los campos de la Entidad precargados con sus valores actuales.
4. CUANDO el Gestor guarde la ficha con datos válidos, EL Sistema DEBERÁ persistir los cambios en el Almacenamiento local y anunciar «Ficha de la entidad guardada» mediante una región `aria-live`.
5. SI la denominación, el NIF, la dirección, el código postal, la localidad o la provincia están vacíos al guardar, ENTONCES EL Sistema DEBERÁ impedir el guardado, marcar cada campo con `aria-invalid="true"`, mostrar un mensaje de error asociado con `aria-describedby` y mover el foco al primer campo erróneo.
6. SI el NIF de la Entidad, una vez retirado el Sufijo de demostración si está presente y normalizado según el criterio 2.13, no tiene formato de NIF de persona jurídica o su carácter de control no es correcto, ENTONCES EL Sistema DEBERÁ mostrar el error «El NIF de la entidad debe tener formato de persona jurídica (letra + 7 dígitos + carácter de control)».
7. EL Sistema DEBERÁ incluir en la ficha un campo para el nombre y cargo de la persona firmante de los certificados (por ejemplo, «Secretaría del Patronato»), con un valor sintético por defecto.
8. CUANDO la ficha de la Entidad cambie, EL Sistema DEBERÁ usar los nuevos datos en todos los certificados que se generen a partir de ese momento.
9. EL Sistema DEBERÁ aceptar como válido el Valor reservado de demostración `G00000000 - FICTICIO`, porque su parte `G00000000` cumple el formato y el carácter de control de persona jurídica; DEBERÁ mostrarlo completo (con el Sufijo de demostración) en pantalla, certificados y PDF, y DEBERÁ usar solo los 9 caracteres `G00000000` en el Modelo 182.
10. EL Sistema DEBERÁ incluir en la ficha un campo de texto para la misión de la Entidad, que se mostrará en la Portada.

### Requisito 2: Alta y edición de Donantes (P1)

**Historia de usuario:** Como Gestor, quiero dar de alta a personas físicas y jurídicas con sus datos fiscales, para poder vincularles donaciones y emitir sus certificados.

#### Criterios de aceptación

1. EL Sistema DEBERÁ ofrecer un formulario de alta con un selector accesible (grupo de botones de opción dentro de un `<fieldset>` con `<legend>`) para elegir «Persona física» o «Persona jurídica».
2. MIENTRAS esté seleccionada «Persona física», EL Sistema DEBERÁ solicitar nombre, primer apellido y segundo apellido (este último opcional).
3. MIENTRAS esté seleccionada «Persona jurídica», EL Sistema DEBERÁ solicitar la razón social.
4. EL Sistema DEBERÁ solicitar en ambos casos: NIF, dirección, código postal, localidad, provincia y email.
5. EL Sistema DEBERÁ asociar cada campo a un `<label>` explícito mediante `for`/`id`, marcar los obligatorios de forma visual y con `aria-required="true"`, y no depender solo del color para indicarlo.
6. EL Sistema DEBERÁ mostrar, junto al campo NIF, el aviso permanente: «Prototipo de demostración: introduce únicamente NIF ficticios. No uses datos personales reales».
7. CUANDO el Gestor envíe el formulario, EL Sistema DEBERÁ validar el NIF así:
   - persona física: DNI (8 dígitos + letra de control) o NIE (X, Y o Z + 7 dígitos + letra de control), comprobando la letra de control;
   - persona jurídica: letra de organización + 7 dígitos + carácter de control (dígito o letra), comprobando el carácter de control.
8. SI el NIF no supera la validación, ENTONCES EL Sistema DEBERÁ mostrar un mensaje de error específico (formato incorrecto o carácter de control incorrecto) asociado al campo y anunciado por una región `aria-live`.
9. SI ya existe un Donante con el mismo NIF (comparación sin espacios, guiones ni distinción de mayúsculas), ENTONCES EL Sistema DEBERÁ impedir el alta e informar de que el NIF ya está registrado.
10. SI el código postal no tiene 5 dígitos o sus dos primeros dígitos no corresponden a una provincia española (01 a 52), ENTONCES EL Sistema DEBERÁ mostrar un error en el campo código postal.
11. CUANDO el código postal sea válido, EL Sistema DEBERÁ proponer automáticamente la provincia correspondiente, que el Gestor podrá modificar.
12. SI el email no tiene un formato válido, ENTONCES EL Sistema DEBERÁ mostrar un error en el campo email.
13. EL Sistema DEBERÁ normalizar el NIF a mayúsculas y sin espacios ni guiones antes de guardarlo.
14. EL Sistema DEBERÁ incluir en el formulario la capa informativa básica de protección de datos y la casilla de Consentimiento definidas en el Requisito 12.
15. CUANDO el alta sea válida, EL Sistema DEBERÁ guardar el Donante con un identificador único, la fecha de alta y los datos de Consentimiento, anunciar «Donante dado de alta correctamente» y mostrar el perfil del nuevo Donante.
16. CUANDO el Gestor edite un Donante existente, EL Sistema DEBERÁ aplicar las mismas validaciones que en el alta y conservar el Consentimiento original salvo que cambie la versión de la Política de Privacidad.
17. EL Sistema NO DEBERÁ solicitar datos innecesarios para la finalidad fiscal (principio de minimización): no se pedirán teléfono, fecha de nacimiento, datos bancarios ni otros datos no exigidos por el certificado o el Modelo 182.

### Requisito 3: Listado y búsqueda de Donantes con enmascaramiento (P1)

**Historia de usuario:** Como Gestor, quiero buscar donantes en un listado que oculte parcialmente los datos sensibles, para trabajar con rapidez sin exponer información personal innecesariamente.

#### Criterios de aceptación

1. EL Sistema DEBERÁ mostrar un listado de Donantes con nombre o razón social, tipo de persona, NIF enmascarado, localidad, número de Donaciones e importe total donado.
2. EL Sistema DEBERÁ enmascarar el NIF en el listado mostrando solo los 4 últimos dígitos y el carácter de control, con el resto sustituido por asteriscos (por ejemplo, `****5678A`).
3. EL Sistema DEBERÁ enmascarar el email en el listado mostrando solo el primer carácter del usuario y el dominio (por ejemplo, `l*****@ejemplo.org`).
4. CUANDO el Gestor active el botón «Mostrar datos» de una fila, EL Sistema DEBERÁ mostrar el NIF y el email completos de ese Donante, cambiar el texto del botón a «Ocultar datos» y actualizar `aria-pressed`.
5. EL Sistema DEBERÁ dotar a cada botón «Mostrar datos» de un nombre accesible que incluya el nombre del Donante (por ejemplo, «Mostrar datos de Lucía Ejemplo Ficticia»).
6. CUANDO el Gestor escriba en el campo de búsqueda, EL Sistema DEBERÁ filtrar el listado por nombre, razón social, NIF completo (aunque se muestre enmascarado) o localidad, sin distinguir mayúsculas ni tildes.
7. CUANDO el resultado del filtrado cambie, EL Sistema DEBERÁ anunciar el número de resultados mediante una región `aria-live="polite"` (por ejemplo, «3 donantes encontrados»).
8. SI la búsqueda no devuelve resultados, ENTONCES EL Sistema DEBERÁ mostrar el mensaje «No hay donantes que coincidan con la búsqueda».
9. CUANDO el Gestor seleccione un Donante del listado, EL Sistema DEBERÁ abrir su perfil con sus datos, su histórico de Donaciones y las acciones disponibles (editar, registrar donación, certificados, simulador, derechos RGPD).
10. EL Sistema DEBERÁ marcar visualmente como «Dato de demostración» a los Donantes que procedan de los Datos sintéticos precargados.

### Requisito 4: Registro de Donaciones en dinero (P1)

**Historia de usuario:** Como Gestor, quiero registrar cada donación dineraria vinculada a un donante existente, para disponer de los datos necesarios para certificarla.

#### Criterios de aceptación

1. EL Sistema DEBERÁ ofrecer un formulario de registro de Donación con: Donante (selector de Donantes existentes con búsqueda), fecha, importe en euros, forma de pago, casilla «Donación periódica/recurrente», destino de la donación y observaciones (opcional).
2. EL Sistema DEBERÁ ofrecer como formas de pago exactamente: «Transferencia bancaria», «Tarjeta», «Bizum» y «Domiciliación bancaria».
3. EL Sistema DEBERÁ precargar el destino con el valor «Fines generales de la Fundación Raíces Solidarias», editable por el Gestor, porque el art. 24 de la Ley 49/2002 exige indicar el destino del donativo.
4. CUANDO el Gestor acceda al formulario desde el perfil de un Donante, EL Sistema DEBERÁ preseleccionar ese Donante.
5. SI no existe ningún Donante dado de alta, ENTONCES EL Sistema DEBERÁ mostrar un aviso con un enlace al formulario de alta de Donantes en lugar del formulario.
6. SI el importe está vacío, no es un número, es menor o igual que 0 o tiene más de 2 decimales, ENTONCES EL Sistema DEBERÁ mostrar un error en el campo importe.
7. EL Sistema DEBERÁ aceptar el importe con coma o punto como separador decimal y almacenarlo como número entero de céntimos para evitar errores de redondeo.
8. SI la fecha está vacía, no es válida o es posterior a la fecha actual, ENTONCES EL Sistema DEBERÁ mostrar un error en el campo fecha.
9. EL Sistema DEBERÁ incluir en el formulario la capa informativa básica de protección de datos y la casilla de Consentimiento definidas en el Requisito 12.
10. CUANDO el registro sea válido, EL Sistema DEBERÁ guardar la Donación con un identificador único, un número correlativo de registro por Ejercicio (por ejemplo, `2025-0007`) y los datos de Consentimiento, y anunciar «Donación registrada correctamente».
11. CUANDO se registre una Donación, EL Sistema DEBERÁ ofrecer acceso directo a «Generar certificado» de esa Donación.
12. EL Sistema DEBERÁ mostrar todos los importes con formato español (`1.234,56 €`).

### Requisito 5: Histórico de Donaciones (P1)

**Historia de usuario:** Como Gestor, quiero consultar el histórico de donaciones filtrado por donante y año, para revisar aportaciones y localizar la que debo certificar.

#### Criterios de aceptación

1. EL Sistema DEBERÁ mostrar un histórico de Donaciones con número de registro, fecha, Donante, importe, forma de pago, indicador de Donación recurrente y acciones (ver certificado, editar, eliminar).
2. EL Sistema DEBERÁ permitir filtrar el histórico por Donante y por Ejercicio, de forma combinable, con controles etiquetados.
3. EL Sistema DEBERÁ ofrecer en el filtro de Ejercicio solo los años que tengan al menos una Donación, más la opción «Todos».
4. CUANDO se aplique un filtro, EL Sistema DEBERÁ mostrar el número de Donaciones y el importe total de la selección y anunciarlo mediante una región `aria-live="polite"`.
5. EL Sistema DEBERÁ ordenar el histórico por fecha descendente por defecto.
6. EL Sistema DEBERÁ mostrar en el perfil de cada Donante su histórico propio, agrupado por Ejercicio con el total de cada año.
7. CUANDO el Gestor solicite eliminar una Donación, EL Sistema DEBERÁ pedir confirmación en un diálogo modal accesible antes de borrarla.
8. SI una Donación ya tiene un certificado emitido, ENTONCES EL Sistema DEBERÁ advertir en el diálogo de confirmación de que el certificado emitido dejará de estar respaldado por un registro.

### Requisito 6: Certificado fiscal individual (P1)

**Historia de usuario:** Como Gestor, quiero generar el certificado fiscal de una donación con todo el contenido exigido por el art. 24 de la Ley 49/2002, para que la persona donante pueda aplicar la deducción.

#### Criterios de aceptación

1. CUANDO el Gestor solicite el certificado de una Donación, EL Sistema DEBERÁ mostrar una vista previa del certificado en la propia aplicación.
2. EL Sistema DEBERÁ incluir en el certificado los datos de la Entidad: denominación, NIF y domicilio social completo.
3. EL Sistema DEBERÁ incluir en el certificado los datos del Donante: nombre y apellidos o razón social, NIF completo (sin enmascarar) y domicilio fiscal completo.
4. EL Sistema DEBERÁ incluir la mención expresa: «La Fundación Raíces Solidarias se encuentra incluida entre las entidades beneficiarias del mecenazgo reguladas en el artículo 16 de la Ley 49/2002, de 23 de diciembre, de régimen fiscal de las entidades sin fines lucrativos y de los incentivos fiscales al mecenazgo».
5. EL Sistema DEBERÁ incluir la fecha de la Donación (formato `dd/mm/aaaa`) y su importe exacto, en cifras (`1.234,56 €`) y en letras («mil doscientos treinta y cuatro euros con cincuenta y seis céntimos»).
6. EL Sistema DEBERÁ indicar que se trata de una donación dineraria y su forma de pago.
7. EL Sistema DEBERÁ incluir el destino que la Entidad dará a la Donación en cumplimiento de sus fines.
8. EL Sistema DEBERÁ incluir la mención expresa: «La donación tiene carácter irrevocable, puro y simple, conforme al artículo 17 de la Ley 49/2002».
9. EL Sistema DEBERÁ incluir un espacio delimitado para firma y sello de la Entidad, el nombre y cargo de la persona firmante, el lugar de expedición (Zaragoza) y la fecha de expedición.
10. EL Sistema DEBERÁ asignar a cada certificado un código de referencia único (por ejemplo, `CERT-2025-0007`) e incluir la marca «DOCUMENTO DE DEMOSTRACIÓN – DATOS FICTICIOS» mientras el Donante o la Entidad procedan de Datos sintéticos.
11. CUANDO se genere un certificado, EL Sistema DEBERÁ registrar en la Donación la fecha de expedición y el código del certificado.
12. SI falta algún dato obligatorio del art. 24 (NIF o domicilio del Donante o de la Entidad, fecha, importe o destino), ENTONCES EL Sistema DEBERÁ impedir la generación, indicar qué datos faltan y ofrecer un enlace para completarlos.
13. EL Sistema DEBERÁ estructurar el certificado con HTML semántico (un `<h1>` de título y secciones con encabezados) para que sea legible con lector de pantalla.

### Requisito 7: Impresión y descarga en PDF del certificado individual (P1)

**Historia de usuario:** Como Gestor, quiero imprimir el certificado o descargarlo en PDF, para entregarlo a la persona donante por el canal que prefiera.

#### Criterios de aceptación

1. EL Sistema DEBERÁ ofrecer en la vista previa los botones «Imprimir» y «Descargar PDF».
2. CUANDO el Gestor active «Imprimir», EL Sistema DEBERÁ abrir el diálogo de impresión del navegador.
3. EL Sistema DEBERÁ aplicar una hoja de estilos `@media print` que oculte cabecera, navegación, Barra de accesibilidad, pie de página y botones, y que imprima el certificado en una página A4 con márgenes de al menos 15 mm, texto negro sobre fondo blanco y sin cortes dentro de los bloques de firma.
4. CUANDO el Gestor active «Descargar PDF», EL Sistema DEBERÁ generar en el navegador, con el Generador PDF propio y sin librerías ni servicios externos, un fichero PDF 1.4 de tamaño A4 (595 × 842 puntos) con el mismo contenido textual que la vista previa, y descargarlo directamente mediante un enlace de descarga con `Blob`.
5. EL Sistema DEBERÁ nombrar el fichero PDF con el patrón `certificado-<código>-<ejercicio>.pdf`, sin incluir el nombre ni el NIF del Donante.
6. EL Generador PDF DEBERÁ escribir el texto con las fuentes estándar Helvetica y Helvetica-Bold y la codificación WinAnsiEncoding, de modo que el texto sea seleccionable (no una imagen rasterizada) y se representen correctamente las vocales con tilde, la diéresis, la «ñ», la «ç», «¿», «¡», «º», «ª» y el símbolo «€».
7. SI la generación del PDF falla, ENTONCES EL Sistema DEBERÁ informar del error mediante una región `aria-live="assertive"` y sugerir usar «Imprimir» y guardar como PDF.
8. CUANDO el contenido del certificado no quepa en una página A4 con márgenes de 15 mm, EL Generador PDF DEBERÁ continuar el texto en una página nueva sin cortar líneas.
9. SI el texto a escribir en el PDF contiene un carácter no representable en WinAnsiEncoding, ENTONCES EL Generador PDF DEBERÁ sustituirlo por «?» y continuar la generación.

### Requisito 8: Certificado anual agrupado (P2)

**Historia de usuario:** Como Gestor, quiero emitir un único certificado con todas las donaciones de un donante en un ejercicio, para simplificar la declaración de la renta de la persona donante.

#### Criterios de aceptación

1. EL Sistema DEBERÁ permitir seleccionar un Donante y un Ejercicio para generar el Certificado anual.
2. EL Sistema DEBERÁ ofrecer en el selector de Ejercicio solo los años en los que el Donante tenga Donaciones.
3. EL Sistema DEBERÁ incluir en el Certificado anual todo el contenido obligatorio del Requisito 6 (criterios 2 a 4 y 6 a 10) y, en lugar de una única Donación, una tabla con la fecha, el importe y la forma de pago de cada Donación del Ejercicio.
4. EL Sistema DEBERÁ incluir el importe total del Ejercicio en cifras y en letras.
5. EL Sistema DEBERÁ ofrecer «Imprimir» y «Descargar PDF» con el mismo comportamiento que el Requisito 7, con el nombre de fichero `certificado-anual-<ejercicio>-<código>.pdf`.
6. SI el Donante no tiene Donaciones en el Ejercicio seleccionado, ENTONCES EL Sistema DEBERÁ informar de ello y no generar el certificado.
7. EL Sistema DEBERÁ mostrar la tabla de Donaciones del certificado de forma legible en pantallas menores de 768 px sin desplazamiento horizontal de la página.

### Requisito 9: Simulador de deducción en el IRPF (P2)

**Historia de usuario:** Como Gestor, quiero calcular cuánto podrá deducirse un donante en su IRPF, para informarle del beneficio fiscal y fomentar su fidelización.

#### Criterios de aceptación

1. EL Sistema DEBERÁ ofrecer el Simulador IRPF en una pestaña dedicada y como acceso desde el perfil de cada Donante persona física.
2. EL Sistema DEBERÁ permitir dos modos: «Donante registrado» (Donante y Ejercicio; importe calculado a partir de sus Donaciones) y «Simulación libre» (importe introducido a mano y casilla «Ha donado en los dos ejercicios anteriores un importe igual o superior»).
3. EL Sistema DEBERÁ calcular la deducción con los tipos del art. 19.1 de la Ley 49/2002 vigentes desde el ejercicio 2024:
   - 80 % sobre los primeros 250 € de la base de deducción;
   - 40 % sobre el importe que exceda de 250 €;
   - 45 % sobre el importe que exceda de 250 € cuando el Donante sea Donante recurrente.
4. EL Sistema DEBERÁ considerar Donante recurrente para el Ejercicio N, de forma automática en el modo «Donante registrado», al Donante que cumpla todas estas condiciones respecto de la Entidad: total donado en N−1 mayor que 0, total donado en N−2 mayor que 0, total de N−1 mayor o igual que total de N−2, y total de N−2 mayor o igual que total de N−3 (siendo 0 si no hubo Donaciones en N−3).
5. EL Sistema DEBERÁ mostrar el desglose del cálculo: base de deducción, tramo hasta 250 € y su deducción, tramo restante con el tipo aplicado y su deducción, deducción total, coste real de la donación (importe menos deducción) y si se ha aplicado el tipo de Donante recurrente con la justificación (totales de N−1, N−2 y N−3).
6. CUANDO cambien los datos de entrada, EL Sistema DEBERÁ recalcular el resultado y anunciar la deducción total mediante una región `aria-live="polite"`.
7. EL Sistema DEBERÁ permitir introducir de forma opcional la base liquidable estimada del Donante y, si se introduce, limitar la base de deducción al 10 % de dicha base liquidable (art. 69.1 de la Ley 35/2006 del IRPF), indicando que se ha aplicado el límite.
8. SI el Donante seleccionado es persona jurídica, ENTONCES EL Sistema DEBERÁ indicar que el IRPF no le es aplicable y mostrar, a título informativo, que su deducción se rige por el art. 20 de la Ley 49/2002 en el Impuesto sobre Sociedades (40 %, o 50 % si es recurrente, con límite del 15 % de la base imponible).
9. SI el Ejercicio seleccionado es anterior a 2024, ENTONCES EL Sistema DEBERÁ avisar de que el cálculo aplica los tipos vigentes desde 2024 y puede no coincidir con los tipos de aquel ejercicio.
10. EL Sistema DEBERÁ mostrar el aviso: «Simulación orientativa. No incluye deducciones autonómicas ni sustituye el cálculo oficial de la AEAT».
11. EL Sistema DEBERÁ definir los tipos, el umbral de 250 € y los límites en un único módulo de parámetros fiscales, para poder actualizarlos sin modificar la lógica de cálculo.

### Requisito 10: Exportación para el Modelo 182 (P2)

**Historia de usuario:** Como Gestor, quiero exportar el resumen anual de donativos en un fichero estructurado, para preparar la declaración informativa Modelo 182.

#### Criterios de aceptación

1. EL Sistema DEBERÁ ofrecer una sección «Modelo 182» con un selector de Ejercicio y los botones «Exportar CSV» y «Exportar TXT».
2. EL Sistema DEBERÁ agrupar las Donaciones del Ejercicio por Donante y generar un registro por Donante con: NIF del declarado, apellidos y nombre o razón social, código de provincia (dos primeros dígitos del código postal), clave «A» (donativos del art. 17 de la Ley 49/2002 a entidades del art. 16), porcentaje de deducción, importe total del Ejercicio, naturaleza del declarado («F» persona física, «J» persona jurídica) e indicador de recurrencia («1» recurrente, «2» no recurrente) calculado con la regla del Requisito 9, criterio 4.
3. EL Sistema DEBERÁ incluir en la exportación los datos del declarante (NIF y denominación de la Entidad y Ejercicio).
4. EL Sistema DEBERÁ generar el CSV en UTF-8 con BOM, separador punto y coma, cabecera con los nombres de los campos y decimales con coma, para abrirlo correctamente en hojas de cálculo en español.
5. EL Sistema DEBERÁ generar el TXT con registros de longitud fija (tipo 1 declarante y tipo 2 declarado) siguiendo la estructura del diseño de registro del Modelo 182 descrita en el documento de diseño.
6. EL Sistema DEBERÁ mostrar antes de exportar una vista previa con el número de declarados, el importe total y los Donantes con datos incompletos.
7. SI algún Donante del Ejercicio tiene datos obligatorios incompletos (NIF o código postal), ENTONCES EL Sistema DEBERÁ listarlo como incidencia y excluirlo de la exportación hasta que se corrijan sus datos.
8. SI el Ejercicio no tiene Donaciones, ENTONCES EL Sistema DEBERÁ informar de ello y deshabilitar los botones de exportación.
9. EL Sistema DEBERÁ nombrar los ficheros `modelo182-<ejercicio>.csv` y `modelo182-<ejercicio>.txt`.
10. EL Sistema DEBERÁ mostrar el aviso: «Fichero orientativo. Valida su estructura con el diseño de registro vigente publicado por la AEAT antes de presentarlo».

### Requisito 11: Pie de página y textos legales (P1)

**Historia de usuario:** Como persona usuaria, quiero acceder en cualquier pantalla al aviso legal y a las políticas de privacidad y cookies, para conocer quién trata mis datos y con qué finalidad.

#### Criterios de aceptación

1. EL Sistema DEBERÁ mostrar en todas las vistas un `<footer>` con enlaces a «Aviso legal», «Política de privacidad» y «Política de cookies».
2. CUANDO la persona usuaria active uno de estos enlaces, EL Sistema DEBERÁ mostrar el texto legal correspondiente en una vista o diálogo modal accesible.
3. EL Sistema DEBERÁ incluir en el Aviso legal, como mínimo: titular (denominación, NIF ficticio, domicilio, email de contacto, inscripción en el Registro de Fundaciones ficticia), objeto del sitio, condiciones de uso, propiedad intelectual, exclusión de responsabilidad y legislación aplicable (art. 10 LSSI).
4. EL Sistema DEBERÁ incluir en la Política de privacidad, como mínimo: responsable del tratamiento, datos de contacto del delegado de protección de datos (ficticios), finalidades (gestión de donaciones y emisión de certificados, cumplimiento de obligaciones fiscales y Modelo 182), bases jurídicas (consentimiento y obligación legal, art. 6.1.a y 6.1.c RGPD), categorías de datos, destinatarios (AEAT), plazos de conservación, derechos (acceso, rectificación, supresión, limitación, portabilidad y oposición), forma de ejercerlos y derecho a reclamar ante la AEPD.
5. EL Sistema DEBERÁ incluir en la Política de cookies la explicación de que la aplicación solo usa almacenamiento local técnico, necesario para su funcionamiento y exento de consentimiento (art. 22.2 LSSI), con la lista de claves de almacenamiento, su finalidad y cómo borrarlas.
6. EL Sistema DEBERÁ mostrar en cada texto legal su versión, su fecha de actualización y la indicación «Texto orientativo elaborado para un prototipo. Requiere revisión jurídica antes de su uso real».
7. EL Sistema NO DEBERÁ cargar cookies, scripts de analítica ni recursos de terceros que requieran consentimiento.

### Requisito 12: Consentimiento conforme al RGPD en formularios (P1)

**Historia de usuario:** Como persona donante, quiero que se me informe del tratamiento de mis datos y se me pida consentimiento expreso, para decidir libremente sobre su uso.

#### Criterios de aceptación

1. EL Sistema DEBERÁ mostrar, antes del botón de envío de los formularios de alta de Donante y de registro de Donación, una capa informativa básica con: responsable, finalidad, base jurídica, destinatarios, derechos y enlace a la Política de privacidad completa.
2. EL Sistema DEBERÁ incluir una casilla de Consentimiento con el texto «He leído y acepto la Política de privacidad (versión X.Y)», asociada a su `<label>`.
3. EL Sistema DEBERÁ mostrar la casilla de Consentimiento **desmarcada** cada vez que se abra un formulario.
4. SI la persona usuaria envía el formulario sin marcar la casilla, ENTONCES EL Sistema DEBERÁ impedir el envío, mostrar el error «Debes aceptar la Política de privacidad para continuar» asociado a la casilla y anunciarlo mediante una región `aria-live`.
5. CUANDO el formulario se envíe con la casilla marcada, EL Sistema DEBERÁ guardar junto al registro la marca de tiempo en ISO 8601 y la versión de la Política de privacidad aceptada.
6. EL Sistema DEBERÁ mostrar en el perfil del Donante la fecha y la versión del Consentimiento registrado.
7. EL Sistema DEBERÁ definir la versión vigente de la Política de privacidad en un único punto de configuración.

### Requisito 13: Derechos de las personas interesadas (portabilidad y supresión) (P1, extra RGPD)

**Historia de usuario:** Como Gestor, quiero atender las solicitudes de portabilidad y supresión de los donantes desde su perfil, para cumplir los derechos del RGPD en plazo.

#### Criterios de aceptación

1. EL Sistema DEBERÁ ofrecer en el perfil de cada Donante las acciones «Exportar datos (JSON)», «Exportar datos (CSV)» y «Suprimir o anonimizar».
2. CUANDO el Gestor active «Exportar datos (JSON)», EL Sistema DEBERÁ descargar un fichero JSON con los datos del Donante, sus Donaciones y su registro de Consentimiento, en un formato estructurado y legible por máquina (art. 20 RGPD).
3. CUANDO el Gestor active «Exportar datos (CSV)», EL Sistema DEBERÁ descargar un fichero CSV en UTF-8 con BOM y separador punto y coma con los mismos datos.
4. EL Sistema DEBERÁ nombrar los ficheros de portabilidad con el identificador interno del Donante y la fecha, sin incluir su nombre ni su NIF.
5. CUANDO el Gestor active «Suprimir o anonimizar», EL Sistema DEBERÁ abrir un diálogo modal accesible que explique las dos opciones y sus consecuencias:
   - **Eliminar**: borrado completo del Donante y de sus Donaciones;
   - **Anonimizar**: sustitución de nombre, NIF, domicilio y email por valores genéricos («Donante anonimizado n.º X»), conservando fechas e importes para la contabilidad agregada.
6. SI el Donante tiene Donaciones en el Ejercicio en curso o en los cuatro ejercicios anteriores, ENTONCES EL Sistema DEBERÁ advertir de la obligación de conservar la información fiscal durante el plazo de prescripción (art. 66 de la Ley General Tributaria) y del deber de bloqueo (art. 32 LOPDGDD), y recomendar la anonimización.
7. EL Sistema DEBERÁ exigir que el Gestor confirme la acción escribiendo la palabra «CONFIRMAR» antes de ejecutar la eliminación o la anonimización.
8. CUANDO se complete la supresión o anonimización, EL Sistema DEBERÁ anunciar el resultado, volver al listado de Donantes y mover el foco al encabezado principal de la vista.
9. EL Sistema DEBERÁ impedir la generación de certificados y la inclusión en el Modelo 182 de los Donantes anonimizados, e informar del motivo.

### Requisito 14: Persistencia, datos sintéticos y gestión de datos de demostración (P1)

**Historia de usuario:** Como persona que presenta la demo, quiero que la aplicación arranque con datos ficticios realistas y se pueda restablecer o exportar, para enseñar todas las funciones sin depender de servidores.

#### Criterios de aceptación

1. EL Sistema DEBERÁ guardar todos los datos (Entidad, Donantes, Donaciones, certificados emitidos y preferencias de accesibilidad) en el Almacenamiento local, bajo claves con un prefijo propio y un número de versión del esquema.
2. CUANDO la aplicación se abra y no existan datos en el Almacenamiento local, EL Sistema DEBERÁ cargar los Datos sintéticos iniciales, que estarán embebidos en un fichero JavaScript del propio Sistema (sin `fetch` de ficheros locales).
3. EL Sistema DEBERÁ incluir en los Datos sintéticos iniciales exactamente 5 Donantes ficticios (al menos 1 persona jurídica y al menos 3 personas físicas) y 10 Donaciones ficticias.
4. EL Sistema DEBERÁ incluir entre los Datos sintéticos al menos un Donante persona física con Donaciones en tres Ejercicios consecutivos (año actual − 2, año actual − 1 y año actual) con importes anuales no decrecientes, de forma que el Simulador IRPF le aplique el tipo de Donante recurrente en el año actual.
5. EL Sistema DEBERÁ incluir entre los Datos sintéticos al menos una Donación marcada como Donación recurrente y al menos una Donación de cada forma de pago.
6. EL Sistema DEBERÁ calcular las fechas de los Datos sintéticos de forma relativa al año actual, para que la demo funcione en cualquier fecha.
7. EL Sistema DEBERÁ usar en los Datos sintéticos NIF ficticios con formato y carácter de control válidos, nombres claramente ficticios, direcciones inexistentes y emails en dominios reservados para ejemplos (`example.org`, `example.com`).
8. EL Sistema DEBERÁ marcar cada registro sintético con un indicador de demostración y mostrar un distintivo visible «Datos de demostración» en la cabecera mientras existan registros sintéticos.
9. EL Sistema DEBERÁ ofrecer una sección «Datos» con las acciones «Exportar todos los datos (JSON)», «Importar datos (JSON)» (mediante un campo `<input type="file">` y `FileReader`, compatible con `file://`) y «Restablecer datos de demostración».
10. CUANDO el Gestor active «Restablecer datos de demostración», EL Sistema DEBERÁ pedir confirmación en un diálogo modal accesible y, si se confirma, sustituir todos los datos por los Datos sintéticos iniciales.
11. SI el fichero importado no es JSON válido o no cumple el esquema esperado, ENTONCES EL Sistema DEBERÁ rechazarlo sin modificar los datos existentes y mostrar el motivo del error.
12. SI el Almacenamiento local no está disponible o está lleno, ENTONCES EL Sistema DEBERÁ avisar de que los cambios no se conservarán al cerrar el navegador y seguir funcionando en memoria.
13. SI los datos guardados tienen una versión de esquema anterior, ENTONCES EL Sistema DEBERÁ migrarlos a la versión actual o, si no es posible, ofrecer restablecer los Datos sintéticos sin borrar nada sin confirmación.

### Requisito 15: Accesibilidad WCAG 2.1 AA (P1)

**Historia de usuario:** Como persona usuaria con discapacidad, quiero usar todas las funciones con teclado, lector de pantalla o ampliación, para gestionar las donaciones en igualdad de condiciones.

#### Criterios de aceptación

1. EL Sistema DEBERÁ declarar `<html lang="es">` y actualizar el `<title>` del documento en cada vista con el formato «<Vista> – Fundación Raíces Solidarias».
2. EL Sistema DEBERÁ usar una estructura semántica con `<header>`, `<nav>`, `<main>` y `<footer>`, un único `<h1>` por vista y encabezados `<h2>` y `<h3>` sin saltos de nivel.
3. EL Sistema DEBERÁ ofrecer un enlace «Saltar al contenido principal» como primer elemento enfocable de la página.
4. EL Sistema DEBERÁ permitir realizar todas las funciones solo con teclado, en un orden de tabulación lógico y sin trampas de foco.
5. EL Sistema DEBERÁ mostrar un indicador de foco visible mediante `:focus-visible` con un contorno de al menos 3 px y contraste mínimo de 3:1 respecto al fondo adyacente.
6. EL Sistema DEBERÁ garantizar un contraste mínimo de 4,5:1 para el texto normal y de 3:1 para el texto grande y los componentes de interfaz, tanto en el tema normal como en el de alto contraste.
7. CUANDO cambie la vista, EL Sistema DEBERÁ mover el foco al `<h1>` de la nueva vista y anunciar el cambio a los lectores de pantalla.
8. CUANDO se abra un diálogo modal, EL Sistema DEBERÁ usar `role="dialog"` y `aria-modal="true"` (o el elemento `<dialog>`), con título asociado mediante `aria-labelledby`, mantener el foco dentro del diálogo, cerrarlo con la tecla Escape y devolver el foco al elemento que lo abrió.
9. EL Sistema DEBERÁ proporcionar texto alternativo descriptivo en las imágenes informativas, `alt=""` en las decorativas y `aria-hidden="true"` en los iconos decorativos que acompañen a texto visible.
10. EL Sistema DEBERÁ dar un nombre accesible a todos los botones que solo muestren un icono.
11. EL Sistema DEBERÁ mostrar los errores de validación en texto (no solo con color), asociados a su campo mediante `aria-describedby`, y anunciar un resumen de errores al enviar un formulario.
12. EL Sistema DEBERÁ marcar las tablas de datos con `<caption>`, `<th scope="col">` y `<th scope="row">` donde corresponda.
13. EL Sistema DEBERÁ funcionar sin pérdida de contenido ni funcionalidad con un zoom del navegador del 200 % y con un reajuste a 320 px de ancho (criterio 1.4.10).
14. MIENTRAS el sistema operativo indique `prefers-reduced-motion: reduce`, EL Sistema DEBERÁ desactivar animaciones y transiciones no esenciales.
15. EL Sistema DEBERÁ indicar la vista activa en la navegación mediante `aria-current="page"`.

### Requisito 16: Barra de accesibilidad (P1)

**Historia de usuario:** Como persona usuaria con baja visión o dificultades de lectura, quiero ajustar el contraste, el tamaño del texto y escuchar el contenido, para usar la aplicación con comodidad.

#### Criterios de aceptación

1. EL Sistema DEBERÁ mostrar en la cabecera de todas las vistas una Barra de accesibilidad con los botones «Alto contraste», «Aumentar texto», «Reducir texto» y «Leer en voz alta».
2. CUANDO la persona usuaria active «Alto contraste», EL Sistema DEBERÁ aplicar un tema de alto contraste (contraste mínimo de 7:1 para el texto) y reflejar el estado con `aria-pressed`.
3. CUANDO la persona usuaria active «Aumentar texto» o «Reducir texto», EL Sistema DEBERÁ ajustar el tamaño base del texto en pasos entre el 100 % y el 200 %, sin solapar ni recortar contenido, y anunciar el tamaño actual.
4. EL Sistema DEBERÁ conservar las preferencias de contraste y tamaño de texto en el Almacenamiento local y aplicarlas al cargar la aplicación.
5. CUANDO la persona usuaria active «Leer en voz alta», EL Sistema DEBERÁ leer con la Web Speech API (`speechSynthesis`) el texto seleccionado o, si no hay selección, el contenido del `<main>`, con una voz en español (`es-ES`) si está disponible.
6. MIENTRAS se esté leyendo, EL Sistema DEBERÁ mostrar el botón como «Detener lectura» y detener la lectura al activarlo o al cambiar de vista.
7. SI el navegador no admite la Web Speech API, ENTONCES EL Sistema DEBERÁ deshabilitar el botón «Leer en voz alta» y explicar el motivo con un texto accesible.
8. EL Sistema DEBERÁ hacer que todos los controles de la Barra de accesibilidad sean operables con teclado y tengan un área táctil mínima de 44 × 44 px.

### Requisito 17: Diseño responsive mobile-first (P1)

**Historia de usuario:** Como Gestor que trabaja desde el móvil o la tableta, quiero que la aplicación se adapte a cualquier pantalla, para registrar donaciones y emitir certificados desde cualquier lugar.

#### Criterios de aceptación

1. EL Sistema DEBERÁ mostrarse correctamente desde 320 px hasta 1440 px de ancho sin desplazamiento horizontal de la página.
2. EL Sistema DEBERÁ aplicar estilos mobile-first con al menos tres puntos de ruptura: móvil (< 768 px), tableta (768–1023 px) y escritorio (≥ 1024 px).
3. MIENTRAS el ancho sea menor de 768 px, EL Sistema DEBERÁ mostrar la navegación en un menú hamburguesa accesible: botón con nombre accesible, `aria-expanded`, `aria-controls`, cierre con Escape y devolución del foco al botón.
4. MIENTRAS el ancho sea menor de 768 px, EL Sistema DEBERÁ transformar las tablas de Donantes, Donaciones y Modelo 182 en tarjetas apilables, en las que cada dato muestre su etiqueta.
5. EL Sistema DEBERÁ garantizar un área táctil mínima de 44 × 44 px en botones, enlaces, casillas y controles de formulario.
6. EL Sistema DEBERÁ mostrar los formularios en una columna en móvil y en varias columnas en escritorio cuando mejore la legibilidad.
7. EL Sistema DEBERÁ usar unidades relativas (`rem`, `%`, `fr`) para tipografía y espaciado, de modo que el contenido se adapte al aumento de texto.
8. EL Sistema DEBERÁ mostrar la vista previa de los certificados ajustada al ancho disponible en móvil, sin alterar el formato A4 de impresión y PDF.

### Requisito 18: Seguridad, calidad y despliegue (P1)

**Historia de usuario:** Como responsable técnico de la entidad, quiero un código modular, sin secretos y fácil de ejecutar, para mantenerlo y desplegarlo sin riesgos.

#### Criterios de aceptación

1. EL Sistema NO DEBERÁ contener contraseñas, API keys, tokens ni datos personales reales en el código, en los datos ni en el historial del repositorio.
2. EL Sistema DEBERÁ funcionar sin servidor propio, sin servicios externos y sin dependencias de terceros: solo ficheros HTML5, CSS3 y JavaScript vanilla (ES2020+) escritos para el proyecto, sin frameworks, librerías, npm, paso de compilación ni recursos cargados desde CDN u otros dominios.
3. EL Sistema DEBERÁ arrancar abriendo `src/index.html` con doble clic en el navegador (protocolo `file://`), sin instalación ni comandos, y DEBERÁ poder publicarse sin cambios como sitio estático (por ejemplo, GitHub Pages).
4. EL Sistema DEBERÁ separar el código en ficheros JavaScript por responsabilidad: dominio (validación de NIF, cálculo fiscal, Modelo 182, importe en letras, Generador PDF), persistencia, componentes de interfaz y vistas.
5. EL Sistema DEBERÁ mostrar el texto introducido por las personas usuarias de forma segura, sin interpretarlo como HTML, para evitar inyección de código (XSS).
6. EL Sistema DEBERÁ validar y sanear los datos importados desde ficheros JSON antes de guardarlos.
7. EL Sistema DEBERÁ incluir pruebas automatizadas de la lógica de dominio (validación de NIF, cálculo de la deducción IRPF y de la recurrencia, conversión de importes a letras, enmascaramiento, generación del Modelo 182 y Generador PDF) en el Runner de pruebas `src/tests/tests.html`, abrible con doble clic, que muestre el resultado de cada prueba y el resumen en una región `aria-live` y en una lista legible con lector de pantalla.
8. EL Sistema DEBERÁ incluir un Auto-chequeo de accesibilidad propio, ejecutable desde el Runner de pruebas y desde la consola del navegador (`RS.a11yCheck()`), que liste imágenes sin `alt`, campos de formulario sin `<label>` asociado, botones y enlaces sin nombre accesible, más de un `<h1>` y saltos de nivel de encabezado; y una checklist de verificación manual WCAG 2.1 AA en `src/README.md`.
9. EL Sistema DEBERÁ cargar sus ficheros JavaScript como scripts clásicos (sin `type="module"`) en un orden fijo declarado en `src/index.html`, con cada fichero envuelto en una función autoejecutable (IIFE) que registre su API en el Espacio de nombres global `window.RS`.
10. EL Sistema DEBERÁ declarar una política de seguridad de contenidos mediante `<meta http-equiv="Content-Security-Policy">` compatible con `file://` que bloquee conexiones de red, objetos incrustados, cambios de URL base y envíos de formularios a otros destinos (`connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`).

### Requisito 19: Documentación del proyecto (P1 para arranque y checklists; P2 para el guion del pitch)

**Historia de usuario:** Como miembro del jurado o persona que mantiene el proyecto, quiero una documentación clara, para arrancar la aplicación, verificar su cumplimiento y entender cómo se ha construido.

#### Criterios de aceptación

1. EL Sistema DEBERÁ incluir un fichero `src/README.md` con: descripción del proyecto y de la ONG ficticia, requisitos previos (solo un navegador actual), instrucciones de arranque (abrir `src/index.html`), ejecución de pruebas (abrir `src/tests/tests.html`), publicación como sitio estático y estructura de carpetas. El `Readme.md` de la raíz del repositorio es el briefing del hackathon y DEBERÁ conservarse sin modificaciones.
2. EL `src/README.md` DEBERÁ incluir una checklist de accesibilidad WCAG 2.1 AA con cada criterio verificado y cómo se ha comprobado (manualmente o con el Auto-chequeo de accesibilidad).
3. EL `src/README.md` DEBERÁ incluir una checklist de diseño responsive con los anchos probados (320, 375, 768, 1024 y 1440 px).
4. EL `src/README.md` DEBERÁ incluir un guion resumido para un pitch de 3 minutos: a quién ayuda, qué problema resuelve, cómo se ha construido con Kiro (specs, steering, hooks) y qué impacto tiene.
5. EL `src/README.md` DEBERÁ explicar la trazabilidad entre requisitos, tareas y código, y enlazar a la carpeta de especificaciones `.kiro/specs/raices-solidarias-donaciones/`.
6. EL `src/README.md` DEBERÁ indicar de forma destacada que todos los datos son sintéticos y que los textos legales y cálculos fiscales son orientativos.
7. EL Sistema DEBERÁ incluir en `data/datos-sinteticos.json` una copia legible (JSON con sangría) de los Datos sintéticos iniciales, equivalente a la embebida en el fichero JavaScript, con las fechas de ejemplo resueltas para un año de referencia indicado en el propio fichero.

### Requisito 20: Portada e identidad de la ONG ficticia (P1)

**Historia de usuario:** Como Gestor, quiero una página de inicio con la misión de la Entidad y accesos rápidos, para empezar cada tarea en un solo paso y presentar la ONG en la demo.

#### Criterios de aceptación

1. CUANDO la aplicación se abra sin ruta en la dirección o con una ruta desconocida, EL Sistema DEBERÁ mostrar la Portada (`#/inicio`).
2. EL Sistema DEBERÁ mostrar en la Portada un `<h1>` con la denominación de la Entidad, la misión guardada en la ficha de la Entidad y la indicación «Entidad ficticia creada para un prototipo de demostración».
3. EL Sistema DEBERÁ mostrar en la Portada accesos rápidos, como enlaces con texto visible, a «Dar de alta un donante», «Registrar una donación», «Emitir un certificado», «Simular deducción IRPF» y «Exportar Modelo 182».
4. EL Sistema DEBERÁ mostrar en la Portada un resumen del Ejercicio en curso con el número de Donantes, el número de Donaciones y el importe total recibido.
5. EL Sistema DEBERÁ incluir «Inicio» como primer elemento de la navegación principal.
6. EL Sistema DEBERÁ mostrar en la cabecera de todas las vistas un logotipo propio en SVG embebido (sin recursos externos), con texto alternativo «Fundación Raíces Solidarias (entidad ficticia)».

---

## Matriz resumen de trazabilidad con el reto

| Elemento del reto | Requisitos |
|---|---|
| Ficha de la entidad | 1 |
| Alta de donantes | 2, 3 |
| Registro de donaciones en dinero | 4, 5 |
| Certificado individual (art. 24) imprimible | 6, 7 |
| Certificado anual y exportación a PDF | 7, 8 |
| Donaciones periódicas e histórico por donante | 4, 5 |
| Simulador IRPF con detección de recurrentes | 9 |
| Exportación Modelo 182 | 10 |
| Accesibilidad WCAG 2.1 AA y extras | 15, 16 |
| Diseño responsive | 17 |
| Protección de datos (RGPD, LOPDGDD, LSSI) | 2.17, 3, 11, 12, 13 |
| Datos sintéticos | 14 |
| Buenas prácticas y seguridad (solo HTML, CSS y JS, local) | 18 |
| README, checklists y pitch | 19 |
| ONG inventada y portada | 1, 20 |
