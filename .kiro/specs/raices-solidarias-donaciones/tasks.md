# Implementation Plan: Fundación Raíces Solidarias (donaciones y certificados)

## Overview

Plan de implementación incremental de la aplicación web de donaciones y certificados fiscales, construida **solo con HTML5, CSS3 y JavaScript vanilla (ES2020+)** y ejecutable en local abriendo `src/index.html` con doble clic. Cada tarea produce código integrado con las anteriores. Primero el núcleo P1 de extremo a extremo; luego las mejoras P2 (certificado anual, simulador IRPF, Modelo 182); por último documentación y verificación. Las pruebas en `src/tests/tests.html` son obligatorias. Lenguaje de implementación: JavaScript vanilla (fijado en el diseño).

Todos los textos de interfaz, comentarios y documentación en español de España. Sin frameworks, npm, build, CDN ni recursos externos.

## Tasks

- [x] 1. Estructura base, arranque y accesibilidad del cascarón
  - [x] 1.1 Crear `src/index.html` con la estructura semántica y la carga de scripts
    - `<html lang="es">`, `<head>` con `<meta>` CSP (`default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`), enlace «Saltar al contenido», `<header>` con logotipo SVG embebido y Barra de accesibilidad, `<nav>`, `<main id="contenido">`, `<footer>` con enlaces legales y regiones `aria-live` (polite y assertive)
    - Incluir todas las etiquetas `<script>` en el orden fijo del diseño y `js/app/namespace.js` con `window.RS = window.RS || {}`
    - _Requisitos: 15.1, 15.2, 15.3, 18.9, 18.10, 11.1, 20.6_
  - [x] 1.2 Crear las hojas de estilo base, layout, componentes, temas y print
    - `css/base.css` (reset, tokens de color, tipografía en `rem`), `css/layout.css` (cabecera/nav/main/footer, rejillas mobile-first con puntos de ruptura 768/1024 px, `overflow-x:hidden`), `css/componentes.css` (botones, formularios, tablas, tarjetas, diálogo; áreas táctiles ≥44×44 px), `css/temas.css` (tema normal y alto contraste con `data-tema`), `css/print.css` (`@media print`, A4, márgenes 15 mm)
    - Indicador `:focus-visible` ≥3 px; respetar `prefers-reduced-motion`
    - _Requisitos: 15.5, 15.6, 15.13, 15.14, 16.2, 17.1, 17.2, 17.5, 17.7, 7.3_
  - [x] 1.3 Implementar utilidades de interfaz accesibles
    - `js/ui/dom.js` (`el`, `setText` con `textContent`, `limpia`), `js/ui/aria-live.js` (`info`/`alerta`), `js/ui/dialog.js` (`<dialog>`, foco, Escape, devolución de foco), `js/ui/nav.js` (menú hamburguesa <768px con `aria-expanded`/`aria-controls`), `js/ui/formato.js` (tabla→tarjetas), `js/ui/accesibilidad.js` (alto contraste, aumentar/reducir texto 100–200 %, Web Speech API con fallback)
    - _Requisitos: 15.8, 15.10, 16.1, 16.3, 16.5, 16.6, 16.7, 16.8, 17.3, 17.4, 18.5_
  - [x] 1.4 Implementar el router por hash y el arranque
    - `js/app/router.js` (parseo de `#/ruta/:param`, render en `<main>`, `document.title`, `aria-current="page"`, foco al `<h1>`, anuncio de cambio de vista, ruta desconocida → `#/inicio`), `js/app/main.js` (inicializa store, accesibilidad, nav y router)
    - _Requisitos: 15.7, 20.1_
  - [x] 1.5 Checkpoint - El cascarón carga en `file://`
    - Ensure all tests pass, ask the user if questions arise.

