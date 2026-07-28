import fs from "node:fs/promises";

const port = Number(process.argv[2] || 9336);
const argumentsAfterPort = process.argv.slice(3);
const openControl = argumentsAfterPort.includes("--open-control");
const probeWallpaper = argumentsAfterPort.includes("--probe-wallpaper");
const probeUrlArgument = argumentsAfterPort.find((value) => value.startsWith("--probe-url="));
const probeUrl = probeUrlArgument ? probeUrlArgument.slice("--probe-url=".length) : "";
const screenshotPath = argumentsAfterPort.find((value) =>
  value !== "--open-control" && value !== "--probe-wallpaper" &&
  !value.startsWith("--probe-url=")) || "";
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

if (openControl) {
  await send("Runtime.evaluate", {
    expression: "window.__CODEX_DREAM_SKIN_STATE__?.controlCenter?.open?.()",
    returnByValue: true,
  });
  await new Promise((resolve) => setTimeout(resolve, 100));
}

const expression = `(async () => {
  const root = document.documentElement;
  const main = document.querySelector("main.main-surface");
  const composer = document.querySelector(".composer-surface-chrome");
  const sidebar = document.querySelector("aside.app-shell-left-panel");
  const applicationMenu = document.querySelector('[class~="group/application-menu-top-bar"]');
  const taskHeader = document.querySelector("main.main-surface > header.app-header-tint");
  const paragraph = document.querySelector("main p");
  const titleText = document.querySelector(
    'main.main-surface > header.app-header-tint [class*="truncate"], ' +
    '[class~="group/application-menu-top-bar"] button',
  );
  const host = document.querySelector("#dream-skin-control-host");
  const mediaLayer = document.querySelector("#dream-skin-media-layer");
  const wallpaperMedia = mediaLayer?.querySelector(
    ".dream-skin-wallpaper-media:not(.dream-skin-wallpaper-backdrop)",
  );
  const mediaProbeUrl = ${JSON.stringify(probeUrl)} || wallpaperMedia?.src || "";
  const mediaProbe = ${JSON.stringify(probeWallpaper)} && mediaProbeUrl
    ? await (async () => {
        const url = mediaProbeUrl;
        let fetchResult;
        try {
          const response = await fetch(url, { cache: "no-store" });
          const blob = await response.blob();
          fetchResult = {
            ok: response.ok,
            status: response.status,
            type: blob.type,
            size: blob.size,
          };
        } catch (error) {
          fetchResult = { error: String(error?.message || error) };
        }
        const imageResult = await new Promise((resolve) => {
          const image = new Image();
          image.crossOrigin = "anonymous";
          const timer = setTimeout(() => resolve({ timeout: true }), 5000);
          image.onload = () => {
            clearTimeout(timer);
            resolve({ loaded: true, width: image.naturalWidth, height: image.naturalHeight });
          };
          image.onerror = () => {
            clearTimeout(timer);
            resolve({ loaded: false });
          };
          image.src = url;
        });
        return { url, fetchResult, imageResult };
      })()
    : null;
  const computed = (node) => node ? getComputedStyle(node) : null;
  const before = main ? getComputedStyle(main, "::before") : null;
  return {
    version: window.__CODEX_DREAM_SKIN_STATE__?.version ?? null,
    payloadRevision: window.__CODEX_DREAM_SKIN_STATE__?.payloadRevision ?? null,
    classes: [...root.classList],
    attrs: Object.fromEntries([...root.attributes]
      .filter((item) => item.name.startsWith("data-dream"))
      .map((item) => [item.name, item.value])),
    body: {
      background: computed(document.body)?.background,
      backgroundImage: computed(document.body)?.backgroundImage,
      color: computed(document.body)?.color,
      font: computed(document.body)?.fontFamily,
      children: [...document.body.children].map((node) => ({
        tag: node.tagName,
        id: node.id,
        className: typeof node.className === "string" ? node.className.slice(0, 180) : "",
        position: computed(node)?.position,
        zIndex: computed(node)?.zIndex,
      })),
    },
    main: main && {
      background: computed(main).background,
      backgroundImage: computed(main).backgroundImage,
      backdrop: computed(main).backdropFilter,
      pseudoDisplay: before?.display,
      pseudoContent: before?.content,
      pseudoBackground: before?.background,
    },
    chrome: {
      sidebar: sidebar && {
        matchedUnifiedSelector: sidebar.matches(
          "html.codex-dream-skin body > #root aside.app-shell-left-panel",
        ),
        background: computed(sidebar).background,
        backdrop: computed(sidebar).backdropFilter,
        border: computed(sidebar).border,
        boxShadow: computed(sidebar).boxShadow,
        rect: sidebar.getBoundingClientRect().toJSON(),
      },
      applicationMenu: applicationMenu && {
        background: computed(applicationMenu).background,
        backdrop: computed(applicationMenu).backdropFilter,
        border: computed(applicationMenu).border,
        boxShadow: computed(applicationMenu).boxShadow,
        rect: applicationMenu.getBoundingClientRect().toJSON(),
      },
      taskHeader: taskHeader && {
        background: computed(taskHeader).background,
        backdrop: computed(taskHeader).backdropFilter,
        border: computed(taskHeader).border,
        boxShadow: computed(taskHeader).boxShadow,
        rect: taskHeader.getBoundingClientRect().toJSON(),
      },
    },
    composer: composer && {
      background: computed(composer).background,
      backgroundImage: computed(composer).backgroundImage,
      backdrop: computed(composer).backdropFilter,
      borderRadius: computed(composer).borderRadius,
    },
    paragraph: paragraph && {
      color: computed(paragraph).color,
      font: computed(paragraph).fontFamily,
      fontWeight: computed(paragraph).fontWeight,
      textShadow: computed(paragraph).textShadow,
    },
    titleText: titleText && {
      color: computed(titleText).color,
      font: computed(titleText).fontFamily,
      textShadow: computed(titleText).textShadow,
    },
    control: host && {
      open: host.shadowRoot?.querySelector(".panel")?.classList.contains("open"),
      launcherDisplay: computed(host.shadowRoot?.querySelector(".launcher"))?.display,
      hostPointer: computed(host).pointerEvents,
      launcherPointer: computed(host.shadowRoot?.querySelector(".launcher"))?.pointerEvents,
      panel: (() => {
        const surface = host.shadowRoot?.querySelector(".panel");
        const scroll = surface?.querySelector("main");
        const wallpaper = surface?.querySelector('[data-page="wallpaper"]');
        const select = surface?.querySelector('[data-setting="wallpaper-engine"]');
        return surface && {
          rect: surface.getBoundingClientRect().toJSON(),
          clientWidth: surface.clientWidth,
          scrollWidth: surface.scrollWidth,
          mainClientWidth: scroll?.clientWidth,
          mainScrollWidth: scroll?.scrollWidth,
          wallpaperClientWidth: wallpaper?.clientWidth,
          wallpaperScrollWidth: wallpaper?.scrollWidth,
          selectClientWidth: select?.clientWidth,
          selectScrollWidth: select?.scrollWidth,
        };
      })(),
    },
    media: mediaLayer && {
      probe: mediaProbe,
      layer: {
        zIndex: computed(mediaLayer)?.zIndex,
        display: computed(mediaLayer)?.display,
        visibility: computed(mediaLayer)?.visibility,
        opacity: computed(mediaLayer)?.opacity,
        rect: mediaLayer.getBoundingClientRect().toJSON(),
      },
      node: wallpaperMedia && {
        tag: wallpaperMedia.tagName,
        src: wallpaperMedia.currentSrc || wallpaperMedia.src,
        complete: wallpaperMedia.complete,
        naturalWidth: wallpaperMedia.naturalWidth,
        naturalHeight: wallpaperMedia.naturalHeight,
        readyState: wallpaperMedia.readyState,
        networkState: wallpaperMedia.networkState,
        paused: wallpaperMedia.paused,
        error: wallpaperMedia.error && {
          code: wallpaperMedia.error.code,
          message: wallpaperMedia.error.message,
        },
        display: computed(wallpaperMedia)?.display,
        visibility: computed(wallpaperMedia)?.visibility,
        opacity: computed(wallpaperMedia)?.opacity,
        objectFit: computed(wallpaperMedia)?.objectFit,
        resolvedFit: wallpaperMedia.dataset.dreamWallpaperFit || null,
        filter: computed(wallpaperMedia)?.filter,
        rect: wallpaperMedia.getBoundingClientRect().toJSON(),
      },
    },
    settings: window.__CODEX_DREAM_SKIN_STATE__?.controlCenter?.settings?.() ?? null,
  };
})()`;

const result = await send("Runtime.evaluate", {
  expression,
  returnByValue: true,
  awaitPromise: true,
});
console.log(JSON.stringify(result.result.value, null, 2));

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
