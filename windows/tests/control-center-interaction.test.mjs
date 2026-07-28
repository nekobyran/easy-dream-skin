import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const assets = path.resolve(here, "../assets");
const control = await fs.readFile(path.join(assets, "control-center.js"), "utf8");
const css = await fs.readFile(path.join(assets, "dream-skin.css"), "utf8");
const renderer = await fs.readFile(path.join(assets, "renderer-inject.js"), "utf8");
const injector = await fs.readFile(path.resolve(here, "../scripts/injector.mjs"), "utf8");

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
assert.match(control, /isOpen:\s*\(\)\s*=>\s*panelOpen/);
assert.match(
  css,
  /#dream-skin-control-host\s*\{[\s\S]*?pointer-events:\s*none\s*!important;/,
  "The early adopted stylesheet must keep the full-screen host click-through.",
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
