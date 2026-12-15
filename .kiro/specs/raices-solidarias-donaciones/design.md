# Design Document

*Documento de diseño. Los encabezados estructurales exigidos por el validador de Kiro (`Design Document`, `Overview`, `Architecture`, `Components and Interfaces`, `Data Models`, `Correctness Properties`, `Error Handling`, `Testing Strategy`) se mantienen en inglés; el resto del contenido está en español de España.*

## Overview

### Propósito

La aplicación de la **Fundación Raíces Solidarias** (ONG ficticia de Zaragoza) permite a una persona Gestora mantener la ficha de la Entidad, gestionar Donantes y Donaciones, emitir certificados fiscales conforme al art. 24 de la Ley 49/2002, simular la deducción en el IRPF (art. 19) y exportar el Modelo 182. Todo se ejecuta en el navegador, en local, sin servidor.

### Decisiones de diseño fundamentales

| Decisión | Motivo | Consecuencias |
|---|---|---|
| Solo HTML5 + CSS3 + JavaScript vanilla (ES2020+) | Requisito expreso de la persona usuaria (Req 18.1, 18.2) | Sin frameworks, npm, build ni CDN. Todo el código es propio y legible. |
| Ejecución desde `file://` (doble clic en `src/index.html`) | Arranque sin herramientas (Req 18.3) | No se pueden usar ES modules ni `fetch` de ficheros locales (el navegador bloquea `file://` por CORS). |
| Scripts clásicos en orden fijo + IIFE sobre `window.RS` | Sustituye a los módulos ES bajo `file://` (Req 18.9) | Cada fichero expone su API en el Espacio de nombres global `RS`. El orden de `<script>` define las dependencias. |
| Datos sintéticos embebidos en JS | No se puede hacer `fetch` del JSON bajo `file://` (Req 14.2) | `data/datos-sinteticos.json` es una **copia entregable** legible (Req 19.7), no la fuente en runtime. |
| Enrutado por hash (`#/ruta`) | Funciona bajo `file://` sin servidor ni History API | Enlaces internos siempre `href="#/..."`. |
| Generador PDF propio (PDF 1.4) | Prohibido jsPDF y cualquier librería (Req 7.4, 7.6) | Fuentes estándar Helvetica/Helvetica-Bold, WinAnsiEncoding, texto seleccionable, paginación A4. |
| Runner de pruebas propio (`src/tests/tests.html`) | Prohibido axe-core y frameworks de test (Req 18.7, 18.8) | Mini motor de aserciones + bucle de propiedades + Auto-chequeo de accesibilidad. |

### Alcance por prioridad

- **P1 (núcleo):** Requisitos 1–7, 11–18, 20.
- **P2 (mejora/desafío):** Requisitos 8 (certificado anual), 9 (simulador IRPF), 10 (Modelo 182), 19 (parcial: pitch).

## Architecture

### Capas

El Sistema se organiza en cuatro capas con dependencias dirigidas de arriba abajo. La capa de dominio no conoce al DOM ni a `localStorage`, lo que la hace probable por propiedades.

```mermaid
graph TD
    A["Vistas (js/views/*) - una por ruta"] --> B["Componentes de interfaz (js/ui/*)"]
    A --> C["Dominio (js/domain/*) - funciones puras"]
    A --> D["Persistencia (js/store/*)"]
    B --> E["Utilidades DOM seguras (js/ui/dom.js)"]
    D --> F["localStorage del navegador"]
    C -. sin dependencias .-> C
    G["Router por hash (js/app/router.js)"] --> A
    H["Arranque (js/app/main.js)"] --> G
    H --> D
```

- **Dominio (`js/domain/`)**: funciones puras sin efectos secundarios. Validación de NIF, código postal, parseo y formateo de importes, importe en letras, cálculo IRPF y recurrencia, Impuesto sobre Sociedades informativo, agregación y serialización del Modelo 182, enmascarado, generación de PDF, codificación WinAnsi. Es la capa que concentra las pruebas de propiedad.
- **Persistencia (`js/store/`)**: lectura/escritura en `localStorage` con prefijo y versión de esquema, migraciones, carga de Datos sintéticos, exportación/importación JSON, saneado de datos importados. Mantiene el estado en memoria y emite eventos de cambio.
- **Componentes de interfaz (`js/ui/`)**: utilidades reutilizables y accesibles (creación segura de nodos, diálogo modal con `<dialog>` y gestión de foco, regiones `aria-live`, menú hamburguesa, formateo para pantalla, transformación tabla→tarjetas).
- **Vistas (`js/views/`)**: una función por ruta que recibe un contenedor y el estado, construye el DOM y conecta eventos. No acceden a `localStorage` directamente: usan el Store.

### Enrutado (router por hash)

Rutas registradas:

| Hash | Vista | Prioridad |
|---|---|---|
| `#/inicio` | Portada (misión + accesos rápidos + resumen) | P1 (Req 20) |
| `#/entidad` | Ficha de la Entidad | P1 (Req 1) |
| `#/donantes` | Listado y búsqueda de Donantes | P1 (Req 3) |
| `#/donantes/nuevo` | Alta de Donante | P1 (Req 2) |
| `#/donantes/:id` | Perfil del Donante (histórico, acciones, RGPD) | P1 (Req 3, 13) |
| `#/donantes/:id/editar` | Edición de Donante | P1 (Req 2) |
| `#/donaciones` | Histórico de Donaciones | P1 (Req 5) |
| `#/donaciones/nueva` | Registro de Donación | P1 (Req 4) |
| `#/certificados` | Emisión de certificados (individual y anual) | P1/P2 (Req 6, 8) |
| `#/certificados/:donacionId` | Vista previa del certificado individual | P1 (Req 6, 7) |
| `#/simulador` | Simulador IRPF | P2 (Req 9) |
| `#/modelo182` | Exportación Modelo 182 | P2 (Req 10) |
| `#/datos` | Gestión de datos de demostración | P1 (Req 14) |
| `#/legal/aviso` · `#/legal/privacidad` · `#/legal/cookies` | Textos legales | P1 (Req 11) |