- [x] 2. Runner de pruebas propio y auto-chequeo de accesibilidad
  - [x] 2.1 Crear el motor de aserciones y generadores
    - `src/tests/test-runner.js` con `RS.test.suite/it/prop` (≥100 iteraciones, muestra contraejemplo en fallo) y `RS.test.gen` (int, nat, centimos, texto, nif válido/inválido, historialDonaciones, estado)
    - `src/tests/tests.html` abrible con doble clic, que ejecuta las suites y muestra resultados en lista accesible y región `aria-live`
    - _Requisitos: 18.7_
  - [x] 2.2 Implementar el auto-chequeo de accesibilidad
    - `js/app/a11y-check.js` con `RS.a11yCheck()` (imágenes sin `alt`, campos sin `<label>`, botones/enlaces sin nombre accesible, múltiples `<h1>`, saltos de encabezado) y `src/tests/tests-a11y.js` que lo ejecuta sobre vistas renderizadas
    - _Requisitos: 18.8_

- [x] 3. Dominio: parámetros fiscales, NIF y provincias
  - [x] 3.1 Implementar parámetros fiscales y validación de NIF
    - `js/domain/params-fiscales.js` (`RS.params`: tipos IRPF/IS, umbral 250 €, límites, versión de política)
    - `js/domain/nif.js` (`normaliza`, `esDemoEntidad`, `letraDni`, `controlCif`, `valida` para DNI/NIE/CIF con carácter de control; acepta el valor reservado `G00000000 - FICTICIO`)
    - _Requisitos: 2.7, 2.13, 1.6, 1.9, 9.11, 12.7_
  - [x] 3.2 Implementar tabla de provincias por código postal
    - `js/domain/provincias.js` (`porCodigoPostal`, 52 provincias, validación de prefijo 01–52)
    - _Requisitos: 2.10, 2.11_
  - [x] 3.3 Escribir pruebas de propiedad de NIF y provincias
    - **Property 1: La letra de control del DNI/NIE se valida de forma exacta** — **Validates: Requirements 2.7**
    - **Property 2: La validación de CIF comprueba el carácter de control** — **Validates: Requirements 2.7**
    - **Property 3: La normalización de NIF es idempotente** — **Validates: Requirements 2.13**
    - **Property 4: NIF equivalentes se detectan como duplicados** — **Validates: Requirements 2.9**
    - **Property 5: El código postal determina la provincia** — **Validates: Requirements 2.10, 2.11**
    - _Requisitos: 2.7, 2.9, 2.10, 2.11, 2.13_

- [x] 4. Dominio: importes, importe en letras y enmascarado
  - [x] 4.1 Implementar parseo y formateo de importes y enmascarado
    - `js/domain/importe.js` (`parseaEuros` coma/punto, ≤2 decimales, >0, a céntimos; `formateaEuros` formato español), `js/domain/mascara.js` (`nif`, `email`)
    - _Requisitos: 4.6, 4.7, 4.12, 6.5, 3.2, 3.3_
  - [x] 4.2 Implementar conversión de importe a letras y su parser inverso de respaldo
    - `js/domain/importe-letras.js` (`aLetras` en español; parser inverso solo para pruebas)
    - _Requisitos: 6.5_
  - [x] 4.3 Escribir pruebas de propiedad de importes, letras y máscara
    - **Property 6: El enmascarado conserva solo la cola visible** — **Validates: Requirements 3.2, 3.3**
    - **Property 8: El importe hace round-trip entre céntimos y texto español** — **Validates: Requirements 4.7, 4.12, 6.5**
    - **Property 9: El parser de importe rechaza entradas inválidas** — **Validates: Requirements 4.6**
    - **Property 10: El importe en letras hace round-trip** — **Validates: Requirements 6.5**
    - _Requisitos: 3.2, 3.3, 4.6, 4.7, 4.12, 6.5_

