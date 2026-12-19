import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const control = await fs.readFile(path.resolve(here, "../assets/control-center.js"), "utf8");

function style() {
  const values = new Map();
  return {
    setProperty(name, value) { values.set(name, String(value)); },
    getPropertyValue(name) { return values.get(name) || ""; },
    removeProperty(name) { values.delete(name); },
    [Symbol.iterator]() { return values.keys(); },
  };
}

function node(tag, parent = null) {
  const attrs = new Map();
  const item = {
    tagName: tag.toUpperCase(), nodeType: 1, id: "", parentElement: parent,
    children: [], style: style(), events: new Map(), textContent: "", innerHTML: "",
    isConnected: true, disabled: false, offsetWidth: 0,
    get attributes() { return [...attrs].map(([name, value]) => ({ name, value })); },
    getAttribute(name) { return attrs.get(name) ?? null; },
    setAttribute(name, value) { attrs.set(name, String(value)); },
    hasAttribute(name) { return attrs.has(name); },
    removeAttribute(name) { attrs.delete(name); },
    appendChild(child) {
      child.remove();
      child.parentElement = item;
      item.children.push(child);
      return child;
    },
    prepend(child) {
      child.remove();
      child.parentElement = item;
      item.children.unshift(child);
    },
    after(child) { item.parentElement.appendChild(child); },
    remove() {
      if (item.parentElement) {
        item.parentElement.children = item.parentElement.children.filter((child) => child !== item);
      }
      item.parentElement = null;
    },
    replaceChildren(...children) {
      item.children = [];
      children.forEach((child) => item.appendChild(child));
    },
    addEventListener(name, callback) { item.events.set(name, callback); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    contains(candidate) { return candidate === item; },
    getClientRects() { return item.offsetWidth > 0 ? [{}] : []; },
    dispatchEvent() { return true; },
    classList: { add() {}, remove() {}, contains() { return false; } },
  };
  return item;
}

async function createHarness(storedSettings = null) {
  const root = node("html");
  const body = node("body");
  root.appendChild(body);
  const react = node("div");
  react.id = "root";
  body.appendChild(react);
  const home = node("main", react);
  react.appendChild(home);
  const hero = node("div", home);
  hero.setAttribute("data-feature", "game-source");
  home.appendChild(hero);
  const suggestion = node("div", home);
  suggestion.style.setProperty("display", "grid");
  home.appendChild(suggestion);
  const editor = node("div");
  editor.focus = () => {};
  let sendClicks = 0;
  let sentText = "";
  const send = node("button");
  send.setAttribute("aria-label", "发送消息");
  send.offsetWidth = 24;
  send.click = () => {
    sendClicks += 1;
    sentText = editor.textContent;
    editor.textContent = "";
  };
  const findId = (current, id) => current.id === id
    ? current : current.children.map((child) => findId(child, id)).find(Boolean);
  const documentListeners = new Map();
  const shadow = node("div");
  const document = {
    documentElement: root, body, hidden: false,
    getElementById(id) { return findId(root, id) || null; },
    querySelector(selector) {
      if (selector === '[data-ds-part="home"]') return home;
      if (selector.startsWith('[data-ds-part="composer"] textarea')) return editor;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "button") return [send];
      return [];
    },
    createElement(tag) {
      const item = node(tag);
      if (tag === "div") item.attachShadow = () => shadow;
      return item;
    },
    addEventListener(name, fn) { documentListeners.set(name, fn); },
    removeEventListener(name) { documentListeners.delete(name); },
  };
  home.querySelector = (selector) => selector === '[data-feature="game-source"]' ? hero : null;
  home.querySelectorAll = (selector) =>
    selector === '[class~="group/home-suggestions"]' ? [suggestion] : [];
  const timers = new Map();
  let nextTimer = 0;
  const windowListeners = new Map();
  const window = {
    addEventListener(name, fn) { windowListeners.set(name, fn); },
    removeEventListener(name) { windowListeners.delete(name); },
  };
  class Observer {
    observe() {}
    disconnect() { this.disconnected = true; }
  }
  const runtime = { usage: { tokens: { total: 1 } }, control: { pauseBinding: "pause-test" } };
  const context = {
    document, window,
    localStorage: {
      getItem() { return storedSettings ? JSON.stringify(storedSettings) : null; },
      setItem() {},
    },
    MutationObserver: Observer, ResizeObserver: Observer, structuredClone, Blob,
    URL: { revokeObjectURL() {} }, innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1,
    performance, console, Node: { ELEMENT_NODE: 1 },
    setTimeout(fn, delay) {
      const id = ++nextTimer;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    matchMedia() { return { matches: false }; },
    Event: class {
      constructor(type, init) { this.type = type; Object.assign(this, init); }
    },
  };
  vm.runInNewContext(control, context);
  const controller = context.__CODEX_DREAM_SKIN_INSTALL_CONTROL_CENTER__({
    artUrl: "blob:test", theme: {}, runtime, root,
  });
  await new Promise((resolve) => setImmediate(resolve));
  return {
    controller, editor, sendClicks: () => sendClicks,
    sentText: () => sentText,
    getGrid: () => document.getElementById("codex-dream-capability-grid"),
  };
}

const defaults = await createHarness();
const defaultGrid = defaults.getGrid();
assert.equal(defaultGrid.children.length, 8, "All built-in cards should be enabled by default.");
const labels = defaultGrid.children.map((card) => card.innerHTML);
for (const label of ["清理我的常用盘", "清理后台内存", "发布项目最新版本", "发布项目最新源码"]) {
  assert.ok(labels.some((html) => html.includes(label)), `${label} card is missing.`);
}
assert.ok(labels.every((html) => html.includes("点击一键发送")), "One-click send must be on by default.");

defaultGrid.children[0].events.get("click")();
await new Promise((resolve) => setImmediate(resolve));
assert.match(defaults.sentText(), /UI/);
assert.equal(defaults.sendClicks(), 1, "Clicking an empty-composer card should send once.");

defaults.editor.textContent = "主人的未发送草稿";
defaultGrid.children[4].events.get("click")();
await new Promise((resolve) => setImmediate(resolve));
assert.equal(defaults.editor.textContent, "主人的未发送草稿", "A draft must not be overwritten.");
assert.equal(defaults.sendClicks(), 1, "A draft must not trigger automatic sending.");
await defaults.controller.cleanup();

const configured = await createHarness({
  version: 4,
  capabilityAutoSend: false,
  capabilityIds: ["ui-polish", "custom-weekly-plan"],
  customCapabilities: [{
    id: "custom-weekly-plan",
    label: "整理本周待办",
    prompt: "请根据本周记录整理待办并标出优先级。",
  }],
});
const configuredGrid = configured.getGrid();
assert.equal(configuredGrid.children.length, 2);
assert.match(configuredGrid.children[1].innerHTML, /整理本周待办/);
configuredGrid.children[1].events.get("click")();
await new Promise((resolve) => setImmediate(resolve));
assert.equal(configured.editor.textContent, "请根据本周记录整理待办并标出优先级。");
assert.equal(configured.sendClicks(), 0, "Disabled one-click sending must only fill the composer.");
await configured.controller.cleanup();

const sanitized = await createHarness({
  version: 4,
  capabilityAutoSend: "false",
  capabilityIds: ["ui-polish", "custom-safe", "custom-safe", "unknown-card"],
  customCapabilities: [
    { id: "custom-safe", label: "<img src=x>", prompt: "安全卡片" },
    { id: "custom-safe", label: "重复编号", prompt: "不应覆盖第一项" },
    { id: "../outside", label: "非法编号", prompt: "不应载入" },
  ],
});
const sanitizedGrid = sanitized.getGrid();
assert.equal(sanitizedGrid.children.length, 2, "Unknown and duplicate card ids must be ignored.");
assert.match(sanitizedGrid.children[1].innerHTML, /&lt;img src=x&gt;/);
assert.doesNotMatch(sanitizedGrid.children[1].innerHTML, /<img src=x/);
assert.ok(sanitizedGrid.children.every((card) => card.innerHTML.includes("点击一键发送")),
  "A malformed auto-send value must fall back to the safe default of on.");
await sanitized.controller.cleanup();

assert.match(control, /data-tab="capabilities">卡片</);
assert.match(control, /data-capability-label/);
assert.match(control, /data-capability-prompt/);
assert.match(control, /action === "capability-add"[\s\S]*?settings\.customCapabilities\.push/);
assert.match(control, /data-capability-enabled="\$\{escapeHtml\(card\.id\)\}"/);
assert.match(control, /key === "capabilityAutoSend"[\s\S]*?reconcileCapabilityCards\(true\)/);
console.log("PASS: configurable new-chat cards, defaults, draft protection and one-click send modes");
