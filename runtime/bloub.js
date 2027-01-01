/* Bloub runtime para T3 Code.
   1) Fuerza la cara de "No project" (T3 ignora el favicon de scratch).
   2) Pinta el avatar del chat con la forma/color del proyecto activo.
   3) Dibuja el último avatar del asistente con el motor real de Bloub y estados
      según la actividad (razonando, leyendo, ejecutando, delegando, etc.). */
(() => {
  const NO_PROJECT_ICON = "/project-faces/no-project.svg";
  const EMOJI = /^\u{1F642}\uFE0F?$/u;
  const root = document.documentElement;
  const Lib = window.BloubLib;

  /* Forma "trefle": cuatro hojas redondas (trébol de cuatro hojas) para Bloub. */
  const CLOVER_RADII = (() => {
    const circles = [
      { x: 0.38, y: 0.38, r: 0.45 },
      { x: -0.38, y: 0.38, r: 0.45 },
      { x: -0.38, y: -0.38, r: 0.45 },
      { x: 0.38, y: -0.38, r: 0.45 },
      { x: 0, y: 0, r: 0.46 }
    ];
    const radii = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      let best = 0;
      for (const c of circles) {
        const proj = c.x * ux + c.y * uy;
        const perp2 = c.x * c.x + c.y * c.y - proj * proj;
        const disc = c.r * c.r - perp2;
        if (disc >= 0) best = Math.max(best, proj + Math.sqrt(disc));
      }
      radii.push(best);
    }
    const max = Math.max(...radii);
    return radii.map((r) => (r / max) * 1.02);
  })();
  if (Lib && Lib.SHAPE_BY_ID) Lib.SHAPE_BY_ID.set("trefle", { id: "trefle", radii: CLOVER_RADII });

  /* Forma "chispa": destello de 10 rayos redondeados, inspirado en el logo de Claude. */
  const CHISPA_RADII = (() => {
    const base = 0.84;
    const amp = 0.18;
    const power = 1.1;
    const rays = 10;
    const peak = (-43 * Math.PI) / 180;
    const wobble = 0.04;
    const radii = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const bump = Math.pow((1 + Math.cos(rays * (a - peak))) / 2, power);
      const w = 1 + wobble * Math.cos(3 * a + 0.6) + wobble * 0.5 * Math.cos(5 * a + 1.3);
      radii.push((base + amp * bump) * w);
    }
    const max = Math.max(...radii);
    return radii.map((r) => (r / max) * 1.02);
  })();
  if (Lib && Lib.SHAPE_BY_ID) Lib.SHAPE_BY_ID.set("chispa", { id: "chispa", radii: CHISPA_RADII });

  const PROJECTS = [
    { slug: "cat-cursor", names: ["cat-cursor"], shape: "triangle", color: "#5ee08f", expression: "neutre" },
    { slug: "games", names: ["games"], shape: "nuage", color: "#ef4444", expression: "neutre" },
    { slug: "oscar", names: ["oscar"], shape: "cercle", color: "#ffffff", expression: "neutre" },
    { slug: "panelcito", names: ["panelcito"], shape: "trefle", color: "#22c55e", expression: "neutre" },
    { slug: "raw-videos", names: ["raw videos", "raw-videos", "rawvideos"], shape: "chispa", color: "#d97757", expression: "neutre" },
    { slug: "proyectos-con-claude", names: ["proyectos con claude"], shape: "nuage", color: "#a855f7", expression: "neutre" },
    { slug: "torbox", names: ["torbox", "vercel.app-nuvio"], shape: "squircle", color: "#f6b23a", expression: "neutre" },
    { slug: "no-project", names: ["sin proyecto", "no project"], shape: "galet", color: "#5ab0ff", expression: "neutre" }
  ];

  /* Actividad -> estado real del motor de Bloub. */
  const ACTIVITY_STATE = {
    idle: "idle",
    thinking: "thinking",
    reading: "swirl",
    searching: "swirl",
    running: "orbit",
    editing: "orbit",
    working: "orbit",
    delegating: "burst",
    waiting: "alert",
    sleep: "sleep"
  };
  const LOOPING_STATES = new Set(["swirl", "orbit", "burst", "alert", "comet"]);

  const norm = (s) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
  let lastSlug = "no-project";
  let currentProject = PROJECTS.find((p) => p.slug === lastSlug) || PROJECTS.find((p) => p.slug === "no-project") || PROJECTS[PROJECTS.length - 1];

  let scheduled = false;
  let hostRow = null;
  let host = null;
  let engine = null;
  let lastTs = 0;
  let clock = 0;
  let liveState = "idle";
  let liveStateSince = 0;
  let pendingReturn = null;
  let returnAt = 0;
  let liveSlug = "";
  let paper = "#0b1418";
  const sideRunners = new Map();

  /* ---------- No project: reemplazar el emoji por el Bloub amarillo ---------- */
  function patchNoProject() {
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    if (!sidebar) return;
    for (const el of sidebar.querySelectorAll("span")) {
      if (el.childElementCount !== 0 || !EMOJI.test((el.textContent || "").trim())) continue;
      if (el.closest(".bloub-project-icon")) continue;
      const img = document.createElement("img");
      img.src = NO_PROJECT_ICON;
      img.alt = "";
      img.draggable = false;
      img.className = "bloub-project-icon";
      el.replaceWith(img);
    }
  }

  /* ---------- Proyecto activo ---------- */
  function projectFromText(text) {
    const n = norm(text);
    for (const p of PROJECTS) {
      if (p.names.some((name) => n.includes(name))) return p;
    }
    return null;
  }

  function findFolderForActive(active) {
    const folders = document.querySelectorAll("[data-project-folder]");
    for (const folder of folders) {
      let parent = folder.parentElement;
      while (parent && parent !== document.body) {
        if (parent.contains(active)) {
          if (parent.querySelectorAll("[data-project-folder]").length === 1) return folder;
          break;
        }
        parent = parent.parentElement;
      }
    }
    return null;
  }

  function detectProject() {
    const sidebar = document.querySelector('[data-slot="sidebar"]') || document;
    const active =
      sidebar.querySelector('[data-sidebar-row][aria-current="true"], [data-sidebar-row][aria-current="page"], [data-sidebar-row][aria-current="location"]') ||
      sidebar.querySelector('[data-thread-item] [aria-current]');

    let project = null;
    if (active) {
      const parentKey = active.getAttribute("data-sidebar-parent");
      if (parentKey) {
        for (const folder of document.querySelectorAll("[data-project-folder]")) {
          if (folder.getAttribute("data-sidebar-row") === parentKey) {
            project = projectFromText(folder.textContent || "");
            break;
          }
        }
      }
      if (!project) {
        const folder = findFolderForActive(active);
        if (folder) project = projectFromText(folder.textContent || "");
      }
    }
    if (!project) project = projectFromText(document.title || "");
    if (project) {
      currentProject = project;
      lastSlug = project.slug;
    } else {
      currentProject = PROJECTS.find((p) => p.slug === lastSlug) || PROJECTS.find((p) => p.slug === "no-project") || PROJECTS[PROJECTS.length - 1];
    }
    root.style.setProperty("--bloub-chat-avatar", `url("/project-faces/${currentProject.slug}.svg")`);
    return currentProject;
  }

  /* ---------- Detectar actividad del hilo activo ---------- */
  function detectActivity(timeline) {
    const working = timeline.querySelector('[data-timeline-row-kind="working"]');
    if (working) {
      const text = norm(working.innerText || working.textContent);
      const hasAgents =
        /\bactive agents?\b/.test(text) ||
        /agentes? activos?/.test(text) ||
        working.querySelector("button[aria-expanded]") !== null;
      return hasAgents ? "delegating" : "working";
    }

    const liveTool = timeline.querySelector('[data-timeline-row-kind="work-live"]');
    if (liveTool) {
      const text = norm(liveTool.innerText || liveTool.textContent);
      if (/think|reason|razon|pensando|thought/.test(text)) return "thinking";
      if (/\bread\b|\breading\b|leyendo|leer|cat file/.test(text)) return "reading";
      if (/search|grep|glob|find|buscando|buscar/.test(text)) return "searching";
      if (/edit|write|patch|apply|modif|editando|escribiendo/.test(text)) return "editing";
      if (/run|shell|command|bash|powershell|terminal|ejecutando|comando/.test(text)) return "running";
      if (/agent|subagent|delegat/.test(text)) return "delegating";
      return "working";
    }

    if (timeline.querySelector('[data-timeline-row-kind="thinking"]')) return "thinking";

    const status = timeline.querySelector("[data-chat-thread-status-line]");
    const statusText = norm(status?.textContent);
    if (/snooz|settled|dormid|suspend/.test(statusText)) return "sleep";

    return "idle";
  }

  /* ---------- Render SVG del motor real ---------- */
  const esc = (s) =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function effectivePaper() {
    let el = document.querySelector('[data-workspace-area="conversation"]') || document.body;
    while (el) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") return bg;
      el = el.parentElement;
    }
    return document.documentElement.classList.contains("dark") ? "#0b1418" : "#ffffff";
  }

  function buildSvg(frame, ink, paperColor, uid, shapeId) {
    const R = Lib.RAYON;
    const DEMI = 158;
    const vb = `${-DEMI} ${-DEMI} ${DEMI * 2} ${DEMI * 2}`;
    const defs = [];
    const maskId = `${uid}-mask`;
    const gradId = (id) => `${uid}-g-${esc(id)}`;
    const eyeMarkup = frame.eyes
      .map(
        (e) =>
          `<path d="${esc(e.d)}" transform="${esc(e.matrix)}" opacity="${e.alpha}" fill="#000"/>`
      )
      .join("");
    const eyes = shapeId === "chispa" ? `<g transform="translate(-9 5)">${eyeMarkup}</g>` : eyeMarkup;

    defs.push(
      `<mask id="${maskId}" maskUnits="userSpaceOnUse" x="${-DEMI}" y="${-DEMI}" width="${DEMI * 2}" height="${DEMI * 2}">` +
        `<path d="${esc(frame.bodyPath)}" fill="#fff"/>` +
        eyes +
        (frame.notch
          ? `<circle cx="${frame.notch.x}" cy="${frame.notch.y}" r="${frame.notch.r}" fill="#000"/>`
          : "") +
        `</mask>`
    );
    for (const arc of frame.arcs) {
      defs.push(
        `<linearGradient id="${gradId(arc.id)}" gradientUnits="userSpaceOnUse" x1="${arc.grad.x1}" y1="${arc.grad.y1}" x2="${arc.grad.x2}" y2="${arc.grad.y2}">` +
          arc.grad.stops
            .map((c, i) => `<stop offset="${i / (arc.grad.stops.length - 1)}" stop-color="${c}"/>`)
            .join("") +
          `</linearGradient>`
      );
    }

    const dots = frame.dots
      .map((dot) => {
        const fill =
          dot.color ?? (dot.depth === undefined ? ink : mixHex(paperColor, ink, dot.depth));
        if (dot.d) {
          return `<path d="${esc(dot.d)}" fill="${fill}" opacity="${dot.opacity}" transform="translate(${dot.x} ${dot.y}) rotate(${dot.rot ?? 0}) scale(${R})"/>`;
        }
        return `<circle cx="${dot.x}" cy="${dot.y}" r="${dot.r}" fill="${fill}" opacity="${dot.opacity}"/>`;
      })
      .join("");

    const backArcs = frame.arcs
      .map(
        (a) =>
          `<path d="${esc(a.back)}" stroke="url(#${gradId(a.id)})" stroke-width="${a.width}" opacity="${a.opacity}" fill="none" stroke-linecap="round"/>`
      )
      .join("");
    const frontArcs = frame.arcs
      .map(
        (a) =>
          `<path d="${esc(a.front)}" stroke="url(#${gradId(a.id)})" stroke-width="${a.width}" opacity="${a.opacity}" fill="none" stroke-linecap="round"/>`
      )
      .join("");

    const body =
      `<g opacity="${frame.bodyAlpha}">` +
      `<path d="${esc(frame.bodyPath)}" fill="${paperColor}"/>` +
      `<g mask="url(#${maskId})"><rect x="${-DEMI}" y="${-DEMI}" width="${DEMI * 2}" height="${DEMI * 2}" fill="${ink}"/></g>` +
      `</g>`;

    const notif = frame.notif
      ? `<circle cx="${frame.notif.x}" cy="${frame.notif.y}" r="${frame.notif.r}" fill="${Lib.NOTIF_BLUE}"/>`
      : "";

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" aria-hidden="true">` +
      `<defs>${defs.join("")}</defs>` +
      backArcs +
      (frame.dotsBehind ? dots : "") +
      body +
      (!frame.dotsBehind ? dots : "") +
      notif +
      frontArcs +
      `</svg>`
    );
  }

  function mixHex(from, to, t) {
    const parse = (h) => {
      h = h.trim();
      if (h.startsWith("#")) {
        let v = h.slice(1);
        if (v.length === 3) v = v.split("").map((c) => c + c).join("");
        const n = parseInt(v, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
      const m = h.match(/\d+(?:\.\d+)?/g) || [0, 0, 0];
      return [+m[0], +m[1], +m[2]];
    };
    const a = parse(from);
    const b = parse(to);
    const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function ensureEngine() {
    if (!Lib) return;
    if (engine && liveSlug === currentProject.slug) return;
    liveSlug = currentProject.slug;
    const shape = Lib.SHAPE_BY_ID.get(currentProject.shape)?.radii ?? null;
    const expr = Lib.EXPRESSION_BY_ID.get(currentProject.expression) ?? null;
    engine = new Lib.BotEngine(Lib.RAYON, "idle", shape, expr);
    liveState = "idle";
    liveStateSince = clock;
    pendingReturn = null;
    paper = effectivePaper();
  }

  function attachLiveHost(timeline) {
    if (!Lib) return;
    const rows = timeline.querySelectorAll('[data-message-role="assistant"]');
    const latest = rows.length > 0 ? rows[rows.length - 1] : null;
    if (latest === hostRow && host && host.isConnected) return;

    if (hostRow) hostRow.removeAttribute("data-bloub-live");
    if (host) host.remove();

    hostRow = latest;
    host = null;
    if (!latest) return;

    host = document.createElement("span");
    host.className = "bloub-live";
    host.setAttribute("aria-hidden", "true");
    latest.setAttribute("data-bloub-live", "true");
    latest.appendChild(host);
    ensureEngine();
  }

  let currentActivity = "idle";

  function applyActivity(activity, now) {
    if (!engine) return;
    const mapped = ACTIVITY_STATE[activity] || "idle";
    if (activity !== currentActivity) {
      currentActivity = activity;
      pendingReturn = null;
    }

    if (pendingReturn) {
      if (now >= returnAt) {
        engine.setState(pendingReturn, now);
        liveState = pendingReturn;
        liveStateSince = now;
        pendingReturn = null;
      }
      return;
    }

    if (mapped !== liveState) {
      engine.setState(mapped, now);
      liveState = mapped;
      liveStateSince = now;
      return;
    }

    if (LOOPING_STATES.has(liveState)) {
      const dur = Lib.STATE_BY_ID.get(liveState)?.duration ?? 2;
      if (now - liveStateSince > dur - 0.2) {
        engine.setState("idle", now);
        liveState = "idle";
        liveStateSince = now;
        pendingReturn = mapped;
        returnAt = now + 0.28;
      }
    }
  }

  function renderLive(now) {
    const timeline = document.querySelector('[data-workspace-area="conversation"]') || document;
    const activity = detectActivity(timeline);

    if (!host || !host.isConnected) {
      attachLiveHost(timeline);
    }
    if (!host || !hostRow || !hostRow.isConnected) return;
    if (!Lib) return;

    ensureEngine();
    applyActivity(activity, now);
    if (!engine) return;

    const frame = engine.sample(now);
    host.innerHTML = buildSvg(frame, currentProject.color, paper, "bloub-chat-live", currentProject.shape);
  }

  /* ---------- Caras en vivo en la barra lateral (por proyecto) ---------- */
  function sidebarPaper() {
    const el = document.querySelector('[data-slot="sidebar-inner"]') || document.querySelector('[data-slot="sidebar"]') || document.body;
    const bg = getComputedStyle(el).backgroundColor;
    if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") return bg;
    return document.documentElement.classList.contains("dark") ? "#0c2330" : "#f5f7fa";
  }

  function threadsForFolder(folder) {
    const key = folder.getAttribute("data-sidebar-row");
    if (!key) return [];
    const rows = [];
    for (const el of document.querySelectorAll("[data-sidebar-parent]")) {
      if (el.getAttribute("data-sidebar-parent") !== key) continue;
      const row = el.closest("[data-thread-item]") || el;
      if (!rows.includes(row)) rows.push(row);
    }
    return rows;
  }

  function sidebarActivityFor(folder) {
    const folderText = norm(folder.innerText || folder.textContent);
    const folderWorking =
      folder.querySelector(".bg-info") !== null ||
      /(working|trabajando)/.test(folderText);
    const rows = threadsForFolder(folder);
    let delegating = false;
    for (const row of rows) {
      const t = norm(row.innerText || row.textContent);
      if (/subagent|subagente|active agent|agente/.test(t)) delegating = true;
    }
    if (folderWorking) return delegating ? "delegating" : "working";
    if (
      folder.querySelector(".bg-warning, .bg-error") !== null ||
      /(needs you|approval|waiting|esperando|failed|fall[oó])/.test(folderText)
    ) {
      return "waiting";
    }

    let working = false;
    let waiting = false;
    for (const row of rows) {
      const text = norm(row.innerText || row.textContent);
      const workIcon = row.querySelector('[class*="text-info-foreground"]') !== null;
      const isWorking =
        workIcon ||
        /(working|trabajando|preparing|preparando|setting up|configurando)/.test(text);
      if (isWorking) {
        working = true;
        if (/subagent|subagente|active agent|agente/.test(text)) delegating = true;
      } else if (/(waiting|esperando|approval|aprobaci|input|entrada)/.test(text)) {
        waiting = true;
      }
    }
    if (delegating) return "delegating";
    if (working) return "working";
    if (waiting) return "waiting";
    return "idle";
  }

  function ensureSideRunner(project) {
    let r = sideRunners.get(project.slug);
    if (!r) {
      const host = document.createElement("span");
      host.className = "bloub-side-live";
      host.setAttribute("aria-hidden", "true");
      host.style.display = "none";
      document.body.appendChild(host);
      r = {
        slug: project.slug,
        project,
        host,
        engine: null,
        activity: "idle",
        state: "idle",
        stateSince: 0,
        pending: null,
        returnAt: 0,
        paper: sidebarPaper()
      };
      sideRunners.set(project.slug, r);
    }
    if (r.project !== project) {
      r.project = project;
      r.engine = null;
    }
    if (!r.engine) {
      const shape = Lib.SHAPE_BY_ID.get(project.shape)?.radii ?? null;
      const expr = Lib.EXPRESSION_BY_ID.get(project.expression) ?? null;
      r.engine = new Lib.BotEngine(Lib.RAYON, "idle", shape, expr);
      r.state = "idle";
      r.stateSince = clock;
      r.pending = null;
      r.activity = "idle";
    }
    return r;
  }

  function applyRunnerActivity(r, activity, now) {
    if (!r.engine) return;
    const mapped = ACTIVITY_STATE[activity] || "idle";
    if (activity !== r.activity) {
      r.activity = activity;
      r.pending = null;
    }
    if (r.pending) {
      if (now >= r.returnAt) {
        r.engine.setState(r.pending, now);
        r.state = r.pending;
        r.stateSince = now;
        r.pending = null;
      }
      return;
    }
    if (mapped !== r.state) {
      r.engine.setState(mapped, now);
      r.state = mapped;
      r.stateSince = now;
      return;
    }
    if (LOOPING_STATES.has(r.state)) {
      const dur = Lib.STATE_BY_ID.get(r.state)?.duration ?? 2;
      if (now - r.stateSince > dur - 0.2) {
        r.engine.setState("idle", now);
        r.state = "idle";
        r.stateSince = now;
        r.pending = mapped;
        r.returnAt = now + 0.28;
      }
    }
  }

  function renderSidebar(now, activeSlug, activeActivity) {
    if (!Lib) return;
    const seen = new Set();
    const folders = document.querySelectorAll("[data-project-folder]");
    for (const folder of folders) {
      const project = projectFromText(folder.textContent || "");
      if (!project || seen.has(project.slug)) continue;
      seen.add(project.slug);
      const r = ensureSideRunner(project);
      const icon = folder.firstElementChild;
      if (!icon || folder.getClientRects().length === 0) {
        r.host.style.display = "none";
        continue;
      }
      const rect = icon.getBoundingClientRect();
      if (
        rect.width < 1 ||
        rect.height < 1 ||
        rect.bottom < 0 ||
        rect.top > window.innerHeight ||
        rect.right < 0 ||
        rect.left > window.innerWidth
      ) {
        r.host.style.display = "none";
        continue;
      }
      folder.setAttribute("data-bloub-side", "true");
      const size = 50;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      r.host.style.display = "block";
      r.host.style.left = `${cx - size / 2}px`;
      r.host.style.top = `${cy - size / 2}px`;

      let activity = sidebarActivityFor(folder);
      if (project.slug === activeSlug && activeActivity && activeActivity !== "idle") {
        activity = activeActivity;
      }
      applyRunnerActivity(r, activity, now);
      const frame = r.engine.sample(now);
      r.host.innerHTML = buildSvg(frame, project.color, r.paper, `bloub-side-${project.slug}`, project.shape);
    }
    for (const [slug, r] of sideRunners) {
      if (!seen.has(slug)) r.host.style.display = "none";
    }
  }

  /* ---------- Loop principal ---------- */
  function tick(ts) {
    requestAnimationFrame(tick);
    if (document.hidden) {
      lastTs = ts;
      return;
    }
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.064) : 0;
    lastTs = ts;
    clock += dt;

    const timeline = document.querySelector('[data-workspace-area="conversation"]') || document;
    if (!host || !host.isConnected || !hostRow || !hostRow.isConnected) attachLiveHost(timeline);
    if (host && hostRow && hostRow.isConnected && Lib) renderLive(clock);
    if (Lib) renderSidebar(clock, currentProject.slug, detectActivity(timeline));
  }

  function update() {
    scheduled = false;
    patchNoProject();
    detectProject();
    const timeline = document.querySelector('[data-workspace-area="conversation"]') || document;
    attachLiveHost(timeline);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  function start() {
    update();
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-current", "aria-expanded", "aria-busy", "data-timeline-row-kind", "data-workspace-area"]
    });
    window.addEventListener("hashchange", schedule);
    requestAnimationFrame(tick);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
