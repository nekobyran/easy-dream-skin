// The sidebar context menu is portalled outside the row. Resolve the owner
// from the menu itself so a right click never uses the currently focused chat.
let branchObserver, branchBusy = false, branchNotice, branchTimer;
const branchProps = (element, match) => {
  if (!element) return;
  let node = element[Object.keys(element).find(key => key.startsWith("__reactFiber$"))];
  if (!node) return;
  let owner = node;
  while (owner.return) owner = owner.return;
  if (owner.stateNode?.current !== owner) node = node.alternate;
  for (; node; node = node.return) {
    if (node.memoizedProps && match(node.memoizedProps,node.key)) return node.memoizedProps;
  }
};
const branchStatus = message => {
  if (destroyed) return;
  if (!branchNotice) {
    branchNotice = document.createElement("div");
    branchNotice.setAttribute("role","status");
    branchNotice.style.cssText = "position:fixed;top:48px;left:50%;transform:translateX(-50%);padding:8px 14px;border-radius:16px;background:#eef8f4f5;color:#153a30;font:12px system-ui;box-shadow:0 3px 16px #153a3026;z-index:1700";
    shadow.appendChild(branchNotice);
  }
  branchNotice.textContent = message;
  branchNotice.hidden = false;
  clearTimeout(branchTimer);
  branchTimer = setTimeout(() => { branchNotice.hidden = true; },4000);
};
const branchPage = () => document.querySelector('[data-app-shell-active-page="true"]');
const branchSelection = placement => {
  const root = branchPage()?.querySelector('[data-codex-composer-root][data-composer-placement="' + placement + '"]');
  const button = root?.querySelector("[data-selected-reasoning-effort]");
  if (!button?.offsetWidth) return;
  const picker = branchProps(button,p => typeof p.onSelectModel === "function" && Array.isArray(p.models));
  const model = button.querySelector("[data-model-selection-label]")?.dataset.modelSelectionLabel;
  const effort = button.dataset.selectedReasoningEffort;
  if (picker && model && effort) return { picker,model,effort,root };
};
const handoffAction = (root, pattern) => [...root.querySelectorAll("button")].find(button =>
  button.offsetWidth && pattern.test(button.getAttribute("aria-label") || ""));
const handoffStop = root => handoffAction(root,/^(停止|停止生成|Stop|Stop generating)$/i);
const handoffCurrent = () => branchPage()?.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId;
const handoffText = value => value.replace(/\s+/g," ").trim();
const handoffReady = button => button && !button.disabled && button.ariaDisabled !== "true";
const emptyHandoffDraft = (root,editor) => editor && !editor.textContent.trim() &&
  !editor.querySelector('img,[contenteditable=false]') &&
  !root.querySelector('[data-attachment-id],[data-composer-attachment],[data-file-attachment]');