Comportamiento del router (Req 20.1, 15.7):
- Escucha el evento `hashchange` y el `DOMContentLoaded`.
- Parsea `location.hash` en `{ruta, params}`. Ruta vacía o desconocida → `#/inicio`.
- Renderiza la vista en `<main id="contenido">`, actualiza `document.title` con «<Vista> – Fundación Raíces Solidarias», marca el enlace activo con `aria-current="page"`, mueve el foco al `<h1>` (con `tabindex="-1"`) y anuncia el cambio por una región `aria-live`.

### Orden de carga de scripts (en `src/index.html`)

El orden es la definición de dependencias (Req 18.9). Cada fichero es una IIFE que escribe en `window.RS`.

```html
<!-- 0. Núcleo del espacio de nombres -->
<script src="js/app/namespace.js"></script>
<!-- 1. Dominio (funciones puras, sin dependencias de DOM/Store) -->
<script src="js/domain/params-fiscales.js"></script>
<script src="js/domain/nif.js"></script>
<script src="js/domain/provincias.js"></script>
<script src="js/domain/importe.js"></script>
<script src="js/domain/importe-letras.js"></script>
<script src="js/domain/mascara.js"></script>
<script src="js/domain/irpf.js"></script>
<script src="js/domain/recurrencia.js"></script>
<script src="js/domain/sociedades.js"></script>
<script src="js/domain/modelo182.js"></script>
<script src="js/domain/winansi.js"></script>
<script src="js/domain/pdf.js"></script>
<!-- 2. Datos sintéticos (depende de nada del dominio salvo fechas relativas) -->
<script src="js/data/datos-sinteticos.js"></script>
<!-- 3. Persistencia -->
<script src="js/store/schema.js"></script>
<script src="js/store/store.js"></script>
<!-- 4. Componentes de interfaz -->
<script src="js/ui/dom.js"></script>
<script src="js/ui/aria-live.js"></script>
<script src="js/ui/dialog.js"></script>
<script src="js/ui/accesibilidad.js"></script>
<script src="js/ui/nav.js"></script>
<script src="js/ui/formato.js"></script>
<script src="js/ui/formulario.js"></script>
<script src="js/ui/rgpd-consentimiento.js"></script>
<!-- 5. Vistas -->
<script src="js/views/inicio.js"></script>
<script src="js/views/entidad.js"></script>
<script src="js/views/donantes.js"></script>
<script src="js/views/donante-form.js"></script>
<script src="js/views/donante-perfil.js"></script>
<script src="js/views/donaciones.js"></script>
<script src="js/views/donacion-form.js"></script>
<script src="js/views/certificado.js"></script>
<script src="js/views/certificado-anual.js"></script>
<script src="js/views/simulador.js"></script>
<script src="js/views/modelo182.js"></script>
<script src="js/views/datos.js"></script>
<script src="js/views/legal.js"></script>
<script src="js/views/rgpd.js"></script>
<!-- 6. App: router + arranque (último) -->
<script src="js/app/router.js"></script>
<script src="js/app/a11y-check.js"></script>
<script src="js/app/main.js"></script>
```

### Estructura de ficheros bajo `src/`

```
src/
  index.html                 Única página (SPA por hash). Orden de <script> y CSP.
  README.md                  Documentación del proyecto (Req 19).
  css/
    base.css                 Reset, variables (tokens de color), tipografía rem.
    layout.css               Cabecera, nav, main, footer, rejillas responsive.
    componentes.css          Botones, formularios, tablas, tarjetas, diálogo.
    temas.css                Tema normal y tema alto contraste (atributo data-tema).
    certificado.css          Estilo del certificado en pantalla.
    print.css                @media print (A4, ocultar cromo, saltos).
  js/
    app/
      namespace.js           window.RS = window.RS || {}
      router.js              Router por hash.
      a11y-check.js          Auto-chequeo de accesibilidad (RS.a11yCheck).
      main.js                Arranque: inicializa store, accesibilidad y router.
    domain/                  (funciones puras; ver orden de carga)
    data/
      datos-sinteticos.js    Datos sintéticos embebidos (fábrica relativa al año).
    store/
      schema.js              Versión de esquema, claves, validación de forma.
      store.js               Estado + localStorage + eventos + export/import.
    ui/                      (componentes accesibles)
    views/                   (una por ruta)
  tests/
    tests.html               Runner propio (abrible con doble clic).
    test-runner.js           Motor de aserciones + generadores + propiedades.
    tests-dominio.js         Suites de pruebas de dominio y round-trips.
    tests-a11y.js            Ejecuta RS.a11yCheck sobre plantillas de vista.
  assets/
    logo.svg                 (opcional) — por defecto el logo va embebido en HTML.
data/
  datos-sinteticos.json      Copia entregable legible (Req 19.7).
```

> `Readme.md` en la raíz del repositorio es el briefing del hackathon y **no** se toca (Req 19.1).

## Components and Interfaces

Todas las APIs se registran en `window.RS`. Firmas expresadas en pseudocódigo con tipos orientativos.

### Dominio