- [x] 5. Persistencia, esquema y datos sintéticos
  - [x] 5.1 Implementar esquema, store y datos sintéticos embebidos
    - `js/store/schema.js` (prefijo `rs.`, versión, `valida` forma del estado), `js/store/store.js` (estado en memoria + `localStorage`, CRUD de entidad/donantes/donaciones/certificados, correlativo por ejercicio, eventos, export/import JSON, saneado, modo memoria, migración, reset), `js/data/datos-sinteticos.js` (fábrica relativa al año: 5 donantes ≥3 físicas y ≥1 jurídica, 10 donaciones, un físico recurrente 3 años con importes no decrecientes, todas las formas de pago, ≥1 recurrente, NIF válidos, emails example.org/.com)
    - _Requisitos: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.12, 14.13, 18.6, 4.10_
  - [x] 5.2 Escribir pruebas de propiedad de persistencia y correlativo
    - **Property 7: La búsqueda encuentra por NIF completo aunque se muestre enmascarado** — **Validates: Requirements 3.6**
    - **Property 20: La exportación e importación JSON hacen round-trip** — **Validates: Requirements 14.1, 14.11, 13.2**
    - **Property 21: El renderizado de texto nunca interpreta HTML** — **Validates: Requirements 18.5**
    - **Property 22: El correlativo de registro por Ejercicio es único y creciente** — **Validates: Requirements 4.10**
    - _Requisitos: 3.6, 4.10, 13.2, 14.1, 14.11, 18.5_

- [x] 6. Portada y ficha de la Entidad
  - [x] 6.1 Implementar la Portada
    - `js/views/inicio.js` (`<h1>` con denominación, misión, aviso de entidad ficticia, accesos rápidos a alta/donación/certificado/simulador/182, resumen del ejercicio en curso con nº donantes, nº donaciones e importe total)
    - Añadir «Inicio» como primer elemento de la navegación
    - _Requisitos: 20.1, 20.2, 20.3, 20.4, 20.5_
  - [x] 6.2 Implementar la ficha de la Entidad
    - `js/views/entidad.js` (vista con datos precargados y declaración de la Ley 49/2002; «Editar ficha» con formulario; validación de obligatorios y del NIF de persona jurídica con valor reservado demo; persistencia y anuncio `aria-live`; campo de persona firmante y de misión)
    - _Requisitos: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10_
  - [x] 6.3 Checkpoint - Portada y entidad funcionando
    - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Consentimiento RGPD y alta/edición de Donantes
  - [x] 7.1 Implementar la capa informativa y la casilla de consentimiento reutilizables
    - Componente de bloque RGPD (responsable, finalidad, base jurídica, destinatarios, derechos, enlace a privacidad) y casilla «He leído y acepto la Política de privacidad (versión X.Y)» desmarcada al abrir, con validación y registro de marca de tiempo ISO 8601 y versión
    - _Requisitos: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_
  - [x] 7.2 Implementar el formulario de alta y edición de Donantes
    - `js/views/donante-form.js` (selector física/jurídica en `<fieldset>`/`<legend>`, campos según tipo, validación de NIF/CP/email, autocompletado de provincia, aviso de NIF ficticio, detección de duplicados, minimización de datos, consentimiento; alta con id/fecha/consentimiento y edición conservando consentimiento salvo nueva versión)
    - _Requisitos: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.15, 2.16, 2.17_

- [ ] 8. Listado, búsqueda y perfil de Donantes
  - [ ] 8.1 Implementar el listado y la búsqueda con enmascaramiento
    - `js/views/donantes.js` (tabla con NIF/email enmascarados, botón «Mostrar/Ocultar datos» con `aria-pressed` y nombre accesible, búsqueda sin tildes/mayúsculas por nombre/razón social/NIF completo/localidad, recuento por `aria-live`, mensaje de sin resultados, distintivo «Dato de demostración», tabla→tarjetas <768px)
    - _Requisitos: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.10, 17.4_
  - [ ] 8.2 Implementar el perfil del Donante
    - `js/views/donante-perfil.js` (datos, histórico propio agrupado por ejercicio con totales, fecha y versión del consentimiento, acciones: editar, registrar donación, certificados, simulador, derechos RGPD)
    - _Requisitos: 3.9, 5.6, 12.6_

