  let turnMeter, accessButton, modelButton, turnToolbar, turnResize, turnSyncTimer;
  let effortCapsule, effortThumb, effortLabels = [], effortLevels = [], effortSignature = "";
  let effortActive = 0, effortDrag = null, effortSwitching = false;
  let modelSelectorButton, modelSelectorLabel, hiddenModelButton;
  let modelSwitching = false, modelQueued = null, modelWheelIndex = -1, modelNoticeTimer;
  const effortName = value => String(value || "");
  const modelShort = value => {
    const text = String(value || "").split("/").filter(Boolean).at(-1) || "";
    return text.length > 28 ? text.slice(0, 27) + "…" : text;
  };
  const selectedModelId = () => modelButton
    ?.querySelector("[data-model-selection-label]")?.getAttribute("data-model-selection-label") || null;
  const selectedEffort = () => modelButton?.getAttribute("data-selected-reasoning-effort") || null;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (read, timeout) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const value = read();
      if (value) return value;
      await delay(16);
    }
    return null;
  };
  const effortWidth = () => Number.parseFloat(effortCapsule?.style.width) ||
    Number(effortCapsule?.clientWidth) || 0;
  const paintEffort = (index) => {
    if (!effortLevels.length) return 0;
    const active = Math.max(0, Math.min(effortLevels.length - 1, Number(index) || 0));
    effortActive = active;
    effortLabels.forEach((item, i) => {
      const selected = i === active;
      if (selected && !item.hasAttribute("data-active")) item.setAttribute("data-active", "");
      if (!selected && item.hasAttribute("data-active")) item.removeAttribute("data-active");
    });
    const segment = effortWidth() > 2 ? (effortWidth() - 2) / effortLevels.length : 0;
    if (effortThumb) {
      const widthStyle = segment ? segment + "px" : "";
      const transformStyle = "translateX(" + (active * segment) + "px)";
      if (effortThumb.style.width !== widthStyle) effortThumb.style.width = widthStyle;
      if (effortThumb.style.transform !== transformStyle) effortThumb.style.transform = transformStyle;
      const svg = effortThumb.querySelector?.("svg");
      const rect = svg?.querySelector?.("rect");
      if (svg && rect && segment && svg.getAttribute("viewBox") !== "0 0 " + segment + " 20") {
        svg.setAttribute("viewBox", "0 0 " + segment + " 20");
        rect.setAttribute("width", String(Math.max(0, segment - 2)));
      }
    }
    if (effortCapsule) {
      effortCapsule.setAttribute("aria-valuenow", String(active + 1));
      effortCapsule.setAttribute("aria-valuemax", String(effortLevels.length));
      effortCapsule.setAttribute("aria-valuetext", effortName(effortLevels[active]));
      effortCapsule.title = "推理档位 " + effortName(effortLevels[active]) + " · 滚轮、点击或拖动切换";
    }
    return active;
  };
  const ensureEffortCapsule = () => {
    if (effortCapsule || !shadow) return;
    effortCapsule = document.createElement("div");
    effortCapsule.className = "effort-capsule";
    effortCapsule.hidden = true;
    effortCapsule.tabIndex = 0;
    effortCapsule.setAttribute("role", "slider");
    effortCapsule.setAttribute("aria-label", "模型推理档位");
    effortCapsule.setAttribute("aria-valuemin", "1");
    effortThumb = document.createElement("span");
    effortThumb.className = "effort-thumb";
    effortThumb.setAttribute("aria-hidden", "true");
    const motion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "" : '<animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="4s" repeatCount="indefinite"/>';
    effortThumb.innerHTML = `<svg class="effort-thumb-ring" aria-hidden="true">
      <defs><linearGradient id="dream-effort-rainbow" x1="0" y1="0" x2="1" y2="0">
        ${motion}
        <stop offset="0" stop-color="#18b58b"/><stop offset=".2" stop-color="#39c8ef"/>
        <stop offset=".4" stop-color="#8067ff"/><stop offset=".6" stop-color="#f05baf"/>
        <stop offset=".8" stop-color="#ffab45"/><stop offset="1" stop-color="#83d445"/>
      </linearGradient></defs>
      <rect x="1" y="1" width="58" height="18" rx="9" ry="9" fill="none"
        stroke="url(#dream-effort-rainbow)" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>`;
    effortCapsule.appendChild(effortThumb);
    shadow.appendChild(effortCapsule);
    effortCapsule.addEventListener("pointerdown", onEffortPointerDown);
    effortCapsule.addEventListener("pointermove", onEffortPointerMove);
    effortCapsule.addEventListener("pointerup", onEffortPointerUp);
    effortCapsule.addEventListener("pointercancel", onEffortPointerCancel);
    effortCapsule.addEventListener("keydown", onEffortKeyDown);
    effortCapsule.addEventListener("wheel", onEffortWheel, { passive: false });
  };
  const renderEffortLabels = (levels, model) => {
    const signature = levels.join("|");
    if (signature === effortSignature && effortCapsule?.getAttribute("data-model") === (model || "")) return;
    effortSignature = signature;
    effortLevels = [...levels];
    if (effortCapsule) effortCapsule.setAttribute("data-model", model || "");
    for (const label of effortLabels) label.remove();
    effortLabels = levels.map((level) => {
      const label = document.createElement("span");
      label.className = "effort-label";
      label.textContent = effortName(level);
      label.setAttribute("data-effort", level);
      effortCapsule.appendChild(label);
      return label;
    });
  };
  const positionEffortCapsule = (left, right, width) => {
    if (!effortCapsule) return;
    const native = selectedEffort();
    const all = activeOptions(nativePicker()).map(o => o.reasoningEffort);
    if (!all.length || !all.includes(native) || width < 100) {
      effortCapsule.hidden = true;
      return;
    }
    renderEffortLabels(all, selectedModelId());
    if (width < 28 * all.length) {
      effortCapsule.hidden = true;
      return;
    }
    effortCapsule.hidden = false;
    effortCapsule.setAttribute("data-shell", root.getAttribute("data-dream-shell") || "light");
    effortCapsule.setAttribute("data-pending", effortSwitching ? "true" : "false");
    const capsuleWidth = Math.floor(Math.min(width, Math.max(240, Math.min(440, all.length * 62))));
    effortCapsule.style.fontSize = Math.min(11, (capsuleWidth / all.length - 3) / (all.includes("persistent") ? 5.1 : 3.9)) + "px";
    const widthValue = capsuleWidth + "px";
    const leftValue = ((left.right + right.left) / 2) + "px";
    const topValue = (left.top + left.height / 2) + "px";
    if (effortCapsule.style.width !== widthValue) effortCapsule.style.width = widthValue;
    if (effortCapsule.style.left !== leftValue) effortCapsule.style.left = leftValue;
    if (effortCapsule.style.top !== topValue) effortCapsule.style.top = topValue;
    const nativeIndex = Math.max(0, all.indexOf(native));
    paintEffort(effortDrag || effortSwitching ? Math.min(effortActive, all.length - 1) : nativeIndex);
  };
  const positionTurnMeter = () => {
    if (!turnMeter) return;
    if (!accessButton?.isConnected || !modelButton?.isConnected) {
      turnMeter.hidden = true;
      if (effortCapsule) effortCapsule.hidden = true;
      hideModelSelector();
      return;
    }
    const left = accessButton.getBoundingClientRect();
    const right = modelButton.getBoundingClientRect();
    const width = right.left - left.right - 8;
    const turn = usageSnapshot?.turn;
    const current = turn && turn.id === threadId() ? turn : null;
    const speed = Number.isFinite(current?.tps) ? current.tps.toFixed(1) : "—";
    const cost = Number.isFinite(current?.usd)
      ? "$" + current.usd.toFixed(current.usd < 0.01 ? 4 : 2) : "—";
    const tokens = current ? formatTokens(current.tokens) + " tok" : "—";
    const quotas = current?.quota?.map(q => q.label + " ≈" + q.percent + "%") || [];
    const amount = quotas[0] || tokens;
    const requested = current?.model;
    const model = modelShort(requested);
    const effort = current?.effort;
    const effortText = effort ? effortName(effort) : "";
    const full = [speed + " TPS", model, effortText ? "档位 " + effortText : "", "本轮 " + amount, "API ≈" + cost]
      .filter(Boolean).join("  ·  ");
    turnMeter.hidden = width < 48 || !left.width || !right.width || Math.abs(left.top - right.top) > 22;
    if (turnMeter.hidden) {
      if (effortCapsule) effortCapsule.hidden = true;
      positionModelSelector(right);
      return;
    }
    positionEffortCapsule(left, right, width);
    positionModelSelector(right);
    const shortQuota = quotas.length ? "≈" + current.quota[0].percent + "%" : tokens;
    const meterWidth = Math.max(width, (turnToolbar?.getBoundingClientRect?.().width || 0) - 160);
    const label = meterWidth >= (model ? 390 : 254) ? full : meterWidth >= 200
      ? speed + " TPS" + (model ? " · " + model : "") + (effortText ? " · " + effortText : "") +
        " · " + shortQuota + " · " + cost
      : speed + "t/s " + effortText + " " + model;
    if (turnMeter.textContent !== label) turnMeter.textContent = label;
    const toolbarRect = turnToolbar?.getBoundingClientRect?.();
    const leftBottom = Number.isFinite(left.bottom) ? left.bottom : left.top + (left.height || 0);
    const rightBottom = Number.isFinite(right.bottom) ? right.bottom : right.top + (right.height || 0);
    const barBottom = Number.isFinite(toolbarRect?.bottom) ? toolbarRect.bottom : 0;
    const rowBottom = Math.max(leftBottom, rightBottom, barBottom);
    const viewport = Number(window.innerHeight) || 0;
    turnMeter.style.left = ((left.right + right.left) / 2) + "px";
    turnMeter.style.top = (viewport > 20 ? Math.min(rowBottom + 6, viewport - 12) : rowBottom + 6) + "px";
    turnMeter.style.maxWidth = meterWidth + "px";
    turnMeter.title = current
      ? [full, "本轮共 " + current.tokens.toLocaleString() + " tokens",
        requested ? "实际请求模型 " + requested : "请求模型等待记录",
        effortText ? "本轮实际档位 " + effortText : "",
        "TPS 为本轮平均输出速度，包含工具等待时间",
        quotas.length ? "账号窗口变化 " + quotas.join(" / ") + "，可能包含并发用量" : "暂无额度快照，显示本轮 Token 数",
        "按标准 API 价格估算，已区分缓存命中，不代表实际扣费"].filter(Boolean).join("\n")
      : "等待当前会话的本轮用量快照";
    turnMeter.setAttribute("aria-label", turnMeter.title);
    turnMeter.style.fontSize = width < 154 ? "10px" : "11px";
  };
  const setEffortHighlight = (index) => paintEffort(index);
  const effortIndexFromX = (clientX) => {
    const rect = effortCapsule?.getBoundingClientRect?.();
    if (!rect?.width || !effortLevels.length) return effortActive;
    const segment = (rect.width - 2) / effortLevels.length;
    return Math.max(0, Math.min(effortLevels.length - 1,
      Math.floor((clientX - rect.left - 1) / segment)));
  };
  const previewEffortFromX = (clientX) => {
    return setEffortHighlight(effortIndexFromX(clientX));
  };
  const nativePicker = () => {
    if (!modelButton) return null;
    const key = Object.keys(modelButton).find(k => k.startsWith("__reactFiber$"));
    let node = modelButton[key];
    while (node && !node.memoizedProps?.powerSelections) node = node.return;
    if (!node) return null;
    let owner = node;
    while (owner.return) owner = owner.return;
    const current = owner.stateNode?.current === owner ? node : node.alternate;
    const props = current?.memoizedProps;
    if (!Array.isArray(props?.powerSelections) || typeof props.onSelectPower !== "function") return null;
    let catalog = current;
    while (catalog && !(Array.isArray(catalog.memoizedProps?.modelOptions) &&
      typeof catalog.memoizedProps?.onSelectModel === "function")) catalog = catalog.return;
    return { ...props, modelCatalog: catalog?.memoizedProps || null };
  };
  const activeOptions = picker => picker?.powerSelections.filter(o =>
    o.model === selectedModelId() && !o.isLocked && (!o.isCurrentOnly || o.reasoningEffort === selectedEffort())) || [];
  const effortOrder = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
  const effortRank = value => {
    const index = effortOrder.indexOf(effortName(value));
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  const modelDisplayName = option => String(option?.modelLabel || modelShort(option?.model || "")).trim();
  const modelGroups = picker => {
    const catalog = picker?.modelCatalog;
    const catalogOptions = Array.isArray(catalog?.modelOptions) ? catalog.modelOptions : null;
    if (catalogOptions) {
      const hidden = new Set(Array.isArray(catalog.hiddenModelIds) ? catalog.hiddenModelIds : []);
      const groups = new Map();
      for (const entry of catalogOptions) {
        const model = entry?.model;
        const id = model?.model || model?.id;
        if (!id || model?.hidden || hidden.has(id) || groups.has(id)) continue;
        const label = String(model.displayName || modelShort(id)).trim();
        const efforts = (model.supportedReasoningEfforts || []).flatMap(item => {
          const effort = typeof item === "string" ? item : item?.reasoningEffort;
          return effort ? [effortName(effort)] : [];
        });
        const supported = efforts.length ? efforts : [effortName(model.defaultReasoningEffort || "medium")];
        const locked = !!entry.disabledReason;
        groups.set(id, {
          id,
          label,
          defaultEffort: effortName(model.defaultReasoningEffort || ""),
          disabled: locked,
          options: supported.map(effort => ({
            model: id, modelLabel: label, reasoningEffort: effort, isLocked: locked,
          })),
        });
      }
      if (groups.size) return [...groups.values()];
    }
    const groups = new Map();
    for (const option of picker?.powerSelections || []) {
      if (!option?.model) continue;
      let group = groups.get(option.model);
      if (!group) {
        group = { id: option.model, label: modelDisplayName(option), options: [] };
        groups.set(option.model, group);
      }
      group.options.push(option);
    }
    return [...groups.values()];
  };
  const modelTarget = (picker, id) => {
    const group = modelGroups(picker).find(item => item.id === id);
    if (!group) return null;
    if (group.disabled || (group.options.length && group.options.every(option => option.isLocked)) ||
        picker?.modelCatalog?.modelOptionsDisabled) return null;
    const options = group.options.filter(option => !option.isLocked && !option.isCurrentOnly);
    if (!options.length) return null;
    const normal = options.filter(option =>
      !["ultra", "persistent"].includes(effortName(option.reasoningEffort)));
    const pool = normal.length ? normal : options;
    const selected = selectedEffort();
    const exact = pool.find(option => effortName(option.reasoningEffort) === selected);
    if (exact) return exact;
    if (group.defaultEffort) {
      const fallback = pool.find(option => effortName(option.reasoningEffort) === group.defaultEffort);
      if (fallback) return fallback;
    }
    const rank = effortRank(selected);
    if (rank === Number.MAX_SAFE_INTEGER) return pool[0];
    return pool.reduce((best, option) => {
      const distance = Math.abs(effortRank(option.reasoningEffort) - rank);
      const bestDistance = Math.abs(effortRank(best.reasoningEffort) - rank);
      return distance < bestDistance ? option : best;
    }, pool[0]);
  };
  const restoreNativeModel = () => {
    hiddenModelButton?.removeAttribute("data-dream-model-trigger");
    hiddenModelButton = null;
  };
  const hideNativeModel = button => {
    if (button) {
      if (hiddenModelButton === button) return;
      restoreNativeModel();
      hiddenModelButton = button;
      hiddenModelButton.setAttribute("data-dream-model-trigger", "hidden");
      return;
    }
    restoreNativeModel();
  };
  const selectableModels = picker => {
    const current = selectedModelId();
    return modelGroups(picker).filter(group =>
      group.id === current || modelTarget(picker, group.id));
  };
  const ensureModelSelector = () => {
    if (modelSelectorButton || !shadow) return;
    modelSelectorButton = document.createElement("div");
    modelSelectorButton.className = "model-selector";
    modelSelectorButton.tabIndex = 0;
    modelSelectorButton.hidden = true;
    modelSelectorButton.setAttribute("role", "spinbutton");
    modelSelectorButton.setAttribute("aria-label", "当前模型，滚轮切换");
    modelSelectorLabel = document.createElement("span");
    modelSelectorLabel.className = "model-selector-label";
    const wheel = document.createElement("span");
    wheel.className = "model-selector-wheel";
    wheel.setAttribute("aria-hidden", "true");
    wheel.textContent = "↕";
    modelSelectorButton.appendChild(modelSelectorLabel);
    modelSelectorButton.appendChild(wheel);
    shadow.appendChild(modelSelectorButton);
    modelSelectorButton.addEventListener("wheel", onModelWheel, { passive: false });
    modelSelectorButton.addEventListener("keydown", onModelKeyDown);
  };
  const hintModel = text => {
    if (destroyed || !modelSelectorButton) return;
    modelSelectorButton.setAttribute("data-note", text);
    clearTimeout(modelNoticeTimer);
    modelNoticeTimer = setTimeout(() => modelSelectorButton?.removeAttribute("data-note"), 4800);
  };
  const onModelWheel = event => {
    const delta = Number(event.deltaY) || 0;
    if (!delta) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    stepModel(delta > 0 ? 1 : -1);
  };
  const onModelKeyDown = event => {
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    stepModel(event.key === "ArrowDown" ? 1 : -1);
  };
  const stepModel = direction => {
    if (!modelSelectorButton || modelSelectorButton.hidden || modelSelectorButton.disabled) return;
    const picker = nativePicker();
    const current = selectedModelId();
    if (!picker || !current) return;
    const models = selectableModels(picker);
    const currentIndex = models.findIndex(group => group.id === current);
    if (currentIndex < 0) return;
    let base = currentIndex;
    if (modelSwitching) {
      if (modelQueued) {
        const queuedIndex = models.findIndex(group => group.id === modelQueued);
        if (queuedIndex >= 0) base = queuedIndex;
      } else if (modelWheelIndex >= 0 && modelWheelIndex < models.length) {
        base = modelWheelIndex;
      }
    }
    const next = Math.max(0, Math.min(models.length - 1, base + direction));
    if (next === base) {
      hintModel(direction > 0 ? "已是最后一个模型" : "已是第一个模型");
      return;
    }
    modelWheelIndex = next;
    applyModel(models[next].id);
  };
  const applyModel = async id => {
    const picker = nativePicker();
    const current = selectedModelId();
    if (id === current) {
      if (modelSwitching) {
        modelQueued = null;
        return;
      }
      if (!destroyed) reconcileTurnMeter();
      return;
    }
    if (modelSwitching) {
      modelQueued = id;
      return;
    }
    const target = modelTarget(picker, id);
    if (!picker || !target || picker.powerSelectionDisabled ||
        picker.modelCatalog?.modelOptionsDisabled || modelButton?.disabled) {
      hintModel("当前模型不可用，请检查原生模型菜单");
      return;
    }
    cancelRestart();
    const thread = threadId();
    modelSwitching = true;
    modelSelectorButton?.setAttribute("data-pending", "true");
    try {
      const catalog = picker.modelCatalog;
      if (catalog && typeof catalog.onSelectModel === "function") {
        if (typeof catalog.onBeforeSelectModel === "function" && catalog.onBeforeSelectModel(id) === false) {
          hintModel("当前模型暂不可切换");
          return;
        }
        catalog.onSelectModel(id, target.reasoningEffort);
      } else {
        picker.onSelectPower(target);
      }
      const dialogSelector = '[role=dialog][aria-modal=true][data-state=open]';
      const result = await waitFor(() => destroyed || threadId() !== thread ||
        selectedModelId() !== current || document.querySelector(dialogSelector), 1600);
      if (destroyed || threadId() !== thread) return;
      if (result?.nodeType === 1) {
        const heading = result.querySelector("h2")?.textContent.trim() || "";
        if (/^是否启用 (?:ultra|persistent) 搭配完整访问权限[？?]$/i.test(heading)) {
          const close = [...result.querySelectorAll("button[type=button]")]
            .find(button => button.textContent.trim() === "关闭对话框");
          close?.click();
          hintModel("已取消权限变更，请在模型菜单中确认");
          return;
        }
      }
      if (selectedModelId() !== id) hintModel("模型未生效，请检查原生模型菜单");
    } catch (error) {
      console.warn("[dream-skin] model switch failed", error);
      hintModel("切换失败，请检查原生模型菜单");
    } finally {
      modelSwitching = false;
      modelSelectorButton?.setAttribute("data-pending", "false");
      const next = modelQueued;
      modelQueued = null;
      if (next && !destroyed && threadId() === thread) applyModel(next);
      else if (!destroyed) reconcileTurnMeter();
    }
  };
  const hideModelSelector = () => {
    if (modelSelectorButton) modelSelectorButton.hidden = true;
    restoreNativeModel();
  };
  const positionModelSelector = rect => {
    if (!shadow) return;
    const picker = nativePicker();
    const current = selectedModelId();
    if (!picker || !current || !rect?.width || !rect?.height) {
      hideModelSelector();
      return;
    }
    ensureModelSelector();
    if (!modelSelectorButton) {
      hideModelSelector();
      return;
    }
    const groups = modelGroups(picker);
    const currentGroup = groups.find(group => group.id === current) || null;
    const selectedOption = picker.powerSelections.find(option =>
      option.model === current && effortName(option.reasoningEffort) === selectedEffort())
      || picker.powerSelections.find(option => option.model === current)
      || currentGroup?.options.find(option => effortName(option.reasoningEffort) === selectedEffort())
      || currentGroup?.options[0];
    if (!currentGroup || !selectedOption || selectedOption.isLocked) {
      hideModelSelector();
      return;
    }
    const models = selectableModels(picker);
    const currentIndex = models.findIndex(group => group.id === current);
    if (currentIndex < 0) {
      hideModelSelector();
      return;
    }
    const label = currentGroup.label || modelShort(current);
    if (modelSelectorLabel.textContent !== label) modelSelectorLabel.textContent = label;
    modelSelectorButton.title = "滚轮切换模型 · 当前 " + label;
    modelSelectorButton.setAttribute("data-current-model", current);
    modelSelectorButton.setAttribute("aria-valuemin", "1");
    modelSelectorButton.setAttribute("aria-valuemax", String(models.length));
    modelSelectorButton.setAttribute("aria-valuenow", String(currentIndex + 1));
    modelSelectorButton.setAttribute("aria-valuetext", label);
    modelSelectorButton.setAttribute("aria-label", "当前模型 " + label + "，滚轮切换");
    const disabled = !!picker.powerSelectionDisabled || !!picker.modelCatalog?.modelOptionsDisabled ||
      !!modelButton?.disabled;
    if (modelSelectorButton.disabled !== disabled) modelSelectorButton.disabled = disabled;
    modelSelectorButton.setAttribute("aria-disabled", String(disabled));
    modelSelectorButton.hidden = false;
    modelSelectorButton.setAttribute("data-shell", root.getAttribute("data-dream-shell") || "light");
    modelSelectorButton.setAttribute("data-pending", modelSwitching ? "true" : "false");
    const viewportWidth = Math.max(Number(window.innerWidth) || 0, 320);
    const triggerWidth = Math.max(76, Math.min(220, Math.round(rect.width), viewportWidth - 16));
    const triggerLeft = Math.max(8, Math.min(rect.right - triggerWidth, viewportWidth - triggerWidth - 8));
    const triggerTop = rect.top + (rect.height - 22) / 2;
    const leftValue = Math.round(triggerLeft) + "px";
    const topValue = Math.round(triggerTop) + "px";
    const widthValue = triggerWidth + "px";
    if (modelSelectorButton.style.left !== leftValue) modelSelectorButton.style.left = leftValue;
    if (modelSelectorButton.style.top !== topValue) modelSelectorButton.style.top = topValue;
    if (modelSelectorButton.style.width !== widthValue) modelSelectorButton.style.width = widthValue;
    hideNativeModel(modelButton);
    if (!modelSwitching && !modelQueued) modelWheelIndex = currentIndex;
  };
  let restartTimer, restartTicket, queuedLevel, noticeTimer;
  const hintEffort = text => {
    if (destroyed) return;
    effortCapsule.setAttribute("data-note", text);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => effortCapsule?.removeAttribute("data-note"), 4800);
  };
  const cancelRestart = () => {
    clearTimeout(restartTimer);
    restartTicket = null;
    effortCapsule?.removeAttribute("data-note");
  };
  const composerAction = pattern => [...(modelButton?.closest("[data-codex-composer-root]")?.querySelectorAll("button") || [])]
    .find(b => b.offsetWidth && !b.disabled && pattern.test(b.getAttribute("aria-label")));
  const stopAction = () => composerAction(/^(停止|停止生成|Stop|Stop generating)$/i);
  const scheduleRestart = (id, model, level) => {
    const turn = usageSnapshot?.turn;
    if (!id || turn?.id !== id || !turn.startedAt || turn.ended || !turn.effort ||
        turn.effort === level || !stopAction()) return;
    const ticket = restartTicket = { id, startedAt:turn.startedAt };
    const valid = () => !destroyed && ticket === restartTicket && threadId() === id &&
      selectedModelId() === model && selectedEffort() === level &&
      usageSnapshot?.turn?.id === id && usageSnapshot.turn.startedAt === ticket.startedAt &&
      !document.hidden && !waiting.has(id) && modelButton?.isConnected &&
      !document.querySelector('[aria-modal=true][data-state=open],[data-app-shell-active-page=true] [data-composer-request-card]') &&
      !modelButton.closest("[data-codex-composer-root]")?.querySelector(".ProseMirror")?.textContent.trim();
    hintEffort("5 秒后停止并续聊 · 再点当前档取消");
    restartTimer = setTimeout(async () => {
      const stop = stopAction();
      if (!valid() || !stop || usageSnapshot.turn.ended || usageSnapshot.turn.effort === level) {
        if (ticket === restartTicket) cancelRestart();
        return;
      }
      ticket.stopping = true;
      stop.click();
      const resume = await waitFor(() => !valid() || (!stopAction() &&
        composerAction(/^(继续|Continue|Resume)$/i)), 12000);
      if (!valid()) {
        if (ticket === restartTicket) {
          restartTicket = null;
          if (id === threadId() && usageSnapshot.turn?.ended) hintEffort("对话已停止，请检查后继续");
        }
        return;
      }
      restartTicket = null;
      if (!resume || resume === true) return hintEffort("未找到继续按钮，请手动继续");
      resume.click();
      hintEffort("已点击继续 · 等待新请求");
    }, 5000);
  };
  const applyEffort = async index => {
    const level = effortLevels[index], id = threadId(), model = selectedModelId();
    cancelRestart();
    if (effortSwitching) {
      queuedLevel = { level, id, model };
      return;
    }
    if (!level || selectedEffort() === level) return positionTurnMeter();
    const picker = nativePicker();
    const target = activeOptions(picker).find(o => o.reasoningEffort === level);
    if (!target || picker.powerSelectionDisabled || modelButton.disabled) {
      hintEffort("当前档位不可用，请使用原生模型菜单");
      return positionTurnMeter();
    }
    const same = () => !destroyed && threadId() === id && selectedModelId() === model;
    const dialogSelector = '[role=dialog][aria-modal=true][data-state=open]';
    if (document.querySelector(dialogSelector)) return positionTurnMeter();
    effortSwitching = true;
    try {
      picker.onSelectPower(target);
      const result = await waitFor(() => !same() || selectedEffort() === level || document.querySelector(dialogSelector), 1600);
      if (!same()) return;
      if (result?.nodeType === 1 && ["ultra","persistent"].includes(level)) {
        const heading = result.querySelector("h2")?.textContent.trim() || "";
        const expected = new RegExp("^是否启用 " + level + " 搭配完整访问权限[？?]$", "i");
        if (expected.test(heading)) {
          const close = [...result.querySelectorAll('button[type=button]')].find(b => b.textContent.trim() === "关闭对话框");
          close?.click();
          hintEffort("已取消权限变更，请在模型菜单中确认");
          return;
        }
      }
      if (selectedEffort() !== level) return hintEffort("档位未生效，请检查原生模型菜单");
      if (!queuedLevel) scheduleRestart(id,model,level);
    } catch (error) {
      console.warn("[dream-skin] reasoning switch failed",error);
      hintEffort("切换失败，请使用原生模型菜单");
    } finally {
      effortSwitching = false;
      const next = queuedLevel;
      queuedLevel = null;
      if (next && same() && next.model === model && next.id === id) applyEffort(effortLevels.indexOf(next.level));
      else if (!destroyed) positionTurnMeter();
    }
  };
  const onEffortPointerDown = (event) => {
    if (!effortLevels.length) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    cancelRestart();
    effortDrag = { pointerId:event.pointerId, start:effortActive, id:threadId(), model:selectedModelId() };
    effortCapsule.setAttribute("data-dragging", "true");
    try { effortCapsule.setPointerCapture?.(event.pointerId); } catch { /* Pointer already released. */ }
  };
  const onEffortPointerMove = (event) => {
    if (!effortDrag || event.pointerId !== effortDrag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    previewEffortFromX(event.clientX);
  };
  const onEffortPointerUp = (event) => {
    if (!effortDrag || event.pointerId !== effortDrag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const target = effortIndexFromX(event.clientX);
    const { start, id, model } = effortDrag;
    effortDrag = null;
    effortCapsule.removeAttribute("data-dragging");
    try { effortCapsule.releasePointerCapture?.(event.pointerId); } catch { /* Pointer already released. */ }
    if (id !== threadId() || model !== selectedModelId()) return positionTurnMeter();
    if (target !== start || selectedEffort() !== effortLevels[target]) {
      setEffortHighlight(target);
      applyEffort(target);
    }
  };
  const onEffortPointerCancel = () => {
    effortDrag = null;
    effortCapsule?.removeAttribute("data-dragging");
    positionTurnMeter();
  };
  const onEffortKeyDown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !effortLevels.length) return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? effortLevels.length - 1
      : Math.max(0, Math.min(effortLevels.length - 1,
        effortActive + (event.key === "ArrowRight" ? 1 : -1)));
    if (next === effortActive) return;
    setEffortHighlight(next);
    applyEffort(next);
  };
  const onEffortWheel = (event) => {
    if (!effortLevels.length || !Number(event.deltaY)) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    cancelRestart();
    const nativeIndex = Math.max(0, effortLevels.indexOf(selectedEffort()));
    const pendingIndex = queuedLevel ? effortLevels.indexOf(queuedLevel.level) : effortActive;
    const base = effortSwitching && pendingIndex >= 0 ? pendingIndex : nativeIndex;
    const next = Math.max(0, Math.min(effortLevels.length - 1,
      base + (event.deltaY > 0 ? 1 : -1)));
    if (next === base) {
      hintEffort(event.deltaY > 0 ? "已是最高档" : "已是最低档");
      return;
    }
    setEffortHighlight(next);
    applyEffort(next);
  };
  const reconcileTurnMeter = () => {
    if (!shadow || !runtime.control || destroyed) return;
    if (restartTicket && restartTicket.id !== threadId()) cancelRestart();
    const toolbar = [...document.querySelectorAll('[data-ds-part="composer-toolbar"], [data-composer-footer-responsive]')]
      .find(el => el.getClientRects().length) || document.querySelector('[data-ds-part="composer"]');
    syncComposerActions(toolbar);
    const buttons = [...(toolbar?.querySelectorAll('button, [role="button"]') || [])]
      .filter(el => el.getClientRects().length);
    const label = el => [el.textContent, el.getAttribute("aria-label"), el.getAttribute("data-testid"), el.title].join(" ");
    const access = buttons.find(el => /完全访问|完整访问|默认权限|权限|只读|自动审查|full access|permissions?|read.only|auto.review/i.test(label(el)));
    const next = access ? buttons.slice(buttons.indexOf(access) + 1) : [];
    const model = next.find(el => el.hasAttribute("data-selected-reasoning-effort"))
      || next.find(el => el.querySelector("[data-model-selection-label]"))
      || next.find(el => /模型|model|gpt[- ]?|astra|terra|luna|\bsol\b|codex|o[134]\b/i.test(label(el)))
      || next.find(el => el.querySelector("[data-composer-dropdown-foreground]"));
    if (!access || !model) {
      if (turnMeter) turnMeter.hidden = true;
      if (effortCapsule) effortCapsule.hidden = true;
      hideModelSelector();
      return;
    }
    ensureEffortCapsule();
    if (!turnMeter) {
      turnMeter = document.createElement("span");
      turnMeter.className = "turn-meter";
      turnMeter.setAttribute("role", "status");
      shadow.appendChild(turnMeter);
      turnResize = new ResizeObserver(positionTurnMeter);
      window.addEventListener("scroll", positionTurnMeter, true);
      window.addEventListener("resize", positionTurnMeter);
    }
    if (access !== accessButton || model !== modelButton || toolbar !== turnToolbar) {
      accessButton = access;
      modelButton = model;
      turnToolbar = toolbar;
      turnResize.disconnect();
      for (const el of [toolbar, access, model]) if (el) turnResize.observe(el);
    }
    positionTurnMeter();
  };
  const scheduleTurnSync = () => {
    if (destroyed) return;
    turnSyncTimer = setTimeout(() => {
      if (destroyed) return;
      if (!document.hidden && !root.hasAttribute("data-dream-idle")) reconcileTurnMeter();
      scheduleTurnSync();
    }, 250);
  };
