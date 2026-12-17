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
    if (node.memoizedProps && match(node.memoizedProps)) return node.memoizedProps;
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
const startLinkedChat = async (id, menuProps) => {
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
    if (!source || !findLauncher()) return branchStatus("没有找到对应项目的新聊天入口");
    const items = await menuProps.getItems();
    const copy = items.find(item => item.id === "copy-actions")?.submenu?.find(item => item.id === "copy-deeplink");
    if (!copy?.onSelect || copy.enabled === false || destroyed) return branchStatus("无法复制该对话的深度链接");
    menuProps.onOpenChange(false);
    await copy.onSelect();
    const current = () => branchPage()?.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId;
    if (current() !== id) source.querySelector("[data-interactive-row-button]")?.click();
    const original = await waitFor(() => current() === id && branchSelection("thread"),4000);
    if (destroyed || !original || current() !== id) return branchStatus("未能读取原对话的模型和推理档位");
    const newChat = findLauncher();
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
    home.root.querySelector('.ProseMirror[contenteditable="true"]')?.focus();
    branchStatus("已复制深度链接 · " + original.model + " · " + original.effort);
  } catch (error) {
    console.warn("[dream-skin] new chat action failed",error);
    branchStatus("创建新对话失败，请重新打开菜单");
  } finally {
    branchBusy = false;
  }
};
const extendBranchMenu = menu => {
  const trigger = document.getElementById(menu.getAttribute("aria-labelledby"));
  if (!trigger || !/^(创建聊天分支|Branch chat|Fork chat)$/i.test(trigger.textContent.trim()) ||
      menu.querySelector("[data-linked-chat]")) return;
  const owner = branchProps(menu,p => p.conversationId && p.hostId && p.sidebarThreadKey);
  const context = branchProps(menu,p => typeof p.getItems === "function" && typeof p.onOpenChange === "function");
  const first = menu.querySelector('[role="menuitem"]');
  if (!context || !first || owner?.hostId !== "local" || !islandRow(owner.conversationId)) return;
  const item = document.createElement("div");
  item.className = first.className;
  item.setAttribute("role","menuitem");
  item.setAttribute("data-linked-chat","");
  item.tabIndex = 0;
  item.title = "复制深度链接，沿用原模型和推理档位";
  item.style.cssText = "cursor:pointer;justify-content:flex-start;gap:6px";
  item.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 12.5v-9h10v6H6zM8 5v3M6.5 6.5h3"/></svg>创建新对话';
  item.addEventListener("pointerenter",() => item.setAttribute("data-highlighted",""));
  item.addEventListener("pointerleave",() => item.removeAttribute("data-highlighted"));
  item.addEventListener("click",event => {
    event.stopPropagation();
    void startLinkedChat(owner.conversationId,context);
  });
  item.addEventListener("keydown",event => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      (event.key === "ArrowUp" ? first : item.nextElementSibling || first).focus();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    item.click();
  });
  first.after(item);
  first.addEventListener("keydown",event => {
    if (event.key !== "ArrowDown" || !item.isConnected) return;
    event.preventDefault();
    event.stopPropagation();
    item.focus();
  });
};
const installNewChat = () => {
  branchObserver = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes || []) {
      if (node.nodeType !== 1) continue;
      const selector = '[role="menu"][aria-labelledby]';
      if (node.matches(selector)) extendBranchMenu(node);
      else node.querySelectorAll(selector).forEach(extendBranchMenu);
    }
  });
  branchObserver.observe(document.body,{childList:true});
};
const removeNewChat = () => {
  branchObserver?.disconnect();
  clearTimeout(branchTimer);
  for (const item of document.querySelectorAll("[data-linked-chat]")) item.remove();
};