```text
RS.params = {
  IRPF: { UMBRAL: 25000 /* céntimos = 250 € */, TIPO_BAJO: 0.80,
          TIPO_RESTO: 0.40, TIPO_RESTO_RECURRENTE: 0.45,
          LIMITE_BASE_LIQUIDABLE: 0.10 },
  IS:   { TIPO: 0.40, TIPO_RECURRENTE: 0.50, LIMITE_BASE_IMPONIBLE: 0.15 },
  CLAVE_182: "A", VERSION_POLITICA: "1.0"
}   // Req 9.11 — un único módulo de parámetros fiscales

RS.nif = {
  normaliza(txt) -> string,                 // mayúsculas, sin espacios/guiones/sufijo demo
  esDemoEntidad(txt) -> bool,               // "G00000000 - FICTICIO"
  valida(txt, tipoPersona) -> {ok, tipo:"DNI"|"NIE"|"CIF", motivo?},
  letraDni(numero8) -> char,                // tabla de control DNI/NIE
  controlCif(letra, digitos7) -> char
}

RS.provincias = {
  porCodigoPostal(cp) -> {ok, codigo:"01".."52", provincia} | {ok:false}
}

RS.importe = {
  parseaEuros(txt) -> {ok, centimos:int} | {ok:false, motivo},  // coma o punto, <=2 dec, >0
  formateaEuros(centimos) -> string          // "1.234,56 €"
}

RS.importeLetras = { aLetras(centimos) -> string }   // "mil doscientos ... euros con ... céntimos"

RS.mascara = {
  nif(nif) -> string,      // "****5678A"
  email(email) -> string   // "l*****@ejemplo.org"
}

RS.irpf = {
  calcula({centimos, recurrente:bool, baseLiquidableCentimos?:int}) -> {
    baseDeduccion, tramoBajo, dedBajo, tramoResto, tipoResto, dedResto,
    deduccionTotal, costeReal, recurrenteAplicado, limiteAplicado
  }
}

RS.recurrencia = {
  totalesAnuales(donaciones, donanteId) -> Map<anio,centimos>,
  esRecurrente(totales, anioN) -> {recurrente:bool, n1, n2, n3}   // Req 9.4
}

RS.sociedades = { informa({centimos, recurrente}) -> {tipo, deduccion, limiteTexto} }

RS.modelo182 = {
  construyeRegistros(estado, ejercicio) -> {declarante, declarados:[...], incidencias:[...]},
  aCSV(resumen) -> string,     // UTF-8 + BOM, ';', decimales con coma
  parseCSV(texto) -> resumen,  // round-trip (solo para pruebas)
  aTXT(resumen) -> string,     // registros de longitud fija tipo 1 y tipo 2
  parseTXT(texto) -> resumen   // por posiciones (round-trip)
}

RS.winansi = {
  encode(str) -> Uint8Array,   // sustituye no representables por '?'
  decode(bytes) -> string
}

RS.pdf = {
  crea() -> doc,               // doc con .texto(x,y,str,{font,size}), .nuevaPagina(), .bytes()
  certificadoBlob(modeloCert) -> Blob   // compone un certificado A4 paginado
}
```

### Persistencia

```text
RS.schema = {
  PREFIJO: "rs.",
  VERSION: 1,
  CLAVES: { estado:"rs.estado.v1", a11y:"rs.a11y.v1" },
  valida(obj) -> {ok, errores:[...]}       // forma del estado importado
}

RS.store = {
  init() -> void,                          // carga o siembra Datos sintéticos
  getEstado() -> estado,                   // copia defensiva
  entidad: { get(), guarda(ficha) },
  donantes: { lista(), porId(id), crea(d), actualiza(id,d), elimina(id), anonimiza(id) },
  donaciones:{ lista(filtro?), crea(d), actualiza(id,d), elimina(id),
               siguienteCorrelativo(ejercicio) },
  certificados:{ registra(donacionId, {codigo, fechaExpedicion}) },
  export: { json() -> string, csvDonante(id) -> string },
  import: { json(texto) -> {ok, errores?} },
  reset() -> void,                         // vuelve a Datos sintéticos
  onCambio(cb) -> unsubscribe,
  modoMemoria: bool                        // true si localStorage no disponible (Req 14.12)
}
```

### Componentes de interfaz

```text
RS.dom = {
  el(tag, props?, hijos?) -> Element,      // nunca innerHTML con datos de usuario
  setText(node, str) -> void,              // textContent (Req 18.5)
  limpia(node) -> void
}
RS.ariaLive = { info(msg), alerta(msg) }   // regiones polite / assertive
RS.dialog = { abre({titulo, contenido, onConfirmar}) -> Promise }  // <dialog>, foco, Escape
RS.accesibilidad = { init(), altoContraste(on), cambiaTexto(delta), leeEnVoz(), detieneVoz() }
RS.nav = { render(rutaActiva) }            // menú hamburguesa <768px, aria-expanded
RS.formato = { tablaOTarjetas(config) }    // tabla semántica que colapsa a tarjetas
RS.formulario = {                          // patrón de formulario accesible común (Req 15.11)
  campo({id, etiqueta, tipo?, valor?, obligatorio?, ayuda?, opciones?, atributos?, completo?})
     -> {id, etiqueta, nodo, control, error, ayuda},   // label for/id, «(obligatorio)», aria-required
  valor(campo), resumen(), limpiaErrores(campos, resumen),
  muestraErrores([{campo, mensaje}], resumen, {prefijo?}), // aria-invalid, aria-describedby,
                                                         // resumen con enlaces, aria-live, foco
  marcaError(campo, msg), quitaError(campo), esEmail(txt)
}
RS.consentimiento = {                      // capa RGPD + casilla reutilizables (Req 12)
  version(), textoCasilla(version?), MENSAJE_ERROR, RUTA_PRIVACIDAD,
  capaInformativa({entidad?}) -> Element,  // responsable, finalidad, base jurídica,
                                           // destinatarios, derechos, enlace a #/legal/privacidad
  crea({id?, entidad?, leyenda?}) -> {nodo, campo, marcado(), valida(), registro(ahora?), reinicia()},
     // casilla siempre desmarcada al crearse; «campo» es compatible con RS.formulario,
     // valida() -> [{campo, mensaje}] para muestraErrores
  registro(marcado, ahora?) -> {aceptado:true, fecha:ISO 8601, version} | null,
  esVigente(registro) -> bool, fechaHora(iso) -> "dd/mm/aaaa hh:mm", describe(registro) -> string
}
// Marca de tiempo única: la genera RS.consentimiento.registro() al enviar y el Store la
// conserva (solo crea otra si la recibida no es ISO 8601 o si recibe `true`).
```