- [ ] 9. Registro e histórico de Donaciones
  - [ ] 9.1 Implementar el formulario de registro de Donación
    - `js/views/donacion-form.js` (selector de donante con búsqueda y preselección desde perfil, fecha no futura, importe con validación, formas de pago exactas, casilla recurrente, destino editable precargado, observaciones, consentimiento; guardado con id/correlativo/consentimiento y acceso a «Generar certificado»; aviso con enlace al alta si no hay donantes; importes en formato español)
    - _Requisitos: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12_
  - [ ] 9.2 Implementar el histórico de Donaciones
    - `js/views/donaciones.js` (tabla con nº registro/fecha/donante/importe/forma/recurrente/acciones, filtros combinables por donante y ejercicio con años disponibles + «Todos», recuento e importe por `aria-live`, orden por fecha descendente, eliminación con diálogo de confirmación y advertencia si hay certificado emitido, tabla→tarjetas <768px)
    - _Requisitos: 5.1, 5.2, 5.3, 5.4, 5.5, 5.7, 5.8, 17.4_
  - [ ] 9.3 Checkpoint - Alta de donantes y donaciones de extremo a extremo
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Certificado individual, impresión y PDF
  - [ ] 10.1 Implementar la codificación WinAnsi y el Generador PDF
    - `js/domain/winansi.js` (`encode`/`decode`, no representables → `?`), `js/domain/pdf.js` (`crea`, `texto`, `nuevaPagina`, `bytes`, `certificadoBlob`; PDF 1.4, A4, Helvetica/Helvetica-Bold, WinAnsiEncoding, paginación, texto seleccionable)
    - _Requisitos: 7.4, 7.6, 7.8, 7.9_
  - [ ] 10.2 Implementar la vista previa del certificado individual
    - `js/views/certificado.js` (HTML semántico con datos de Entidad y Donante, menciones art. 16/17, fecha e importe en cifras y letras, forma de pago, destino, bloque de firma, código `CERT-AAAA-NNNN`, marca de demostración; validación del art. 24 con enlace para completar; registro de fecha y código en la donación)
    - _Requisitos: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13_
  - [ ] 10.3 Conectar impresión y descarga en PDF
    - Botones «Imprimir» (diálogo del navegador + `@media print`) y «Descargar PDF» (Generador PDF, `Blob`, nombre `certificado-<código>-<ejercicio>.pdf`, aviso `aria-live="assertive"` si falla), ajuste de la vista previa a móvil sin alterar A4
    - _Requisitos: 7.1, 7.2, 7.3, 7.5, 7.7, 17.8_
  - [ ] 10.4 Escribir pruebas de propiedad de WinAnsi y PDF
    - **Property 18: La codificación WinAnsi hace round-trip** — **Validates: Requirements 7.6, 7.9**
    - **Property 19: El PDF generado tiene estructura válida** — **Validates: Requirements 7.4, 7.6**
    - _Requisitos: 7.4, 7.6, 7.9_
  - [ ] 10.5 Checkpoint - Núcleo P1 completo (ficha, donantes, donaciones, certificado imprimible y PDF)
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 11. Textos legales, footer y derechos RGPD
  - [ ] 11.1 Implementar los textos legales y el footer
    - `js/views/legal.js` (Aviso legal, Política de privacidad y Política de cookies con contenido mínimo exigido, versión, fecha y nota de texto orientativo; en diálogo o vista accesible desde el `<footer>` presente en todas las vistas); garantizar que no se cargan cookies, analítica ni terceros
    - _Requisitos: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_
  - [ ] 11.2 Implementar los derechos de las personas interesadas
    - `js/views/rgpd.js` (exportar datos del donante en JSON y CSV con nombre sin nombre/NIF; suprimir o anonimizar con diálogo que explica ambas opciones, advertencia de conservación fiscal, confirmación escribiendo «CONFIRMAR», anuncio y vuelta al listado; impedir certificados y Modelo 182 de anonimizados)
    - _Requisitos: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9_

