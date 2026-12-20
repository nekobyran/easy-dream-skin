// Only answer a single native multiple-choice question. Chat text, approval
// dialogs and the model's default option are not sources of consent.
const authorizationChoice = (title, options, keywords = "") => {
  if (keywords) {
    const words = keywords.split(/[、,，\s]+/u).filter(Boolean);
    return options.length && words.some(word => title.includes(word)) ? 0 : -1;
  }
  const clean = value => value.normalize("NFKC").trim().replace(/\s+/g, " ");
  const question = clean(title);
  if (!/(?:是否|能否|可否|可以|请|需要|请求|愿意|要不要|要)(?:你|您)?(?:同意|给予)?(?:授权|允许)|(?:^|[,。?!\s])(?:允许|授权).{0,100}(?:吗|么|\?)$|(?:能否|是否|可以|请)批准|\b(?:do you (?:allow|authorize|approve)|may i|please (?:allow|authorize|approve))\b/i.test(question)) return -1;
  if (/不允许|不授权|拒绝授权|取消授权|撤销|禁止|不要|无需|如何|为什么|哪[个种些]|什么|永久|始终|删除|清空|覆盖|付款|转账|购买|密码|密钥|令牌|凭据|外发|发送给|上传|发布|强制|绕过|关闭安全|delete|payment|password|secret|token|upload|publish/i.test(question)) return -1;
  const once = [], allow = [];
  for (const [index, raw] of options.entries()) {
    const label = clean(raw).replace(/\s*\((?:推荐|recommended)\)$/i, "");
    if (/始终|永久|以后|今后|不再|每次|全部|本次会话|本会话|本对话|所有|always|session|forever|remember/i.test(label)) continue;
    if (/^(?:(?:仅|只)?(?:允许|授权|批准|同意)(?:仅限|仅|只)?(?:这一次|本次|此次|这次|一次)|(?:仅|只)?(?:本次|此次|这一次|这次)(?:允许|授权|批准|同意)|(?:allow|approve) (?:just )?(?:once|this time))$/i.test(label)) once.push(index);
    else if (/^(?:允许|授权|批准|同意|确认授权|同意授权|允许执行|允许继续|同意执行|allow|authorize|approve|yes, allow)$/i.test(label)) allow.push(index);
  }
  const choices = once.length ? once : allow;
  return choices.length === 1 ? choices[0] : -1;
};
const authKey = "dream-skin.authorization-reply.v1";
const authSelector = "[data-composer-request-card]";
const handledQuestions = new Set();
let authObserver, authTimer, authEnabled = false;
const readAuthorization = card => {
  if (!authEnabled || destroyed || !card.isConnected || card.closest('[aria-busy="true"]')) return;
  const page = card.closest("[data-app-shell-active-page]");
  const id = page?.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId;
  if (!id) return;
  if (page.dataset.appShellActivePage !== "true") {
    if (!settings.authTextMatch || (waiting.get(id) !== "input" &&
        islandRow(id)?.dataset.sidebarIndicator !== "input")) return;
    if (branchProps(card,p => p.conversationId)?.conversationId !== id) return;
  } else if (!card.getClientRects().length || card.closest("[inert]")) return;
  const owner = branchProps(card, p => p.activeQuestion?.id && p.activeQuestion.title && p.pagination);
  const question = owner?.activeQuestion;
  if (!question || owner.pagination.count !== 1 || owner.isSubmitting || owner.hasSubmitted || owner.submissionDisabled ||
      typeof question.title !== "string" || !Array.isArray(question.options) ||
      !question.options.every(v => typeof v === "string")) return;
  const keywords = settings.authTextMatch ? settings.authKeywords.trim() : "";
  if (settings.authTextMatch && !keywords) return;
  const text = [question.title, question.description, question.details?.description, question.details?.text]
    .filter(value => typeof value === "string").join("\n");
  const index = authorizationChoice(keywords ? text : question.title, question.options, keywords);
  if (index < 0) return;
  const buttons = [...card.querySelectorAll('button[role="radio"]')];
  if (buttons.length !== question.options.length ||
      buttons.some((b,i) => b.getAttribute("aria-label") !== question.options[i])) return;
  const button = buttons[index];
  const submit = card.querySelector("button[data-request-input-submit]");
  if (!submit || button.disabled || button.getAttribute("aria-disabled") === "true") return;
  return { id:JSON.stringify([id,question.id,text,question.options]), button, submit, buttons,
    draft:owner.draft, label:question.options[index] };
};
const answerAuthorization = card => {
  const target = readAuthorization(card);
  if (!target || target.draft || handledQuestions.has(target.id) || target.buttons.some(b => b.ariaChecked === "true")) return;
  handledQuestions.add(target.id);
  if (handledQuestions.size > 128) handledQuestions.delete(handledQuestions.values().next().value);
  target.button.click();
  setTimeout(() => {
    const next = readAuthorization(card);
    if (!next || next.id !== target.id || next.label !== target.label || (next.draft && next.draft !== next.label) ||
        next.button.ariaChecked !== "true" || next.submit.disabled || next.submit.ariaDisabled === "true") return;
    next.submit.click();
    branchStatus("已自动回复 · " + next.button.getAttribute("aria-label"));
  }, 100);
};
const checkAuthorization = () => {
  for (const card of document.querySelectorAll(authSelector)) answerAuthorization(card);
};
const removeAuthorizationReply = () => {
  authEnabled = false;
  clearTimeout(authTimer);
  authTimer = 0;
  authObserver?.disconnect();
};
const installAuthorizationReply = () => {
  const toggle = islandBoard.querySelector("[data-auto-authorize]");
  toggle.title = "按设置中的授权规则自动回答当前可见的单选问题";
  const apply = enabled => {
    removeAuthorizationReply();
    authEnabled = enabled;
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.textContent = enabled ? "自动授权开" : "自动授权关";
    const box = shadow.querySelector("[data-auth-enabled]");
    if (box) box.checked = enabled;
    if (typeof questionReplySettingsChanged === "function") questionReplySettingsChanged();
    if (!enabled) return;
    const schedule = () => {
      if (authTimer) return;
      authTimer = setTimeout(() => {
        authTimer = 0;
        checkAuthorization();
      },350);
    };
    authObserver = new MutationObserver(records => {
      if (records.some(r => r.attributeName === "data-sidebar-indicator" || r.target.closest?.(authSelector) ||
        [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches(authSelector) || n.querySelector(authSelector))) ||
        (r.type === "attributes" && r.target.matches('[data-app-shell-active-page="true"]')))) schedule();
    });
    authObserver.observe(document.body, {subtree:true, childList:true, attributes:true,
      attributeFilter:["data-app-shell-active-page","data-sidebar-indicator","aria-busy","inert"]});
    schedule();
  };
  toggle.addEventListener("click", () => {
    localStorage.setItem(authKey, authEnabled ? "0" : "1");
    apply(!authEnabled);
  });
  apply(localStorage.getItem(authKey) === "1");
};
