// This component is embedded inside the control-center installation closure.
// Keep its host element mounted while new history snapshots are delivered.
const historyCharts = new WeakMap();

// A quota snapshot and token counter must cover the same interval. Never
// divide a partial month of local logs by the entire account's consumption.
const estimateGoRate = (plan, accounts, history, isGo) => {
  const base = { cost:plan.go, tokens:plan.goTokens, note:"按订阅基准估算，等待同周期额度变化。" };
  const windows = accounts.map(a => a.windows.find(w => w.label === "月"));
  if (!history || !windows.length || windows.some(w => !w?.resetsAt || w.resetsAt <= Date.now())) return base;
  const key = "codex-dream-skin/go-rate/v1";
  const cycle = windows.map(w => w.resetsAt).join(",");
  const remaining = windows.map(w => w.remaining);
  const total = history.days.reduce((sum,day) => sum + day.models.reduce((n,m) => n + (isGo(m) ? m.total : 0),0),0);
  const saved = safeJson(localStorage.getItem(key),null);
  const same = saved?.cycle === cycle && saved.base === plan.goTokens && Array.isArray(saved.remaining) &&
    saved.remaining.length === remaining.length && saved.remaining.every(Number.isFinite) && Number.isSafeInteger(saved.total);
  const save = sample => {
    try { localStorage.setItem(key,JSON.stringify(sample)); }
    catch { console.warn("[dream-skin] unable to save quota reference"); }
  };
  if (!history.loading && (!same || total < saved.total || remaining.some((r,i) => r > saved.remaining[i]))) {
    save({cycle,remaining,total,base:plan.goTokens});
    return base;
  }
  if (!same) return base;
  const used = remaining.reduce((sum,r,i) => sum + saved.remaining[i] - r,0);
  if (!history.loading && used > 0 && total > saved.total && used !== saved.used) {
    saved.used = used;
    saved.delta = total - saved.total;
    save(saved);
  }
  if (!(saved.used > 0 && Number.isSafeInteger(saved.delta) && saved.delta > 0)) return base;
  // Replace the observed fraction of the reference capacity with real usage.
  const fraction = saved.used / (100 * accounts.length);
  return { cost:plan.go, tokens:plan.goTokens * (1 - fraction) + saved.delta / accounts.length,
    note:"已按同期新增 " + numeric(saved.delta) + " Token 和合计消耗 " +
      saved.used.toFixed(1) + " 个百分点动态校准，未观测部分按订阅基准估算。" };
};

const tokenUnitKey = "dream-skin.token-unit";
const tokenUnits = new Map([["自动",1],["M",1e6],["B",1e9],["亿",1e8]]);
const savedUnit = localStorage.getItem(tokenUnitKey);
let tokenUnit = tokenUnits.has(savedUnit) ? savedUnit : "自动";
const tokenUnitControls = () => `<div class="ds-token-unit">
  <span>Token 单位</span><div class="ds-history-modes" role="group" aria-label="Token 显示单位">
  ${[...tokenUnits].map(([unit,scale]) => `<button type="button" data-token-unit="${unit}"
    title="${scale === 1 ? "按数量自动显示" : "1" + unit + " = " + scale.toLocaleString("en-US") + " Token"}"
    aria-pressed="${tokenUnit === unit}">${unit}</button>`).join("")}</div></div>`;
const selectTokenUnit = button => {
  const unit = button.dataset.tokenUnit;
  if (!tokenUnits.has(unit) || unit === tokenUnit) return;
  tokenUnit = unit;
  for (const option of button.parentElement.querySelectorAll("[data-token-unit]")) {
    option.setAttribute("aria-pressed", String(option === button));
  }
  renderUsage();
  try { localStorage.setItem(tokenUnitKey,unit); }
  catch { branchStatus("Token 单位已切换，本次未能保存偏好"); }
};
const formatTokens = value => {
  if (!Number.isFinite(value)) return "—";
  if (tokenUnit !== "自动") {
    const scaled = value / tokenUnits.get(tokenUnit);
    // Preserve small counts without showing zero or scientific notation.
    const places = scaled > 0 && scaled < 1 ? Math.min(9, 2 - Math.floor(Math.log10(scaled))) : 3;
    return scaled.toFixed(places).replace(/\.?0+$/, "") + tokenUnit;
  }
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return String(value);
};
const numeric = n => tokenUnit === "自动" && Number.isFinite(n)
  ? Math.round(n).toLocaleString("en-US") : formatTokens(n);