### Vistas

Cada vista expone `RS.views.<nombre>(contenedor, params)` y devuelve el foco inicial. El router las invoca. Las vistas construyen el DOM con `RS.dom`, formatean con `RS.formato`/dominio y escriben/leen mediante `RS.store`.

## Data Models

### Estado persistido (`rs.estado.v1`)

```text
Estado {
  version: 1,
  entidad: Entidad,
  donantes: Donante[],
  donaciones: Donacion[],
  contadores: { certificadoPorEjercicio: { [anio]: int }, anonimo: int }
}

Entidad {
  denominacion, nif,          // nif = "G00000000 - FICTICIO" (valor reservado demo)
  mision,                      // texto para la Portada (Req 1.10, 20.2)
  direccion, cp, localidad, provincia, email,
  inscripcion,                 // "RF-ARA-0000-FICTICIO"
  firmanteNombre, firmanteCargo,
  regimenLey49: true,
  esDemo: true
}

Donante {
  id: string (uuid-like),
  tipoPersona: "fisica" | "juridica",
  // física:
  nombre?, apellido1?, apellido2?,
  // jurídica:
  razonSocial?,
  nif,                         // normalizado (mayúsculas, sin espacios/guiones)
  direccion, cp, localidad, provincia, email,
  fechaAlta: ISO8601,
  consentimiento: { aceptado: true, fecha: ISO8601, version: "1.0" },
  esDemo: bool,
  anonimizado: bool            // true tras anonimizar (Req 13)
}

Donacion {
  id: string,
  registro: "AAAA-NNNN",       // correlativo por ejercicio (Req 4.10)
  donanteId: string,
  fechaISO: "AAAA-MM-DD",
  centimos: int,               // entero de céntimos (Req 4.7)
  formaPago: "transferencia"|"tarjeta"|"bizum"|"domiciliacion",
  recurrente: bool,            // marca descriptiva (Req 4.1)
  destino: string,             // por defecto "Fines generales..." (Req 4.3)
  observaciones?: string,
  consentimiento: { aceptado:true, fecha:ISO8601, version:"1.0" },
  certificado?: { codigo: "CERT-AAAA-NNNN", fechaExpedicion: ISO8601 },
  esDemo: bool
}
```

### Esquema de `localStorage`

- Prefijo `rs.`; versión en la clave (`rs.estado.v1`) y en `estado.version` (Req 14.1).
- `rs.a11y.v1`: `{ altoContraste: bool, escalaTexto: 100..200 }` (Req 16.4).
- Migración: si se encuentra una versión anterior, `RS.store.init()` intenta migrar; si no puede, ofrece restablecer sin borrar hasta confirmar (Req 14.13).
- Si `localStorage` lanza (no disponible/lleno), el Store entra en `modoMemoria` y avisa (Req 14.12).

### Modelo del certificado (entrada del Generador PDF y de la vista)

```text
ModeloCertificado {
  tipo: "individual" | "anual",
  entidad: Entidad,
  donante: Donante,
  codigo, lugar:"Zaragoza", fechaExpedicion,
  // individual:
  donacion?: {fechaTexto, importeCifras, importeLetras, formaPago, destino},
  // anual:
  ejercicio?, filas?: [{fechaTexto, importeCifras, formaPago}],
  totalCifras?, totalLetras?,
  esDemo: bool                 // marca "DOCUMENTO DE DEMOSTRACIÓN"
}
```

### Algoritmos de dominio (pseudocódigo)

**Validación de DNI/NIE/CIF (Req 2.7).**

```text
TABLA_DNI = "TRWAGMYFPDXBNJZSQVHLCKE"
letraDni(n) = TABLA_DNI[n mod 23]

valida(txt, tipo):
  s = normaliza(txt)
  si esDemoEntidad(txt): s = "G00000000"      // valor reservado (Req 1.9)
  si tipo == "fisica":
     si s cumple /^[0-9]{8}[A-Z]$/:            // DNI
        ok = (s[8] == letraDni(int(s[0..7])))
        -> {ok, tipo:"DNI", motivo: ok?_:"Letra de control incorrecta"}
     si s cumple /^[XYZ][0-9]{7}[A-Z]$/:       // NIE
        pref = {X:0,Y:1,Z:2}[s[0]]
        ok = (s[8] == letraDni(int(pref + s[1..7])))
        -> {ok, tipo:"NIE", ...}
     si no -> {ok:false, motivo:"Formato incorrecto"}
  si tipo == "juridica":                       // CIF
     si s cumple /^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/:
        pares   = suma de dígitos en posiciones pares (2,4,6)
        impares = suma de (dígito*2 -> sumaDigitos) en posiciones impares (1,3,5,7)
        c = (10 - (pares+impares) mod 10) mod 10
        control = (letra en "JABCDEFGHI" si organizacion usa letra) o dígito c
        ok = s[8] coincide con dígito c o con su letra equivalente
        -> {ok, tipo:"CIF", ...}
     si no -> {ok:false, motivo:"Formato incorrecto"}
```

**Normalización de NIF (Req 2.13).** Quitar sufijo ` - FICTICIO`, pasar a mayúsculas, eliminar espacios y guiones: idempotente.

**Código postal → provincia (Req 2.10/2.11).** `cp` debe ser `/^[0-9]{5}$/` y `prefijo = cp[0..1]` en `01..52`; devuelve la provincia de la tabla de 52 entradas.

