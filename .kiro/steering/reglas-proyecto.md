---
inclusion: always
---

# Reglas del Proyecto

## Idioma

- Todo el código visible para el usuario, los textos de interfaz, la documentación, las especificaciones (`requirements.md`, `design.md`, `tasks.md`) y los comentarios deben estar en español de España.

## Accesibilidad (WCAG 2.1 AA)

- Etiqueta `<html lang="es">` y jerarquía semántica estricta (`<header>`, `<main>`, `<nav>`, `<footer>`, `<h1>` a `<h3>`).
- Navegación 100 % operativa con teclado y estilos `:focus-visible` claramente visibles.
- Contraste mínimo de 4,5:1 entre texto y fondo.
- Todos los campos de formulario deben tener un `<label>` asociado explícitamente (`for`/`id`), mensajes de error accesibles (`aria-live`) y atributos `alt` descriptivos en imágenes e iconos.
- Incluir un botón de accesibilidad en la cabecera para activar el modo Alto Contraste y el tamaño de fuente ampliado.

## Diseño responsive (Mobile-First)

- Diseño fluido desde 320 px de ancho hasta escritorio (1440 px) sin scroll horizontal (`overflow-x: hidden`).
- Áreas táctiles (botones y enlaces) de al menos 44 × 44 px.
- Tablas responsivas que se adapten a móvil (con scroll horizontal controlado o transformación a tarjetas en pantallas < 768 px).

## Protección de datos y seguridad

- Cumplimiento estricto de RGPD, LOPDGDD y LSSI.
- Prohibido incluir contraseñas, API keys o datos reales. Todos los datos de prueba deben ser 100 % sintéticos y ficticios.