const renderHistory = (container, history) => {
  let chart = historyCharts.get(container);
  if (!chart) {
    chart = createHistoryChart(container);
    historyCharts.set(container, chart);
  }
  chart.update(history);
};

const createHistoryChart = (container) => {
  container.innerHTML = `
    <section class="ds-history" aria-label="每日 Token 用量">
      <div class="ds-history-head">
        <div><small>本地使用记录</small><h3>每日 Token 用量</h3></div>
        <div class="ds-history-modes" role="group" aria-label="选择用量时间范围">
          <button type="button" data-history-mode="week">周</button>
          <button type="button" data-history-mode="month">月</button>
          <button type="button" data-history-mode="custom">自选</button>
        </div>
      </div>
      <div class="ds-history-nav">
        <button type="button" data-history-step="-1" aria-label="上一周">‹</button>
        <strong data-history-range></strong>
        <button type="button" data-history-step="1" aria-label="下一周">›</button>
      </div>
      <div class="ds-history-custom" hidden>
        <label>开始<input type="date" data-history-start></label>
        <label>结束<input type="date" data-history-end></label>
      </div>
      <p class="ds-history-error" data-history-error role="status" hidden></p>
      <div class="ds-history-summary">
        <div><strong data-history-total>—</strong><span> Token</span></div>
        <div class="ds-history-cost" data-history-cost>API ≈ —</div>
      </div>
      <div class="ds-history-meta"><span data-history-status></span><span data-history-peak></span></div>
      <div class="ds-history-scroll" tabindex="0" aria-label="按日期排列的用量柱图，可横向滚动">
        <div class="ds-history-columns" data-history-columns></div>
      </div>
      <div class="ds-history-legend" aria-label="柱图分类">
        <span><i class="hc-input"></i>普通输入</span><span><i class="hc-cached"></i>缓存命中</span>
        <span><i class="hc-write"></i>缓存写入</span><span><i class="hc-output"></i>普通输出</span>
        <span><i class="hc-reasoning"></i>推理</span>
      </div>
      <div class="ds-history-detail" data-history-detail role="region" aria-label="当日模型用量明细" aria-live="polite"></div>
      <p class="ds-history-note">缓存命中与写入计入输入，推理计入输出。费用按标准 API 价格估算，不代表实际账单。</p>
    </section>
    <div data-history-pricing></div>`;

  const query = (selector) => container.querySelector(selector);
  const modes = [...container.querySelectorAll("[data-history-mode]")];
  const previous = query('[data-history-step="-1"]');
  const next = query('[data-history-step="1"]');
  const rangeLabel = query("[data-history-range]");
  const pricing = query("[data-history-pricing]");
  const custom = query(".ds-history-custom");
  const startInput = query("[data-history-start]");
  const endInput = query("[data-history-end]");
  const error = query("[data-history-error]");
  const totalLabel = query("[data-history-total]");
  const costLabel = query("[data-history-cost]");
  const status = query("[data-history-status]");
  const peak = query("[data-history-peak]");
  const scroll = query(".ds-history-scroll");
  const columns = query("[data-history-columns]");
  const detail = query("[data-history-detail]");
  const dayMs = 86400000;
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const fields = ["input", "cachedInput", "cacheWrite", "output", "reasoning", "total"];
  const prices = ["usd", "inputUsd", "cachedUsd", "writeUsd", "outputUsd"];

  const dateKey = (time) => {
    const date = new Date(time);
    return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  };
  const parseDay = (key) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key || "")) return null;
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return dateKey(date.getTime()) === key ? date.getTime() : null;
  };
  const today = () => {
    const date = new Date();
    return parseDay(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`);
  };
  const weekStart = (time) => time - ((new Date(time).getUTCDay() + 6) % 7) * dayMs;
  const monthStart = (time, offset = 0) => {
    const date = new Date(time);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date.getTime();
  };
  const count = numeric;
  const money = (value) => {
    if (!Number.isFinite(value)) return "—";
    if (value > 0 && value < 0.0001) return "< $0.0001";
    return `$${value.toFixed(value < 1 ? 4 : 2)}`;
  };
  const sumRows = (rows) => {
    const result = {};
    for (const field of fields) {
      result[field] = rows.reduce((sum, row) => sum + (Number.isFinite(row[field]) ? row[field] : 0), 0);
    }
    for (const field of prices) {
      result[field] = rows.length && rows.every((row) => Number.isFinite(row[field]))
        ? rows.reduce((sum, row) => sum + row[field], 0) : null;
    }
    return result;
  };
  const parts = (row) => [
    Math.max(0, row.input - row.cachedInput - row.cacheWrite),
    row.cachedInput, row.cacheWrite, Math.max(0, row.output - row.reasoning), row.reasoning,
  ];
  const state = {
    mode: "week", anchor: today(), start: dateKey(weekStart(today())),
    end: dateKey(weekStart(today()) + 6 * dayMs), selected: null,
    data: null, days: new Map(), bars: new Map(),
  };
  startInput.value = state.start;
  endInput.value = state.end;

  const getRange = () => {
    if (state.mode === "custom") {
      const start = parseDay(startInput.value);
      const end = parseDay(endInput.value);
      if (start === null || end === null || start > end) return null;
      return [start, end];
    }
    if (state.mode === "week") {
      const start = weekStart(state.anchor);
      return [start, start + 6 * dayMs];
    }
    const start = monthStart(state.anchor);
    return [start, monthStart(start, 1) - dayMs];
  };

  const addText = (parent, tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    parent.appendChild(element);
    return element;
  };
  const renderDetail = () => {
    const entry = state.days.get(state.selected);
    detail.replaceChildren();
    if (!entry || !entry.models.length) {
      addText(detail, "p", "ds-history-empty", state.selected ? `${state.selected} 暂无用量记录` : "悬停或聚焦柱形查看当日明细");
      return;
    }
    const heading = addText(detail, "div", "ds-history-detail-head", "");
    addText(heading, "strong", "", state.selected);
    addText(heading, "span", "", `${count(entry.totals.total)} Token · API ≈ ${money(entry.totals.usd)}`);
    for (const row of entry.models) {
      const model = addText(detail, "div", "ds-history-model", "");
      const modelHead = addText(model, "div", "ds-history-model-head", "");
      const name = typeof row.model === "string" && row.model !== "unknown" ? row.model : "未识别模型";
      addText(modelHead, "strong", "", name);
      addText(modelHead, "span", "", `${count(row.total)} Token · ${money(row.usd)}`);
      const rows = [
        ["输入（含缓存）", row.input, null, false],
        ["普通输入", Math.max(0, row.input - row.cachedInput - row.cacheWrite), row.inputUsd, true],
        ["缓存命中", row.cachedInput, row.cachedUsd, true],
        ["缓存写入", row.cacheWrite, row.writeUsd, true],
        ["输出（含推理）", row.output, row.outputUsd, true],
        ["普通输出", Math.max(0, row.output - row.reasoning), null, false],
        ["其中推理", row.reasoning, null, false],
      ];
      const facts = addText(model, "div", "ds-history-facts", "");
      for (const [label, value, price, priced] of rows) {
        const fact = addText(facts, "div", "", "");
        addText(fact, "span", "", label);
        addText(fact, "b", "", `${count(value)}${priced ? ` · ${money(price)}` : ""}`);
      }
    }
  };
  const selectDay = (key) => {
    if (!state.days.has(key) || state.selected === key) return;
    state.bars.get(state.selected)?.setAttribute("aria-pressed", "false");
    state.selected = key;
    state.bars.get(key)?.setAttribute("aria-pressed", "true");
    renderDetail();
  };
  const makeBar = (key) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ds-history-day";
    button.dataset.historyDay = key;
    const bars = addText(button, "span", "ds-history-stack", "");
    for (const className of ["hc-input", "hc-cached", "hc-write", "hc-output", "hc-reasoning"]) {
      addText(bars, "span", className, "");
    }
    const date = new Date(parseDay(key));
    addText(button, "span", "ds-history-day-label", `${date.getUTCMonth() + 1}/${date.getUTCDate()}`);
    addText(button, "small", "ds-history-weekday", weekdays[date.getUTCDay()]);
    return button;
  };
  const render = (resetScroll = false) => {
    const range = getRange();
    error.hidden = Boolean(range);
    error.textContent = range ? "" : "请选择有效的起止日期，结束日期不能早于开始日期。";
    for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.historyMode === state.mode));
    custom.hidden = state.mode !== "custom";
    previous.hidden = next.hidden = state.mode === "custom";
    pricing.hidden = !range;
    if (!range) return;
    const [start, end] = range;
    rangeLabel.textContent = `${dateKey(start)}  —  ${dateKey(end)}`;
    if (state.mode !== "custom") {
      const label = state.mode === "week" ? "周" : "月";
      previous.setAttribute("aria-label", `上一${label}`);
      next.setAttribute("aria-label", `下一${label}`);
      next.disabled = state.mode === "week" ? weekStart(state.anchor) >= weekStart(today()) : monthStart(state.anchor) >= monthStart(today());
    }
    const firstKey = dateKey(start), lastKey = dateKey(end);
    const grouped = new Map();
    for (const day of state.data?.days || []) {
      if (day.day < firstKey || day.day > lastKey || parseDay(day.day) === null || !Array.isArray(day.models)) continue;
      if (!grouped.has(day.day)) grouped.set(day.day, []);
      grouped.get(day.day).push(...day.models);
    }
    const sparse = (end - start) / dayMs > 366;
    const keys = sparse ? [...grouped.keys()].sort() : [];
    if (!sparse) for (let time = start; time <= end; time += dayMs) keys.push(dateKey(time));
    state.days = new Map(keys.map((key) => {
      const models = grouped.get(key) || [];
      return [key, { models, totals: sumRows(models) }];
    }));
    const allRows = [...grouped.values()].flat();
    pricing.innerHTML = subscriptionTable(allRows);
    const totals = sumRows(allRows);
    const max = Math.max(0, ...[...state.days.values()].map((day) => parts(day.totals).reduce((a, b) => a + b, 0)));
    totalLabel.textContent = allRows.length ? count(totals.total) : "—";
    costLabel.textContent = `API ≈ ${money(totals.usd)}`;
    peak.textContent = max ? `日峰值 ${formatTokens(max)} Token` : "";
    const messages = [];
    if (state.data?.loading) messages.push("正在读取历史记录");
    if (state.data?.partial) messages.push("记录不完整，用量可能偏低");
    if (!allRows.length && !state.data?.loading) messages.push("此范围暂无记录");
    if (allRows.length && totals.usd === null) messages.push("部分模型价格未知");
    if (sparse) messages.push("长日期范围仅显示有记录的日期");
    status.textContent = messages.join(" · ");

    const keySet = new Set(keys);
    for (const [key, button] of state.bars) {
      if (!keySet.has(key)) {
        button.remove();
        state.bars.delete(key);
      }
    }
    for (let index = 0; index < keys.length; index++) {
      const key = keys[index];
      let button = state.bars.get(key);
      if (!button) {
        button = makeBar(key);
        state.bars.set(key, button);
      }
      if (columns.children[index] !== button) columns.insertBefore(button, columns.children[index] || null);
      const entry = state.days.get(key);
      const values = parts(entry.totals);
      button.dataset.empty = String(!values.some(Boolean));
      const spans = button.querySelector(".ds-history-stack").children;
      values.forEach((value, position) => { spans[position].style.height = max ? `${value / max * 100}%` : "0%"; });
      button.setAttribute("aria-label", `${key}，${count(entry.totals.total)} Token，API 估算 ${money(entry.totals.usd)}`);
    }
    if (!state.days.has(state.selected)) {
      const todayKey = dateKey(today());
      state.selected = state.days.has(todayKey) ? todayKey : ([...keys].reverse().find((key) => grouped.has(key)) || keys[0] || null);
    }
    for (const [key, button] of state.bars) button.setAttribute("aria-pressed", String(key === state.selected));
    renderDetail();
    if (resetScroll) scroll.scrollLeft = 0;
  };

  for (const button of modes) button.addEventListener("click", () => {
    if (state.mode === button.dataset.historyMode) return;
    state.mode = button.dataset.historyMode;
    render(true);
  });
  for (const button of [previous, next]) button.addEventListener("click", () => {
    const step = Number(button.dataset.historyStep);
    state.anchor = state.mode === "week" ? state.anchor + step * 7 * dayMs : monthStart(state.anchor, step);
    render(true);
  });
  for (const input of [startInput, endInput]) input.addEventListener("change", () => render(true));
  columns.addEventListener("pointerover", (event) => {
    const button = event.target.closest("[data-history-day]");
    if (button) selectDay(button.dataset.historyDay);
  });
  columns.addEventListener("focusin", (event) => {
    const button = event.target.closest("[data-history-day]");
    if (button) selectDay(button.dataset.historyDay);
  });
  columns.addEventListener("click", (event) => {
    const button = event.target.closest("[data-history-day]");
    if (button) selectDay(button.dataset.historyDay);
  });
  return { update(data) { state.data = data; render(); } };
};

const historyCss = `
  .ds-history { min-width:0; padding:14px; border:1px solid rgba(45,75,65,.12); border-radius:14px; color:#1b302b; background:rgba(245,252,247,.64); font-variant-numeric:tabular-nums; }
  .ds-history[hidden],.ds-history [hidden] { display:none !important; }
  .ds-history-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
  .ds-history-head small { display:block; color:#536f62; font-size:10px; font-weight:650; letter-spacing:.05em; }
  .ds-history-head h3 { margin:3px 0 0; font-size:16px; line-height:22px; }
  .ds-token-unit { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:13px; }
  .ds-history-modes { display:flex; flex:none; padding:3px; border-radius:12px; background:rgba(65,112,89,.1); }
  .ds-history-modes button,.ds-history-nav button { border:0; color:inherit; cursor:pointer; }
  .ds-history-modes button { min-width:43px; height:29px; padding:0 9px; border-radius:9px; background:transparent; font-size:12px; font-weight:600; }
  .ds-history-modes button[aria-pressed="true"] { color:#173e2d; background:#fff; box-shadow:0 1px 4px rgba(28,67,49,.13); }
  .ds-history button:focus-visible,.ds-history input:focus-visible,.ds-history-scroll:focus-visible { outline:2px solid #287b58; outline-offset:2px; }
  .ds-history-nav { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:12px; }
  .ds-history-nav strong { font-size:12px; text-align:center; }
  .ds-history-nav button { width:30px; height:30px; flex:none; border-radius:9px; background:rgba(61,105,82,.09); font-size:23px; line-height:1; }
  .ds-history-nav button:hover:not(:disabled) { background:rgba(61,105,82,.17); }
  .ds-history-nav button:disabled { opacity:.35; cursor:default; }
  .ds-history-custom { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
  .ds-history-custom label { display:flex; flex:1 1 150px; align-items:center; gap:6px; min-width:0; font-size:11px; color:#526b60; }
  .ds-history-custom input { min-width:0; width:100%; height:32px; padding:0 6px; border:1px solid rgba(51,92,70,.22); border-radius:8px; background:rgba(255,255,255,.68); color:#1b302b; font-size:12px; }
  .ds-history-error { margin:7px 0 0; color:#a13737; font-size:11px; }
  .ds-history-summary { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 10px; margin-top:12px; }
  .ds-history-summary strong { font-size:22px; line-height:1.2; letter-spacing:-.03em; }
  .ds-history-summary span,.ds-history-cost { font-size:12px; color:#526b60; }
  .ds-history-cost { font-weight:650; }
  .ds-history-meta { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px; min-height:20px; margin-top:5px; color:#5a7167; font-size:10px; }
  .ds-history-scroll { max-width:100%; overflow-x:auto; overflow-y:hidden; overscroll-behavior-x:contain; scrollbar-width:thin; }
  .ds-history-columns { display:flex; align-items:stretch; gap:8px; width:max-content; min-width:100%; padding:2px 4px 5px; background:repeating-linear-gradient(to top,transparent 0,transparent 31px,rgba(53,88,71,.10) 32px,transparent 33px) 0 0/100% 132px no-repeat; }
  .ds-history-day { display:flex; flex-direction:column; align-items:center; flex:0 0 50px; width:50px; padding:2px 2px 4px; border:0; border-radius:9px; color:#314d3e; background:transparent; cursor:pointer; }
  .ds-history-day:hover,.ds-history-day[aria-pressed="true"] { background:rgba(63,120,88,.1); }
  .ds-history-stack { display:flex; flex-direction:column-reverse; justify-content:flex-start; align-items:stretch; width:27px; height:126px; border-bottom:1px solid rgba(42,84,60,.22); }
  .ds-history-stack span { display:block; flex:none; min-height:0; }
  .ds-history-day[data-empty="true"] .ds-history-stack { background:linear-gradient(to top,rgba(78,116,91,.2) 0 2px,transparent 2px); }
  .ds-history-day-label { margin-top:5px; font-size:11px; font-weight:650; }
  .ds-history-weekday { margin-top:2px; color:#6a8073; font-size:10px; }
  .ds-history .hc-input { background:#477bbe; }.ds-history .hc-cached { background:#49a27c; }.ds-history .hc-write { background:#c28b35; }.ds-history .hc-output { background:#8d72b6; }.ds-history .hc-reasoning { background:#c8697c; }
  .ds-history-legend { display:flex; flex-wrap:wrap; gap:5px 11px; margin:10px 0; color:#526b60; font-size:10px; }
  .ds-history-legend span { display:inline-flex; align-items:center; gap:4px; white-space:nowrap; }
  .ds-history-legend i { display:inline-block; width:8px; height:8px; border-radius:3px; }
  .ds-history-detail { padding:10px 11px; border-radius:11px; background:rgba(255,255,255,.62); font-size:11px; }
  .ds-history-detail-head,.ds-history-model-head { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 10px; }
  .ds-history-detail-head span,.ds-history-model-head span { color:#5b7265; }
  .ds-history-model { margin-top:8px; padding-top:8px; border-top:1px solid rgba(43,84,60,.1); }
  .ds-history-model-head strong { min-width:0; overflow-wrap:anywhere; }
  .ds-history-facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr)); gap:4px 12px; margin-top:7px; }
  .ds-history-facts div { display:flex; flex-wrap:wrap; justify-content:space-between; gap:3px; }.ds-history-facts span { color:#62796d; }.ds-history-facts b { font-weight:600; }
  .ds-history-empty,.ds-history-note { margin:0; color:#60766a; font-size:11px; line-height:1.5; }
  .ds-history-note { margin-top:9px; }
`;
