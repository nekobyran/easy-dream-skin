import fs from "node:fs/promises";

const port = Number(process.argv[2] || 9336);
const mode = process.argv[3] || "list";
const modeArgument = process.argv[4] || "";
const screenshotPath = process.argv[5] || (mode === "list" ? modeArgument : "");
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

await send("Page.bringToFront");

if (mode === "escape" || mode === "toggle-side-task" || mode === "toggle-terminal") {
  const key = mode === "escape"
    ? { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27, modifiers: 0 }
    : mode === "toggle-side-task"
      ? { key: "s", code: "KeyS", windowsVirtualKeyCode: 83, nativeVirtualKeyCode: 83, modifiers: 3 }
      : { key: "`", code: "Backquote", windowsVirtualKeyCode: 192, nativeVirtualKeyCode: 192, modifiers: 2 };
  await send("Input.dispatchKeyEvent", { type: "keyDown", ...key });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  await wait(220);
}

if (mode === "release-pointer") {
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: 4,
    y: 4,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await wait(120);
}

if (mode === "click-thread" || mode === "click-thread-only") {
  const targetRect = await evaluate(`(() => {
    const expected = ${JSON.stringify(modeArgument)};
    const candidates = [...document.querySelectorAll("button,a,[role=button]")]
      .filter((node) => (node.innerText || "").trim().includes(expected));
    const node = candidates.find((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width > 40 && rect.height > 20 && rect.bottom > 0 && rect.top < innerHeight;
    });
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, text: node.innerText };
  })()`);
  if (!targetRect) throw new Error(`Visible thread not found: ${modeArgument}`);
  const x = targetRect.x + targetRect.width / 2;
  const y = targetRect.y + targetRect.height / 2;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await wait(500);
  if (mode === "click-thread-only") {
    socket.close();
    process.exit(0);
  }
}

if (mode === "click-tab") {
  const targetRect = await evaluate(`(() => {
    const expected = ${JSON.stringify(modeArgument)};
    const node = [...document.querySelectorAll('[role="tab"]')]
      .find((item) => (item.innerText || "").trim() === expected);
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  })()`);
  if (!targetRect) throw new Error(`Visible tab not found: ${modeArgument}`);
  const x = targetRect.x + targetRect.width / 2;
  const y = targetRect.y + targetRect.height / 2;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await wait(220);
}

if (mode === "click-aria") {
  const targetRect = await evaluate(`(() => {
    const expected = ${JSON.stringify(modeArgument)};
    const node = [...document.querySelectorAll("button,[role='button']")]
      .find((item) => item.getAttribute("aria-label") === expected);
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  })()`);
  if (!targetRect) throw new Error(`Visible aria target not found: ${modeArgument}`);
  const x = targetRect.x + targetRect.width / 2;
  const y = targetRect.y + targetRect.height / 2;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await wait(250);
}

