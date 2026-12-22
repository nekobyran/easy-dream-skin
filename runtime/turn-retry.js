// Prefer native retry. Only a terminal SSE timeout may start a continuation.
const failedTurns = new Map();
const retryLabel = (id, kind) => kind === "failed" && failedTurns.get(id)?.label;
const cancelRetry = id => {
  clearTimeout(failedTurns.get(id)?.timer);
  failedTurns.delete(id);
};
const clearRetries = () => {
  for (const id of failedTurns.keys()) cancelRetry(id);
};

const transientError = error => {
  const info = error?.codexErrorInfo;
  const code = typeof info === "string" ? info : Object.keys(info || {})[0];
  const message = String(error?.message || "");
  if (/usageLimit|unauthorized|policy|invalidRequest|contextWindow|sandbox|permission|credits|serverOverloaded/i.test(code) ||
      /\b(400|401|402|403|404|422|429)\b|quota|rate limit|unsupported|permission|cancell?ed|额度|权限|取消/i.test(message)) return false;
  return /^(internalServerError|httpConnectionFailed|responseStreamConnectionFailed|responseStreamDisconnected|responseTooManyFailedAttempts)$/i.test(code) ||
    /\b(408|500|502|503|504|ECONNRESET|ETIMEDOUT)\b|timed? out|timeout|disconnected|connection (reset|closed|failed)|network error|temporarily unavailable|stream interrupted|网络错误|超时|连接中断/i.test(message);
};

const retryButton = (page,id,turn) => {
  const composers = [...page.querySelectorAll("[data-codex-composer-root]")].filter(node =>
    node.querySelector('.ProseMirror[contenteditable="true"]'));
  const composer = composers[0];
  if (page.querySelector("[data-composer-request-card],[data-request-input-other-row],[data-user-message-bubble] [contenteditable=true]") ||
      composer?.querySelector(".ProseMirror")?.textContent.trim() ||
      composer?.querySelector('button:is([aria-label="停止"],[aria-label="Stop"])')) return null;
  const enabled = b => !b.disabled && b.ariaDisabled !== "true";
  for (const button of page.querySelectorAll("button")) {
    const label = (button.ariaLabel || button.textContent).trim();
    if (!/^(重试|再试一次|重新尝试|Retry|Try again)$/i.test(label) || !enabled(button)) continue;
    // File, command and history errors also have Retry buttons. Check the
    // owning native error component, not just the button text.
    let node = button[Object.keys(button).find(k => k.startsWith("__reactFiber$"))];
    while (node) {
      const props = node.memoizedProps;
      if (props?.retryTurnId === turn && props.conversationId === id && props.item?.errorInfo !== undefined) {
        return button;
      }
      node = node.return;
    }
  }
  if (composers.length !== 1 || [...page.querySelectorAll('button:disabled')].some(b =>
    /重试|Retry/i.test(b.ariaLabel || b.textContent))) return null;
  return [...composer.querySelectorAll("button")].find(b => enabled(b) &&
    /^(继续|Continue|Resume)$/i.test(b.ariaLabel));
};

const sseTimeout = error => transientError(error) &&
  /idle timeout waiting for SSE\b/i.test(error?.message || "");

const retryComposer = (page,id) => {
  const roots = page.querySelectorAll('[data-codex-composer-root][data-composer-placement="thread"]');
  if (roots.length !== 1 || page.querySelector('[data-composer-request-card],[data-request-input-other-row],[data-user-message-bubble] [contenteditable=true]')) return;
  const root = roots[0];
  const anchor = root.querySelector("[data-selected-reasoning-effort]");
  const owner = branchProps(anchor,p => p.conversationId);
  const props = branchProps(anchor,p => p.viewProps?.editor?.composerController && p.turn);
  if (owner?.conversationId !== id || !props || props.isInteractionBlocked || props.isStopping ||
      props.isThreadHistoryLoading || props.isResumePending || props.hasThreadResumeFailed ||
      props.viewProps.isGoalMode || props.viewProps.inputInert || props.viewProps.hasVisibleAttachments ||
      props.viewProps.interaction?.isSubmitting || props.turn?.serverInProgress ||
      props.turn?.floatingSubmissionPending || props.turn?.transitionBlocksSubmit ||
      root.querySelector('[data-attachment-id],[data-composer-attachment],[data-file-attachment],button[aria-label="停止"],button[aria-label="Stop"]')) return;
  const controller = props.viewProps.editor.composerController;
  if (!controller.submitReady || controller.pendingSubmit || !controller.view?.dom || controller.view.isDestroyed ||
      controller.view?.dom !== root.querySelector('.ProseMirror[contenteditable="true"]') ||
      typeof controller.setText !== "function" || typeof controller.getText !== "function" ||
      typeof controller.requestSubmitWhenReady !== "function") return;
  return controller;
};