const inheritChatTitle = async (id,title) => {
  const row = await waitFor(() => !destroyed && handoffCurrent() === id && islandRow(id),3000);
  if (!row) return false;
  const saved = () => islandRow(id)?.dataset.appActionSidebarThreadTitle === title;
  if (saved()) return true;
  const menu = handoffMenu(row);
  const rename = (await menu?.getItems())?.find(item => item.id === "rename-thread");
  if (!rename?.onSelect || rename.enabled === false || destroyed || handoffCurrent() !== id ||
      islandRow(id) !== row || document.querySelector("[data-inline-rename-input]")) return false;
  await rename.onSelect();
  const input = await waitFor(() => islandRow(id)?.querySelector("input[data-inline-rename-input]"),1200);
  if (!input || destroyed || document.activeElement !== input || handoffCurrent() !== id) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,title);
  input.dispatchEvent(new Event("input",{bubbles:true}));
  await delay(16);
  if (destroyed || document.activeElement !== input || input.value !== title || handoffCurrent() !== id) return false;
  input.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",code:"Enter",bubbles:true,cancelable:true}));
  return Boolean(await waitFor(() => !input.isConnected && saved(),4000));
};
const sendNamedChat = async (title,prompt,send) => {
  const previous = new Set([...document.querySelectorAll("[data-app-action-sidebar-thread-id]")].map(sidebarThreadId));
  const result = await send();
  if (!result.ok) return result;
  const id = await waitFor(() => {
    const next = handoffCurrent();
    if (destroyed || !next || previous.has(next)) return false;
    const bubble = branchPage()?.querySelector("[data-user-message-bubble]");
    return bubble && handoffText(bubble.innerText) === handoffText(prompt) && next;
  },6000);
  if (!id || !await inheritChatTitle(id,title)) {
    return { ...result, titleWarning:"消息已发送，未确认新聊天名称" };
  }
  return result;
};
const requestHandoffGoal = (source,target = null) => new Promise(resolve => {
  const key = crypto.randomUUID();
  const finish = result => {
    clearTimeout(timer);
    if (globalThis.__CODEX_DREAM_SKIN_GOAL_RESULT__ === receive) delete globalThis.__CODEX_DREAM_SKIN_GOAL_RESULT__;
    resolve(result);
  };
  const receive = (reply,result) => {
    if (reply === key) finish(result);
  };
  const timer = setTimeout(() => finish("failed"),10000);
  globalThis.__CODEX_DREAM_SKIN_GOAL_RESULT__ = receive;
  globalThis[runtime.control.goalBinding](JSON.stringify({key,source,target}));
});
const sendLinkedTask = async (id,home,matches,archiveSource,title,hasGoal) => {
  const editor = home.root.querySelector('.ProseMirror[contenteditable="true"]');
  if (!emptyHandoffDraft(home.root,editor)) return branchStatus("新聊天有草稿或附件，未发送，原对话已保留");
  const link = "codex://threads/" + id;
  const message = link + "\n继续任务";
  const unchanged = () => !destroyed && matches() && editor.isConnected &&
    !document.querySelector('[aria-modal=true][data-state=open]') &&
    !home.root.querySelector('[data-attachment-id],[data-composer-attachment],[data-file-attachment]');
  editor.focus();
  if (!unchanged() || document.activeElement !== editor || !document.execCommand("insertText",false,message)) {
    return branchStatus("无法填入交接消息，原对话已保留");
  }
  const send = await waitFor(() => {
    const button = handoffAction(home.root,/^(发送|发送消息|Send|Send message)$/i);
    return handoffReady(button) && button;
  },3000);
  if (!send || !unchanged() || handoffText(editor.innerText) !== handoffText(message)) {
    return branchStatus("未能确认待发送内容或档位，原对话已保留");
  }
  const existing = new Set([...document.querySelectorAll("[data-app-action-sidebar-thread-id]")]
    .map(sidebarThreadId));
  const accepted = new Set();
  const observe = event => {
    if (event.source !== window || event.origin !== window.location.origin || !event.isTrusted) return;
    const { type,method,params } = event.data || {};
    if (type !== "mcp-notification" || !["item/started","item/completed"].includes(method) ||
        params?.item?.type !== "userMessage" || !Array.isArray(params.item.content)) return;
    const text = params.item.content.map(part => part.text || "").join(" ");
    if (handoffText(text) === handoffText(message)) accepted.add(params.threadId);
  };
  window.addEventListener("message",observe);
  try {
    send.click();
    const confirmed = await waitFor(() => {
      if (destroyed) return false;
      const next = handoffCurrent();
      if (!next || next === id || existing.has(next)) return false;
      if (accepted.has(next)) return next;
      const page = branchPage();
      const bubble = [...page.querySelectorAll("[data-user-message-bubble]")].at(-1);
      const body = bubble?.textContent || "";
      const linked = body.includes(link) || [...(bubble?.querySelectorAll("a") || [])].some(a => a.href === link);
      return linked && body.includes("继续任务") && (islandRow(next)?.dataset.sidebarIndicator === "working" ||
        handoffStop(page)) && next;
    },15000);
    if (!confirmed) return branchStatus("未确认新对话收到消息，原对话已保留，请勿重复发送");
    const goalCopied = !hasGoal || (handoffCurrent() === confirmed &&
      await requestHandoffGoal(id,confirmed) === "copied");
    const titleCopied = await inheritChatTitle(confirmed,title);
    if (!goalCopied) return branchStatus("交接消息已发送，未确认目标复制成功，原对话已保留");
    if (!titleCopied) {
      return branchStatus("消息已发送，未确认新聊天沿用原名，原对话已保留");
    }
    if (!archiveSource) return branchStatus("新聊天已接收任务，原对话已保留");
    const source = islandRow(id);
    const context = handoffMenu(source);
    const archive = (await context?.getItems())?.find(item => item.id === "archive-thread");
    if (destroyed || !source || !archive?.onSelect || archive.enabled === false ||
        source !== islandRow(id) || ["working","input"].includes(source.dataset.sidebarIndicator)) {
      return branchStatus("已发送交接消息，原对话状态有变化，未归档");
    }
    await archive.onSelect();
    const removed = await waitFor(() => !islandRow(id),4000);
    branchStatus(removed ? "新对话已接收任务，原对话已归档" : "交接消息已发送，请检查原对话的归档状态");
  } finally {
    window.removeEventListener("message",observe);
  }
};

