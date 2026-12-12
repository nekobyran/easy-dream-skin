// Inserted into the shared renderer by tools/sync-runtime-assets.mjs.
  const copyAppearanceEntry = (entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const fields = new Set(["transparency", "surfaceTransparency", "transparencyEnabled", "followTheme",
      "appearanceOverrides", "appearancePreset", "appearancePresetEditable"]);
    if (Object.keys(entry).some((key) => !fields.has(key))) return null;
    const copy = {};
    for (const [key, value] of Object.entries(entry)) {
      if (key === "surfaceTransparency" || key === "appearanceOverrides") {
        if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length) return null;
        const nested = {};
        for (const [field, setting] of Object.entries(value)) {
          const valid = key === "surfaceTransparency"
            ? ["sidebar", "message", "messageFocused", "composer", "composerFocused"].includes(field)
              && overrideNumber(setting) !== null
            : ["overlayColor", "textColor", "mutedColor", "composerColor", "menuColor", "accentColor", "caretColor"].includes(field)
              ? overrideColor(setting) !== null
              : field === "shell" ? ["auto", "light", "dark"].includes(setting)
                : ["overlayOpacity", "composerBlur", "menuBlur", "menuTransparency", "borderOpacity", "imageFocusX", "imageFocusY", "imageZoom"].includes(field)
                  && overrideNumber(setting, field === "imageZoom" ? 200 : field.endsWith("Blur") ? 60 : 100, field === "imageZoom" ? 100 : 0) !== null;
          if (!valid) return null;
          nested[field] = setting;
        }
        copy[key] = nested;
      } else if (key === "transparency" ? overrideNumber(value) !== null
        : key === "appearancePreset" ? typeof value === "string" && Object.hasOwn(appearancePresets, value)
          : typeof value === "boolean") copy[key] = value;
      else return null;
    }
    return copy;
  };

  const openAppearanceEditor = (config) => {
    const state = window[STATE_KEY];
    if (state?.installToken !== installToken || window[DISABLED_KEY] || !document.body
      || !config || config.themeID !== state.themeId || config.revision !== state.revision
      || typeof config.token !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(config.token)
      || !["en", "zh"].includes(config.language)) return false;
    const initial = copyAppearanceEntry(config.entry);
    if (!initial || activeAppearanceEditor?.token === config.token) return false;
    if (config.controlMode === "native") {
      activeAppearanceEditor?.close();
      const baseline = appearanceEntry;
      const baselineCss = originalCssText;
      const token = config.token;
      const zh = config.language === "zh";
      const PART_LABELS = {
        root: zh ? "根页面" : "Root",
        "nav-rail": zh ? "图标导航栏" : "Navigation rail",
        sidebar: zh ? "左侧栏" : "Sidebar",
        "sidebar-item": zh ? "侧栏会话项" : "Sidebar item",
        header: zh ? "顶栏" : "Header",
        main: zh ? "主内容区" : "Main",
        home: zh ? "首页" : "Home",
        "home-hero": zh ? "首页主视觉" : "Home hero",
        "project-list": zh ? "项目列表" : "Project list",
        thread: zh ? "会话区" : "Thread",
        message: zh ? "消息气泡" : "Message",
        "code-block": zh ? "代码块" : "Code block",
        "tool-card": zh ? "工具卡片" : "Tool card",
        composer: zh ? "输入框" : "Composer",
        "composer-context": zh ? "输入上下文栏" : "Composer context bar",
        "composer-toolbar": zh ? "输入工具栏" : "Composer toolbar",
        button: zh ? "按钮／胶囊" : "Button / Pill",
        popover: zh ? "弹出菜单／浮层" : "Popover / Menu",
        dialog: zh ? "弹窗" : "Dialog",
      };
      let alive = true;
      let lastPoll = Date.now();
      let pendingMessage = null;
      let pickActive = false;
      let hoveredEl = null;
      let hoveredLeaf = null;
      let pickChain = [];
      let pickDepth = 0;
      let lastPointerX = 16;
      let lastPointerY = 16;
      let pickerStyleEl = null;
      let pickerPillEl = null;
      let highlightTimer = null;

      const ensurePickerStyle = () => {
        if (pickerStyleEl && pickerStyleEl.isConnected) return;
        pickerStyleEl = document.createElement("style");
        pickerStyleEl.setAttribute("data-dream-native-picker", "1");
        pickerStyleEl.textContent = [
          'html[data-dream-skin="active"] [data-dream-part-hover] { outline: 2px dashed #4a9eff !important; outline-offset: -2px !important; cursor: crosshair !important; }',
          'html[data-dream-skin="active"] [data-dream-part-highlight] { outline: 2px solid #4a9eff !important; outline-offset: -2px !important; box-shadow: inset 0 0 0 9999px rgba(74, 158, 255, 0.14), 0 0 0 2px rgba(74, 158, 255, 0.30) !important; }',
        ].join("\n");
        (document.head || document.documentElement).appendChild(pickerStyleEl);
      };

      const clearHighlight = () => {
        if (highlightTimer) { clearTimeout(highlightTimer); highlightTimer = null; }
        for (const el of document.querySelectorAll("[data-dream-part-highlight]")) {
          el.removeAttribute("data-dream-part-highlight");
        }
        if (!pickActive && pickerPillEl) pickerPillEl.style.display = "none";
      };

      const clearHover = () => {
        hoveredEl?.removeAttribute("data-dream-part-hover");
        hoveredEl = null;
        hoveredLeaf = null;
        pickChain = [];
        pickDepth = 0;
        if (pickerPillEl) pickerPillEl.style.display = "none";
      };

      const collectPartChain = (node) => {
        const chain = [];
        let cur = node instanceof Element ? node.closest?.(`[${PART_ATTR}]`) : null;
        while (cur) {
          const part = cur.getAttribute(PART_ATTR);
          if (part && Object.hasOwn(PART_LABELS, part)) {
            chain.push({ el: cur, part });
          }
          cur = cur.parentElement?.closest?.(`[${PART_ATTR}]`) || null;
        }
        return chain;
      };

      const showPill = (part, x, y, hasParent) => {
        if (!pickerPillEl) {
          pickerPillEl = document.createElement("div");
          pickerPillEl.setAttribute("data-dream-native-picker-pill", "1");
          pickerPillEl.style.cssText = [
            "position:fixed", "z-index:2147483647", "pointer-events:none",
            "padding:4px 9px", "border-radius:7px", "font:600 12px/1.35 -apple-system,BlinkMacSystemFont,sans-serif",
            "color:#fff", "background:rgba(16,20,28,0.92)", "border:1px solid rgba(74,158,255,0.65)",
            "box-shadow:0 4px 16px rgba(0,0,0,0.35)", "white-space:nowrap", "display:none",
          ].join(";");
          document.body.appendChild(pickerPillEl);
        }
        const hint = hasParent
          ? (zh ? "点击选中 · Tab 选上层 · ⌥点击展开菜单 · Esc 取消" : "Click · Tab parent · ⌥+Click interact · Esc")
          : (zh ? "点击选中 · ⌥点击展开菜单 · Esc 取消" : "Click · ⌥+Click interact · Esc");
        pickerPillEl.textContent = `${PART_LABELS[part]} (${part}) · ${hint}`;
        pickerPillEl.style.transform = "";
        pickerPillEl.style.display = "block";
        const px = Math.min(Math.max(8, x + 12), Math.max(8, window.innerWidth - 360));
        const py = y > 44 ? y - 34 : y + 16;
        pickerPillEl.style.left = `${px}px`;
        pickerPillEl.style.top = `${py}px`;
      };

      const applyHoveredCandidate = (x, y) => {
        const hit = pickChain[pickDepth];
        if (!hit) { clearHover(); return; }
        if (hoveredEl !== hit.el) {
          hoveredEl?.removeAttribute("data-dream-part-hover");
          hoveredEl = hit.el;
          hoveredEl.setAttribute("data-dream-part-hover", "1");
        }
        showPill(hit.part, x, y, pickChain.length > 1);
      };

      const onPickMove = (event) => {
        if (!pickActive) return;
        lastPointerX = event.clientX;
        lastPointerY = event.clientY;
        const targetEl = event.target instanceof Element ? event.target : null;
        if (!targetEl) { clearHover(); return; }
        if (targetEl !== hoveredLeaf || !pickChain.length) {
          hoveredLeaf = targetEl;
          pickChain = collectPartChain(targetEl);
          pickDepth = 0;
        }
        applyHoveredCandidate(lastPointerX, lastPointerY);
      };

      const stopPick = () => {
        if (!pickActive) return;
        pickActive = false;
        clearHover();
        window.removeEventListener("mousemove", onPickMove, true);
        window.removeEventListener("mousedown", onPickBlock, true);
        window.removeEventListener("pointerdown", onPickBlock, true);
        window.removeEventListener("click", onPickClick, true);
        window.removeEventListener("keydown", onPickKey, true);
      };

      const onPickBlock = (event) => {
        if (!pickActive) return;
        if (event.altKey) {
          setTimeout(() => { if (pickActive) refreshParts(); }, 180);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
      };

      const onPickClick = (event) => {
        if (!pickActive) return;
        if (event.altKey) {
          setTimeout(() => { if (pickActive) refreshParts(); }, 180);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        const hit = (hoveredEl && pickChain[pickDepth]?.el === hoveredEl)
          ? pickChain[pickDepth]
          : collectPartChain(event.target)[0] || null;
        stopPick();
        if (hit) {
          pendingMessage = { kind: "picked", part: hit.part };
          highlightPart(hit.part);
        } else {
          pendingMessage = { kind: "pick-cancelled" };
        }
      };

      const onPickKey = (event) => {
        if (!pickActive) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          stopPick();
          pendingMessage = { kind: "pick-cancelled" };
          return;
        }
        if (event.key === "Tab" && pickChain.length > 1) {
          event.preventDefault();
          event.stopPropagation();
          pickDepth = event.shiftKey
            ? (pickDepth - 1 + pickChain.length) % pickChain.length
            : (pickDepth + 1) % pickChain.length;
          applyHoveredCandidate(lastPointerX, lastPointerY);
        }
      };

      const highlightPart = (part) => {
        clearHighlight();
        if (!part || !Object.hasOwn(PART_LABELS, part)) return;
        refreshParts();
        ensurePickerStyle();
        let count = 0;
        for (const el of document.querySelectorAll(`[${PART_ATTR}="${part}"]`)) {
          if (el.hidden || el.getAttribute?.("aria-hidden") === "true") continue;
          el.setAttribute("data-dream-part-highlight", "1");
          count += 1;
        }
        if (!pickerPillEl) {
          pickerPillEl = document.createElement("div");
          pickerPillEl.setAttribute("data-dream-native-picker-pill", "1");
          pickerPillEl.style.cssText = [
            "position:fixed", "z-index:2147483647", "pointer-events:none",
            "padding:5px 12px", "border-radius:8px", "font:600 12px/1.35 -apple-system,BlinkMacSystemFont,sans-serif",
            "color:#fff", "background:rgba(16,20,28,0.92)", "border:1px solid rgba(74,158,255,0.75)",
            "box-shadow:0 6px 20px rgba(0,0,0,0.38)", "white-space:nowrap", "display:none",
          ].join(";");
          document.body.appendChild(pickerPillEl);
        }
        const label = PART_LABELS[part];
        pickerPillEl.textContent = count > 0
          ? (zh ? `已高亮：${label} (${part}) · 当前页面 ${count} 处` : `Highlighted: ${label} (${part}) · ${count} matched`)
          : (zh ? `「${label}」当前页面暂无匹配，切换到对应页面后生效` : `“${label}” is not visible on this Codex page`);
        pickerPillEl.style.left = "50%";
        pickerPillEl.style.top = "56px";
        pickerPillEl.style.transform = "translateX(-50%)";
        pickerPillEl.style.display = "block";
        highlightTimer = setTimeout(() => {
          if (pickerPillEl) pickerPillEl.style.transform = "";
          clearHighlight();
        }, 2200);
      };

      const setPickMode = (active) => {
        if (active) {
          if (pickActive) return;
          refreshParts();
          ensurePickerStyle();
          pickActive = true;
          window.addEventListener("mousemove", onPickMove, true);
          window.addEventListener("mousedown", onPickBlock, true);
          window.addEventListener("pointerdown", onPickBlock, true);
          window.addEventListener("click", onPickClick, true);
          window.addEventListener("keydown", onPickKey, true);
        } else {
          stopPick();
        }
      };

      const finish = (saved = false) => {
        if (!alive) return;
        alive = false;
        stopPick();
        clearHighlight();
        pickerStyleEl?.remove();
        pickerStyleEl = null;
        pickerPillEl?.remove();
        pickerPillEl = null;
        if (activeAppearanceEditor === editor) activeAppearanceEditor = null;
        if (!saved && window[STATE_KEY]?.installToken === installToken && !window[DISABLED_KEY]) {
          appearanceEntry = baseline;
          appearanceOverrides = baseline.appearanceOverrides ?? {};
          updateStyleText(baselineCss);
          applyRootState(document.documentElement);
        }
      };
      const check = () => {
        if (alive && (window[STATE_KEY] !== state || state.themeId !== config.themeID
          || state.revision !== config.revision || state.appearanceEditor !== editor
          || editor.token !== token || window[DISABLED_KEY] || Date.now() - lastPoll > 30000)) finish();
        return alive;
      };
      const editor = {
        token,
        check,
        takeMessage() {
          if (!check()) return null;
          lastPoll = Date.now();
          const msg = pendingMessage;
          pendingMessage = null;
          return msg;
        },
        preview(entry) {
          if (!check()) return false;
          const draft = copyAppearanceEntry(entry);
          if (!draft) return false;
          appearanceEntry = draft;
          appearanceOverrides = draft.appearanceOverrides ?? {};
          applyRootState(document.documentElement);
          return true;
        },
        previewCss(runtimeSource) {
          if (!check() || typeof runtimeSource !== "string") return false;
          const nextCss = runtimeSource.length > 0
            ? `${baseCssText}\n${adaptCommunityCss(runtimeSource)}\n`
            : baseCssText;
          updateStyleText(nextCss);
          refreshParts();
          return true;
        },
        setPickMode(active) {
          if (!check() || typeof active !== "boolean") return false;
          setPickMode(active);
          return true;
        },
        highlightPart(part) {
          if (!check()) return false;
          if (part !== null && (typeof part !== "string" || !Object.hasOwn(PART_LABELS, part))) return false;
          highlightPart(part);
          return true;
        },
        resolveSave(result) { if (check() && result?.saved === true) finish(true); },
        close() { finish(); },
      };
      activeAppearanceEditor = editor;
      state.appearanceEditor = editor;
      return true;
    }
    config = { token: config.token, themeID: config.themeID, revision: config.revision, language: config.language };
    activeAppearanceEditor?.close();
    const baseline = appearanceEntry;
    const initialClone = copyAppearanceEntry(initial);
    let draft = copyAppearanceEntry(initial);
    let alive = true;
    let pending = false;
    let message = null;
    let lastPoll = Date.now();
    let heartbeat = null;
    let mode = "pick";
    let picked = null;
    let hoveredPart = null;
    let collapsed = false;
    let dockSide = "right";
    let draggedPos = null;
    const openGroups = { surface: true, wallpaper: true, colors: true };
    const text = (english, chinese) => config.language === "zh" ? chinese : english;
    const themeDisplayName = String(THEME.name || config.themeID || "Codex Dream Skin").slice(0, 80);
    const stableStringify = (value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return JSON.stringify(value);
      const out = {};
      for (const key of Object.keys(value).sort()) {
        if (value[key] !== undefined) out[key] = value[key];
      }
      return JSON.stringify(out, (_k, v) => {
        if (!v || typeof v !== "object" || Array.isArray(v)) return v;
        const sorted = {};
        for (const k of Object.keys(v).sort()) if (v[k] !== undefined) sorted[k] = v[k];
        return sorted;
      });
    };
    const initialSignature = stableStringify(initialClone);
    const isDirty = () => stableStringify(draft) !== initialSignature;
    const hasAnyOverride = () => Object.keys(draft).length > 0;
    const PRESET_NAMES = {
      author: ["Author's preset", "作者自用"],
      "hacker-green": ["Hacker Green", "黑客绿"],
      "heavy-frost": ["Heavy frost", "重磨砂"],
      "night-glaze": ["Night glaze", "暗夜釉色"],
      "readability-first": ["Readability first", "可读优先"],
      "true-color": ["True color", "原色直出"],
      "purple-mood": ["Purple Mood", "紫色心情"],
    };
    const AREAS = [
      ["global", "Global", "全局"],
      ["sidebar", "Sidebar", "侧栏"],
      ["message", "Messages", "消息"],
      ["composer", "Composer", "输入框"],
      ["menu", "Menus", "菜单"],
    ];
    const areaLabel = (key) => {
      const hit = AREAS.find(([id]) => id === key);
      return hit ? text(hit[1], hit[2]) : key;
    };
    const host = document.createElement("div");
    host.setAttribute("data-dream-appearance-editor", "");
    host.lang = config.language;
    const shadow = host.attachShadow({ mode: "open" });
    const make = (tag, parent, content, attributes = {}) => {
      const node = document.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      if (content) node.textContent = content;
      parent.appendChild(node);
      return node;
    };
    const svgIcon = (paths, size = 14) => {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("width", String(size));
      svg.setAttribute("height", String(size));
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.45");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      for (const d of paths) {
        const p = document.createElementNS(ns, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
      }
      return svg;
    };
    const ICONS = {
      pick: ["M3 2.5L12.5 8L8.2 9.2L6.5 13.5L3 2.5Z"],
      interact: ["M5.5 2.5V8.5", "M5.5 5.5C5.5 4.7 6.1 4.2 6.8 4.2C7.5 4.2 8 4.7 8 5.5V8.2", "M8 6.2C8 5.4 8.6 5 9.3 5C10 5 10.5 5.5 10.5 6.2V8.4", "M10.5 7C10.5 6.3 11.1 5.9 11.7 5.9C12.4 5.9 12.9 6.4 12.9 7.1V10.2C12.9 12.3 11.3 13.8 9.2 13.8H7.8C6.2 13.8 5 12.9 4.2 11.5L2.9 9.2C2.6 8.6 2.9 7.8 3.6 7.6C4.2 7.4 4.8 7.8 5.1 8.3L5.5 9"],
      dockLeft: ["M2.5 3.5H13.5V12.5H2.5Z", "M6 3.5V12.5"],
      dockRight: ["M2.5 3.5H13.5V12.5H2.5Z", "M10 3.5V12.5"],
      collapse: ["M4.5 9.5L8 6L11.5 9.5"],
      expand: ["M4.5 6.5L8 10L11.5 6.5"],
      close: ["M4.5 4.5L11.5 11.5", "M11.5 4.5L4.5 11.5"],
      reset: ["M3.5 6.5H10C11.65 6.5 13 7.85 13 9.5C13 11.15 11.65 12.5 10 12.5H6", "M6 4L3.5 6.5L6 9"],
    };
    const style = make("style", shadow);
    style.textContent = `
      :host {
        all: initial;
        color-scheme: light dark;
        --editor-bg: light-dark(rgba(249, 250, 252, 0.92), rgba(26, 28, 34, 0.90));
        --editor-surface: light-dark(rgba(255, 255, 255, 0.88), rgba(255, 255, 255, 0.055));
        --editor-surface-hover: light-dark(rgba(0, 0, 0, 0.055), rgba(255, 255, 255, 0.10));
        --editor-segment-bg: light-dark(rgba(0, 0, 0, 0.065), rgba(255, 255, 255, 0.08));
        --editor-segment-active: light-dark(#ffffff, rgba(255, 255, 255, 0.16));
        --editor-ink: light-dark(#15181e, #f2f4f8);
        --editor-muted: light-dark(#566070, #a2acb9);
        --editor-faint: light-dark(#768090, #7c8696);
        --editor-accent: light-dark(#006ee6, #0a6fe0);
        --editor-accent-track: light-dark(#0071e3, #3b93ff);
        --editor-accent-ink: #ffffff;
        --editor-focus: light-dark(#006ee6, #5ca7ff);
        --editor-danger: light-dark(#c62828, #ff7b82);
        --editor-danger-bg: light-dark(rgba(198, 40, 40, 0.09), rgba(255, 105, 114, 0.14));
        --editor-warn: light-dark(#b25e09, #ffba52);
        --editor-edge: light-dark(rgba(15, 23, 42, 0.11), rgba(255, 255, 255, 0.11));
        --editor-edge-strong: light-dark(rgba(15, 23, 42, 0.19), rgba(255, 255, 255, 0.20));
        --editor-track: light-dark(rgba(15, 23, 42, 0.22), rgba(255, 255, 255, 0.26));
        --editor-shadow: light-dark(0 18px 44px rgba(15, 23, 42, 0.18), 0 22px 54px rgba(0, 0, 0, 0.52));
        --editor-thumb-shadow: 0 1px 3px rgba(0, 0, 0, 0.32), 0 0 0 0.5px rgba(0, 0, 0, 0.18);
        font: 12.5px/1.42 -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
        color: var(--editor-ink);
        accent-color: var(--editor-accent-track);
        -webkit-font-smoothing: antialiased;
      }
      :host([data-studio-theme="dark"]) { color-scheme: only dark; }
      :host([data-studio-theme="light"]) { color-scheme: only light; }
      * { box-sizing: border-box; }
      .sr-only {
        position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
        overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
      }
      .panel, dialog {
        color: var(--editor-ink);
        accent-color: var(--editor-accent-track);
        background: var(--editor-bg);
        border: 1px solid var(--editor-edge);
        box-shadow: var(--editor-shadow);
        backdrop-filter: blur(24px) saturate(165%);
        -webkit-backdrop-filter: blur(24px) saturate(165%);
        font: inherit;
      }
      .panel {
        position: fixed;
        top: 14px;
        right: 14px;
        left: auto;
        margin: 0;
        width: min(352px, calc(100vw - 24px));
        max-height: calc(100dvh - 28px);
        border-radius: 14px;
        overflow: hidden;
        padding: 0;
      }
      .panel[data-dock="left"] { left: 14px; right: auto; }
      .panel:not([popover]), .panel:popover-open {
        display: flex;
        flex-direction: column;
      }
      .panel[data-collapsed="true"] {
        width: min(292px, calc(100vw - 24px));
        max-height: none;
      }
      .panel[data-collapsed="true"] .studio-chrome,
      .panel[data-collapsed="true"] .studio-scroll,
      .panel[data-collapsed="true"] .studio-footer { display: none; }
      .panel:not([data-collapsed="true"]) .mini-bar { display: none; }

      .studio-header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 12px 9px 14px;
        border-bottom: 1px solid var(--editor-edge);
        cursor: grab;
        flex-shrink: 0;
        user-select: none;
      }
      .studio-header:active { cursor: grabbing; }
      .title-wrap {
        min-width: 0;
        flex: 1;
        display: grid;
        gap: 1px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .title-wrap h2 {
        margin: 0;
        font-size: 13px;
        font-weight: 600;
        letter-spacing: -0.01em;
        line-height: 1.25;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .dirty-dot {
        width: 6.5px;
        height: 6.5px;
        border-radius: 999px;
        background: var(--editor-warn);
        flex-shrink: 0;
        opacity: 0;
        transition: opacity 150ms ease;
      }
      .dirty-dot[data-dirty="true"] { opacity: 1; }
      .title-meta {
        margin: 0;
        font-size: 11px;
        color: var(--editor-muted);
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
      }
      .theme-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .part-chip {
        flex-shrink: 0;
        font-size: 10.5px;
        font-weight: 500;
        padding: 1px 6px;
        border-radius: 999px;
        background: var(--editor-segment-bg);
        color: var(--editor-ink);
      }
      .chrome-actions {
        display: flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--editor-muted);
        cursor: pointer;
        transition: background-color 140ms ease, color 140ms ease;
      }
      .icon-btn:hover:not(:disabled) {
        background: var(--editor-surface-hover);
        color: var(--editor-ink);
      }

      .mini-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 7px 10px 8px;
        flex-wrap: nowrap;
      }
      .mini-bar .mini-btn {
        min-height: 26px;
        padding: 3px 9px;
        font-size: 11.5px;
        border-radius: 7px;
      }
      .mini-bar .mini-spacer { flex: 1; }

      .studio-chrome {
        padding: 9px 12px 8px;
        display: grid;
        gap: 7px;
        border-bottom: 1px solid var(--editor-edge);
        flex-shrink: 0;
      }
      .segmented {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 2px;
        padding: 2px;
        border-radius: 8px;
        background: var(--editor-segment-bg);
      }
      .segmented button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-height: 26px;
        padding: 3px 8px;
        border: 0;
        border-radius: 6.5px;
        background: transparent;
        color: var(--editor-muted);
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        user-select: none;
        transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
      }
      .segmented button:hover:not(:disabled):not([aria-pressed="true"]) {
        color: var(--editor-ink);
      }
      .segmented button[aria-pressed="true"] {
        background: var(--editor-segment-active);
        color: var(--editor-ink);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
      }
      .mode-hint {
        margin: 0;
        font-size: 11px;
        line-height: 1.38;
        color: var(--editor-muted);
      }
      .part-tabs {
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border-radius: 8px;
        background: var(--editor-segment-bg);
      }
      .part-tabs button {
        flex: 1 0 auto;
        min-height: 25px;
        padding: 3px 6px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--editor-muted);
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        text-align: center;
        user-select: none;
        transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
      }
      .part-tabs button:hover:not(:disabled):not([aria-pressed="true"]) {
        color: var(--editor-ink);
      }
      .part-tabs button[aria-pressed="true"] {
        background: var(--editor-segment-active);
        color: var(--editor-ink);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
      }
      @media (max-width: 380px) {
        .part-tabs { flex-wrap: wrap; }
      }
      .preset-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .preset-row label {
        font-size: 11.5px;
        color: var(--editor-muted);
        flex-shrink: 0;
      }
      .preset-row select {
        flex: 1;
        min-width: 0;
        min-height: 26px;
        padding: 3px 8px;
        font-size: 12px;
      }

      .studio-scroll {
        flex: 1 1 auto;
        min-height: 120px;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 10px 12px 12px;
        scrollbar-color: var(--editor-edge-strong) transparent;
        scrollbar-width: auto;
      }
      .fields {
        display: grid;
        gap: 10px;
      }
      .group {
        border: 1px solid var(--editor-edge);
        border-radius: 10px;
        background: var(--editor-surface);
        overflow: hidden;
      }
      .group > summary {
        list-style: none;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 10px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--editor-ink);
        cursor: pointer;
        user-select: none;
      }
      .group > summary::-webkit-details-marker { display: none; }
      .group > summary::before {
        content: "";
        width: 10px;
        height: 10px;
        flex-shrink: 0;
        background: currentColor;
        opacity: 0.65;
        clip-path: polygon(25% 15%, 80% 50%, 25% 85%);
        transition: rotate 180ms ease;
        rotate: 0deg;
      }
      .group[open] > summary::before { rotate: 90deg; }
      .group > summary:hover { background: var(--editor-surface-hover); }
      .group::details-content {
        interpolate-size: allow-keywords;
        overflow: clip;
        contain: layout;
      }
      .group:not([open])::details-content { block-size: 0; }
      @media (prefers-reduced-motion: no-preference) {
        .group::details-content {
          transition: block-size 180ms ease, content-visibility 180ms ease allow-discrete;
        }
      }
      .group-body {
        display: grid;
        border-top: 1px solid var(--editor-edge);
      }
      .row {
        padding: 7px 10px;
        display: grid;
        gap: 4px;
      }
      .row + .row { border-top: 1px solid var(--editor-edge); }
      .row-inline {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .row-label {
        font-size: 12px;
        color: var(--editor-ink);
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .row-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .value {
        font-size: 11.5px;
        color: var(--editor-muted);
        font-variant-numeric: tabular-nums;
      }
      .value[data-set="true"] { color: var(--editor-ink); }
      .reset {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 22px;
        padding: 1px 6px;
        border: 1px solid var(--editor-edge);
        border-radius: 5px;
        background: transparent;
        color: var(--editor-muted);
        font-size: 11px;
        cursor: pointer;
        user-select: none;
        transition: background-color 140ms ease, color 140ms ease;
      }
      .reset:hover:not(:disabled) {
        background: var(--editor-surface-hover);
        color: var(--editor-ink);
      }
      .reset:disabled { opacity: 0.32; cursor: default; }

      button, select, input {
        font: inherit;
        color: inherit;
        accent-color: var(--editor-accent);
      }
      select {
        min-height: 28px;
        padding: 4px 8px;
        border: 1px solid var(--editor-edge-strong);
        border-radius: 7px;
        background: var(--editor-surface);
        color: var(--editor-ink);
        cursor: pointer;
      }
      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-height: 29px;
        padding: 4px 12px;
        border: 1px solid var(--editor-edge-strong);
        border-radius: 7px;
        background: var(--editor-surface);
        color: var(--editor-ink);
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        user-select: none;
        transition: background-color 140ms ease, opacity 140ms ease;
      }
      .btn:hover:not(:disabled) { background: var(--editor-surface-hover); }
      .btn.primary, .primary {
        background: var(--editor-accent);
        color: var(--editor-accent-ink);
        border-color: transparent;
      }
      .btn.primary:hover:not(:disabled), .primary:hover:not(:disabled) { filter: brightness(1.06); }
      .btn.danger {
        color: var(--editor-danger);
        border-color: transparent;
        background: var(--editor-danger-bg);
      }
      button:disabled, select:disabled, input:disabled { opacity: 0.48; cursor: default; }
      :focus-visible { outline: 2px solid var(--editor-focus); outline-offset: 2px; }

      /* Brand-consistent native range slider with live track fill */
      input[type="range"] {
        --slider-track-size: 4px;
        --slider-thumb-size: 14px;
        --slider-track-color: var(--editor-track);
        --slider-fill-color: var(--editor-accent-track);
        --slider-thumb-color: #ffffff;
        --attr-min: 0;
        --attr-max: 100;
        --control-value: 0;
        --slider-progress: calc(progress(var(--control-value), var(--attr-min), var(--attr-max)) * 100%);
        appearance: none;
        -webkit-appearance: none;
        width: 100%;
        height: 24px;
        margin: 0;
        padding: 0;
        border: 0;
        background: transparent;
        cursor: pointer;
      }
      @supports not (opacity: progress(1, 0, 100)) {
        input[type="range"] {
          --slider-progress: calc((var(--control-value) - var(--attr-min)) / (var(--attr-max) - var(--attr-min)) * 100%);
        }
      }
      input[type="range"]::-webkit-slider-runnable-track {
        height: var(--slider-track-size);
        border-radius: 999px;
        background: linear-gradient(to right, var(--slider-fill-color) var(--slider-progress), var(--slider-track-color) var(--slider-progress));
      }
      input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: var(--slider-thumb-size);
        height: var(--slider-thumb-size);
        margin-top: calc((var(--slider-track-size) - var(--slider-thumb-size)) / 2);
        border-radius: 50%;
        border: 0;
        background: var(--slider-thumb-color);
        box-shadow: var(--editor-thumb-shadow);
      }
      input[type="range"]::-moz-range-track {
        height: var(--slider-track-size);
        border: 0;
        border-radius: 999px;
        background: var(--slider-track-color);
      }
      input[type="range"]::-moz-range-progress {
        height: var(--slider-track-size);
        border-radius: 999px;
        background: var(--slider-fill-color);
      }
      input[type="range"]::-moz-range-thumb {
        width: var(--slider-thumb-size);
        height: var(--slider-thumb-size);
        border: 0;
        border-radius: 50%;
        background: var(--slider-thumb-color);
        box-shadow: var(--editor-thumb-shadow);
      }
      input[type="range"]:focus-visible { outline: 2px solid var(--editor-focus); outline-offset: 2px; border-radius: 6px; }

      /* Compact color swatch */
      input[type="color"] {
        appearance: none;
        -webkit-appearance: none;
        width: 30px;
        height: 22px;
        padding: 0;
        border: 1px solid var(--editor-edge-strong);
        border-radius: 6px;
        background: transparent;
        cursor: pointer;
        overflow: hidden;
        flex-shrink: 0;
        transition: opacity 140ms ease;
      }
      input[type="color"][data-inherited="true"] {
        opacity: 0.42;
        border-style: dashed;
      }
      input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
      input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 5px; }
      input[type="color"]::-moz-color-swatch { border: 0; border-radius: 5px; }

      /* Apple-style native checkbox switch */
      .switch-label {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        cursor: pointer;
        font-size: 12px;
        color: var(--editor-ink);
      }
      input[type="checkbox"].switch {
        appearance: none;
        -webkit-appearance: none;
        position: relative;
        width: 32px;
        height: 18px;
        margin: 0;
        border-radius: 999px;
        background: var(--editor-track);
        cursor: pointer;
        flex-shrink: 0;
        transition: background-color 160ms ease;
      }
      input[type="checkbox"].switch::before {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
        transition: transform 160ms ease;
      }
      input[type="checkbox"].switch:checked { background: var(--editor-accent-track); }
      input[type="checkbox"].switch:checked::before { transform: translateX(14px); }

      .area-note {
        margin: 0;
        padding: 7px 10px;
        border-radius: 8px;
        background: var(--editor-segment-bg);
        font-size: 11px;
        color: var(--editor-muted);
        line-height: 1.4;
      }

      .studio-footer {
        padding: 9px 12px 11px;
        border-top: 1px solid var(--editor-edge);
        display: grid;
        gap: 8px;
        flex-shrink: 0;
      }
      .status {
        margin: 0;
        min-height: 1.45em;
        font-size: 11px;
        line-height: 1.4;
        color: var(--editor-muted);
        overflow-wrap: anywhere;
      }
      .status[data-error] {
        color: var(--editor-danger);
        background: var(--editor-danger-bg);
        padding: 6px 8px;
        border-radius: 7px;
      }
      .footer-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
      }

      .confirmation {
        max-width: min(360px, calc(100vw - 32px));
        border-radius: 14px;
        padding: 18px;
      }
      .confirmation[open] { display: grid; gap: 14px; }
      .confirmation h1 { margin: 0; font-size: 15px; font-weight: 600; line-height: 1.3; }
      .confirmation p { margin: 0; font-size: 12.5px; color: var(--editor-muted); line-height: 1.48; }
      .confirmation footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
      dialog:modal { overscroll-behavior: contain; }
      dialog::backdrop {
        background: rgba(0, 0, 0, 0.42);
        backdrop-filter: blur(4px);
        overflow: hidden;
        overscroll-behavior: contain;
      }
      ::selection { color: var(--editor-accent-ink); background: var(--editor-accent); }
      @media (forced-colors: active) {
        .panel, dialog, .group, .btn, select { border: 1px solid CanvasText; }
      }
      @media (max-height: 540px) {
        .studio-chrome { padding: 8px 10px 7px; gap: 6px; }
        .studio-scroll { padding: 8px 10px; }
        .studio-footer { padding: 7px 10px 8px; gap: 6px; }
      }
      @media (prefers-reduced-motion: reduce) {
        *, *::before { transition: none !important; }
      }
    `;

    const listeners = new AbortController();
    const button = (parent, label, action, attributes = {}, iconPaths = null, hideLabel = false) => {
      const control = make("button", parent, "", { type: "button", ...attributes });
      if (iconPaths) control.appendChild(svgIcon(iconPaths, 13));
      if (label) {
        if (hideLabel) make("span", control, label, { class: "sr-only" });
        else make("span", control, label);
      }
      control.addEventListener("click", () => { if (check()) action(); }, { signal: listeners.signal });
      return control;
    };

    const panel = make("section", shadow, "", {
      class: "panel",
      role: "dialog",
      "aria-labelledby": "editor-title",
      "data-dock": dockSide,
      "data-collapsed": "false",
    });

    // Header (draggable grip + theme identity + selected part pill + Dock / Collapse / Close)
    const header = make("header", panel, "", { class: "studio-header" });
    const titleWrap = make("div", header, "", { class: "title-wrap" });
    const titleRow = make("div", titleWrap, "", { class: "title-row" });
    make("h2", titleRow, text("Appearance Studio", "外观工作室"), { id: "editor-title" });
    const dirtyDot = make("span", titleRow, "", { class: "dirty-dot", "data-dirty": "false", "aria-hidden": "true" });
    const titleMeta = make("p", titleWrap, "", { class: "title-meta" });
    make("span", titleMeta, themeDisplayName, { class: "theme-name", title: themeDisplayName });
    const partChip = make("span", titleMeta, areaLabel("global"), { class: "part-chip", id: "editor-part-chip" });

    const chromeActions = make("div", header, "", { class: "chrome-actions" });
    const dockButton = button(chromeActions, text("Move to left", "停靠左侧"), () => toggleDock(), {
      class: "icon-btn",
      id: "editor-dock",
      title: text("Switch dock side", "切换停靠位置"),
    }, ICONS.dockLeft, true);
    const collapseButton = button(chromeActions, text("Collapse", "收起面板"), () => setCollapsed(!collapsed), {
      class: "icon-btn",
      id: "editor-collapse",
      "aria-expanded": "true",
      title: text("Collapse panel", "收起面板"),
    }, ICONS.collapse, true);
    button(chromeActions, text("Close", "关闭"), () => requestClose(), {
      class: "icon-btn",
      id: "editor-close",
      title: text("Close (Esc)", "关闭 (Esc)"),
    }, ICONS.close, true);

    // Mode segmented bar + 5-part pill selector + Preset selector
    const studioChrome = make("div", panel, "", { class: "studio-chrome" });
    const modes = make("div", studioChrome, "", { class: "segmented", role: "group", "aria-label": text("Interaction mode", "交互模式") });
    const pickButton = button(modes, text("Pick a part", "选择部件"), () => setMode("pick"), {}, ICONS.pick);
    const interactButton = button(modes, text("Try the app", "体验应用"), () => setMode("interact"), {}, ICONS.interact);
    const hint = make("p", studioChrome, "", { class: "mode-hint" });

    // Accessible native select kept in sync with 1-click visual part tabs
    const area = make("select", studioChrome, "", { id: "editor-area", class: "sr-only", tabindex: "-1", "aria-hidden": "true" });
    const partTabs = make("div", studioChrome, "", { class: "part-tabs", role: "group", "aria-label": text("Appearance area", "外观区域") });
    const tabButtons = new Map();
    for (const [val, english, chinese] of AREAS) {
      make("option", area, text(english, chinese), { value: val });
      const tb = button(partTabs, text(english, chinese), () => {
        if (pending || area.value === val) return;
        area.value = val;
        clearPick();
        syncAreaChrome();
        renderFields();
      }, { "data-area": val, "aria-pressed": String(val === "global") });
      tabButtons.set(val, tb);
    }

    const presetRow = make("div", studioChrome, "", { class: "preset-row" });
    make("label", presetRow, text("Preset", "内置预设"), { for: "editor-preset" });
    const presetSelect = make("select", presetRow, "", { id: "editor-preset" });
    make("option", presetSelect, text("Custom / Theme", "自定义 / 跟随主题"), { value: "" });
    for (const key of Object.keys(appearancePresets)) {
      const names = PRESET_NAMES[key];
      make("option", presetSelect, names ? text(names[0], names[1]) : key, { value: key });
    }
    const resetAllButton = button(presetRow, text("Reset all", "全部继承"), () => {
      if (pending || !hasAnyOverride()) return;
      draft = {};
      customize();
      preview();
      renderFields();
      syncChrome();
    }, { class: "reset", id: "editor-reset-all", title: text("Reset all overrides to theme defaults", "清除全部覆盖并恢复主题默认") });

    // Scrollable fields container
    const scrollArea = make("div", panel, "", { class: "studio-scroll" });
    const fields = make("div", scrollArea, "", { class: "fields" });

    // Sticky footer (status + Cancel / Save)
    const footer = make("footer", panel, "", { class: "studio-footer" });
    const status = make("p", footer, text("Preview only. Save applies these settings locally.", "当前仅为预览，保存后写入本机设置。"), {
      class: "status",
      role: "status",
      "aria-live": "polite",
    });
    const actions = make("div", footer, "", { class: "footer-actions" });
    button(actions, text("Cancel", "取消"), () => requestClose(), { class: "btn" });
    const saveButton = button(actions, text("Save", "保存"), () => save(), { class: "btn primary" });

    // Collapsed mini floating bar (placed after main controls in DOM so visible main buttons match first)
    const miniBar = make("div", panel, "", { class: "mini-bar" });
    const miniModeBtn = button(miniBar, text("Try the app", "体验应用"), () => setMode(mode === "pick" ? "interact" : "pick"), {
      class: "btn mini-btn",
      id: "editor-mini-mode",
    });
    make("span", miniBar, "", { class: "mini-spacer" });
    const miniSaveBtn = button(miniBar, text("Save", "保存"), () => save(), {
      class: "btn primary mini-btn",
      id: "editor-mini-save",
    });

    // Native modal confirmation dialog (no role="dialog"/aria-modal per HTML dialog spec)
    const confirmation = make("dialog", shadow, "", {
      class: "confirmation",
      closedby: "none",
      "aria-labelledby": "editor-confirm-title",
      "aria-describedby": "editor-confirm-description",
    });
    make("h1", confirmation, text("Save your changes?", "保存更改？"), { id: "editor-confirm-title" });
    make("p", confirmation, text("Your preview has unsaved changes. Save them, discard them, or keep editing.",
      "预览中有尚未保存的更改。可以保存、放弃更改或继续编辑。"), { id: "editor-confirm-description" });
    const confirmActions = make("footer", confirmation);
    button(confirmActions, text("Discard", "放弃更改"), () => finish(false), { class: "btn danger" });
    button(confirmActions, text("Continue editing", "继续编辑"), () => confirmation.close(), { class: "btn", autofocus: "" });
    button(confirmActions, text("Save", "保存"), () => { confirmation.close(); save(); }, { class: "btn primary" });

    // Clean, non-intrusive hover & picked highlight rules inside host page
    const pickerStyle = document.createElement("style");
    pickerStyle.textContent = [
      'html[data-dream-skin="active"] [data-dream-editor-hover]:not([data-dream-editor-picked]) { outline: 1.5px dashed rgba(76, 157, 255, 0.72) !important; outline-offset: -2px !important; }',
      'html[data-dream-skin="active"] [data-dream-editor-picked] { outline: 2px solid #4588ed !important; outline-offset: -2px !important; }',
    ].join("\n");

    const clearHover = () => { hoveredPart?.removeAttribute("data-dream-editor-hover"); hoveredPart = null; };
    const clearPick = () => {
      clearHover();
      picked?.removeAttribute("data-dream-editor-picked");
      picked = null;
    };

    const syncPanelTheme = () => {
      const shell = resolvedShell();
      host.setAttribute("data-studio-theme", shell);
    };

    const panelMetrics = () => {
      const width = panel.offsetWidth || (collapsed ? 292 : Math.min(352, Math.max(240, window.innerWidth - 24)));
      const height = panel.offsetHeight || (collapsed ? 84 : Math.min(620, Math.max(240, window.innerHeight - 28)));
      const left = draggedPos ? draggedPos.x : (dockSide === "right" ? Math.max(12, window.innerWidth - width - 16) : 16);
      const top = draggedPos ? draggedPos.y : 16;
      return { width, height, left, top };
    };

    const spanText = (label, className = "") => {
      const node = document.createElement("span");
      if (className) node.className = className;
      node.textContent = label;
      return node;
    };

    const clampPanelToViewport = () => {
      if (!draggedPos) return;
      const metrics = panelMetrics();
      const maxX = Math.max(12, window.innerWidth - Math.max(metrics.width, 220) - 12);
      const maxY = Math.max(12, window.innerHeight - Math.max(metrics.height, 44) - 12);
      draggedPos.x = clamp(draggedPos.x, 12, maxX);
      draggedPos.y = clamp(draggedPos.y, 12, maxY);
      panel.style.left = `${Math.round(draggedPos.x)}px`;
      panel.style.top = `${Math.round(draggedPos.y)}px`;
      panel.style.right = "auto";
    };

    const toggleDock = () => {
      draggedPos = null;
      panel.style.left = "";
      panel.style.top = "";
      panel.style.right = "";
      dockSide = dockSide === "right" ? "left" : "right";
      panel.setAttribute("data-dock", dockSide);
      const lbl = dockSide === "right" ? text("Move to left", "停靠左侧") : text("Move to right", "停靠右侧");
      dockButton.title = lbl;
      dockButton.replaceChildren(
        svgIcon(dockSide === "right" ? ICONS.dockLeft : ICONS.dockRight, 13),
        spanText(lbl, "sr-only"),
      );
    };

    const setCollapsed = (next) => {
      collapsed = Boolean(next);
      panel.setAttribute("data-collapsed", String(collapsed));
      collapseButton.setAttribute("aria-expanded", String(!collapsed));
      const lbl = collapsed ? text("Expand", "展开面板") : text("Collapse", "收起面板");
      collapseButton.title = lbl;
      collapseButton.replaceChildren(
        svgIcon(collapsed ? ICONS.expand : ICONS.collapse, 13),
        spanText(lbl, "sr-only"),
      );
      if (collapsed) clearHover();
      clampPanelToViewport();
    };

    // Header drag support (stays strictly inside viewport; ignores clicks on chrome buttons)
    let dragOffset = null;
    header.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button") || pending) return;
      const metrics = panelMetrics();
      dragOffset = { dx: event.clientX - metrics.left, dy: event.clientY - metrics.top };
      header.setPointerCapture?.(event.pointerId);
    }, { signal: listeners.signal });
    header.addEventListener("pointermove", (event) => {
      if (!dragOffset) return;
      draggedPos = { x: event.clientX - dragOffset.dx, y: event.clientY - dragOffset.dy };
      clampPanelToViewport();
    }, { signal: listeners.signal });
    const stopDrag = () => { dragOffset = null; };
    header.addEventListener("pointerup", stopDrag, { signal: listeners.signal });
    header.addEventListener("pointercancel", stopDrag, { signal: listeners.signal });
    window.addEventListener("resize", () => clampPanelToViewport(), { signal: listeners.signal });

    const finish = (saved) => {
      if (!alive) return;
      alive = false;
      pending = false;
      message = saved ? null : { kind: "cancel" };
      listeners.abort();
      if (heartbeat) clearInterval(heartbeat);
      clearPick();
      if (confirmation.open) confirmation.close();
      if (typeof panel.hidePopover === "function" && panel.matches(":popover-open")) panel.hidePopover();
      host.remove();
      pickerStyle.remove();
      if (activeAppearanceEditor === editor) activeAppearanceEditor = null;
      if (!saved) {
        appearanceEntry = baseline;
        appearanceOverrides = baseline.appearanceOverrides ?? {};
        if (window[STATE_KEY]?.installToken === installToken && !window[DISABLED_KEY]) applyRootState(document.documentElement);
      }
    };

    const check = () => {
      const current = window[STATE_KEY];
      if (alive && (current !== state || current.themeId !== config.themeID || current.revision !== config.revision
        || current.appearanceEditor !== editor || editor.token !== config.token || window[DISABLED_KEY] || !host.isConnected
        || Date.now() - lastPoll > 30000)) finish(false);
      return alive;
    };

    const preview = () => {
      if (!check() || pending) return;
      appearanceEntry = draft;
      appearanceOverrides = draft.appearanceOverrides ?? {};
      applyRootState(document.documentElement);
      syncPanelTheme();
    };

    const syncAreaChrome = () => {
      const currentArea = area.value;
      partChip.textContent = areaLabel(currentArea);
      for (const [val, btn] of tabButtons) {
        btn.setAttribute("aria-pressed", String(val === currentArea));
      }
    };

    const syncChrome = () => {
      const dirty = isDirty();
      dirtyDot.setAttribute("data-dirty", String(dirty));
      presetSelect.value = typeof draft.appearancePreset === "string" && Object.hasOwn(appearancePresets, draft.appearancePreset)
        ? draft.appearancePreset : "";
      resetAllButton.disabled = pending || !hasAnyOverride();
      syncAreaChrome();
    };

    const customize = () => {
      delete draft.appearancePreset;
      delete draft.appearancePresetEditable;
      status.textContent = text("Unsaved preview", "尚未保存的预览");
      status.removeAttribute("data-error");
      syncChrome();
    };

    const controlSyncs = [];
    const renderFields = () => {
      fields.replaceChildren();
      controlSyncs.length = 0;

      const makeGroup = (groupKey, title) => {
        const details = make("details", fields, "", { class: "group", "data-group": groupKey });
        if (openGroups[groupKey] !== false) details.open = true;
        make("summary", details, title);
        details.addEventListener("toggle", () => { openGroups[groupKey] = details.open; }, { signal: listeners.signal });
        return make("div", details, "", { class: "group-body" });
      };

      const addRangeOrColor = (parent, group, key, label, maximum = 100, color = false) => {
        const row = make("div", parent, "", { class: "row" });
        const identifier = `editor-${key}`;
        const source = () => group ? draft[group]?.[key] : draft[key];

        if (color) {
          const top = make("div", row, "", { class: "row-inline" });
          make("label", top, label, { for: identifier, class: "row-label" });
          const right = make("div", top, "", { class: "row-right" });
          const output = make("span", right, "", { class: "value" });
          const input = make("input", right, "", { id: identifier, type: "color" });
          const reset = button(right, text("Inherit", "继承"), () => {
            if (pending) return;
            customize();
            if (group) {
              delete draft[group]?.[key];
              if (!Object.keys(draft[group] ?? {}).length) delete draft[group];
            } else delete draft[key];
            preview(); update(); syncChrome();
          }, { class: "reset", "aria-label": `${label}: ${text("inherit", "继承")}` });
          const update = () => {
            const val = source();
            input.value = String(val ?? "#000000");
            input.setAttribute("data-inherited", String(val === undefined));
            output.textContent = val === undefined ? text("Inherited", "已继承") : val.toUpperCase();
            output.setAttribute("data-set", String(val !== undefined));
            reset.disabled = pending || val === undefined;
          };
          input.addEventListener("input", () => {
            if (!check()) return;
            if (pending) { update(); return; }
            customize();
            if (group) (draft[group] ??= {})[key] = input.value;
            else draft[key] = input.value;
            preview(); update(); syncChrome();
          }, { signal: listeners.signal });
          controlSyncs.push(update);
          update();
          return;
        }

        const top = make("div", row, "", { class: "row-inline" });
        make("label", top, label, { for: identifier, class: "row-label" });
        const right = make("div", top, "", { class: "row-right" });
        const output = make("span", right, "", { class: "value" });
        const reset = button(right, text("Inherit", "继承"), () => {
          if (pending) return;
          customize();
          if (group) {
            delete draft[group]?.[key];
            if (!Object.keys(draft[group] ?? {}).length) delete draft[group];
          } else delete draft[key];
          preview(); update(); syncChrome();
        }, { class: "reset", "aria-label": `${label}: ${text("inherit", "继承")}` });
        const input = make("input", row, "", { id: identifier, type: "range", min: "0", max: String(maximum), step: "0.01" });
        const update = () => {
          const val = source();
          const num = val ?? 0;
          input.value = String(num);
          input.style.setProperty("--attr-min", "0");
          input.style.setProperty("--attr-max", String(maximum));
          input.style.setProperty("--control-value", String(num));
          output.textContent = val === undefined ? text("Inherited", "已继承") : `${val}${maximum === 60 ? " px" : "%"}`;
          output.setAttribute("data-set", String(val !== undefined));
          input.setAttribute("aria-valuetext", output.textContent);
          reset.disabled = pending || val === undefined;
        };
        input.addEventListener("input", () => {
          if (!check()) return;
          if (pending) { update(); return; }
          customize();
          const num = Number(input.value);
          if (group) (draft[group] ??= {})[key] = num;
          else draft[key] = num;
          if (group === "surfaceTransparency" || key === "transparency") {
            draft.followTheme = false;
            draft.transparencyEnabled = true;
          }
          preview();
          for (const fn of controlSyncs) fn();
          syncChrome();
        }, { signal: listeners.signal });
        controlSyncs.push(update);
        update();
      };

      const addSwitch = (parent, key, label, defaultValue, onToggle) => {
        const row = make("div", parent, "", { class: "row" });
        const identifier = `editor-${key}`;
        const wrap = make("label", row, "", { class: "switch-label", for: identifier });
        make("span", wrap, label);
        const input = make("input", wrap, "", { id: identifier, type: "checkbox", class: "switch" });
        const update = () => {
          const currentVal = draft[key];
          input.checked = currentVal === undefined ? defaultValue : Boolean(currentVal);
        };
        input.addEventListener("change", () => {
          if (!check()) return;
          if (pending) { update(); return; }
          customize();
          onToggle(input.checked);
          preview();
          for (const fn of controlSyncs) fn();
          syncChrome();
        }, { signal: listeners.signal });
        controlSyncs.push(update);
        update();
      };

      const addShellSelect = (parent) => {
        const row = make("div", parent, "", { class: "row" });
        const top = make("div", row, "", { class: "row-inline" });
        make("label", top, text("Appearance mode", "深浅外观"), { for: "editor-shell", class: "row-label" });
        const select = make("select", top, "", { id: "editor-shell" });
        for (const [val, en, zh] of [
          ["", "Theme default", "跟随主题"],
          ["auto", "Follow app", "跟随应用"],
          ["light", "Light", "浅色"],
          ["dark", "Dark", "深色"],
        ]) make("option", select, text(en, zh), { value: val });
        const update = () => { select.value = draft.appearanceOverrides?.shell ?? ""; };
        select.addEventListener("change", () => {
          if (!check()) return;
          if (pending) { update(); return; }
          customize();
          if (select.value) (draft.appearanceOverrides ??= {}).shell = select.value;
          else if (draft.appearanceOverrides) {
            delete draft.appearanceOverrides.shell;
            if (!Object.keys(draft.appearanceOverrides).length) delete draft.appearanceOverrides;
          }
          preview(); update(); syncChrome();
        }, { signal: listeners.signal });
        controlSyncs.push(update);
        update();
      };

      if (area.value === "global") {
        const surfaceGroup = makeGroup("surface", text("Surface & Mode", "表面透明度与模式"));
        addRangeOrColor(surfaceGroup, null, "transparency", text("Transparency", "透明度"));
        addSwitch(surfaceGroup, "transparencyEnabled", text("Enable transparency", "启用透明度"), true, (checked) => {
          if (!checked) draft.transparencyEnabled = false;
          else if (initialClone.transparencyEnabled !== undefined || draft.transparency !== undefined || draft.surfaceTransparency) {
            draft.transparencyEnabled = true;
          } else delete draft.transparencyEnabled;
        });
        addSwitch(surfaceGroup, "followTheme", text("Follow theme transparency", "透明度跟随主题"), false, (checked) => {
          if (checked) draft.followTheme = true;
          else if (initialClone.followTheme !== undefined) draft.followTheme = false;
          else delete draft.followTheme;
        });
        addShellSelect(surfaceGroup);

        const wallGroup = makeGroup("wallpaper", text("Wallpaper & Borders", "壁纸遮罩与边框"));
        addRangeOrColor(wallGroup, "appearanceOverrides", "overlayColor", text("Overlay color", "遮罩颜色"), 100, true);
        addRangeOrColor(wallGroup, "appearanceOverrides", "overlayOpacity", text("Overlay opacity", "遮罩不透明度"));
        addRangeOrColor(wallGroup, "appearanceOverrides", "borderOpacity", text("Border opacity", "边框浓度"));

        const colorGroup = makeGroup("colors", text("Text & Accent Colors", "文字与强调配色"));
        addRangeOrColor(colorGroup, "appearanceOverrides", "accentColor", text("Accent color", "强调色"), 100, true);
        addRangeOrColor(colorGroup, "appearanceOverrides", "textColor", text("Text color", "文字颜色"), 100, true);
        addRangeOrColor(colorGroup, "appearanceOverrides", "mutedColor", text("Muted text color", "次要文字颜色"), 100, true);
        addRangeOrColor(colorGroup, "appearanceOverrides", "caretColor", text("Caret color", "输入光标颜色"), 100, true);
      } else if (area.value === "menu") {
        const menuGroup = makeGroup("surface", text("Menus & Popovers", "弹出菜单与浮层"));
        addRangeOrColor(menuGroup, "appearanceOverrides", "menuColor", text("Menu color", "菜单底色"), 100, true);
        addRangeOrColor(menuGroup, "appearanceOverrides", "menuTransparency", text("Menu transparency", "菜单透明度"));
        addRangeOrColor(menuGroup, "appearanceOverrides", "menuBlur", text("Menu blur", "菜单模糊"), 60);
      } else {
        const partGroup = makeGroup("surface", areaLabel(area.value));
        addRangeOrColor(partGroup, "surfaceTransparency", area.value, text("Transparency", "透明度"));
        if (area.value === "message" || area.value === "composer") {
          addRangeOrColor(partGroup, "surfaceTransparency", `${area.value}Focused`, text("Focused transparency", "聚焦时透明度"));
        }
        if (area.value === "composer") {
          addRangeOrColor(partGroup, "appearanceOverrides", "composerColor", text("Composer color", "输入框底色"), 100, true);
          addRangeOrColor(partGroup, "appearanceOverrides", "composerBlur", text("Blur", "模糊"), 60);
        }
        if (draft.transparencyEnabled === false || draft.followTheme === true) {
          make("p", fields, draft.transparencyEnabled === false
            ? text("Global transparency is turned off. Dragging a slider re-enables it.", "全局透明度已关闭；拖动任意透明度滑块会自动重新启用。")
            : text("Follow theme transparency is on. Dragging a slider switches to custom transparency.", "当前开启了透明度跟随主题；拖动滑块会切换为自定义透明度。"),
            { class: "area-note" });
        }
      }
      syncChrome();
    };

    const setMode = (value) => {
      mode = value;
      clearPick();
      pickButton.setAttribute("aria-pressed", String(mode === "pick"));
      interactButton.setAttribute("aria-pressed", String(mode === "interact"));
      const miniLabel = mode === "pick" ? text("Try the app", "体验应用") : text("Pick a part", "选择部件");
      miniModeBtn.replaceChildren(spanText(miniLabel));
      hint.textContent = mode === "pick"
        ? text("Click a sidebar, message or composer to select it. Other controls work normally.", "点击侧栏、消息或输入框直接选中；其他控件正常工作。")
        : text("Use the app normally to inspect real hover and focus. Switch back to Pick to select parts.", "正常体验真实悬停与聚焦效果；切回选择部件可继续点选。");
    };

    const setPending = (value) => {
      pending = value;
      for (const node of shadow.querySelectorAll("button, input, select")) node.disabled = value;
      panel.setAttribute("aria-busy", String(value));
      const saveLabel = value ? text("Saving…", "正在保存…") : text("Save", "保存");
      saveButton.replaceChildren(spanText(saveLabel));
      miniSaveBtn.replaceChildren(spanText(saveLabel));
      if (!value) {
        for (const fn of controlSyncs) fn();
        syncChrome();
      }
    };

    const save = () => {
      if (!check() || pending) return;
      const entry = copyAppearanceEntry(draft);
      if (!entry) return;
      if (JSON.stringify(entry).length > 4096) return;
      message = { kind: "save", entry };
      setPending(true);
      status.removeAttribute("data-error");
      status.textContent = text("Waiting for the local app to save…", "等待本机应用确认保存…");
    };

    const requestClose = () => {
      if (pending) return;
      if (!isDirty()) finish(false);
      else if (!confirmation.open) confirmation.showModal();
    };

    const targetPart = (event) => {
      if (event.composedPath().includes(host)) return null;
      return event.composedPath().find((node) => partNodes.has(node)
        && ["sidebar", "message", "composer"].includes(node.getAttribute(PART_ATTR))) ?? null;
    };

    const onPointerHover = (event) => {
      if (!check() || mode !== "pick" || pending || confirmation.open || collapsed) {
        clearHover();
        return;
      }
      const target = targetPart(event);
      if (target === hoveredPart) return;
      clearHover();
      if (target) {
        hoveredPart = target;
        hoveredPart.setAttribute("data-dream-editor-hover", "");
      }
    };

    const pick = (event) => {
      if (!check() || mode !== "pick" || pending || confirmation.open) return;
      const target = targetPart(event);
      if (!target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type !== "click") return;
      clearPick();
      picked = target;
      picked.setAttribute("data-dream-editor-picked", "");
      area.value = target.getAttribute(PART_ATTR);
      if (collapsed) setCollapsed(false);
      syncAreaChrome();
      renderFields();
      status.removeAttribute("data-error");
      status.textContent = text("Selected: ", "已选择：") + areaLabel(area.value);
    };

    const editor = {
      token: config.token,
      takeMessage() { check(); if (alive) lastPoll = Date.now(); const next = message; message = null; return next; },
      resolveSave(result) {
        if (!check() || !pending || typeof result?.saved !== "boolean") return;
        message = null;
        if (result.saved) finish(true);
        else {
          setPending(false);
          if (collapsed) setCollapsed(false);
          status.setAttribute("data-error", "");
          status.textContent = typeof result.message === "string" && result.message.trim()
            ? result.message.slice(0, 512) : text("Could not save. Keep editing or retry Save.", "保存失败。可以继续编辑或重试保存。");
        }
      },
      close() { finish(false); },
      check,
    };

    activeAppearanceEditor = editor;
    state.appearanceEditor = editor;
    heartbeat = setInterval(check, 5000);

    area.addEventListener("change", () => {
      if (check() && !pending) {
        clearPick();
        syncAreaChrome();
        renderFields();
      }
    }, { signal: listeners.signal });

    presetSelect.addEventListener("change", () => {
      if (!check() || pending) return;
      const key = presetSelect.value;
      if (!key) {
        customize();
        return;
      }
      const templateEntry = copyAppearanceEntry(appearancePresets[key]);
      if (!templateEntry) { syncChrome(); return; }
      draft = {
        ...templateEntry,
        transparencyEnabled: true,
        followTheme: false,
        appearancePreset: key,
        appearancePresetEditable: true,
      };
      status.removeAttribute("data-error");
      const names = PRESET_NAMES[key];
      status.textContent = text("Preset applied: ", "已应用预设：") + (names ? text(names[0], names[1]) : key);
      preview();
      renderFields();
      syncChrome();
    }, { signal: listeners.signal });

    for (const type of ["pointerdown", "mousedown", "click", "dblclick"]) {
      window.addEventListener(type, pick, { capture: true, signal: listeners.signal });
    }
    window.addEventListener("pointermove", onPointerHover, { capture: true, passive: true, signal: listeners.signal });
    window.addEventListener("keydown", (event) => {
      if (!check() || confirmation.open) return;
      const inStudio = event.composedPath().includes(host);
      if (inStudio && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        event.stopImmediatePropagation();
        save();
        return;
      }
      if (inStudio && event.altKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setMode(mode === "pick" ? "interact" : "pick");
        return;
      }
      if (event.key !== "Escape") return;
      if (!inStudio && (mode !== "pick" || !targetPart(event))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      requestClose();
    }, { capture: true, signal: listeners.signal });
    confirmation.addEventListener("cancel", (event) => {
      event.stopPropagation();
      event.preventDefault();
      confirmation.close();
    }, { signal: listeners.signal });

    syncPanelTheme();
    document.body.appendChild(host);
    (document.head || document.documentElement).appendChild(pickerStyle);
    renderFields();
    setMode("pick");
    if (typeof panel.showPopover === "function") {
      panel.setAttribute("popover", "manual");
      panel.showPopover();
    }
    return true;
  };
