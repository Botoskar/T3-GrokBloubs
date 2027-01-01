---
name: bloub-T3
description: Restaura o replica la capa Bloub en T3 Code (avatar real de Bloub en el chat y en las carpetas de la barra lateral, colores/formas por proyecto, animaciones por actividad, colita de burbuja y fondo Pixel-Koi Pond con lily pads corridos a la izquierda). Usala cuando pidan instalar, restaurar, migrar o ajustar Bloub en T3 Code, o si se perdió la carpeta de frontend personalizado.
---

# Bloub para T3 Code

Esta skill reproduce la personalización de T3 Code hecha con el motor de [jeremy-prt/bloub](https://github.com/jeremy-prt/bloub) (MIT): avatar SVG animado real en el chat, caras por proyecto en la barra lateral, CSS de chat y fondo oscuro con lily pads reubicados.

Repo fuente: <https://github.com/Botoskar/T3-GrokBloubs>
La copia local de la skill puede incluir `runtime/` e `install/` para no depender de internet.

## Restauración rápida

1. Conseguí una copia del repo (clon o descargar ZIP):
   ```bash
   git clone https://github.com/Botoskar/T3-GrokBloubs.git
   ```
2. Desde la raíz del repo ejecutá:
   ```bash
   node install/install-bloub-t3.mjs
   ```
   Eso extrae el cliente web de T3 Code a `~/.t3/custom-frontends/bloub`, copia el runtime y parchea `index.html`.
   - Si T3 Code se actualizó o la carpeta existe a medias: `node install/install-bloub-t3.mjs --force-extract`.
   - Si T3 está instalado en otra ruta: `node install/install-bloub-t3.mjs --asar "ruta/a/server.asar" --target "ruta/custom-frontend"`.
3. En T3 Code: `Alt` (Windows) → **View → Use Custom Frontend…** → elegir/pegar la carpeta (`~/.t3/custom-frontends/bloub`) → **Trust and Use**.
4. Si no se refresca: `Ctrl+R`. Para volver al frontend original: **View → Restore Bundled Frontend**.

Verificación rápida:
- En el chat, el último mensaje del asistente tiene un Bloub animado del color/forma del proyecto activo.
- En la barra izquierda, las carpetas de proyecto muestran su Bloub en vivo; cambia de forma/color según el proyecto.
- Si hay un hilo trabajando en segundo plano y cambiás a otro chat, la cara de su proyecto sigue animando (`orbit`, `burst`, etc.).
- En tema oscuro, la colita de la burbuja del asistente está arriba a la izquierda apuntando a la cara, y los lily pads del fondo están en el margen izquierdo.

## Qué hay en el repo

- `runtime/bloub.js`: runtime propio. Detecta proyecto activo, actividad del hilo, estados de la sidebar, pinta el avatar del chat con el motor real y monta overlays en vivo sobre las carpetas de proyecto.
- `runtime/bloub-engine.js`: motor de Bloub compilado a IIFE (`window.BloubLib`).
- `runtime/bloub-chat.css`: avatar del chat (78 px de host, ~50 px de cuerpo), avatares estáticos de 50 px, caras laterales de 40 px con overlay de 50 px, colita de burbuja rotada en tema oscuro.
- `runtime/lilypad-pond.css`: override de fondo `[data-workspace-area="conversation"]` en `.dark` con el SVG del estanque y los lily pads movidos al margen izquierdo.
- `runtime/project-faces/*.svg`: Bloubs idle animados por proyecto (para avatares estáticos y fallback de T3).
- `install/install-bloub-t3.mjs`: extractor del `server.asar` de T3 + copia de runtime + parche de `index.html` (sin dependencias).

## Cómo personalizar

### Proyectos (forma, color, expresión)

Editar `PROJECTS` en `runtime/bloub.js` (y copiar el archivo a la carpeta del frontend personalizado):

```js
{ slug: "oscar", names: ["oscar"], shape: "cercle", color: "#ffffff", expression: "neutre" }
```

- `names`: textos que pueden aparecer en la carpeta de la sidebar (en minúsculas). Para el proyecto scratch usar `sin proyecto` y `no project`.
- Formas: `cercle`, `galet`, `squircle`, `capsule`, `triangle`, `hexagone`, `nuage`, `goutte`, más `trefle` (trébol de 4 hojas) y `chispa` (destello tipo logo de Claude), definidas en `bloub.js`.
- Expresiones: `neutre`, `attentif`, `surpris`, `excite`, `heureux`, `hilare`, `colere`, `triste`, `effraye`, `mefiant`, `confus`, `curieux`, `fier`, `timide`, `blase`, `somnolent`.
- Para que los avatares estáticos/hilos usen la misma forma/color, regenerar los SVG de `runtime/project-faces/` con el motor de Bloub y copiarlos también a la carpeta instalada. (Opcional: en T3 `Settings → Projects` se puede asignar el SVG como icono de proyecto.)

### Estados

Mapeo en `bloub.js` → `ACTIVITY_STATE`:

- `idle` → `idle`
- `thinking` → `thinking`
- `reading` / `searching` → `swirl`
- `running` / `editing` / `working` → `orbit`
- `delegating` → `burst`
- `waiting` → `alert`
- `sleep` → `sleep`

Detección:
- Chat activo: filas `[data-timeline-row-kind="working" | "thinking" | "work-live"]` y texto de la herramienta en curso.
- Sidebar inactiva: estado del hilo en `[data-thread-item]` (texto `Working`/`Trabajando`/`Waiting`…) y punto de estado de carpeta (`bg-info`, etc.).
- Los hilos de la sidebar se asocian a su carpeta por `data-sidebar-parent` = `data-sidebar-row` de la carpeta (`folder:<key>`). No cambiar a búsqueda por ancestro: en T3 las filas son planas.

### Lily pads y tema oscuro

`lilypad-pond.css` solo pisa el fondo en `.dark [data-workspace-area="conversation"]`. El SVG del estanque está embebido como data URI base64; los grupos `<g class='pd'>` de los lily pads tienen `transform='translate(dx dy)'` envolvente para ubicarlos a la izquierda. Si se cambia de tema oscuro, borrar ese link o adaptar el SVG.

### Colita de burbuja

En `bloub-chat.css`:
```css
.dark [data-message-role="assistant"] .chat-markdown::after {
  top: -2px; bottom: auto; left: -15px;
  transform: rotate(90deg) scaleX(-1);
}
```
La flecha se coloca de costado en el borde izquierdo de la burbuja apuntando hacia abajo-izquierda (hacia Bloub). El `padding-top: 16px` de la fila en `.dark` evita que se recorte.

## Regenerar el motor (si hace falta)

```bash
git clone --depth 1 https://github.com/jeremy-prt/bloub.git /tmp/bloub
cd /tmp/bloub
cat > web-entry.ts <<'EOF'
import { BotEngine } from './src/bot/engine'
import { RAYON } from './src/bot/repere'
import { SHAPE_BY_ID } from './src/bot/skins'
import { EXPRESSION_BY_ID } from './src/bot/expressions'
import { STATE_BY_ID } from './src/bot/states'
import { NOTIF_BLUE } from './src/bot/decor'
export { BotEngine, RAYON, SHAPE_BY_ID, EXPRESSION_BY_ID, STATE_BY_ID, NOTIF_BLUE }
EOF
npx --yes esbuild web-entry.ts --bundle --format=iife --global-name=BloubLib --minify \
  --outfile=/tmp/bloub/bloub-engine.js
```

Para los SVG idle por proyecto, generar con `BotEngine(RAYON, 'idle', shapeRadii, expressionObj)` muestreando 90 frames a 30 fps y usar `svgAnime` de `src/ui/anime.ts`; el fondo del cuerpo usa el color del proyecto y `paper: none` para ojos transparentes. Luego copiar los SVG a `runtime/project-faces/`.

## Si algo falla

- **No aparece nada:** confirmar que T3 está usando el frontend personalizado (`View → Use Custom Frontend…`), que `index.html` tiene los `<link>`/`<script>` de Bloub y que `bloub-engine.js` está antes de `bloub.js`. Probar `Ctrl+R`.
- **T3 se actualizó y el frontend quedó viejo:** correr `node install/install-bloub-t3.mjs --force-extract`.
- **No anima en la sidebar:** verificar que `bloub.js` corre (consola sin errores), que existe `[data-project-folder]` y que el título de la carpeta coincide con `names`; si T3 cambió atributos, actualizar los selectores en `bloub.js`.
- **Volver atrás:** `View → Restore Bundled Frontend`. El CSS/tema local de T3 no se toca.

## Privacidad

El repo no incluye credenciales, tokens, `.env`, rutas personales ni datos de usuario. Las rutas se resuelven con `os.homedir()` / `%LOCALAPPDATA%` en el instalador. No subir capturas ni archivos de `Descargas`, `~/.t3/userdata` ni bases de datos.