- [ ] 12. Gestión de datos de demostración
  - [ ] 12.1 Implementar la sección «Datos»
    - `js/views/datos.js` (exportar todo en JSON, importar JSON con `<input type="file">`/`FileReader` validado y saneado, restablecer datos de demostración con diálogo de confirmación, distintivo «Datos de demostración» en cabecera mientras existan registros sintéticos)
    - _Requisitos: 14.8, 14.9, 14.10, 14.11_

- [ ] 13. Certificado anual (P2)
  - [ ] 13.1 Implementar el certificado anual agrupado
    - `js/views/certificado-anual.js` (selector de donante y ejercicio con años disponibles, contenido obligatorio del Requisito 6, tabla de donaciones del ejercicio, total en cifras y letras, imprimir y PDF con nombre `certificado-anual-<ejercicio>-<código>.pdf`, aviso si no hay donaciones, tabla legible <768px)
    - _Requisitos: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

- [ ] 14. Simulador de deducción IRPF (P2)
  - [ ] 14.1 Implementar el cálculo IRPF, la recurrencia y el IS informativo
    - `js/domain/irpf.js` (`calcula` art. 19.1 con tramos 80/40/45 %, límite 10 % base liquidable), `js/domain/recurrencia.js` (`totalesAnuales`, `esRecurrente` N-1/N-2/N-3), `js/domain/sociedades.js` (IS art. 20 informativo)
    - _Requisitos: 9.3, 9.4, 9.7, 9.8, 9.11_
  - [ ] 14.2 Implementar la vista del Simulador
    - `js/views/simulador.js` (pestaña y acceso desde perfil de persona física, modos «Donante registrado» y «Simulación libre», desglose completo, recálculo con anuncio `aria-live`, aviso para persona jurídica, aviso para ejercicios anteriores a 2024, aviso orientativo)
    - _Requisitos: 9.1, 9.2, 9.5, 9.6, 9.9, 9.10_
  - [ ] 14.3 Escribir pruebas de propiedad del IRPF y la recurrencia
    - **Property 11: La deducción del IRPF sigue la fórmula del art. 19.1** — **Validates: Requirements 9.3**
    - **Property 12: La deducción del IRPF es monótona no decreciente en la base** — **Validates: Requirements 9.3**
    - **Property 13: El límite del 10 % de la base liquidable se aplica correctamente** — **Validates: Requirements 9.7**
    - **Property 14: La detección de Donante recurrente respeta la regla N-1/N-2/N-3** — **Validates: Requirements 9.4**
    - _Requisitos: 9.3, 9.4, 9.7_

- [ ] 15. Exportación Modelo 182 (P2)
  - [ ] 15.1 Implementar la lógica del Modelo 182 (CSV y TXT)
    - `js/domain/modelo182.js` (`construyeRegistros` con agregación por donante, naturaleza F/J, recurrencia 1/2, exclusión de anonimizados; `aCSV` UTF-8+BOM `;` decimales con coma; `aTXT` longitud fija tipo 1 y tipo 2 marcados como orientativos; `parseCSV`/`parseTXT` para pruebas)
    - _Requisitos: 10.2, 10.3, 10.4, 10.5, 13.9_
  - [ ] 15.2 Implementar la vista del Modelo 182
    - `js/views/modelo182.js` (selector de ejercicio, vista previa con nº declarados/importe/incidencias, botones «Exportar CSV»/«Exportar TXT» con nombres de fichero, deshabilitar si no hay donaciones, avisos orientativos)
    - _Requisitos: 10.1, 10.6, 10.7, 10.8, 10.9, 10.10_
  - [ ] 15.3 Escribir pruebas de propiedad del Modelo 182
    - **Property 15: El Modelo 182 conserva los importes por declarado** — **Validates: Requirements 10.2, 13.9**
    - **Property 16: El CSV del Modelo 182 hace round-trip** — **Validates: Requirements 10.4**
    - **Property 17: El TXT del Modelo 182 mantiene la longitud fija y hace round-trip por posiciones** — **Validates: Requirements 10.5**
    - _Requisitos: 10.2, 10.4, 10.5_
  - [ ] 15.4 Checkpoint - Mejoras y desafío P2 completos
    - Ensure all tests pass, ask the user if questions arise.

