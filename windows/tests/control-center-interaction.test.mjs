import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../assets");
const control = await fs.readFile(path.join(assets, "control-center.js"), "utf8");
const css = await fs.readFile(path.join(assets, "dream-skin.css"), "utf8");
const renderer = await fs.readFile(path.join(assets, "renderer-inject.js"), "utf8");
const injector = await fs.readFile(path.resolve(here, "../scripts/injector.mjs"), "utf8");
assert.doesNotMatch(control, /(?:class=["']|className\s*=\s*["']|classList\.add\(["'])(?:dream-|codex-dream-skin)/,
  "Decorations must not trigger the renderer's business-class pollution check.");
const nahida = css.slice(css.indexOf("/* Nahida control bindings"));
assert.ok(nahida.startsWith("/* Nahida control bindings"));

// Keep the native app's drag map intact. Only the shadow controls opt in to
// hit testing and opt out of their containing title-bar drag region.
assert.match(control, /:host\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?inset:\s*0;[\s\S]*?pointer-events:\s*none;/);
assert.match(control, /\.launcher,\.usage-meter,\.panel\s*\{\s*pointer-events:\s*auto;/);
assert.match(control, /\.launcher,\.usage-meter,\.panel,\.panel \*\s*\{[\s\S]*?-webkit-app-region:\s*no-drag\s*!important;/);
assert.match(nahida, /#dream-skin-control-host\s*\{[^}]*z-index:\s*2147483600\s*!important;[^}]*pointer-events:\s*none\s*!important;/);
assert.doesNotMatch(nahida, /-webkit-app-region\s*:/);
assert.doesNotMatch(nahida, /:has\(\[role="dialog"\]\)\s+#dream-skin-control-host/);
assert.match(control, /shadow\.addEventListener\("click",\s*onShadowClick\)/);
assert.match(control, /button\.classList\.contains\("launcher"\)\)\s*return setPanelOpen\(!panelOpen\)/);
assert.match(control, /data-action="pause-skin"[\s\S]*?立即取消皮肤/);
assert.match(control, /action === "pause-skin"[\s\S]*?runtime\.control\?\.pauseBinding[\s\S]*?globalThis\[bindingName\]/);
assert.match(control, /isOpen:\s*\(\)\s*=>\s*panelOpen/);
assert.match(control, /launcher-mark[\s\S]*?runtime\.dreamSkinIconUrl[\s\S]*?<img src=/);
assert.match(control, /\.launcher\s*\{[\s\S]*?border:0;[\s\S]*?box-shadow:none;/);
assert.match(control, /\.usage-meter\s*\{[\s\S]*?border:0;[\s\S]*?box-shadow:none;/);
assert.match(control, /title="今日 Token"[\s\S]*?<span>今日 Token<\/span>/);
assert.match(injector, /Date\.now\(\) - lastUsageRefreshAt >= 5000/);
assert.match(control, /usageSnapshot = next;\s*runtime\.usage = next;/);

// Native suggestions remain in the DOM and retain their original inline style.
assert.match(control, /currentSuggestions[\s\S]*?setAttribute\("data-dream-native-suggestions", "hidden"\)/);
assert.match(control, /for \(const nativeGroup of hiddenSuggestions\)[\s\S]*?removeAttribute\("data-dream-native-suggestions"\)/);
assert.doesNotMatch(control, /nativeGroup\.style\?\.(?:setProperty|removeProperty)/);
assert.match(nahida, /\[data-dream-native-suggestions="hidden"\]\s*\{\s*display:\s*none !important;/);
assert.match(nahida, /#codex-dream-capability-grid button:focus-visible\s*\{\s*outline:/);
assert.match(control, /document\.execCommand\?\.\("insertText", false, prompt\)/);
assert.match(control, /getOwnPropertyDescriptor\(Object\.getPrototypeOf\(editor\), "value"\)/);

// Wallpaper and Gaussian material do not alter the native WebView geometry.
assert.match(nahida, /body\s*\{\s*isolation:\s*isolate;\s*\}[\s\S]*?#dream-skin-media-layer\s*\{[^}]*z-index:\s*-2;/);
assert.match(nahida, /body > #root\s*\{[^}]*z-index:\s*auto;/);
assert.match(nahida, /body > \[data-dream-browser-host\]\s*\{[^}]*z-index:\s*-1 !important;/);
assert.match(nahida, /body > \[data-dream-browser-host="active"\]\s*\{[^}]*z-index:\s*1 !important;/);
assert.match(nahida, /\[data-dream-browser-reflow="true"\] body > \[data-dream-browser-host\]\s*\{[^}]*z-index:\s*-1 !important;/);
assert.match(control, /style\.visibility === "hidden"[\s\S]*?node = node\.parentElement/);
assert.match(control, /querySelectorAll\("webview"\)[\s\S]*?hosts\.set\(hostNode,[\s\S]*?browserActive\(webview\)/);
assert.match(control, /record[s]?\.some\(browserMutationRelevant\)[\s\S]*?syncBrowserHosts\(\)/);
assert.match(control, /attributeFilter:\s*\["class", "style"\][\s\S]*?addEventListener\("resize", onBrowserResize\)/);
assert.doesNotMatch(control, /webview\.style\.(?:setProperty|removeProperty)|webview\.getBoundingClientRect|hostNode\.style\.(?:setProperty|removeProperty)/);
assert.match(renderer, /data-dream-wallpaper-source[\s\S]*?"custom"\s*\?\s*"none"/);
assert.match(nahida, /data-dream-wallpaper-source="custom"\] body\s*\{\s*background-color:\s*transparent\s*!important;/);
assert.match(control, /data-action="wallpaper-default">恢复默认壁纸</);
assert.match(control, /image\.addEventListener\("load"[\s\S]*?generation !== mediaGeneration[\s\S]*?video\.addEventListener\("loadeddata"[\s\S]*?generation !== mediaGeneration/);
assert.match(control, /data-wallpaper-setting="fit"[\s\S]*?智能适配（推荐）/);
assert.match(control, /mismatch > 1\.18 \? "contain" : "cover"/);
assert.match(control, /fallbackUrl:\s*item\.appPreviewUrl\s*\|\|\s*item\.previewUrl[\s\S]*?addEventListener\("error",\s*\(\)\s*=>\s*mountImage\(source\.fallbackUrl\)/);
assert.match(control, /item\?\.usable !== false[\s\S]*?item\?\.playable[\s\S]*?item\?\.usable !== false[\s\S]*?appPreviewUrl/);
assert.match(control, /item\.usable === false[\s\S]*?source:\s*"default"[\s\S]*?data-dream-wallpaper-source",\s*"default"/);
assert.match(control, /item\.usable === false\s*\?\s*`?\$\{item\.type\}（仅低清预览，已禁用）`?[\s\S]*?"disabled"/);
assert.match(control, /overflow-x:\s*hidden;[\s\S]*?select,input\[type="color"\]\s*\{[\s\S]*?min-width:\s*0;[\s\S]*?max-width:\s*100%;/);
assert.match(control, /settings\.wallpaper\s*=\s*\{\s*source:\s*"wallpaper-engine"[\s\S]*?persist\(\);\s*applyRangeSettings\(\);\s*await configureMediaNode\(\)/);
assert.match(control, /const defaultSettings = \{[\s\S]*?customized:\s*false,[\s\S]*?global:\s*"gaussian",[\s\S]*?sidebar:\s*"inherit",[\s\S]*?topbar:\s*"inherit",[\s\S]*?composer:\s*"inherit"/);
assert.match(control, /isLegacyDefaultVisual\(settings\)[\s\S]*?settings\.customized\s*=\s*false/);
assert.match(nahida, /#dream-skin-chrome-glass-layer::before[\s\S]*?#dream-skin-chrome-glass-layer::after[\s\S]*?height:\s*36px[\s\S]*?width:\s*var\(--dream-sidebar-width,[\s\S]*?backdrop-filter:\s*var\(--dream-filter-global\)/);
assert.doesNotMatch(nahida.match(/#dream-skin-chrome-glass-layer\s*\{[^}]*\}/)?.[0] || "", /clip-path|(?:-webkit-)?mask|backdrop-filter/);
assert.match(nahida, /data-dream-effect-right[\s\S]*?data-app-shell-focus-area="right-panel"[\s\S]*?backdrop-filter:\s*var\(--dream-filter-right\)/);
assert.match(nahida, /aside\[data-app-shell-focus-area="right-panel"\][\s\S]*?\[class\*="bg-token-main-surface-primary"\][\s\S]*?background-color:\s*transparent\s*!important;[\s\S]*?background-image:\s*none\s*!important;/);
assert.match(nahida, /aside\[data-app-shell-focus-area="right-panel"\] \.h-toolbar\s*\{[^}]*background:\s*transparent\s*!important;[^}]*backdrop-filter:\s*none\s*!important;/);
assert.match(nahida, /:has\(\.xterm\)\s*\{[^}]*backdrop-filter:\s*var\(--dream-filter-terminal\)/);
assert.match(nahida, /:has\(\.xterm\) > \.h-toolbar-pane\s*\{[^}]*background-color:\s*transparent\s*!important;[^}]*backdrop-filter:\s*none\s*!important;/);
assert.match(nahida, /\.thread-scroll-container \.vertical-scroll-fade-mask\s*\{[^}]*mask-image:\s*none\s*!important;/);
assert.match(nahida, /\[data-thread-scroll-footer="true"\] > \.pointer-events-none\.absolute\.inset-x-0\.bottom-0\s*\{\s*display:\s*none\s*!important;/);
assert.match(nahida, /data-dream-effect-composer\]:not\(\[data-dream-appearance~="composer-blur"\]\)/);
assert.match(nahida, /data-dream-effect-overlays\]:not\(\[data-dream-appearance~="menu-blur"\]\)/);
assert.match(nahida, /data-dream-font-sidebar="custom"/);
assert.match(nahida, /data-dream-color-sidebar="custom"/);
assert.doesNotMatch(control.match(/const glassSelector\s*=\s*\[[\s\S]*?\]\.join\(","\);/)?.[0] || "", /\[role="dialog"\]|\[data-ds-part="dialog"\]/);
assert.match(control, /candidate\.closest\?\.\('\[role="dialog"\],\[role="alertdialog"\],\[aria-modal="true"\]'\)[\s\S]*?resetActiveGlass/);
assert.match(control, /dragOverlaySelector[\s\S]*?data-dream-skin-stale-drag-overlay[\s\S]*?MutationObserver\(onDragOverlayMutations\)/);
assert.match(control, /isResizeGestureTarget[\s\S]*?\(\?:col\|row\|ew\|ns\)-resize[\s\S]*?if \(!activeResizeGesture\) releaseStaleDragOverlays\(\)/);
assert.doesNotMatch(control, /onPrimaryPointerDown[\s\S]{0,500}?removeAttribute\("data-dream-skin-stale-drag-overlay"\)/);
assert.match(nahida, /cursor-grabbing\[data-dream-skin-stale-drag-overlay="true"\][\s\S]*?pointer-events:\s*none\s*!important;/);
assert.doesNotMatch(nahida, /\[role="dialog"\][^{]*\{[^}]*position:\s*relative/);
assert.match(css, /\[data-vscode-context\]\[tabindex="0"\]:focus-visible[\s\S]*?outline:\s*none\s*!important;/);

// Exercise the control center itself, including a route change, a stale guest,
// window resizing, live quota updates, button action and exact cleanup.
function style() {
  const values = new Map();
  return { setProperty(name, value) { values.set(name, String(value)); },
    getPropertyValue(name) { return values.get(name) || ""; },
    removeProperty(name) { values.delete(name); }, [Symbol.iterator]() { return values.keys(); } };
}
function node(tag, parent = null) {
  const attrs = new Map();
  const item = { tagName: tag.toUpperCase(), nodeType: 1, id: "", parentElement: parent,
    children: [], style: style(), events: new Map(), textContent: "",
    get attributes() { return [...attrs].map(([name, value]) => ({ name, value })); },
    getAttribute(name) { return attrs.get(name) ?? null; },
    setAttribute(name, value) { attrs.set(name, String(value)); },
    hasAttribute(name) { return attrs.has(name); }, removeAttribute(name) { attrs.delete(name); },
    appendChild(child) { child.remove(); child.parentElement = item; item.children.push(child); return child; },
    prepend(child) { child.remove(); child.parentElement = item; item.children.unshift(child); },
    after(child) { item.parentElement.appendChild(child); },
    remove() { if (item.parentElement) item.parentElement.children = item.parentElement.children.filter((child) => child !== item); item.parentElement = null; },
    replaceChildren(...children) { item.children = []; children.forEach((child) => item.appendChild(child)); },
    addEventListener(name, callback) { item.events.set(name, callback); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, contains(candidate) { return candidate === item; },
    classList: { add() {}, remove() {}, contains() { return false; } },
  };
  return item;
}
const root = node("html");
const body = node("body"); root.appendChild(body);
const react = node("div"); react.id = "root"; body.appendChild(react);
const guestHost = node("div"); body.appendChild(guestHost);
const guest = node("webview"); guest.style.visibility = "visible"; guestHost.appendChild(guest);
const home = node("main"); react.appendChild(home);
const hero = node("div"); hero.setAttribute("data-feature", "game-source"); home.appendChild(hero);
const suggestion = node("div"); suggestion.style.setProperty("display", "grid"); home.appendChild(suggestion);
const editor = node("div"); editor.focus = () => {}; editor.dispatchEvent = () => true;
let showHome = true;
const findId = (current, id) => current.id === id ? current : current.children.map((child) => findId(child, id)).find(Boolean);
const documentListeners = new Map();
const document = { documentElement: root, body, hidden: false,
  getElementById(id) { return findId(root, id) || null; },
  querySelector(selector) {
    if (selector === '[data-ds-part="home"]') return showHome ? home : null;
    if (selector.startsWith('[data-ds-part="composer"] textarea')) return editor;
    return null;
  },
  querySelectorAll(selector) {
    if (selector === "webview") return [guest];
    if (selector === "[data-dream-browser-host]") return [react, guestHost].filter((item) => item.hasAttribute("data-dream-browser-host"));
    return [];
  },
  createElement(tag) {
    const item = node(tag);
    if (tag === "canvas") item.getContext = () => ({ imageSmoothingEnabled: true });
    if (tag === "div") {
      item.querySelector = (selector) => selector.includes("ripples") || selector.includes("leaves") ? document.createElement("canvas") : null;
      item.attachShadow = () => ({ innerHTML: "", querySelector() { return null; }, addEventListener() {} });
    }
    return item;
  },
  addEventListener(name, fn) { documentListeners.set(name, fn); },
  removeEventListener(name) { documentListeners.delete(name); },
};
home.querySelector = (selector) => selector === '[data-feature="game-source"]' ? hero : null;
home.querySelectorAll = (selector) => selector === '[class~="group/home-suggestions"]' ? [suggestion] : [];
const timers = new Map(); let nextTimer = 0;
const windowListeners = new Map(); const observers = [];
const window = { innerWidth: 1200, innerHeight: 800,
  addEventListener(name, fn) { windowListeners.set(name, fn); }, removeEventListener(name) { windowListeners.delete(name); } };
class Observer { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } }
const runtime = { usage: { tokens: { total: 1 } }, control: { pauseBinding: "pause-test" } };
const context = { document, window, localStorage: { getItem() { return null; }, setItem() {} },
  MutationObserver: Observer, ResizeObserver: Observer, structuredClone, Blob,
  URL: { revokeObjectURL() {} }, innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1,
  performance, console, Node: { ELEMENT_NODE: 1 },
  setTimeout(fn, delay) { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
  clearTimeout(id) { timers.delete(id); }, requestAnimationFrame() { return 1; }, cancelAnimationFrame() {},
  matchMedia() { return { matches: false }; }, Event: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
};
vm.runInNewContext(control, context);
const controller = context.__CODEX_DREAM_SKIN_INSTALL_CONTROL_CENTER__({ artUrl: "blob:test", theme: {}, runtime, root });
await new Promise((resolve) => setImmediate(resolve));
assert.equal(guestHost.getAttribute("data-dream-browser-host"), "active");
assert.equal(react.getAttribute("data-dream-browser-host"), null);
assert.equal(suggestion.getAttribute("data-dream-native-suggestions"), "hidden");
assert.equal(suggestion.style.getPropertyValue("display"), "grid");
const grid = document.getElementById("codex-dream-capability-grid");
assert.equal(grid.children.length, 8);
grid.children[0].events.get("click")();
assert.match(editor.textContent, /UI/);
guest.style.visibility = "hidden";
observers.find((item) => item.callback.toString().includes("browserMutationRelevant")).callback([{ type: "attributes", target: guest }]);
assert.equal(guestHost.getAttribute("data-dream-browser-host"), "inactive");
windowListeners.get("resize")();
assert.equal(root.getAttribute("data-dream-browser-reflow"), "true");
for (const [id, timer] of [...timers]) if (timer.delay === 180) { timers.delete(id); timer.fn(); }
assert.equal(root.hasAttribute("data-dream-browser-reflow"), false);
controller.updateUsage({ tokens: { total: 42 } });
assert.equal(runtime.usage.tokens.total, 42);
showHome = false; controller.reconcile();
assert.equal(suggestion.hasAttribute("data-dream-native-suggestions"), false);
assert.equal(suggestion.style.getPropertyValue("display"), "grid");
assert.equal(document.getElementById("codex-dream-capability-grid"), null);
controller.cleanup();
assert.equal(guestHost.hasAttribute("data-dream-browser-host"), false);
assert.equal(guest.style.visibility, "hidden");
assert.equal(document.getElementById("dream-skin-control-host"), null);
assert.equal(windowListeners.has("resize"), false);
console.log("PASS: control center interactions, media layering, lifecycle and native input");

// The meter belongs to the skin's shadow root, never to the native button tree.
const thread = "12345678-1234-1234-1234-123456789012";
window.location = { hash: "#/thread/" + thread };
const access = node("button"), model = node("button"), toolbar = node("footer");
access.textContent = "完全访问";
model.textContent = "DeepSeek 高";
const modelLabel = node("span");
modelLabel.setAttribute("data-model-selection-label", "deepseek-chat");
model.appendChild(modelLabel);
model.setAttribute("data-selected-reasoning-effort", "high");
model.querySelector = selector => selector === "[data-model-selection-label]" ? modelLabel : null;
for (const button of [access, model, toolbar]) {
  button.isConnected = true;
  button.getClientRects = () => [1];
}
access.getBoundingClientRect = () => ({ width: 100, top: 400, height: 30, right: 140, bottom: 430 });
model.getBoundingClientRect = () => ({ width: 120, top: 400, height: 30, left: 500, right: 620, bottom: 430 });
const powerSelections = [
  { model: "deepseek-chat", modelLabel: "DeepSeek", reasoningEffort: "low" },
  { model: "deepseek-chat", modelLabel: "DeepSeek", reasoningEffort: "high" },
  { model: "gpt-6.3-astra", modelLabel: "GPT-6.3 Astra", reasoningEffort: "low" },
  { model: "gpt-6.3-astra", modelLabel: "GPT-6.3 Astra", reasoningEffort: "medium" },
  { model: "gpt-6.3-astra", modelLabel: "GPT-6.3 Astra", reasoningEffort: "high" },
  { model: "gpt-6.3-astra", modelLabel: "GPT-6.3 Astra", reasoningEffort: "ultra" },
  { model: "gpt-6.3-sol", modelLabel: "GPT-6.3 Sol", reasoningEffort: "high" },
  { model: "locked-model", modelLabel: "Locked", reasoningEffort: "high", isLocked: true },
  { model: "current-only-model", modelLabel: "Current Only", reasoningEffort: "high", isCurrentOnly: true },
];
const catalogOptions = [
  { model: { id: "deepseek-chat", model: "deepseek-chat", displayName: "DeepSeek",
    defaultReasoningEffort: "low", supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "high" }] }, disabledReason: null },
  { model: { id: "gpt-6.3-astra", model: "gpt-6.3-astra", displayName: "GPT-6.3 Astra",
    defaultReasoningEffort: "medium", supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "medium" },
      { reasoningEffort: "high" }, { reasoningEffort: "ultra" }] }, disabledReason: null },
  { model: { id: "gpt-6.3-sol", model: "gpt-6.3-sol", displayName: "GPT-6.3 Sol",
    defaultReasoningEffort: "medium", supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "medium" },
      { reasoningEffort: "high" }, { reasoningEffort: "max" }] }, disabledReason: null },
  { model: { id: "locked-model", model: "locked-model", displayName: "Locked",
    defaultReasoningEffort: "high", supportedReasoningEfforts: [{ reasoningEffort: "high" }] }, disabledReason: "plan" },
  { model: { id: "current-only-model", model: "current-only-model", displayName: "Current Only",
    defaultReasoningEffort: "high", supportedReasoningEfforts: [{ reasoningEffort: "high" }] }, disabledReason: "unavailable" },
];
let selectedPower = null, selectedModel = null;
const beforeModelCalls = [];
const pickerRoot = {};
const pickerNode = {
  alternate: null,
  return: pickerRoot,
  memoizedProps: {
    powerSelections,
    onSelectPower(selection) {
      selectedPower = selection;
      modelLabel.setAttribute("data-model-selection-label", selection.model);
      model.setAttribute("data-selected-reasoning-effort", selection.reasoningEffort);
    },
  },
};
pickerRoot.memoizedProps = {
  modelOptions: catalogOptions,
  hiddenModelIds: [],
  modelOptionsDisabled: false,
  onBeforeSelectModel(id) { beforeModelCalls.push(id); return true; },
  onSelectModel(id, effort) {
    selectedModel = { id, effort };
    modelLabel.setAttribute("data-model-selection-label", id);
    model.setAttribute("data-selected-reasoning-effort", effort);
  },
};
pickerRoot.stateNode = { current: pickerRoot };
model["__reactFiber$test"] = pickerNode;
toolbar.querySelectorAll = () => [access, model];
const queryAll = document.querySelectorAll;
document.querySelectorAll = selector => selector.includes("composer-toolbar") ? [toolbar] : queryAll(selector);
const create = document.createElement;
const meterHost = node("div");
document.createElement = tag => {
  const item = create(tag);
  if (item.attachShadow) item.attachShadow = () => meterHost;
  return item;
};
const live = context.__CODEX_DREAM_SKIN_INSTALL_CONTROL_CENTER__({ runtime, root });
await new Promise(resolve => setImmediate(resolve));
live.updateUsage({ turn: { id: thread, tps: 25, tokens: 4000, usd: 0.125, quota: [{ label: "5h", percent: 2 }] } });
const meter = meterHost.children.find(child => child.className === "turn-meter");
assert.equal(meter.style.left, "320px");
assert.equal(meter.textContent, "25.0 TPS  ·  本轮 5h ≈2%  ·  API ≈$0.13");
const modelSelector = meterHost.children.find(child => child.className === "model-selector");
const effortCapsule = meterHost.children.find(child => child.className === "effort-capsule");
assert.ok(modelSelector, "The custom model selector belongs to the shadow root.");
assert.ok(effortCapsule, "The existing effort selector remains available beside the model selector.");
assert.equal(modelSelector.hidden, false);
assert.equal(modelSelector.children[0].textContent, "DeepSeek");
assert.equal(modelSelector.children.length, 2, "The model selector shows only the current model and wheel cue.");
assert.equal(modelSelector.children[1].textContent, "↕");
assert.equal(modelSelector.getAttribute("data-current-model"), "deepseek-chat");
assert.equal(modelSelector.getAttribute("role"), "spinbutton");
assert.equal(modelSelector.getAttribute("aria-valuenow"), "1");
assert.equal(modelSelector.getAttribute("aria-valuemax"), "3");
assert.equal(modelSelector.style.left, "500px");
assert.ok(Number.parseFloat(modelSelector.style.left) > Number.parseFloat(effortCapsule.style.left),
  "The model selector sits after the effort selector.");
assert.equal(model.getAttribute("data-dream-model-trigger"), "hidden");
assert.equal(meterHost.children.some(child => child.className === "model-menu"), false,
  "The model selector never expands a multi-model list.");
const wheel = (target, deltaY) => {
  let prevented = false;
  target.events.get("wheel")({
    deltaY, preventDefault() { prevented = true; }, stopPropagation() {},
  });
  return prevented;
};
assert.equal(wheel(modelSelector, 100), true, "The model wheel event prevents transcript scrolling.");
assert.equal(wheel(modelSelector, 100), true, "Rapid model wheels queue the next native selection.");
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(selectedModel, { id: "gpt-6.3-sol", effort: "high" },
  "A catalog model change preserves the current effort when it is supported.");
assert.deepEqual(beforeModelCalls.slice(0, 2), ["gpt-6.3-astra", "gpt-6.3-sol"]);
assert.equal(modelLabel.getAttribute("data-model-selection-label"), "gpt-6.3-sol");
assert.equal(model.getAttribute("data-selected-reasoning-effort"), "high");
assert.equal(modelSelector.children[0].textContent, "GPT-6.3 Sol");
assert.equal(modelSelector.getAttribute("aria-valuenow"), "3");
assert.equal(wheel(modelSelector, -100), true);
await new Promise(resolve => setImmediate(resolve));
assert.equal(selectedModel.id, "gpt-6.3-astra");
assert.equal(modelSelector.children[0].textContent, "GPT-6.3 Astra");
assert.equal(wheel(modelSelector, -100), true);
await new Promise(resolve => setImmediate(resolve));
assert.equal(selectedModel.id, "deepseek-chat");
assert.equal(modelSelector.children[0].textContent, "DeepSeek");
assert.equal(wheel(modelSelector, -100), true);
await new Promise(resolve => setImmediate(resolve));
assert.equal(selectedModel.id, "deepseek-chat");
assert.equal(modelSelector.getAttribute("data-note"), "已是第一个模型");
const effortLabels = () => effortCapsule.children
  .filter(child => child.className === "effort-label").map(child => child.textContent);
assert.deepEqual(effortLabels(), ["low", "high"]);
assert.equal(wheel(effortCapsule, -100), true, "The effort wheel event prevents transcript scrolling.");
await new Promise(resolve => setImmediate(resolve));
assert.equal(selectedPower.model, "deepseek-chat");
assert.equal(selectedPower.reasoningEffort, "low");
assert.equal(model.getAttribute("data-selected-reasoning-effort"), "low");
assert.equal(wheel(modelSelector, 100), true);
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(selectedModel, { id: "gpt-6.3-astra", effort: "low" },
  "Wheel model switching also preserves the supported current effort.");
assert.deepEqual(effortLabels(), ["low", "medium", "high", "ultra"]);
window.location.hash = "#/thread/22345678-1234-1234-1234-123456789012";
live.reconcile();
assert.doesNotMatch(meter.textContent, /25\.0|0\.13/);
live.cleanup();
assert.equal(model.hasAttribute("data-dream-model-trigger"), false);