if (mode === "dom-click-aria") {
  const clicked = await evaluate(`(() => {
    const expected = ${JSON.stringify(modeArgument)};
    const node = [...document.querySelectorAll("button,[role='button']")]
      .find((item) => item.getAttribute("aria-label") === expected);
    if (!node) return false;
    node.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`DOM aria target not found: ${modeArgument}`);
  await wait(250);
}

if (mode === "click-dreamskin") {
  const targetRect = await evaluate(`(() => {
    const node = document.querySelector("#dream-skin-control-host")
      ?.shadowRoot?.querySelector(".launcher");
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  })()`);
  if (!targetRect) throw new Error("DreamSkin launcher not found");
  const x = targetRect.x + targetRect.width / 2;
  const y = targetRect.y + targetRect.height / 2;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await wait(180);
}

if (mode === "click-terminal") {
  const targetRect = await evaluate(`(() => {
    const terminal = document.querySelector(".xterm-screen, .xterm");
    if (!terminal) return null;
    const rect = terminal.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  })()`);
  if (!targetRect) throw new Error("Visible terminal not found");
  const x = targetRect.x + Math.min(120, targetRect.width / 2);
  const y = targetRect.y + Math.min(80, targetRect.height / 2);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await wait(120);
}

if (mode === "click-composer" || mode === "press-composer") {
  const targetRect = await evaluate(`(() => {
    const editor = document.querySelector(".composer-surface-chrome .ProseMirror");
    if (!editor) return null;
    const rect = editor.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  })()`);
  if (!targetRect) throw new Error("Visible composer editor not found");
  const x = targetRect.x + Math.min(180, targetRect.width / 2);
  const y = targetRect.y + Math.min(22, targetRect.height / 2);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  if (mode === "click-composer") {
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }
  await wait(120);
}

if (mode === "click-first-image" || mode === "click-inline-image") {
  await evaluate(`(() => {
    window.__CODEX_DREAM_SKIN_STATE__?.controlCenter?.close?.();
    return true;
  })()`);
  await wait(80);
  const targetRect = await evaluate(`(() => {
    const inlineOnly = ${JSON.stringify(mode === "click-inline-image")};
    if (inlineOnly) {
      const inline = [...document.images].find((image) =>
        image.matches(".my-3,[class*='max-h-[10rem]']") &&
        !image.closest("aside,[data-panel-type],[role=dialog]"));
      inline?.scrollIntoView({ block: "center", inline: "nearest" });
    }
    const candidates = [...document.images].filter((image) => {
      const rect = image.getBoundingClientRect();
      const style = getComputedStyle(image);
      if (rect.width < 12 || rect.height < 12 || rect.bottom < 0 ||
          rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) return false;
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < .05) {
        return false;
      }
      return Boolean(image.closest("button,[role=button],a")) ||
        /clipboard|attachment|image|upload|blob:|data:image/i.test(
          [image.alt, image.src, image.currentSrc, image.className].join(" "),
        ) || (rect.width >= 100 && rect.height >= 100);
    });
    const image = (inlineOnly
      ? candidates.find((item) =>
          item.matches(".my-3,[class*='max-h-[10rem]']") &&
          !item.closest("aside,[data-panel-type],[role=dialog]"))
      : candidates.find((item) => /^app:\\/\\/fs\\//i.test(item.currentSrc || item.src))) ||
      candidates.find((item) => {
        const rect = item.getBoundingClientRect();
        return rect.width >= 100 && rect.height >= 100 && rect.top >= 0;
      }) ||
      candidates.find((item) => !item.closest("#dream-skin-control-host")) ||
      candidates[0];
    if (!image) return null;
    const clickTarget = image.closest("button,[role=button],a") || image;
    const rect = clickTarget.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, alt: image.alt, src: image.currentSrc || image.src };
  })()`);
  if (!targetRect) throw new Error("No visible clickable image found");
  const x = targetRect.x + targetRect.width / 2;
  const y = targetRect.y + targetRect.height / 2;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await wait(220);
}

if (mode === "apply-live-css") {
  const cssText = await fs.readFile(
    new URL("../windows/assets/dream-skin.css", import.meta.url),
    "utf8",
  );
  const applied = await evaluate(`(() => {
    const style = document.getElementById("codex-dream-skin-style");
    if (!style) return false;
    style.textContent = ${JSON.stringify(cssText)};
    return true;
  })()`);
  if (!applied) throw new Error("Dream Skin style node not found");
  await wait(180);
}

if (mode === "surface-summary") {
  const surfaceSummary = await evaluate(`(() => {
    const describe = (node) => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        tag: node.tagName,
        className: String(node.className || "").slice(0, 260),
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        background: style.background,
        backdropFilter: style.backdropFilter,
        webkitBackdropFilter: style.webkitBackdropFilter,
        border: style.border,
        pointerEvents: style.pointerEvents,
        webkitAppRegion: style.webkitAppRegion,
      };
    };
    const describeWithAncestors = (node) => ({
      ...describe(node),
      ancestors: (() => {
        const result = [];
        for (let current = node?.parentElement; current && result.length < 8; current = current.parentElement) {
          result.push(describe(current));
        }
        return result;
      })(),
    });
    const describePseudo = (node, pseudo) => {
      if (!node) return null;
      const style = getComputedStyle(node, pseudo);
      return {
        content: style.content,
        display: style.display,
        background: style.background,
        backdropFilter: style.backdropFilter,
        webkitBackdropFilter: style.webkitBackdropFilter,
        inset: style.inset,
        width: style.width,
        height: style.height,
      };
    };
    const visible = (node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 &&
        rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
    };
    const sideAside = [...document.querySelectorAll("main.main-surface aside")]
      .find((node) => !node.matches(".app-shell-left-panel") && visible(node));
    const terminalRoot = [...document.querySelectorAll(
      'main.main-surface div[class~="bg-token-main-surface-primary"]:has(.xterm)',
    )].find(visible);
    const matchingRules = (node) => {
      if (!node) return [];
      const matches = [];
      for (const sheet of [...document.styleSheets]) {
        let rules;
        try {
          rules = [...sheet.cssRules];
        } catch {
          continue;
        }
        for (const rule of rules) {
          if (!rule.selectorText || !/dream-glass-surface|h-toolbar/.test(rule.selectorText)) {
            continue;
          }
          try {
            if (node.matches(rule.selectorText)) matches.push(rule.cssText.slice(0, 700));
          } catch {}
        }
      }
      return matches.slice(-12);
    };
    const composer = document.querySelector(".composer-surface-chrome");
    const composerRect = composer?.getBoundingClientRect();
    const aboveComposer = composerRect
      ? document.elementsFromPoint(
          composerRect.x + composerRect.width / 2,
          Math.max(0, composerRect.y - 28),
        ).map(describe).slice(0, 10)
      : [];
    const bottomFiltered = [...document.querySelectorAll("body *")]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        if (!composerRect || rect.width < 40 || rect.height < 20 ||
            rect.right <= 0 || rect.left >= innerWidth ||
            rect.bottom < composerRect.y - 260 || rect.top > innerHeight) {
          return false;
        }
        const style = getComputedStyle(node);
        const before = getComputedStyle(node, "::before");
        const after = getComputedStyle(node, "::after");
        return (style.backdropFilter || style.webkitBackdropFilter) !== "none" ||
          style.filter !== "none" || style.maskImage !== "none" ||
          style.webkitMaskImage !== "none" ||
          (before.backdropFilter || before.webkitBackdropFilter) !== "none" ||
          (after.backdropFilter || after.webkitBackdropFilter) !== "none";
      })
      .map((node) => ({
        ...describe(node),
        filter: getComputedStyle(node).filter,
        mask: getComputedStyle(node).maskImage || getComputedStyle(node).webkitMaskImage,
        before: describePseudo(node, "::before"),
        after: describePseudo(node, "::after"),
      }));
    return {
      runtime: {
        version: window.__CODEX_DREAM_SKIN_STATE__?.version || null,
        revision: window.__CODEX_DREAM_SKIN_STATE__?.revision || null,
        innerGlassCount: document.querySelectorAll(
          '[data-dream-skin-inner-glass="true"]',
        ).length,
      },
      chrome: describe(document.querySelector("#dream-skin-chrome-glass-layer")),
      chromeBefore: describePseudo(
        document.querySelector("#dream-skin-chrome-glass-layer"),
        "::before",
      ),
      chromeAfter: describePseudo(
        document.querySelector("#dream-skin-chrome-glass-layer"),
        "::after",
      ),
      sidebar: describe(document.querySelector("aside.app-shell-left-panel")),
      topbar: describe(document.querySelector('[class~="group/application-menu-top-bar"]')),
      appHeader: describe(document.querySelector("main.main-surface > header.app-header-tint")),
      sideAside: describe(sideAside),
      sideToolbar: describe(sideAside?.querySelector(".h-toolbar")),
      sideToolbarRules: matchingRules(sideAside?.querySelector(".h-toolbar")),
      sideGlass: describe(sideAside?.querySelector(".dream-glass-surface")),
      sideGlassRules: matchingRules(sideAside?.querySelector(".dream-glass-surface")),
      terminalRoot: describe(terminalRoot),
      terminalToolbar: describe(terminalRoot?.querySelector(".h-toolbar-pane")),
      composer: describe(composer),
      aboveComposer,
      bottomFiltered,
      bottomFadeCandidates: [...document.querySelectorAll(
        'main.main-surface [class*="gradient"], main.main-surface [class*="fade"], main.main-surface [class*="sticky"]',
      )]
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 120 && rect.height > 20 &&
            rect.bottom > (composerRect?.y || innerHeight) - 260 &&
            rect.top < innerHeight;
        })
        .map((node) => ({
          ...describe(node),
          outerHTML: node.outerHTML.slice(0, 700),
          before: describePseudo(node, "::before"),
          after: describePseudo(node, "::after"),
        })),
    };
  })()`);
  console.log(JSON.stringify(surfaceSummary, null, 2));
  socket.close();
  process.exit(0);
}

if (mode === "home-summary") {
  const result = await evaluate(`(() => {
    const describe = (node) => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        tag: node.tagName,
        className: String(node.className || "").slice(0, 500),
        text: String(node.innerText || "").trim().slice(0, 500),
        placeholder: node.getAttribute?.("placeholder"),
        testId: node.getAttribute?.("data-testid"),
        feature: node.getAttribute?.("data-feature"),
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        color: style.color,
        pointerEvents: style.pointerEvents,
      };
    };
    const describeWithAncestors = (node) => ({
      ...describe(node),
      ancestors: (() => {
        const result = [];
        for (let current = node?.parentElement; current && result.length < 8; current = current.parentElement) {
          result.push(describe(current));
        }
        return result;
      })(),
    });
    const main = [...document.querySelectorAll('[role="main"]')]
      .sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0] || null;
    const interesting = [...document.querySelectorAll(
      '[data-testid], [data-feature], input, textarea, [contenteditable="true"], .composer-surface-chrome',
    )].filter((node) => {
      const value = [
        node.getAttribute?.("data-testid"),
        node.getAttribute?.("data-feature"),
        node.getAttribute?.("placeholder"),
        node.innerText,
        node.className,
      ].join(" ");
      return /home|game-source|composer|search|搜索|构建|输入/i.test(value);
    });
    return {
      location: location.href,
      rootClasses: document.documentElement.className,
      shellClasses: document.querySelector("main.main-surface")?.className || null,
      mains: [...document.querySelectorAll('[role="main"]')].map(describe),
      interesting: interesting.slice(0, 80).map(describeWithAncestors),
      mainHtml: main?.outerHTML.slice(0, 12000) || null,
    };
  })()`);
  console.log(JSON.stringify(result, null, 2));
  socket.close();
  process.exit(0);
}

const state = await evaluate(`(() => {
  const summary = (node) => {
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      tag: node.tagName,
      role: node.getAttribute("role"),
      ariaModal: node.getAttribute("aria-modal"),
      ariaLabel: node.getAttribute("aria-label"),
      ariaSelected: node.getAttribute("aria-selected"),
      alt: node.alt || null,
      src: String(node.currentSrc || node.src || "").slice(0, 420) || null,
      className: typeof node.className === "string" ? node.className.slice(0, 320) : "",
      text: (node.innerText || "").trim().slice(0, 180),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      style: {
        position: style.position,
        zIndex: style.zIndex,
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        pointerEvents: style.pointerEvents,
        background: style.background,
        backdropFilter: style.backdropFilter || style.webkitBackdropFilter,
        transform: style.transform,
        filter: style.filter,
        maskImage: style.maskImage || style.webkitMaskImage,
        mixBlendMode: style.mixBlendMode,
        clipPath: style.clipPath,
      },
      ancestors: node.tagName === "IMG" ? [...function* () {
        let current = node.parentElement;
        for (let index = 0; current && index < 5; index += 1, current = current.parentElement) {
          const currentRect = current.getBoundingClientRect();
          yield {
            tag: current.tagName,
            role: current.getAttribute("role"),
            className: typeof current.className === "string" ? current.className.slice(0, 220) : "",
            text: (current.innerText || "").trim().slice(0, 120),
            rect: {
              x: currentRect.x, y: currentRect.y,
              width: currentRect.width, height: currentRect.height,
            },
            pointerEvents: getComputedStyle(current).pointerEvents,
          };
        }
      }()] : undefined,
    };
  };
  const visibleImages = [...document.images]
    .filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 12 && rect.height > 12 && rect.bottom > 0 && rect.top < innerHeight;
    })
    .map(summary);
  const overlays = [...document.querySelectorAll(
    '[role="dialog"],[role="alertdialog"],[aria-modal="true"],[data-state="open"],div.fixed',
  )]
    .filter((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 80 && rect.height > 40 && style.display !== "none" && style.visibility !== "hidden";
    })
    .map(summary);
  const largePanels = [...document.querySelectorAll("body #root *")]
    .filter((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 300 && rect.height > 500 && rect.bottom > 0 &&
        rect.top < innerHeight && style.display !== "none" && style.visibility !== "hidden";
    })
    .slice(-80)
    .map(summary);
  const terminalNode = document.querySelector(".xterm");
  const terminalChain = terminalNode ? [...function* () {
    let current = terminalNode;
    for (let index = 0; current && index < 9; index += 1, current = current.parentElement) {
      yield summary(current);
    }
  }()] : [];
  const terminalPanel = terminalNode?.closest(
    "[class~='bg-token-main-surface-primary'],[data-panel-type='terminal']",
  );
  const terminalPanelRect = terminalPanel?.getBoundingClientRect();
  const terminalTopHitStack = terminalPanelRect
    ? document.elementsFromPoint(
      terminalPanelRect.x + terminalPanelRect.width / 2,
      terminalPanelRect.y + Math.min(20, terminalPanelRect.height / 2),
    ).slice(0, 14).map(summary)
    : [];
  const sideTaskPanel = [...document.querySelectorAll("main.main-surface aside")]
    .find((node) => !node.matches(".app-shell-left-panel"));
  const sideTaskRect = sideTaskPanel?.getBoundingClientRect();
  const sideTaskToolbar = sideTaskPanel?.querySelector(".h-toolbar");
  const sideTaskGlass = sideTaskPanel?.querySelector(".dream-glass-surface");
  const sideTaskTopHitStack = sideTaskRect
    ? document.elementsFromPoint(
      sideTaskRect.x + sideTaskRect.width / 2,
      sideTaskRect.y + Math.min(24, sideTaskRect.height / 2),
    ).slice(0, 14).map(summary)
    : [];
  const topControls = [...document.querySelectorAll("button,[role=button]")]
    .filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width >= 18 && rect.height >= 18 && rect.top >= 30 && rect.bottom <= 100 &&
        rect.right > 0 && rect.left < innerWidth && getComputedStyle(node).visibility !== "hidden";
    })
    .map((node) => ({
      ...summary(node),
      ancestors: [...function* () {
        let current = node.parentElement;
        for (let index = 0; current && index < 7; index += 1, current = current.parentElement) {
          yield summary(current);
        }
      }()],
    }));
  const describeChain = (node) => node ? [...function* () {
    let current = node;
    for (let index = 0; current && index < 8; index += 1, current = current.parentElement) {
      yield summary(current);
    }
  }()] : [];
  const hitPoints = [
    ["sidebar", 120, 240],
    ["main", Math.min(innerWidth - 40, 520), Math.min(innerHeight - 40, 320)],
    ["side-toolbar", Math.max(40, innerWidth - 480), 58],
    ["side-panel", Math.max(40, innerWidth - 260), Math.min(innerHeight - 40, 320)],
    ["terminal", Math.min(innerWidth - 40, 720), Math.max(40, innerHeight - 140)],
  ].map(([name, x, y]) => {
    const node = document.elementFromPoint(x, y);
    return { name, x, y, chain: describeChain(node) };
  });
  const composerNode = document.querySelector(
    ".composer-surface-chrome, [data-testid='composer'], form:has(textarea)",
  );
  const composerRect = composerNode?.getBoundingClientRect();
  const composerPoint = composerRect ? {
    x: composerRect.x + composerRect.width / 2,
    y: composerRect.y + Math.min(composerRect.height / 2, 56),
  } : null;
  const composerHitStack = composerPoint
    ? document.elementsFromPoint(composerPoint.x, composerPoint.y).slice(0, 14).map(summary)
    : [];
  const composerZone = composerRect
    ? [-8, -24, -48, -80, -120, -180, -240].map((offset) => {
      const x = composerRect.x + composerRect.width / 2;
      const y = Math.max(0, composerRect.y + offset);
      return {
        offset,
        x,
        y,
        stack: document.elementsFromPoint(x, y).slice(0, 14).map((node) => ({
          ...summary(node),
          before: {
            content: getComputedStyle(node, "::before").content,
            background: getComputedStyle(node, "::before").background,
            opacity: getComputedStyle(node, "::before").opacity,
            pointerEvents: getComputedStyle(node, "::before").pointerEvents,
          },
          after: {
            content: getComputedStyle(node, "::after").content,
            background: getComputedStyle(node, "::after").background,
            opacity: getComputedStyle(node, "::after").opacity,
            pointerEvents: getComputedStyle(node, "::after").pointerEvents,
          },
        })),
      };
    })
    : [];
  const bottomVisualLayers = composerRect
    ? [...document.querySelectorAll("body *")]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        if (rect.width < innerWidth * .35 || rect.height < 24 ||
            rect.right <= 0 || rect.left >= innerWidth ||
            rect.bottom < composerRect.y - 260 || rect.top > innerHeight) {
          return false;
        }
        const style = getComputedStyle(node);
        const before = getComputedStyle(node, "::before");
        const after = getComputedStyle(node, "::after");
        return style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
          style.backgroundImage !== "none" ||
          (style.backdropFilter || style.webkitBackdropFilter) !== "none" ||
          style.filter !== "none" || style.opacity !== "1" ||
          before.content !== "none" || after.content !== "none" ||
          before.backgroundColor !== "rgba(0, 0, 0, 0)" ||
          after.backgroundColor !== "rgba(0, 0, 0, 0)" ||
          before.backgroundImage !== "none" || after.backgroundImage !== "none";
      })
      .slice(-100)
      .map((node) => ({
        ...summary(node),
        outerHTML: node.outerHTML.slice(0, 900),
        before: {
          content: getComputedStyle(node, "::before").content,
          background: getComputedStyle(node, "::before").background,
          backdropFilter: getComputedStyle(node, "::before").backdropFilter ||
            getComputedStyle(node, "::before").webkitBackdropFilter,
        },
        after: {
          content: getComputedStyle(node, "::after").content,
          background: getComputedStyle(node, "::after").background,
          backdropFilter: getComputedStyle(node, "::after").backdropFilter ||
            getComputedStyle(node, "::after").webkitBackdropFilter,
        },
      }))
    : [];
  const dragBlockers = [...document.querySelectorAll(".fixed.inset-0.cursor-grabbing")]
    .map((node) => ({
      ...summary(node),
      outerHTML: node.outerHTML.slice(0, 1200),
      chain: describeChain(node),
      listeners: typeof getEventListeners === "function"
        ? Object.fromEntries(Object.entries(getEventListeners(node)).map(([type, entries]) => [
            type,
            entries.map((entry) => ({
              useCapture: entry.useCapture,
              passive: entry.passive,
              once: entry.once,
              listener: String(entry.listener).slice(0, 600),
            })),
          ]))
        : null,
    }));
  const resizeHandles = [...document.querySelectorAll("*")]
    .filter((node) => {
      const rect = node.getBoundingClientRect();
      const cursor = getComputedStyle(node).cursor;
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight &&
        /(?:col|row|ew|ns)-resize/.test(cursor);
    })
    .slice(0, 40)
    .map(summary);
  const resizeCandidates = [...document.querySelectorAll(
    '[role="separator"],[data-panel-resize-handle-id],[class*="resize"],[class*="cursor-col"],[class*="cursor-row"]',
  )]
    .filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
    })
    .slice(0, 60)
    .map(summary);
  const controlState = window.__CODEX_DREAM_SKIN_STATE__?.controlCenter;
  const controlHost = document.querySelector("#dream-skin-control-host");
  const controlPanel = controlHost?.shadowRoot?.querySelector(".panel");
  return {
    viewport: { width: innerWidth, height: innerHeight },
    activeElement: document.activeElement && summary(document.activeElement),
    visibleImages,
    overlays,
    largePanels,
    terminalChain,
    terminalTopHitStack,
    sideTaskTopHitStack,
    terminalTopChain: terminalTopHitStack[0] && describeChain(
      document.elementFromPoint(
        terminalPanelRect.x + terminalPanelRect.width / 2,
        terminalPanelRect.y + Math.min(20, terminalPanelRect.height / 2),
      ),
    ),
    sideTaskTopChain: sideTaskTopHitStack[0] && describeChain(
      document.elementFromPoint(
        sideTaskRect.x + sideTaskRect.width / 2,
        sideTaskRect.y + Math.min(24, sideTaskRect.height / 2),
      ),
    ),
    sideTaskSelectorAudit: {
      toolbarFound: Boolean(sideTaskToolbar),
      glassFound: Boolean(sideTaskGlass),
      toolbarMatches: sideTaskToolbar?.matches(
        "html.codex-dream-skin main.main-surface aside:not(.app-shell-left-panel) .h-toolbar",
      ) ?? false,
      glassMatches: sideTaskGlass?.matches(
        "html.codex-dream-skin main.main-surface aside:not(.app-shell-left-panel) .dream-glass-surface",
      ) ?? false,
      liveCssHasNestedRule: document.getElementById("codex-dream-skin-style")
        ?.textContent.includes("The drawer owns one Gaussian sample") ?? false,
    },
    topControls,
    hitPoints,
    composer: composerNode ? summary(composerNode) : null,
    composerPoint,
    composerHitStack,
    composerZone,
    bottomVisualLayers,
    dragBlockers,
    resizeHandles,
    resizeCandidates,
    dreamSkinControl: {
      open: controlState?.isOpen?.() ?? null,
      hostPointerEvents: controlHost ? getComputedStyle(controlHost).pointerEvents : null,
      panelHidden: controlPanel?.hidden ?? null,
      panelPointerEvents: controlPanel ? getComputedStyle(controlPanel).pointerEvents : null,
    },
  };
})()`);

console.log(JSON.stringify(state, null, 2));

if (screenshotPath) {
  await send("Page.enable");
  const screenshot = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
    fromSurface: true,
  });
  await fs.mkdir(new URL(".", `file:///${screenshotPath.replaceAll("\\", "/")}`), {
    recursive: true,
  }).catch(() => {});
  await fs.writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));
}

socket.close();