**Parseo de importe a céntimos (Req 4.7).**

```text
parseaEuros(txt):
  t = trim(txt)
  si t vacío o contiene caracteres no [0-9 . , ] -> error
  normaliza separador: último de ',' o '.' = decimal; el resto son miles y se eliminan
  separa parte entera y hasta 2 decimales; si hay >2 decimales -> error
  centimos = entero*100 + decimales(2)
  si centimos <= 0 -> error
  -> {ok, centimos}
```

**Formato español (Req 4.12/6.5).** `formateaEuros(c)`: signo, miles con `.`, decimal con `,`, 2 decimales, sufijo ` €`. Inverso exacto de `parseaEuros` para valores formateados por el propio sistema.

**Importe en letras (Req 6.5).** Conversión por grupos (unidades, decenas con casos 16–29, centenas con «cien»/«ciento», miles, millones), concordancia «un/una» no aplica (euros masculino), formato «<letras> euros con <letras> céntimos» o «… euros» si céntimos = 0. Para la prueba se implementa un parser inverso de respaldo (model-based / round-trip).

**Cálculo IRPF art. 19.1 (Req 9.3/9.7).**

```text
calcula({centimos c, recurrente, baseLiquidableCentimos b?}):
  base = (b definido) ? min(c, floor(b * 0.10)) : c   // límite 10% base liquidable
  tramoBajo  = min(base, 25000)                        // 250 € en céntimos
  dedBajo    = round(tramoBajo * 0.80)
  tramoResto = max(base - 25000, 0)
  tipoResto  = recurrente ? 0.45 : 0.40
  dedResto   = round(tramoResto * tipoResto)
  deduccionTotal = dedBajo + dedResto
  costeReal  = c - deduccionTotal
  -> desglose completo, limiteAplicado = (b definido y base < c)
```

**Recurrencia N-1/N-2/N-3 (Req 9.4).**

```text
esRecurrente(totales, N):
  n1=totales[N-1]||0; n2=totales[N-2]||0; n3=totales[N-3]||0
  recurrente = n1>0 && n2>0 && n1>=n2 && n2>=n3
  -> {recurrente, n1, n2, n3}
```

**Impuesto sobre Sociedades informativo (Req 9.8).** Persona jurídica: tipo 40 % (50 % si recurrente), límite 15 % de la base imponible; solo texto informativo.

**Modelo 182 (Req 10).**

```text
construyeRegistros(estado, ejercicio):
  por cada donante con donaciones en ejercicio y no anonimizado:
     total = suma centimos
     si falta NIF o CP válido -> incidencia (excluir)
     declarado = { nif: 9 chars (demo -> "G00000000"), nombreApellidos|razonSocial,
                   provincia: cp[0..1], clave:"A", porcentaje: tipoIRPF/IS aplicable,
                   total, naturaleza:"F"|"J", recurrencia: esRecurrente?"1":"2" }
  declarante = { nif entidad 9 chars, denominacion, ejercicio }
  -> {declarante, declarados, incidencias}

aCSV: BOM + cabecera + filas con ';' y decimales con ','  (orientativo)
aTXT: tipo-1 declarante + tipo-2 por declarado, longitud fija L, numéricos a la
      derecha con ceros y alfanuméricos a la izquierda con espacios (orientativo)
```

El TXT es **orientativo**: su diseño de registro es una aproximación didáctica del Modelo 182 y debe validarse contra el diseño oficial vigente de la AEAT antes de cualquier uso real (Req 10.10). Las posiciones y longitudes se documentan en `js/domain/modelo182.js`.

**Generador PDF (Req 7.4/7.6).**

```text
doc = crea():
  objetos = []            // catálogo, páginas, página(s), fuentes, contenidos
  pagina actual con stream de contenido en puntos (1 pt = 1/72")
  A4 = 595 x 842 pt; margen = 42.5 pt (~15 mm); cursorY desde arriba
texto(str, {font, size}):
  si cursorY < margen -> nuevaPagina()
  escribe "BT /F<font> <size> Tf <x> <y> Td (<escapeWinAnsi(str)>) Tj ET"
bytes():
  cabecera "%PDF-1.4" + objetos numerados + tabla xref + trailer + startxref
  fuentes: /Helvetica y /Helvetica-Bold (Type1 estándar), /Encoding WinAnsiEncoding
escapeWinAnsi(str): winansi.encode -> escapa '(' ')' '\' y bytes > 0x7E como \ddd octal
```

### Renderizado seguro (Req 18.5)

- `RS.dom.el` crea elementos y asigna atributos conocidos; el texto siempre vía `textContent`/`createTextNode`. **Nunca** `innerHTML`/`insertAdjacentHTML` con datos de Donante, Donación o importados.
- El único HTML “de plantilla” permitido es estático y sin interpolación de datos de usuario.
- CSP en `<meta>`: `default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'` (Req 18.10).

### Patrones accesibles

- **Diálogo modal**: elemento `<dialog>` con `aria-labelledby`; `showModal()`; foco al primer control; trampa de foco natural del `<dialog>`; cierre con Escape; al cerrar, foco al disparador (Req 15.8). Usado en eliminar donación, restablecer datos, suprimir/anonimizar (con confirmación escribiendo «CONFIRMAR», Req 13.7) y textos legales.
- **Menú hamburguesa (<768px)**: botón con nombre accesible, `aria-expanded`, `aria-controls`; cierre con Escape y foco de vuelta al botón (Req 17.3).
- **Regiones aria-live**: una `polite` para recuentos y confirmaciones; una `assertive` para errores graves (Req 3.7, 4.10, 7.7, 9.6).
- **Tablas → tarjetas**: la misma estructura semántica (`<table>` con `<caption>`, `<th scope>`); en <768px, CSS convierte filas en tarjetas apilables con la etiqueta de cada dato mediante `data-label` y `::before` (Req 17.4).
- **Enlace «Saltar al contenido»**, único `<h1>` por vista, foco al `<h1>` al cambiar de vista, `aria-current="page"` en nav.

