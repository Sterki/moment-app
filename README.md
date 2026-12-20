# Moment

SPA de cuentas atrás con Nuxt 3, Vue 3, TypeScript y CSS propio. Sin backend ni rutas adicionales.

## Desarrollo

```sh
npm install
npm run dev
```

Para probar desde un iPhone en la misma red, usa la dirección de red que muestra Nuxt (por ejemplo `http://192.168.x.x:3000`). Los identificadores funcionan también en HTTP local. Los scripts de producción usan `.nuxt-production` para no sobrescribir los archivos temporales del servidor de desarrollo.

## Validación y publicación estática

```sh
npm run typecheck
npm run generate
```

Publica `.output/public` en cualquier hosting estático.

## Estructura

- `app.vue`: composición de la pantalla, filtros y selección.
- `components/EventCard.vue`: tarjeta de evento.
- `components/EventModal.vue`: formulario nativo con validación y diálogo accesible.
- `composables/useEvents.ts`: carga, validación, persistencia y reloj compartido.
- `components/CategoryManager.vue`: creación y edición con vista previa, colores y selector de símbolos.
- `components/CategorySymbol.vue`: representación común de iconos y emojis.
- `composables/useCategories.ts`: categorías y persistencia independiente.
- `types/event.ts`: modelo del evento y funciones de fechas.
- `types/category.ts` y `types/symbols.ts`: categorías, paleta y catálogo de símbolos.
- `assets/css/main.css`: diseño adaptable, transiciones y movimiento reducido.

Los eventos se guardan en IndexedDB, en la base de datos `moment`, dentro del almacén `events`. Los ejemplos se crean solo en la primera visita. El usuario puede crear, editar, eliminar, marcar favoritos, buscar, filtrar y ordenar. Las fechas se introducen en hora local y se almacenan como ISO. Los eventos vencidos aparecen en Pasados. No hay sincronización entre dispositivos; borrar los datos del navegador elimina los eventos. La aplicación muestra un aviso si el almacenamiento falla. Google Fonts es opcional: el diseño incluye fuentes de reserva.

## Categorías personalizadas

Usa **Personalizar categorías**, encima de los filtros o dentro del formulario de un evento. Puedes crear categorías y editar las existentes, eligiendo nombre, seis colores, 24 iconos de Lucide o 12 emojis. La vista previa cambia al seleccionar. Los nombres vacíos o duplicados no se aceptan. Las ediciones conservan el identificador de la categoría y actualizan todos sus eventos sin cambiar sus fechas ni datos.

Las categorías se guardan en el almacén `categories` de IndexedDB. Al abrir esta versión por primera vez se migran automáticamente los datos antiguos de `moment.events.v1` y `moment.categories.v1`; sus originales en `localStorage` no se borran ni modifican.

## Persistencia y comprobación

IndexedDB usa la base de datos `moment` (versión 1) y los almacenes `events`, `categories` y `meta`. Cada cambio escribe únicamente su registro; los cambios de favorito y la comprobación de nombres de categoría se realizan dentro de una transacción. Se confirma el guardado solo con `transaction.complete`, y los formularios permanecen abiertos ante un error o aborto.

La migración de las dos listas antiguas y el marcador `initialized` se guardan en una única transacción. Las listas vacías se respetan. Si los datos antiguos no se pueden leer o validar, la migración se aborta y se muestra un aviso, sin crear ejemplos ni modificar los originales. Se puede leer una copia `.backup` de la versión anterior, si existe. Después de migrar, IndexedDB es la fuente de datos: no se vuelven a importar datos antiguos al vaciar la lista. Los ejemplos solo se crean para una instalación nueva.

Las vistas se actualizan mediante BroadcastChannel, al volver a primer plano y mediante `pageshow`. Se solicita almacenamiento persistente como protección adicional, pero el navegador puede rechazarlo. IndexedDB no es una copia de seguridad externa: borrar los datos del sitio puede eliminarlo. No hay copia en servidor ni sincronización entre dispositivos. Navegación privada, otra dirección (incluido HTTP frente a HTTPS), otro navegador o la app de pantalla de inicio pueden usar almacenes diferentes.

Pruebas (Node 22.6+; la prueba de Chrome usa un perfil temporal aislado y admite `CHROME_BIN`):

```sh
node --experimental-strip-types --test tests/localStore.test.mjs
npm run generate
node tests/storage-browser.mjs
```

Comprueban migración intacta, reinicio completo del navegador, escrituras simultáneas entre pestañas, transacciones abortadas después de que una petición haya tenido éxito, reintento de categorías y persistencia de listas vacías.

Para la comprobación adicional con WebKit y tamaño de iPhone, instala Playwright y su navegador WebKit en el entorno de pruebas y ejecuta `node tests/storage-webkit.mjs`. Admite `PLAYWRIGHT_MODULE` para una instalación externa y `WEBKIT_EXECUTABLE` para un ejecutable personalizado. Esta prueba incluye la reversión de una migración inválida. La emulación de WebKit no sustituye una prueba final en un iPhone real.

