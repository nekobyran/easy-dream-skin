// Keep the controls with the native composer as it moves and expands.
let composerActions, pendingComposerGoal;
const composerGoalData = anchor => branchProps(anchor,p => p.goal && typeof p.goal === "object" && "routeConversationId" in p.goal)?.goal;
const startSavedGoal = async (ticket,root,goal) => {
  const current = () => !destroyed && pendingComposerGoal === ticket && root.isConnected &&
    handoffCurrent() === ticket.id && !handoffStop(root) && !waiting.has(ticket.id) &&
    !["working","input"].includes(islandRow(ticket.id)?.dataset.sidebarIndicator) &&
    !document.querySelector('[aria-modal=true][data-state=open]');
  // Give the native goal action a chance to start its own turn first.
  await delay(850);
  if (!current()) return;
  const editor = root.querySelector('.ProseMirror[contenteditable="true"]');
  const saved = () => composerGoalData(root.querySelector("[data-selected-reasoning-effort]"))?.goal;
  if (saved()?.objective !== goal.objective || saved()?.status !== "active" || !emptyHandoffDraft(root,editor)) return;
  const message = "请开始执行当前目标。";
  if (!writeComposerPrompt(message,editor)) return branchStatus("目标已保存，未能启动对话");
  const send = await waitFor(() => {
    const button = handoffAction(root,/^(发送|发送消息|Send|Send message)$/i);
    return handoffReady(button) && button;
  },2200);
  if (!current() || !send || saved()?.objective !== goal.objective || saved()?.status !== "active" ||
      editor.innerText.trim() !== message || !editor.isConnected) {
    if (!destroyed && editor.isConnected && editor.innerText.trim() === message &&
        handoffCurrent() === ticket.id) writeComposerPrompt("",editor);
    return branchStatus("目标已保存，请检查对话是否启动");
  }
  pendingComposerGoal = null;
  send.click();
};
const syncSavedGoal = (anchor,editing) => {
  const ticket = pendingComposerGoal;
  if (!ticket || ticket.sending) return;
  const data = composerGoalData(anchor);
  const id = data?.routeConversationId;
  if (ticket.id && ticket.id !== id) { pendingComposerGoal = null; return; }
  if (!ticket.id && id && (!ticket.editing || ticket.existing.has(id))) { pendingComposerGoal = null; return; }
  if (editing) { ticket.editing = true; return; }
  const goal = data?.goal;
  if (!goal || goal.status !== "active" || !id || goal.threadId !== id ||
      (ticket.before === goal.objective && ticket.updated === goal.updatedAt)) {
    if (ticket.editing && !ticket.closedAt) ticket.closedAt = Date.now();
    if (Date.now() - (ticket.closedAt || ticket.opened) > 5000) pendingComposerGoal = null;
    return;
  }
  const root = anchor.closest("[data-codex-composer-root]");
  if (!root || ticket.busy || handoffStop(root)) { pendingComposerGoal = null; return; }
  ticket.id = id;
  ticket.sending = true;
  void startSavedGoal(ticket,root,goal).finally(() => {
    if (pendingComposerGoal === ticket) pendingComposerGoal = null;
  });
};
const removeComposerActions = () => {
  if (!composerActions) return;
  composerActions.editor.removeAttribute("data-dream-mode-space");
  composerActions.host.remove();
  composerActions = null;
};
const composerActionState = anchor => {
  const modes = branchProps(anchor,p => p.commands?.modes)?.commands.modes;
  const view = branchProps(anchor,p => p.viewProps && "hasGoal" in p);
  if (!modes || !view) return;
  // The goal chip can be present before isGoalMode changes. Match its
  // native remove handler, never the saved thread goal's clear button.
  const chip = view.hasGoal && typeof view.onClearGoal === "function" &&
    [...anchor.closest("[data-composer-body]").querySelectorAll("button")].find(button =>
      branchProps(button,p => p.onClick === view.onClearGoal));
  return { modes, view, chip, plan:modes.modeControls };
};
const createComposerActions = (body,editor) => {
  const host = document.createElement("div");
  host.setAttribute("data-dream-composer-actions","");
  const ui = host.attachShadow({mode:"open"});
  ui.innerHTML = `<style>
    :host { position:absolute; right:10px; z-index:3; display:flex; gap:3px; -webkit-app-region:no-drag; }
    button { display:grid; place-items:center; width:28px; height:28px; padding:0;
      border:0; border-radius:50%; background:transparent; color:inherit; cursor:pointer; }
    button:hover { background:color-mix(in srgb,currentColor 10%,transparent); }
    button:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
    button[aria-pressed=true] { color:var(--nahida-start,#087961); background:color-mix(in srgb,currentColor 12%,transparent); }
    button:disabled { opacity:.4; cursor:default; }
    svg { fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  </style>
  <button type="button" aria-label="目标"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>
  </svg></button>
  <button type="button" aria-label="计划"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <path d="m3 5 1.7 1.7L8 3.5M11 5h10M3 12l1.7 1.7L8 10.5M11 12h10M3 19l1.7 1.7L8 17.5M11 19h10"/>
  </svg></button>`;
  const [goal,plan] = ui.querySelectorAll("button");
  host.addEventListener("mousedown",event => event.preventDefault());
  ui.addEventListener("click",event => {
    event.stopPropagation();
    if (composerActions?.host !== host || !editor.offsetWidth) return;
    const state = composerActionState(composerActions.anchor);
    if (!state || state.view.isInteractionBlocked) return;
    if (goal.contains(event.target)) {
      pendingComposerGoal = null;
      if (state.chip) state.chip.click();
      else if (state.view.viewProps.isGoalMode) state.view.onClearGoal(event);
      else {
        const data = composerGoalData(composerActions.anchor);
        if (data && !data.isSideChat) pendingComposerGoal = {
          id:data.routeConversationId, before:data.goal?.objective, updated:data.goal?.updatedAt,
          existing:data.routeConversationId ? null : new Set([...document.querySelectorAll("[data-app-action-sidebar-thread-id]")].map(sidebarThreadId)),
          opened:Date.now(), busy:!!handoffStop(editor.closest("[data-codex-composer-root]") || body),
        };
        state.modes.onOpenGoalEditor();
      }
    } else if (plan.contains(event.target)) {
      state.plan.setSelectedMode(state.plan.isPlanMode ? "default" : "plan");
    }
  });
  editor.setAttribute("data-dream-mode-space","");
  body.appendChild(host);
  return {host,editor,goal,plan};
};
const syncComposerActions = toolbar => {
  const body = toolbar?.closest?.("[data-composer-body]");
  const editor = body?.querySelector('.ProseMirror[contenteditable="true"]');
  const anchor = toolbar?.querySelector?.("[data-selected-reasoning-effort]") || toolbar?.querySelector?.("button");
  const state = editor?.offsetWidth && composerActionState(anchor);
  if (!state || state.modes.isAeonThread || body.closest('[data-app-shell-active-page="false"]')) {
    removeComposerActions();
    return;
  }
  if (composerActions?.editor !== editor || !composerActions.host.isConnected) {
    removeComposerActions();
    composerActions = createComposerActions(body,editor);
  }
  composerActions.anchor = anchor;
  const {host,goal,plan} = composerActions;
  const top = Math.max(2,editor.parentElement.getBoundingClientRect().top - body.getBoundingClientRect().top);
  if (host.style.top !== top + "px") host.style.top = top + "px";
  const editing = !!state.chip || state.view.viewProps.isGoalMode;
  syncSavedGoal(anchor,editing);
  const update = (button,active,disabled,title) => {
    if (button.ariaPressed !== String(active)) button.ariaPressed = String(active);
    if (button.disabled !== disabled) button.disabled = disabled;
    if (button.title !== title) button.title = title;
  };
  const blocked = !!state.view.isInteractionBlocked;
  const goalAction = editing ? state.view.onClearGoal : state.modes.onOpenGoalEditor;
  update(goal,!!editing,blocked || typeof goalAction !== "function",
    editing ? "取消目标编辑" : state.view.hasGoal ? "编辑目标" : "设定目标");
  update(plan,!!state.plan?.isPlanMode,blocked || !state.plan?.hasPlanMode || !!state.plan.isLoading,
    state.plan?.isPlanMode ? "退出计划模式" : "计划模式");
};