### Paleta de colores y contraste

Tema normal (sobre fondo claro):

| Token | Color | Sobre | Ratio | Uso |
|---|---|---|---|---|
| `--fondo` | `#FFFFFF` | — | — | Fondo de página |
| `--texto` | `#1A1A1A` | `#FFFFFF` | ~16,1:1 | Texto normal (≥4,5:1 ✔) |
| `--primario` | `#1B5E3A` (verde raíces) | `#FFFFFF` | ~5,7:1 | Texto/botón primario (≥4,5:1 ✔) |
| `--primario-texto` | `#FFFFFF` | `#1B5E3A` | ~5,7:1 | Texto sobre botón primario ✔ |
| `--foco` | `#0B5FFF` | `#FFFFFF` | ~4,9:1 | Contorno `:focus-visible` ≥3 px (≥3:1 ✔) |
| `--error` | `#B00020` | `#FFFFFF` | ~6,9:1 | Texto de error ✔ |

Tema alto contraste (`data-tema="alto-contraste"`, objetivo ≥7:1, Req 16.2):

| Token | Color | Sobre | Ratio |
|---|---|---|---|
| `--fondo` | `#000000` | — | — |
| `--texto` | `#FFFFFF` | `#000000` | 21:1 |
| `--primario` | `#FFEB3B` | `#000000` | ~19,6:1 |
| `--foco` | `#00E5FF` | `#000000` | ~16:1 |
| `--error` | `#FF6E6E` | `#000000` | ~8,9:1 |

Tipografía y espaciado en `rem`/`%`/`fr`; escala de texto 100–200 % mediante `font-size` en `:root` (Req 16.3, 17.7). `prefers-reduced-motion: reduce` desactiva transiciones (Req 15.14).

### `@media print` (Req 7.3)

Oculta `header`, `nav`, `footer`, Barra de accesibilidad y botones; `@page { size: A4; margin: 15mm }`; texto negro sobre blanco; `break-inside: avoid` en bloques de firma; muestra solo el `.certificado`.

### Datos sintéticos (Req 14.3–14.7)

Fábrica `RS.datos.iniciales(anioRef = añoActual)` que genera:

- **Entidad**: la ficha ficticia de la Portada (misión de huertos comunitarios en Zaragoza).
- **5 Donantes** (todos `esDemo:true`):
  1. Lucía Ejemplo Ficticia (física) — **recurrente**: donaciones en `anioRef-2`, `anioRef-1`, `anioRef` con totales no decrecientes (p. ej. 200 €, 300 €, 300 €) → el Simulador le aplica 45 % en `anioRef` (Req 14.4).
  2. Marcos Prueba Inventado (física).
  3. Nadia Muestra Ficticia (física).
  4. Semillas Imaginarias S. L. (jurídica, CIF válido).
  5. Hortensio Demo Ejemplo (física).
- **10 Donaciones** con fechas relativas a `anioRef`, al menos una de cada forma de pago y al menos una marcada como recurrente (Req 14.5), correlativos `AAAA-NNNN`.
- NIF ficticios con carácter de control válido; emails en `example.org`/`example.com`; direcciones inexistentes; CP `500xx` (Zaragoza).

`data/datos-sinteticos.json` es la copia entregable con `anioRef` fijado y documentado (Req 19.7).

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe cumplirse en todas las ejecuciones válidas del sistema: una afirmación formal sobre lo que el sistema debe hacer. Las propiedades son el puente entre la especificación legible por personas y las garantías de corrección verificables por máquina.*

Estas propiedades se implementan como pruebas de propiedad en el Runner propio (`src/tests/`), generando ≥100 entradas aleatorias por propiedad. Se centran en la capa de dominio (funciones puras).

### Property 1: La letra de control del DNI/NIE se valida de forma exacta

*Para todo* número de 8 dígitos, el validador acepta el NIF formado con su letra de control correcta (según la tabla `TRWAGMYFPDXBNJZSQVHLCKE`) y rechaza el mismo número con cualquiera de las otras 22 letras; análogamente para NIE con prefijo X/Y/Z.

**Validates: Requirements 2.7**

### Property 2: La validación de CIF comprueba el carácter de control

*Para todo* CIF generado con letra de organización válida, 7 dígitos y su carácter de control calculado, el validador lo acepta y rechaza el mismo CIF con un carácter de control distinto.

**Validates: Requirements 2.7**

### Property 3: La normalización de NIF es idempotente

*Para toda* cadena, normalizar el NIF una vez produce el mismo resultado que normalizarlo dos veces, y el resultado no contiene espacios, guiones, minúsculas ni el Sufijo de demostración.

**Validates: Requirements 2.13**

### Property 4: NIF equivalentes se detectan como duplicados

*Para todo* NIF y cualquier reescritura suya con espacios, guiones o cambios de mayúsculas/minúsculas, la detección de duplicados los considera el mismo NIF.

**Validates: Requirements 2.9**

### Property 5: El código postal determina la provincia

*Para todo* código postal de 5 dígitos cuyo prefijo esté en `01`–`52`, la provincia propuesta coincide con la tabla oficial; cualquier longitud distinta de 5 o prefijo `00` o `53`–`99` se rechaza.

**Validates: Requirements 2.10, 2.11**

### Property 6: El enmascarado conserva solo la cola visible

*Para todo* NIF válido, el NIF enmascarado muestra exactamente los 4 últimos dígitos y el carácter de control y sustituye el resto por asteriscos; *para todo* email válido, el email enmascarado muestra el primer carácter del usuario, asteriscos y el dominio completo.

**Validates: Requirements 3.2, 3.3**