const handoffMenu = row => branchProps(row?.querySelector("[data-interactive-row-button]") || row,
  props => typeof props.getItems === "function");

const handoffEligible = (id, turn) => {
  const limit = Number(settings.handoffMessages);
  if (!settings.longChatHandoff || !handoffCounts.includes(limit) ||
      destroyed || document.hidden || panelOpen || branchBusy ||
      (typeof clusterModeIsBusy === "function" && clusterModeIsBusy()) ||
      (typeof taskPlanIsBusy === "function" && taskPlanIsBusy()) ||
      !turn?.startedAt || turn.ended ||
      !(turn.messageCount >= limit) || handoffCurrent() !== id ||
      waiting.has(id) || document.querySelector('[aria-modal=true],[data-app-shell-active-page=true] [data-composer-request-card]')) return false;
  const root = branchSelection("thread")?.root;
  return root && handoffStop(root) && emptyHandoffDraft(root, root.querySelector('.ProseMirror[contenteditable="true"]'));
};
let handoffTimer;
const handoffCounts = [100, 200, 300, 400, 500, 800, 1000];
const refreshHandoffSize = turn => {
  const label = shadow?.querySelector?.("[data-handoff-size]");
  if (!label) return;
  const text = Number.isSafeInteger(turn?.messageCount) && turn.id === threadId()
    ? "当前对话 " + turn.messageCount.toLocaleString("zh-CN") + " 条消息" : "正在统计消息数";
  if (label.textContent !== text) label.textContent = text;
};
const considerLongChat = (id, turn) => {
  if (handoffTimer && (turn?.ended || !settings.longChatHandoff)) {
    clearTimeout(handoffTimer);
    handoffTimer = null;
  }
  if (!handoffEligible(id, turn) || handoffTimer) return;
  const key = "dream-skin.handoff." + id;
  const ticket = String(turn.startedAt);
  if (sessionStorage.getItem(key) === ticket) return;
  handoffTimer = setTimeout(() => {
    handoffTimer = null;
    const latest = usageSnapshot?.turn;
    if (latest?.id !== id || latest.startedAt !== turn.startedAt || !handoffEligible(id, latest)) return;
    const menu = handoffMenu(islandRow(id));
    if (!menu) return branchStatus("无法读取对话菜单，已保留原对话");
    sessionStorage.setItem(key, ticket);
    void startLinkedChat(id, menu, true, true);
  }, 800);
};

