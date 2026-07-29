import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../assets");
const control = await fs.readFile(path.join(assets, "control-center.js"), "utf8");
const css = await fs.readFile(path.join(assets, "dream-skin.css"), "utf8");
const renderer = await fs.readFile(path.join(assets, "renderer-inject.js"), "utf8");
const runtimeRenderer = await fs.readFile(path.resolve(here, "../../runtime/renderer-inject.js"), "utf8");
const injector = await fs.readFile(path.resolve(here, "../scripts/injector.mjs"), "utf8");

assert.match(
  control,
  /nativeGroup\.setAttribute\("data-dream-native-suggestions", "hidden"\);\s*nativeGroup\.style\?\.setProperty\?\.\("display", "none", "important"\);/,
  "The control center must hide native home suggestions synchronously, not only tag them for later CSS.",
);
assert.match(
  control,
  /nativeGroup\.removeAttribute\("data-dream-native-suggestions"\);\s*nativeGroup\.style\?\.removeProperty\?\.\("display"\);/,
  "Control-center cleanup must restore the native suggestion display property.",
);
assert.match(
  css,
  /html\.codex-dream-skin \[data-dream-native-suggestions="hidden"\]\s*\{\s*display:\s*none !important;/,
  "The generated stylesheet must honor the shared native-suggestion hidden attribute.",
);

assert.match(
  control,
  /:host\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?inset:\s*0;[\s\S]*?pointer-events:\s*none;/,
  "The shadow host must cover the viewport without swallowing native clicks.",
);
assert.match(
  control,
  /\.launcher,\.usage-meter,\.panel\s*\{\s*pointer-events:\s*auto;/,
  "Only visible DreamSkin controls may opt back into pointer hit testing.",
);
assert.match(
  control,
  /\.launcher,\.usage-meter,\.panel,\.panel \*\s*\{[\s\S]*?-webkit-app-region:\s*no-drag\s*!important;/,
  "Controls in Electron's title strip must opt out of the native drag region.",
);
assert.match(control, /shadow\.addEventListener\("click",\s*onShadowClick\)/);
assert.match(
  control,
  /button\.classList\.contains\("launcher"\)\)\s*return setPanelOpen\(!panelOpen\)/,
  "Launcher clicks must toggle the control panel.",
);
assert.match(
  control,
  /data-action="pause-skin"[\s\S]*?立即取消皮肤/,
  "The control panel must expose an immediate remove action.",
);
assert.match(
  control,
  /action === "pause-skin"[\s\S]*?runtime\.control\?\.pauseBinding[\s\S]*?globalThis\[bindingName\]/,
  "The remove action must use the watcher's CSP-independent CDP binding.",
);
assert.match(control, /isOpen:\s*\(\)\s*=>\s*panelOpen/);
assert.match(
  css,
  /#dream-skin-control-host\s*\{[\s\S]*?pointer-events:\s*none\s*!important;/,
  "The early adopted stylesheet must keep the full-screen host click-through.",
);
assert.match(
  css,
  /#dream-skin-control-host\s*\{[\s\S]*?z-index:\s*2147483600\s*!important;/,
  "The control host must remain above Codex dialogs and native browser hosts.",
);
assert.doesNotMatch(
  css,
  /:has\(\[role="dialog"\]\)\s+#dream-skin-control-host/,
  "Native dialogs must never hide or disable the emergency control host.",
);
assert.doesNotMatch(
  css.match(/#dream-skin-control-host\s*\{[\s\S]*?\}/)?.[0] || "",
  /-webkit-app-region:\s*no-drag/,
  "The full-screen DreamSkin host must not cancel the native title-bar drag map.",
);
assert.match(
  css,
  /\[class~="group\/application-menu-top-bar"\]\s*\{[\s\S]*?-webkit-app-region:\s*drag\s*!important;/,
  "The native menu strip must remain a window drag region.",
);
assert.match(
  css,
  /\[class~="group\/application-menu-top-bar"\]\s*:is\([\s\S]*?\)\s*\{[\s\S]*?-webkit-app-region:\s*no-drag\s*!important;/,
  "Interactive title-bar controls must remain clickable no-drag islands.",
);
assert.match(
  css,
  /#codex-dream-skin-chrome\s*\{[\s\S]*?display:\s*none\s*!important;/,
  "The accepted legacy visual must keep its synthetic branding chrome hidden.",
);
assert.match(
  css,
  /data-dream-control-customized="on"/,
  "Optional control bindings must be gated behind explicit user customization.",
);
assert.match(
  css,
  /--dream-fill-global:\s*transparent;/,
  "Control-driven effects must blur the wallpaper without adding a cyan fill.",
);
assert.match(
  css,
  /html\.codex-dream-skin body\s*\{[\s\S]*?isolation:\s*isolate;[\s\S]*?#dream-skin-media-layer\s*\{[\s\S]*?z-index:\s*-2;[\s\S]*?body > #root\s*\{[\s\S]*?z-index:\s*auto;[\s\S]*?body > \.dream-browser-layer-host\s*\{[\s\S]*?z-index:\s*-1 !important;[\s\S]*?dream-browser-layer-active\s*\{[\s\S]*?z-index:\s*1 !important;[\s\S]*?#dream-skin-chrome-glass-layer\s*\{[\s\S]*?z-index:\s*-1;/,
  "React must cover stale WebView bitmaps while Electron's active host remains above it.",
);
assert.match(
  css,
  /dream-browser-reflow body > \.dream-browser-layer-host\s*\{[\s\S]*?z-index:\s*-1 !important;/,
  "A resizing window must temporarily mask the stale native guest bitmap.",
);
assert.match(control, /data-dream-control-customized/);
assert.match(control, /settings\.customized\s*=\s*true/);
assert.match(control, /data-dream-wallpaper-source/);
assert.match(control, /settings\.wallpaper\.source === "default"[\s\S]*?return;/);
assert.match(
  control,
  /data-action="wallpaper-default">恢复默认壁纸</,
  "Wallpaper controls must expose an explicit restore-default action.",
);
assert.match(
  control,
  /launcher-mark[\s\S]*?runtime\.dreamSkinIconUrl[\s\S]*?<img src=/,
  "The title launcher must use the packaged DreamSkin icon when Windows provides it.",
);
assert.match(
  control,
  /\.launcher\s*\{[\s\S]*?border:0;[\s\S]*?box-shadow:none;/,
  "The DreamSkin launcher must not add a visible outline.",
);
assert.match(
  control,
  /\.usage-meter\s*\{[\s\S]*?border:0;[\s\S]*?box-shadow:none;/,
  "The compact usage meter must not add a visible outline.",
);
assert.match(
  control,
  /data-wallpaper-setting="fit"[\s\S]*?智能适配（推荐）/,
  "Wallpaper controls must expose smart aspect-ratio fitting.",
);
assert.match(
  control,
  /mismatch > 1\.18 \? "contain" : "cover"/,
  "Smart fitting must avoid excessive cropping when media and viewport ratios differ.",
);
assert.match(
  css,
  /#dream-skin-chrome-glass-layer::before[\s\S]*?#dream-skin-chrome-glass-layer::after[\s\S]*?height:\s*36px[\s\S]*?width:\s*var\(--dream-sidebar-width,[\s\S]*?backdrop-filter:\s*var\(--dream-chrome-glass\)/,
  "Sidebar and top menu must use adjacent, non-interactive Gaussian rectangles.",
);
assert.doesNotMatch(
  css,
  /#dream-skin-chrome-glass-layer\s*\{[\s\S]*?(?:clip-path|(?:-webkit-)?mask):/,
  "The full-window chrome host must not filter through a clip or mask that can leak over the composer.",
);
assert.match(
  css,
  /aside:not\(\.app-shell-left-panel\)[\s\S]*?:is\(\.dream-glass-surface,\s*\.h-toolbar\)[\s\S]*?backdrop-filter:\s*none\s*!important;/,
  "The side-task drawer toolbar must reuse the drawer blur instead of painting an opaque nested layer.",
);
assert.match(
  css,
  /aside\[data-app-shell-focus-area="right-panel"\][\s\S]*?\[class\*="bg-token-main-surface-primary"\][\s\S]*?background-color:\s*transparent\s*!important;[\s\S]*?background-image:\s*none\s*!important;/,
  "The empty right-panel launcher must reveal the Gaussian aside even before a tabpanel exists.",
);
assert.match(
  css,
  /aside\[data-app-shell-focus-area="right-panel"\]:not\(:has\(\[role="tabpanel"\]\)\)[\s\S]*?button\[class\*="bg-token-bg-fog"\][\s\S]*?background:\s*color-mix\([\s\S]*?backdrop-filter:\s*blur\(calc\(var\(--dream-glass-blur\) - 8px\)\) saturate\(1\.18\)\s*!important;/,
  "The empty right-panel launcher buttons must be Gaussian glass instead of opaque fog cards.",
);
assert.match(
  css,
  /:has\(\.xterm\)[\s\S]*?>\s*\.h-toolbar-pane[\s\S]*?background-color:\s*transparent\s*!important;[\s\S]*?backdrop-filter:\s*none\s*!important;/,
  "The terminal toolbar must reveal the Gaussian terminal surface below it.",
);
assert.match(
  renderer,
  /data-dream-skin-inner-glass[\s\S]*?clearNestedPanelGlass[\s\S]*?style\.setProperty\("backdrop-filter",\s*"none",\s*"important"\)/,
  "Fresh side-task and terminal toolbars must be normalized before paint.",
);
assert.match(
  css,
  /\.thread-scroll-container[\s\S]*?\.vertical-scroll-fade-mask[\s\S]*?mask-image:\s*none\s*!important;/,
  "Conversation activity masks must not form a veil above the composer.",
);
assert.match(
  css,
  /\[data-thread-scroll-footer="true"\][\s\S]*?>\s*\.pointer-events-none\.absolute\.inset-x-0\.bottom-0[\s\S]*?display:\s*none\s*!important;/,
  "The redundant footer wash must not cover the area above the composer.",
);
assert.match(
  control,
  /dragOverlaySelector[\s\S]*?data-dream-skin-stale-drag-overlay[\s\S]*?MutationObserver\(onDragOverlayMutations\)/,
  "Released panel-resize overlays must be detected without scanning every DOM mutation.",
);
assert.doesNotMatch(
  control,
  /onPrimaryPointerDown[\s\S]{0,500}?removeAttribute\("data-dream-skin-stale-drag-overlay"\)/,
  "Ordinary pointer-down events must never reactivate a stale full-window overlay.",
);
assert.match(
  control,
  /isResizeGestureTarget[\s\S]*?\(\?:col\|row\|ew\|ns\)-resize[\s\S]*?if \(!activeResizeGesture\) releaseStaleDragOverlays\(\)/,
  "Only a real resize handle may keep the native drag-capture overlay interactive.",
);
assert.match(
  css,
  /cursor-grabbing\[data-dream-skin-stale-drag-overlay="true"\][\s\S]*?pointer-events:\s*none\s*!important;/,
  "A stale full-window resize overlay must never intercept later clicks.",
);
assert.match(
  control,
  /fallbackUrl:\s*item\.appPreviewUrl\s*\|\|\s*item\.previewUrl[\s\S]*?addEventListener\("error",\s*\(\)\s*=>\s*mountImage\(source\.fallbackUrl\)/,
  "Unsupported Wallpaper Engine videos must fall back to their preview image.",
);
assert.match(
  control,
  /item\?\.usable !== false[\s\S]*?item\?\.playable[\s\S]*?item\?\.usable !== false[\s\S]*?appPreviewUrl/,
  "Low-quality Wallpaper Engine previews must never become the full-window media source.",
);
assert.match(
  control,
  /item\.usable === false[\s\S]*?source:\s*"default"[\s\S]*?data-dream-wallpaper-source",\s*"default"/,
  "A persisted low-quality Wallpaper Engine selection must recover to the theme wallpaper.",
);
assert.match(
  control,
  /item\.usable === false\s*\?\s*`?\$\{item\.type\}（仅低清预览，已禁用）`?[\s\S]*?"disabled"/,
  "The Wallpaper Engine picker must identify and disable preview-only low-resolution projects.",
);
assert.match(
  control,
  /overflow-x:\s*hidden;[\s\S]*?select,input\[type="color"\]\s*\{[\s\S]*?min-width:\s*0;[\s\S]*?max-width:\s*100%;/,
  "Long Wallpaper Engine titles must not create horizontal panel scrolling.",
);
assert.match(
  control,
  /settings\.wallpaper\s*=\s*\{\s*source:\s*"wallpaper-engine"[\s\S]*?persist\(\);\s*applyRangeSettings\(\);\s*await configureMediaNode\(\)/,
  "Wallpaper Engine changes must immediately activate their range bindings.",
);
assert.match(
  control,
  /const defaultSettings = \{[\s\S]*?customized:\s*false,[\s\S]*?global:\s*"gaussian",[\s\S]*?sidebar:\s*"inherit",[\s\S]*?topbar:\s*"inherit",[\s\S]*?composer:\s*"inherit"/,
  "Opening or resetting the control panel must preserve the accepted legacy visual.",
);
assert.match(
  control,
  /isLegacyDefaultVisual\(settings\)[\s\S]*?settings\.customized\s*=\s*false/,
  "Stale preview state must normalize back to the legacy-default visual.",
);
assert.match(
  css,
  /current Chromium subpixel rendering[\s\S]*?text-shadow:\s*none\s*!important;/,
  "Legacy theme shadows must not render as a text outline.",
);
assert.match(
  css,
  /main\.main-surface aside:not\(\.app-shell-left-panel\)[\s\S]*?backdrop-filter:\s*var\(--dream-filter-right\)\s*!important;/,
  "The current side-task aside must use the default Gaussian glass.",
);
assert.match(
  css,
  /div\[class\*="bg-token-main-surface-primary"\]:has\(\.xterm\)[\s\S]*?backdrop-filter:\s*var\(--dream-filter-terminal\)\s*!important;/,
  "The opaque terminal shell must be replaced by Gaussian glass.",
);
assert.doesNotMatch(
  css,
  /:is\(\[role="dialog"\],\s*\[data-radix-popper-content-wrapper\]\)\s*\{\s*position:\s*relative;/,
  "DreamSkin must never move native fixed dialogs into normal document flow.",
);
assert.match(
  css,
  /\[role="dialog"\]\[aria-label\*="预览"\]\s*\{[\s\S]*?position:\s*fixed\s*!important;/,
  "Image preview lightboxes must retain fixed viewport geometry.",
);
assert.match(
  css,
  /\.dream-home\s*>\s*div:has\(>\s*\.home-banners:empty\)[\s\S]*?min-height:\s*0\s*!important;/,
  "An empty native home banner wrapper must not push the new-task title below the viewport.",
);
assert.doesNotMatch(
  control.match(/const glassSelector\s*=\s*\[[\s\S]*?\]\.join\(","\);/)?.[0] || "",
  /\[role="dialog"\]|\[data-ds-part="dialog"\]/,
  "Native confirmation dialogs must never receive mouse-follow glass transforms.",
);
assert.match(
  control,
  /candidate\.closest\?\.\('\[role="dialog"\],\[role="alertdialog"\],\[aria-modal="true"\]'\)[\s\S]*?resetActiveGlass/,
  "Glass motion must stop for every descendant of a native modal.",
);
assert.match(
  renderer,
  /candidate\.closest\?\.\('\[role="dialog"\], \[role="alertdialog"\], \[aria-modal="true"\]'\)[\s\S]*?return false/,
  "Fresh modal descendants must be rejected before the glass class is painted.",
);
assert.match(
  runtimeRenderer,
  /Electron owns WebView guest geometry and visibility[\s\S]*?clearBrowserSurfaceClasses\(root\)[\s\S]*?syncBrowserLayerHosts\(\)/,
  "The renderer pass must clear historical classes and reconcile the native host layer.",
);
assert.match(
  runtimeRenderer,
  /const browserLayerActive = \(webview\) => \{[\s\S]*?style\.visibility === "hidden"[\s\S]*?node = node\.parentElement[\s\S]*?querySelectorAll\("webview"\)[\s\S]*?classList\.contains\(BROWSER_LAYER_ACTIVE_CLASS\) !== active[\s\S]*?classList\.toggle\(BROWSER_LAYER_ACTIVE_CLASS, active\)/,
  "DreamSkin must layer browser hosts from Electron-owned ancestor state without unchanged class writes.",
);
assert.match(
  runtimeRenderer,
  /const hasBrowserMutation = records\.some\(browserMutationRelevant\);[\s\S]*?if \(hasBrowserMutation\) syncBrowserLayerHosts\(\);[\s\S]*?if \(onlyBrowserStateMutations\) return;/,
  "Unrelated shell mutations must not rescan WebViews or feed host class changes back into reconciliation.",
);
assert.doesNotMatch(
  runtimeRenderer,
  /webview\.(?:style|getBoundingClientRect)|(?:surface|host)\.style\.(?:setProperty|removeProperty)|surface\.classList/,
  "DreamSkin must not write Electron WebView bounds, visibility, or transforms.",
);
assert.match(
  runtimeRenderer,
  /attributeFilter:\s*\[[^\]]*"style"[\s\S]*?addEventListener\("resize", onBrowserWindowResize\)/,
  "Window and native host style changes must trigger bounded browser-layer reconciliation.",
);
assert.match(
  runtimeRenderer,
  /const BROWSER_SURFACE_CLASSES = \[[\s\S]*?"dream-browser-surface-stale"[\s\S]*?"dream-browser-surface-active"[\s\S]*?\];/,
  "The cleanup set must include every legacy class that can alter native browser visibility.",
);
assert.match(
  runtimeRenderer,
  /const clearBrowserSurfaceClasses = \(root, clearLayerHosts = false\) => \{[\s\S]*?classList\.remove\("dream-browser-active"\)[\s\S]*?classList\.remove\(\.\.\.BROWSER_SURFACE_CLASSES\)/,
  "Historical browser visibility classes must still be removed idempotently.",
);
assert.match(
  runtimeRenderer,
  /if \(clearLayerHosts\)[\s\S]*?clearBrowserSurfaceClasses\(root, true\)[\s\S]*?clearBrowserSurfaceClasses\(root\);\s*syncBrowserLayerHosts\(\)/,
  "Layer-host markers must survive normal reconciliation to avoid a MutationObserver feedback loop.",
);
assert.match(
  control,
  /title="今日 Token"[\s\S]*?<span>今日 Token<\/span>/,
  "The compact and detailed usage UI must label the aggregate as today's Token total.",
);
assert.match(
  injector,
  /Date\.now\(\) - lastUsageRefreshAt >= 5000/,
  "Quota and today's Token total must refresh every five seconds.",
);

console.log("PASS: DreamSkin launcher is no-drag, selectively clickable, and keeps the old title visual.");