- [ ] 16. Documentación, entregables y verificación final
  - [ ] 16.1 Escribir `src/README.md` y la copia de datos sintéticos
    - `src/README.md` (descripción y ONG ficticia, arranque abriendo `src/index.html`, pruebas abriendo `src/tests/tests.html`, publicación estática, estructura de carpetas, checklist WCAG 2.1 AA, checklist responsive 320/375/768/1024/1440 px, guion de pitch de 3 min, trazabilidad requisitos→tareas→código, aviso de datos sintéticos y textos orientativos). No modificar `Readme.md` de la raíz
    - `data/datos-sinteticos.json` (copia legible con sangría y año de referencia documentado)
    - _Requisitos: 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7_
  - [ ] 16.2 Verificación final de accesibilidad y pruebas
    - Ejecutar `src/tests/tests.html`: todas las pruebas de propiedad (≥100 iteraciones) y de ejemplo en verde y `RS.a11yCheck()` sin incidencias A/AA en todas las vistas; revisar teclado, foco, contraste, zoom 200 % y 320 px según la checklist
    - _Requisitos: 18.7, 18.8, 15.4, 15.13_
  - [ ] 16.3 Checkpoint final - Aplicación completa y verificada
    - Ensure all tests pass, ask the user if questions arise.

## Notes

- La aplicación funciona abriendo `src/index.html` con doble clic (`file://`): sin servidor, sin npm, sin build.
- Todas las tareas de pruebas son obligatorias (no hay subtareas opcionales marcadas con `*`).
- Cada tarea referencia los requisitos que cubre para mantener la trazabilidad.
- Los checkpoints aseguran validación incremental del núcleo P1 antes de abordar P2.
- Las pruebas de propiedad validan las propiedades de corrección del diseño; las de ejemplo cubren casos concretos y de borde; el Auto-chequeo cubre accesibilidad básica.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4"] },
    { "id": 3, "tasks": ["1.5"] },
    { "id": 4, "tasks": ["2.1", "3.1", "3.2", "4.1", "4.2"] },
    { "id": 5, "tasks": ["2.2", "3.3", "4.3", "5.1"] },
    { "id": 6, "tasks": ["5.2", "6.1", "6.2"] },
    { "id": 7, "tasks": ["6.3"] },
    { "id": 8, "tasks": ["7.1", "7.2"] },
    { "id": 9, "tasks": ["8.1", "8.2"] },
    { "id": 10, "tasks": ["9.1", "9.2"] },
    { "id": 11, "tasks": ["9.3"] },
    { "id": 12, "tasks": ["10.1", "10.2"] },
    { "id": 13, "tasks": ["10.3", "10.4"] },
    { "id": 14, "tasks": ["10.5"] },
    { "id": 15, "tasks": ["11.1", "11.2", "12.1"] },
    { "id": 16, "tasks": ["13.1", "14.1"] },
    { "id": 17, "tasks": ["14.2", "14.3", "15.1"] },
    { "id": 18, "tasks": ["15.2", "15.3"] },
    { "id": 19, "tasks": ["15.4"] },
    { "id": 20, "tasks": ["16.1", "16.2"] },
    { "id": 21, "tasks": ["16.3"] }
  ]
}
```