const continueSseTurn = (page,id,job) => {
  const controller = retryComposer(page,id);
  if (!controller || controller.getText().trim() || controller.view.dom.querySelector('img,[contenteditable=false]')) return false;
  const valid = () => !destroyed && failedTurns.get(id) === job && !waiting.has(id) &&
    !["input","working"].includes(islandRow(id)?.dataset.sidebarIndicator) &&
    page.isConnected && page.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId === id &&
    retryComposer(page,id) === controller && controller.getText().trim() === "继续";
  controller.setText("继续");
  const undo = () => {
    if (!controller.view.isDestroyed && controller.getText() === "继续") controller.setText("","clear-prompt");
    if (failedTurns.get(id) === job) job.label = "需要手动继续";
  };
  if (!valid()) { undo(); return false; }
  job.sent = true;
  job.label = "已请求继续";
  controller.requestSubmitWhenReady(valid,undo);
  return true;
};

const tryFailedTurn = (id, job) => {
  if (destroyed || failedTurns.get(id) !== job) return;
  const row = islandRow(id);
  const indicator = row?.dataset.sidebarIndicator;
  if (waiting.has(id) || indicator === "input" ||
      usageSnapshot?.analytics?.childIds?.includes(id)) return cancelRetry(id);
  const page = (document.querySelector('[data-app-shell-active-page=true] [data-above-composer-conversation-id="' + id + '"]') ||
    document.querySelector('[data-above-composer-conversation-id="' + id + '"]'))
    ?.closest("[data-app-shell-active-page]");
  const ready = indicator !== "working" && page && !document.querySelector('[aria-modal=true][data-state=open]');
  const button = ready && retryButton(page,id,job.turn);
  if (!button && ready && job.sse && !job.sent && Date.now() < job.expires &&
      continueSseTurn(page,id,job)) {
    job.timer = null;
    renderIslandBoard();
    return;
  }
  if (!button && Date.now() < job.expires) {
    job.label = "等待重试入口";
    job.timer = setTimeout(() => tryFailedTurn(id,job),2000);
    return;
  }
  job.timer = null;
  job.label = button ? "已请求重试" : "需要手动重试";
  if (button) {
    job.sent = true;
    button.click();
  }
  renderIslandBoard();
};

const trackRetry = (id,method,params) => {
  const job = failedTurns.get(id);
  const turn = params.turn?.id || params.turnId;
  if (method === "turn/started") {
    if (job?.sent && !job.followup && Date.now() < job.expires) job.followup = turn;
    else if (job && (!turn || job.followup !== turn)) cancelRetry(id);
    return;
  }
  if (method === "thread/status/changed") {
    if (params.status?.activeFlags?.some(flag => ["waitingOnApproval","waitingOnUserInput"].includes(flag))) cancelRetry(id);
    return;
  }
  const error = params.turn?.error || params.error;
  if (method === "turn/completed" && params.turn?.status !== "failed" &&
      !(params.turn?.status === "completed" && sseTimeout(error))) return cancelRetry(id);
  if (method === "error" && params.willRetry !== false) {
    if (!job?.sent) cancelRetry(id);
    return;
  }
  if (!turn || !["turn/completed","error"].includes(method) || waiting.has(id)) return;
  if (params.turn?.error && !transientError(params.turn.error)) return cancelRetry(id);
  if (job?.turn === turn || job?.followup === turn) {
    if (job.turn === turn && sseTimeout(error)) job.sse = true;
    if (job.followup === turn) job.label = "重试失败";
    return;
  }
  if (!transientError(error)) return;
  cancelRetry(id);
  if (failedTurns.size >= 128) cancelRetry(failedTurns.keys().next().value);
  const pending = { turn, sse:sseTimeout(error), expires:Date.now()+60000, label:"5 秒后重试" };
  failedTurns.set(id,pending);
  pending.timer = setTimeout(() => tryFailedTurn(id,pending),5000);
};
