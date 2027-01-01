# T3-GrokBloubs

Capa de personalización para **T3 Code** que integra el motor real de **Bloub** (el avatar SVG animado del bot de x.ai) como frontend personalizado, sin reemplazar el CSS/tema que ya uses.

> Bloub es un proyecto de [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) bajo licencia MIT. Este repo incluye una copia compilada de su motor y assets derivados, con atribución. No está afiliado a x.ai.

## Qué incluye

- **Avatar real de Bloub en el chat** en el último mensaje del asistente, renderizado en vivo con el motor original de Bloub (`idle`, `thinking`, `swirl`, `orbit`, `burst`, `alert`, `sleep`).
- **Forma, color y expresión por proyecto**, tomadas del proyecto activo.
- **Caras Bloub en vivo en la barra lateral** para cada carpeta de proyecto (no solo cuando el chat está abierto).
- **Estados según actividad del hilo:** razonando, leyendo/buscando, ejecutando/editando, trabajando/iterando, delegando/subagentes, esperando aprobación, dormido.
- **Colita de burbuja del asistente** arriba a la izquierda, apuntando hacia la cara (tema oscuro Pixel-Koi Pond).
- **Fondo Pixel-Koi Pond con los lily pads movidos al margen izquierdo** para no tapar el carril central de mensajes (solo tema oscuro).
- **Avatares idle coloreados** para mensajes anteriores y hilos.
- Instalador sin dependencias que extrae una copia del cliente web de T3 Code y parchea `index.html` en una carpeta de frontend personalizado.

## Requisitos

- T3 Code desktop (probado con la versión `0.1.18`).
- Node.js 18+ para ejecutar el instalador.
- No requiere credenciales ni tokens.

## Instalación rápida

```bash
git clone https://github.com/Botoskar/T3-GrokBloubs.git
cd T3-GrokBloubs
node install/install-bloub-t3.mjs
```

El instalador:

1. Busca `server.asar` de T3 Code en la ruta estándar de Windows/macOS/Linux (o se le puede pasar `--asar`).
2. Extrae el cliente web a `~/.t3/custom-frontends/bloub` (o `--target`).
3. Copia `runtime/*` y `runtime/project-faces/*.svg` a esa carpeta.
4. Agrega al `index.html` los links a `bloub-chat.css` y `lilypad-pond.css`, y los scripts `bloub-engine.js` y `bloub.js`.

Después, en T3 Code:

1. Presioná **Alt** (Windows) para mostrar el menú.
2. **View → Use Custom Frontend…**
3. Pegá la carpeta `%USERPROFILE%\.t3\custom-frontends\bloub` (o la que hayas pasado con `--target`).
4. **Trust and Use**.

Para volver al frontend empaquetado: **View → Restore Bundled Frontend**.

### Opciones del instalador

```bash
node install/install-bloub-t3.mjs --target "D:/mi-frontend" --asar "D:/T3/resources/server.asar" --force-extract
```

- `--force-extract`: vuelve a extraer el cliente de T3 (útil después de actualizar T3 Code).
- `--asar`: ruta explícita al `server.asar` de T3 Code.
- `--target`: carpeta destino del frontend personalizado.

## Estructura

```text
runtime/
  bloub.js              runtime: proyecto activo, estados, chat en vivo, sidebar en vivo
  bloub-engine.js       motor de Bloub compilado para navegador (IIFE, global BloubLib)
  bloub-chat.css        capa visual: avatar, tamaños, colita de burbuja, caras laterales
  lilypad-pond.css      override del fondo oscuro Pixel-Koi Pond con lily pads a la izquierda
  project-faces/        Bloubs SVG animados idle por proyecto (para avatares estáticos/hilos)
install/
  install-bloub-t3.mjs  instalador / extractor / parcheador de index.html
skill/
  bloub-T3/SKILL.md     guía para agentes (replicar/restaurar en otra sesión)
README.md
LICENSE
```

## Mapeo de proyectos por defecto

Está en `runtime/bloub.js` → `PROJECTS`. Se puede editar y cambiar los nombres, formas, colores y expresión.

| Proyecto | Forma | Color | Expresión idle |
|---|---|---|---|
| Cat-Cursor | `triangle` | `#5ee08f` | `neutre` |
| Games | `nuage` (nube) | `#ef4444` | `neutre` |
| Oscar | `cercle` | `#ffffff` | `neutre` |
| Panelcito | `trefle` (trébol de 4 hojas) | `#22c55e` | `neutre` |
| Raw Videos | `chispa` (destello tipo Claude) | `#d97757` | `neutre` |
| Proyectos Con Claude | `nuage` | `#a855f7` | `neutre` |
| Torbox (o Vercel.App-Nuvio) | `squircle` | `#f6b23a` | `neutre` |
| Sin proyecto / No project | `galet` (pebble) | `#5ab0ff` | `neutre` |

Formas disponibles en el motor: `cercle`, `galet`, `squircle`, `capsule`, `triangle`, `hexagone`, `nuage`, `goutte`, más `trefle` (trébol de cuatro hojas) y `chispa` (destello tipo logo de Claude), definidas en `bloub.js`.
Expresiones: `neutre`, `attentif`, `surpris`, `excite`, `heureux`, `hilare`, `colere`, `triste`, `effraye`, `mefiant`, `confus`, `curieux`, `fier`, `timide`, `blase`, `somnolent`.

### Cambiar estilos o agregar un proyecto

1. Editá el array `PROJECTS` en `runtime/bloub.js` (y copialo a tu frontend personalizado).
2. Si querés que los avatares estáticos/hilos usen la forma/color nuevos, regenerá los SVG de `runtime/project-faces/` (o pedile a un agente que use el motor de [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) con la misma lista de formas/colores) y copialos a `project-faces/`.
3. Opcional: en T3 Code, **Settings → Projects** podés asignar cada SVG como icono de proyecto para los iconos de hilos/pinned; las cabeceras de carpeta igual usan el Bloub en vivo aunque no lo hagas.

## Estados que detecta

| Actividad | Estado de Bloub |
|---|---|
| Reposo | `idle` (expresión neutra original, mira arriba a la derecha) |
| Razonando / pensando | `thinking` |
| Leyendo / buscando | `swirl` |
| Ejecutando / editando / trabajando / iterando | `orbit` |
| Delegando / subagentes | `burst` |
| Esperando aprobación / input | `alert` |
| Snoozed / settled | `sleep` |

La barra lateral usa el estado de cada hilo del proyecto (`Working`, `Trabajando`, `Waiting`, etc.) aunque el chat no esté abierto; si el proyecto está activo, usa la actividad detallada del chat.

## Notas y límites

- T3 Code es un app en evolución: si actualizás T3, reextraé el cliente con `--force-extract` y volvé a parchear. Si el cliente nuevo cambia selectores/DOM, los detectores en `bloub.js` pueden necesitar ajustes menores.
- Es una capa sumada sobre el tema actual: no modifica los temas guardados en el `localStorage` de T3.
- `lilypad-pond.css` solo pisa el fondo de `[data-workspace-area="conversation"]` en modo oscuro; el resto del tema queda intacto.
- El frontend personalizado corre con permisos locales de T3 Code. Usalo solo con código en el que confíes (este repo es auditable).

## Créditos

- Motor y concepto de Bloub: [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub), licencia MIT.
- Integración para T3 Code, CSS de chat/sidebar y override del fondo: este repo.