const startLinkedChat = async (id, menuProps, archiveSource, automatic = false) => {
  if (branchBusy) return;
  branchBusy = true;
  try {
    const source = islandRow(id);
    const findLauncher = () => {
      const project = islandRow(id)?.closest("[data-sidebar-project-container-id]");
      if (project) return [...project.querySelectorAll("button")].find(button =>
        !button.closest("[data-app-action-sidebar-thread-row]") && /新聊天|新对话|new chat/i.test(button.ariaLabel));
      return [...document.querySelectorAll('[data-ds-part="sidebar"] button')]
        .find(button => /^(新聊天|新对话|New chat)$/i.test(button.textContent.trim()));
    };
    if (!source || !handoffReady(findLauncher()) || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      return branchStatus("没有找到对应项目的新聊天入口");
    }
    const title = source.dataset.appActionSidebarThreadTitle;
    if (!title?.trim()) return branchStatus("未读取到原对话名称，未开始交接");
    const items = await menuProps.getItems();
    const copy = items.find(item => item.id === "copy-actions")?.submenu?.find(item => item.id === "copy-deeplink");
    if (archiveSource) {
      const archive = items.find(item => item.id === "archive-thread");
      if (!archive?.onSelect || archive.enabled === false) return branchStatus("原对话不支持归档，未开始交接");
    }
    if (automatic) {
      if (destroyed || !settings.longChatHandoff || handoffCurrent() !== id) return;
    } else {
      if (!copy?.onSelect || copy.enabled === false || destroyed) return branchStatus("无法复制该对话的深度链接");
      menuProps.onOpenChange(false);
      await copy.onSelect();
    }
    if (handoffCurrent() !== id) source.querySelector("[data-interactive-row-button]")?.click();
    const original = await waitFor(() => handoffCurrent() === id && branchSelection("thread"),4000);
    if (destroyed || !original || handoffCurrent() !== id) return branchStatus("未能读取原对话的模型和推理档位");
    const anchor = original.root.querySelector("[data-selected-reasoning-effort]");
    const nativeGoal = branchProps(anchor,p => p.goal?.routeConversationId === id)?.goal?.goal;
    const goalState = typeof globalThis[runtime.control?.goalBinding] === "function"
      ? await requestHandoffGoal(id) : nativeGoal ? "failed" : "none";
    if (destroyed || handoffCurrent() !== id || !original.root.isConnected) return;
    if (goalState === "failed" || (nativeGoal && goalState !== "ready")) {
      return branchStatus("无法确认原对话目标，未停止或归档原对话");
    }
    if (restartTicket?.id === id) cancelRestart();
    cancelRetry(id);
    const running = () => ["working","input"].includes(islandRow(id)?.dataset.sidebarIndicator);
    if (automatic && (!handoffStop(original.root) || waiting.has(id) ||
        !emptyHandoffDraft(original.root, original.root.querySelector('.ProseMirror[contenteditable="true"]')))) return;
    if (running() || handoffStop(original.root)) {
      const stop = await waitFor(() => handoffStop(original.root),2000);
      if (destroyed || handoffCurrent() !== id || !handoffReady(stop) || !stop.isConnected) {
        return branchStatus("无法安全停止原对话，未创建新对话");
      }
      stop.click();
      const stopped = await waitFor(() => !running() && !handoffStop(original.root),10000);
      if (!stopped || destroyed || handoffCurrent() !== id) return branchStatus("未确认原对话已停止，交接已取消");
    }
    const newChat = findLauncher();
    if (automatic && (!settings.longChatHandoff || handoffCurrent() !== id || destroyed)) return;
    if (!newChat?.isConnected || newChat.disabled) return branchStatus("项目入口已变化，请重新选择");
    newChat.click();
    const home = await waitFor(() => branchSelection("home"),4000);
    if (destroyed || !home) return branchStatus("未能打开新聊天");
    const normalize = value => value?.replace(/^codex\//,"");
    const option = home.picker.models.find(m => m.model === original.model) ||
      home.picker.models.find(m => normalize(m.model) === normalize(original.model));
    if (!option || !option.supportedReasoningEfforts?.some(e => e.reasoningEffort === original.effort)) {
      return branchStatus("当前项目不支持原模型或档位，请手动选择");
    }
    const matches = () => {
      const now = branchSelection("home");
      return now?.root === home.root && normalize(now.model) === normalize(original.model) && now.effort === original.effort;
    };
    if (!matches()) home.picker.onSelectModel(option.model,original.effort);
    if (!await waitFor(matches,2200)) return branchStatus("链接已复制，模型或档位未生效，请检查原生选择器");
    await sendLinkedTask(id,home,matches,archiveSource,title,goalState === "ready");
  } catch (error) {
    console.warn("[dream-skin] new chat action failed",error);
    branchStatus(archiveSource ? "交接未完成，请检查新对话发送状态和原对话归档状态" : "原对话已保留，请检查新聊天发送状态");
  } finally {
    branchBusy = false;
  }
};
const linkedChatItem = (first,owner,context,archiveSource) => {
  const item = document.createElement("div");
  item.className = first.className;
  item.setAttribute("role","menuitem");
  item.setAttribute("data-linked-chat",archiveSource ? "archive" : "keep");
  item.tabIndex = 0;
  item.title = "停止原对话，保留原名、目标、模型和档位，发送深度链接与“继续任务”，" +
    (archiveSource ? "确认后归档原对话" : "保留原对话，不归档");
  item.style.cssText = "cursor:pointer;justify-content:flex-start;gap:6px";
  item.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 12.5v-9h10v6H6zM8 5v3M6.5 6.5h3"/></svg>';
  item.append(archiveSource ? "创建新对话（归档原对话）" : "创建新聊天（保留原对话）");
  const activate = () => startLinkedChat(owner.conversationId,context,archiveSource);
  item.addEventListener("pointerenter",() => item.setAttribute("data-highlighted",""));
  item.addEventListener("pointerleave",() => item.removeAttribute("data-highlighted"));
  item.addEventListener("click",event => {
    event.stopPropagation();
    if (!event.isTrusted) return;
    void activate();
  });
  item.addEventListener("keydown",event => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      (event.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling || first).focus();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.isTrusted) void activate();
  });
  return item;
};
const extendBranchMenu = menu => {
  const trigger = document.getElementById(menu.getAttribute("aria-labelledby"));
  if (!trigger || menu.querySelector("[data-linked-chat]")) return;
  const fork = branchProps(menu,(_props,key) => key === "fork");
  if (!fork && !/^(分叉|创建聊天分支|Fork|Branch chat|Fork chat)$/i.test(trigger.textContent.trim())) return;
  const owner = branchProps(menu,p => p.conversationId && p.hostId && p.sidebarThreadKey);
  const context = branchProps(menu,p => typeof p.getItems === "function" && typeof p.onOpenChange === "function");
  const first = menu.querySelector('[role="menuitem"]');
  if (!context || !first || owner?.hostId !== "local" || !islandRow(owner.conversationId)) return;
  const next = first.nextElementSibling;
  const item = linkedChatItem(first,owner,context,true);
  const keep = linkedChatItem(first,owner,context,false);
  first.after(item,keep);
  next?.addEventListener("keydown",event => {
    if (event.key !== "ArrowUp" || !keep.isConnected) return;
    event.preventDefault();
    event.stopPropagation();
    keep.focus();
  });
  first.addEventListener("keydown",event => {
    if (event.key !== "ArrowDown" || !item.isConnected) return;
    event.preventDefault();
    event.stopPropagation();
    item.focus();
  });
};
const installNewChat = () => {
  const selector = '[role="menu"][aria-labelledby]';
  document.querySelectorAll(selector).forEach(extendBranchMenu);
  branchObserver = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes || []) {
      if (node.nodeType !== 1) continue;
      if (node.matches(selector)) extendBranchMenu(node);
      else node.querySelectorAll(selector).forEach(extendBranchMenu);
    }
  });
  branchObserver.observe(document.body,{childList:true});
};
const removeNewChat = () => {
  clearTimeout(handoffTimer);
  branchObserver?.disconnect();
  clearTimeout(branchTimer);
  for (const item of document.querySelectorAll("[data-linked-chat]")) item.remove();
};