### Property 7: La búsqueda encuentra por NIF completo aunque se muestre enmascarado

*Para todo* Donante del listado, buscar por su NIF completo normalizado lo devuelve en los resultados aunque en pantalla aparezca enmascarado.

**Validates: Requirements 3.6**

### Property 8: El importe hace round-trip entre céntimos y texto español

*Para todo* importe en céntimos mayor que 0, formatearlo al estilo español y volver a parsearlo devuelve el mismo número de céntimos; además, el mismo valor escrito con coma o con punto decimal se parsea al mismo número de céntimos.

**Validates: Requirements 4.7, 4.12, 6.5**

### Property 9: El parser de importe rechaza entradas inválidas

*Para toda* entrada vacía, no numérica, menor o igual que 0 o con más de 2 decimales, el parser de importe devuelve error y no produce céntimos.

**Validates: Requirements 4.6**

### Property 10: El importe en letras hace round-trip

*Para todo* importe en el rango `[0, 999.999,99] €`, convertirlo a letras en español y volver a interpretarlo con el parser inverso de respaldo reproduce el importe original.

**Validates: Requirements 6.5**

### Property 11: La deducción del IRPF sigue la fórmula del art. 19.1

*Para toda* base de deducción mayor o igual que 0 y para cada condición de recurrencia, la deducción total es igual a `0,80 × min(base, 250 €) + tipo × max(base − 250 €, 0)`, con `tipo = 0,45` si el Donante es recurrente y `0,40` en caso contrario, y nunca supera la base.

**Validates: Requirements 9.3**

### Property 12: La deducción del IRPF es monótona no decreciente en la base

*Para todo* par de bases `b1 ≤ b2` con la misma condición de recurrencia, la deducción calculada para `b1` es menor o igual que la calculada para `b2`.

**Validates: Requirements 9.3**

### Property 13: El límite del 10 % de la base liquidable se aplica correctamente

*Para todo* importe donado y base liquidable, si se indica la base liquidable, la base de deducción empleada es `min(importe, 10 % de la base liquidable)` y se señala que se ha aplicado el límite cuando corresponde.

**Validates: Requirements 9.7**

### Property 14: La detección de Donante recurrente respeta la regla N-1/N-2/N-3

*Para todo* historial de Donaciones de un Donante, el predicado de recurrencia para el Ejercicio N es verdadero exactamente cuando `total(N−1) > 0`, `total(N−2) > 0`, `total(N−1) ≥ total(N−2)` y `total(N−2) ≥ total(N−3)` (con 0 si no hubo Donaciones).

**Validates: Requirements 9.4**

### Property 15: El Modelo 182 conserva los importes por declarado

*Para todo* conjunto de Donaciones de un Ejercicio, el importe total de cada declarado es igual a la suma de sus Donaciones y el número de declarados es igual al número de Donantes distintos con datos completos y no anonimizados.

**Validates: Requirements 10.2, 13.9**

### Property 16: El CSV del Modelo 182 hace round-trip

*Para toda* lista de registros del Modelo 182, parsear el CSV generado reproduce los mismos registros.

**Validates: Requirements 10.4**

### Property 17: El TXT del Modelo 182 mantiene la longitud fija y hace round-trip por posiciones

*Para todo* conjunto de registros, cada línea del TXT mide exactamente la longitud de registro definida y extraer los campos por posición reproduce los valores de cada registro.

**Validates: Requirements 10.5**

### Property 18: La codificación WinAnsi hace round-trip

*Para toda* cadena compuesta por caracteres representables en WinAnsiEncoding, codificar y luego decodificar reproduce la cadena; cualquier carácter no representable se sustituye por `?`.

**Validates: Requirements 7.6, 7.9**

### Property 19: El PDF generado tiene estructura válida

*Para todo* certificado, los bytes del PDF generado empiezan por `%PDF-1.4` y su tabla `xref` contiene tantas entradas como objetos declarados en el documento.

**Validates: Requirements 7.4, 7.6**

### Property 20: La exportación e importación JSON hacen round-trip

*Para todo* estado válido del Sistema, exportarlo a JSON y volver a importarlo reproduce el mismo estado; *para todo* texto que no sea JSON válido o no cumpla el esquema, la importación lo rechaza sin modificar el estado existente.

**Validates: Requirements 14.1, 14.11, 13.2**

### Property 21: El renderizado de texto nunca interpreta HTML

*Para toda* cadena (incluidas las que contienen `<`, `>`, `&` o comillas), tras asignarla con `RS.dom.setText`, el nodo tiene esa cadena como `textContent` y no crea elementos hijos.

**Validates: Requirements 18.5**

### Property 22: El correlativo de registro por Ejercicio es único y creciente

*Para todo* conjunto de Donaciones de un Ejercicio, el siguiente correlativo generado es mayor que todos los existentes de ese Ejercicio y no se repite.

**Validates: Requirements 4.10**

## Error Handling

| Situación | Requisito | Tratamiento |
|---|---|---|
| Campos obligatorios vacíos (ficha, donante, donación) | 1.5, 2.x, 4.6, 4.8 | `aria-invalid="true"`, mensaje asociado por `aria-describedby`, foco al primer campo erróneo, resumen por `aria-live`. No se guarda. |
| NIF inválido o control incorrecto | 2.8, 1.6 | Mensaje específico (formato vs. control) junto al campo y anunciado. |
| NIF duplicado | 2.9 | Se impide el alta e informa de que ya está registrado. |
| CP fuera de rango | 2.10 | Error en el campo CP; no autocompleta provincia. |
| Importe/fecha inválidos | 4.6, 4.8 | Error en el campo correspondiente. |
| Consentimiento sin marcar | 12.4 | Se impide el envío; error asociado a la casilla y anunciado. |
| Falta dato del art. 24 al emitir certificado | 6.12 | Se impide la generación, se indica qué falta y se ofrece enlace para completarlo. |
| Fallo del Generador PDF | 7.7 | Aviso en `aria-live="assertive"` y sugerencia de usar «Imprimir». |
| Carácter no representable en PDF | 7.9 | Sustitución por `?`, la generación continúa. |
| `localStorage` no disponible/lleno | 14.12 | Modo memoria; aviso de que los cambios no se conservarán. |
| JSON importado inválido o fuera de esquema | 14.11 | Se rechaza sin tocar los datos; se muestra el motivo. |
| Esquema antiguo en `localStorage` | 14.13 | Migración; si no es posible, ofrecer restablecer sin borrar hasta confirmar. |
| Modelo 182 con datos incompletos | 10.7 | El Donante se lista como incidencia y se excluye de la exportación. |
| Donante anonimizado en certificado/182 | 13.9 | Se impide e informa del motivo. |
| Ruta desconocida en el hash | 20.1 | Redirección a la Portada. |