## Momento destacado

El bloque superior muestra el evento futuro más cercano por fecha y hora, sin prioridad de favoritos e independientemente de los filtros de tarjetas. Al llegar su hora, pasa al siguiente evento pendiente. Usa el color y símbolo de su categoría, fecha y hora locales y una cuenta atrás adaptable a móvil.

La prueba `node tests/featured-webkit.mjs` (con el mismo entorno Playwright/WebKit) comprueba la prioridad cronológica frente a favoritos, independencia de filtros, relevo al vencer, estado vacío y tamaños de móvil y escritorio.

## Apariencia y emojis

El botón **Apariencia**, junto a Crear evento, permite elegir entre seis fondos (Original, Amanecer, Lavanda, Océano, Bosque y Noche), un color liso y tres opciones de movimiento: ninguno, luz suave o destellos. La vista previa afecta a la página sin guardar; Cancelar la revierte y Guardar espera a que termine la escritura. Restablecer prepara los valores originales y requiere Guardar para persistirlos.

Las preferencias se guardan por separado en `meta`, clave `appearance.v1`, dentro de IndexedDB. No cambia la versión de la base de datos ni los registros de eventos o categorías. Se sincronizan entre pestañas compatibles mediante BroadcastChannel. Cada fondo define una paleta común para las tarjetas, el destacado, los botones y controles. Las categorías conservan su identidad en el icono y en una franja de color. Noche y los colores personalizados oscuros adaptan también el contraste. Los efectos usan pocos elementos y solo animan transformaciones y opacidad; se retiran al ocultar la pestaña o activar Reducir movimiento.

El selector de categorías contiene 216 emojis agrupados, búsqueda en español sin distinguir acentos y entrada de un emoji desde el teclado. Acepta secuencias con tonos de piel, familias, banderas y teclas; rechaza palabras y varios emojis separados. Los iconos de Lucide y los emojis anteriores siguen siendo válidos.

Validación adicional:

```sh
node --experimental-strip-types --test tests/appearance-data.test.mjs
npm run generate
node tests/appearance-browser.mjs
```

La prueba del navegador utiliza un perfil temporal de Chrome para comprobar vista previa, cancelación, guardado y reinicio, fallo de escritura, movimiento reducido, tamaños móviles, restauración y persistencia de un emoji personalizado, verificando que los eventos no cambian.

La comprobación opcional `node tests/appearance-webkit.mjs` usa el mismo entorno Playwright/WebKit descrito antes y prueba estos flujos en una configuración de iPhone, incluido que Enter al buscar emojis no guarde accidentalmente la categoría.

Las animaciones de apariencia usan tres luces amplias en movimiento o doce destellos geométricos de 8–16 px con un halo suave. No emplean emojis decorativos ni desenfoques animados y se desactivan con Reducir movimiento.

## Compartir eventos e instalación

Cada tarjeta y el destacado permiten compartir un enlace mediante el menú nativo del dispositivo, o copiarlo. El enlace contiene una copia del título, fecha absoluta y nombre de categoría en el fragmento `#evento`; la nota se excluye salvo que se marque explícitamente. No se envía a una base de datos del servidor. Los datos están codificados, no cifrados: cualquier persona que reciba el enlace puede leerlos. No hay sincronización de cambios posteriores.

Al abrir el enlace se muestra una vista previa y se solicita confirmación antes de escribir en IndexedDB. «Importar evento» también permite pegar el enlace manualmente. Se elige una categoría existente del destinatario, se genera un identificador nuevo y se rechazan enlaces de otros orígenes, formatos incompatibles y cargas excesivas. Un evento con el mismo título y fecha se considera ya importado. Los fallos de guardado mantienen la ventana abierta.

El banner móvil ofrece instalación cuando el navegador proporciona `beforeinstallprompt`; en iPhone muestra instrucciones para Safari. Se oculta en modo standalone y permite posponer la invitación siete días. No instala automáticamente. En iOS, Safari y la app de inicio tienen almacenamiento separado: para importar dentro de una app instalada, hay que abrir su icono y pegar el enlace en «Importar evento». El manifest conserva su identidad y URL inicial.

Pruebas, sin añadir dependencias de producción:

```sh
node --experimental-strip-types --test tests/shared-event.test.mjs
npm run generate
# Usar una instalación de Playwright ya disponible; Chrome debe estar instalado.
PLAYWRIGHT_MODULE=/ruta/a/playwright/index.mjs node tests/sharing-browser.mjs
```

La prueba usa perfiles temporales separados, comprueba envío (API simulada), copia, importación, reinicio completo, duplicados, enlaces inválidos, instrucciones y descarte del banner, y ancho de 320 px. Admite `CHROME_EXECUTABLE` y opcionalmente `BROWSER=webkit`/`WEBKIT_EXECUTABLE` si WebKit ya está disponible. La instalación real y el menú de compartir de iOS requieren comprobación en un iPhone físico; la emulación no instala la app.
