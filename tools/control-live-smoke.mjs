const port = Number(process.argv[2] || 9336);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find((item) =>
  item.type === "page" && item.url === "app://-/index.html");
if (!target) throw new Error("Codex main target not found");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

let requestId = 0;
const pending = new Map();
socket.addEventListener("message", (event) => {
  const message = JSON.parse(String(event.data));
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  if (message.error) request.reject(new Error(message.error.message));
  else request.resolve(message.result);
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++requestId;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || "Runtime evaluation failed");
  }
  return result.result.value;
};
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const before = await evaluate(`(() => {
  const state = window.__CODEX_DREAM_SKIN_STATE__;
  const host = document.querySelector("#dream-skin-control-host");
  const launcher = host?.shadowRoot?.querySelector(".launcher");
  const rect = launcher?.getBoundingClientRect();
  const composer = document.querySelector(".composer-surface-chrome");
  return {
    installed: document.documentElement.getAttribute("data-dream-skin") === "active",
    customized: state?.controlCenter?.settings?.().customized,
    open: state?.controlCenter?.isOpen?.(),
    launcher: rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    hostPointer: host && getComputedStyle(host).pointerEvents,
    launcherPointer: launcher && getComputedStyle(launcher).pointerEvents,
    composerBackdrop: composer && getComputedStyle(composer).backdropFilter,
  };
})()`);
if (!before.installed || before.customized !== false || before.open !== false ||
    !before.launcher || before.hostPointer !== "none" || before.launcherPointer !== "auto") {
  throw new Error(`Unexpected initial control state: ${JSON.stringify(before)}`);
}

const x = before.launcher.x + before.launcher.width / 2;
const y = before.launcher.y + before.launcher.height / 2;
await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
await wait(80);

const afterClick = await evaluate(`(() => {
  const state = window.__CODEX_DREAM_SKIN_STATE__;
  const panel = document.querySelector("#dream-skin-control-host")?.shadowRoot?.querySelector(".panel");
  return {
    open: state?.controlCenter?.isOpen?.(),
    panelHidden: panel?.hidden,
    panelPointer: panel && getComputedStyle(panel).pointerEvents,
  };
})()`);
if (!afterClick.open || afterClick.panelHidden || afterClick.panelPointer !== "auto") {
  throw new Error(`Launcher did not open a clickable panel: ${JSON.stringify(afterClick)}`);
}

await evaluate(`(() => {
  const shadow = document.querySelector("#dream-skin-control-host").shadowRoot;
  const select = shadow.querySelector('[data-effect-range="global"]');
  select.value = "clear";
  select.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  return true;
})()`);
await wait(100);

const changed = await evaluate(`(() => {
  const root = document.documentElement;
  const composer = document.querySelector(".composer-surface-chrome");
  return {
    customized: root.getAttribute("data-dream-control-customized"),
    effect: root.getAttribute("data-dream-effect-global"),
    blur: root.style.getPropertyValue("--dream-glass-blur"),
    composerBackdrop: composer && getComputedStyle(composer).backdropFilter,
  };
})()`);
if (changed.customized !== "on" || changed.effect !== "clear" ||
    changed.blur !== "0px" || changed.composerBackdrop !== "none") {
  throw new Error(`Effect selection was not bound to the page: ${JSON.stringify(changed)}`);
}

await evaluate(`(() => {
  const button = document.querySelector("#dream-skin-control-host")
    .shadowRoot.querySelector('[data-action="reset"]');
  button.click();
  return true;
})()`);
await wait(120);

const restored = await evaluate(`(() => {
  const state = window.__CODEX_DREAM_SKIN_STATE__;
  const root = document.documentElement;
  const composer = document.querySelector(".composer-surface-chrome");
  return {
    customized: root.getAttribute("data-dream-control-customized"),
    effect: root.getAttribute("data-dream-effect-global"),
    blur: root.style.getPropertyValue("--dream-glass-blur"),
    composerBackdrop: composer && getComputedStyle(composer).backdropFilter,
    open: state?.controlCenter?.isOpen?.(),
  };
})()`);
if (restored.customized !== "off" || restored.effect !== "gaussian" ||
    restored.blur !== "" || restored.composerBackdrop === "none" || restored.open !== false) {
  throw new Error(`Reset did not restore the default glass effect: ${JSON.stringify(restored)}`);
}

console.log(JSON.stringify({ pass: true, before, afterClick, changed, restored }, null, 2));
socket.close();