Toda entrada de persona usuaria se trata como texto (sin `innerHTML`). Los datos importados se validan con `RS.schema.valida` y se sanean antes de guardarse (Req 18.6).

## Testing Strategy

### Enfoque dual

- **Pruebas de propiedad** (Runner propio, ≥100 iteraciones por propiedad): cubren las 22 propiedades de corrección sobre la capa de dominio (funciones puras). El Runner incluye generadores propios (enteros, cadenas, NIF válidos/ inválidos, historiales de donaciones, estados).
- **Pruebas de ejemplo**: casos concretos y de borde no universales (mensajes de error, textos legales con versión, avisos orientativos, Portada con accesos rápidos, cálculo IRPF con ejemplos de la AEAT, importe en letras con casos conocidos como «cien», «veintiuno», «1.000.000»).
- **Auto-chequeo de accesibilidad** (`RS.a11yCheck`): sobre el DOM de cada vista renderizada en `tests.html`, lista imágenes sin `alt`, campos sin `<label>`, botones/enlaces sin nombre accesible, múltiples `<h1>` y saltos de encabezado. La prueba falla si hay incidencias de nivel A/AA detectables (Req 18.8).
- **Verificación manual WCAG 2.1 AA**: checklist en `src/README.md` (teclado, foco visible, contraste, zoom 200 %, 320 px, lector de pantalla, alto contraste, lectura en voz alta).

### Runner propio

`src/tests/test-runner.js` expone:

```text
RS.test.suite(nombre, fn)
RS.test.it(nombre, fn)                 // aserciones: eq, ok, throws, close
RS.test.prop(nombre, gen, fn, n=100)   // ejecuta n entradas; en fallo muestra el contraejemplo
RS.test.gen = { int, nat, centimos, texto, nif, historialDonaciones, estado, ... }
```

`src/tests/tests.html` carga el dominio y las suites, ejecuta todo al abrir y muestra, en una lista accesible y en una región `aria-live`, el total de pruebas, las pasadas y las fallidas (con su contraejemplo). Abrible con doble clic (`file://`).

### Configuración de las pruebas de propiedad

- Mínimo 100 iteraciones por propiedad.
- Cada prueba de propiedad se etiqueta con un comentario: **Feature: raices-solidarias-donaciones, Property {n}: {texto}**.
- Cada propiedad de corrección se implementa con **una** prueba de propiedad.
- En caso de fallo, el Runner reduce/mostrará el contraejemplo generado.

### Por qué no se usa una librería de PBT

El stack obligatorio prohíbe dependencias externas. El Runner implementa la generación aleatoria y el bucle de propiedades con JavaScript vanilla; es suficiente para las propiedades de dominio definidas y mantiene el requisito de «sin librerías».

## Trazabilidad requisito → módulo

| Requisito | Módulos principales |
|---|---|
| 1 Ficha Entidad | `views/entidad.js`, `store/store.js`, `domain/nif.js` |
| 2 Alta/edición Donante | `views/donante-form.js`, `domain/nif.js`, `domain/provincias.js` |
| 3 Listado/búsqueda/máscara | `views/donantes.js`, `domain/mascara.js` |
| 4 Registro Donación | `views/donacion-form.js`, `domain/importe.js`, `store/store.js` |
| 5 Histórico | `views/donaciones.js`, `ui/formato.js` |
| 6 Certificado individual | `views/certificado.js`, `domain/importe-letras.js` |
| 7 Imprimir/PDF | `css/print.css`, `domain/pdf.js`, `domain/winansi.js` |
| 8 Certificado anual | `views/certificado-anual.js`, `domain/pdf.js` |
| 9 Simulador IRPF | `views/simulador.js`, `domain/irpf.js`, `domain/recurrencia.js`, `domain/sociedades.js` |
| 10 Modelo 182 | `views/modelo182.js`, `domain/modelo182.js` |
| 11 Legales/footer | `views/legal.js`, `ui/dialog.js` |
| 12 Consentimiento | `ui/rgpd-consentimiento.js`, `views/donante-form.js`, `views/donacion-form.js`, `domain/params-fiscales.js` |
| 13 Derechos RGPD | `views/rgpd.js`, `store/store.js` |
| 14 Persistencia/datos | `store/*`, `data/datos-sinteticos.js` |
| 15 Accesibilidad | `ui/*`, `app/router.js`, `app/a11y-check.js`, `css/*` |
| 16 Barra accesibilidad | `ui/accesibilidad.js` |
| 17 Responsive | `css/layout.css`, `ui/nav.js`, `ui/formato.js` |
| 18 Seguridad/calidad | `ui/dom.js`, `store/schema.js`, `tests/*`, `index.html` (CSP, orden scripts) |
| 19 Documentación | `src/README.md`, `data/datos-sinteticos.json` |
| 20 Portada/identidad | `views/inicio.js`, `data/datos-sinteticos.js` |
