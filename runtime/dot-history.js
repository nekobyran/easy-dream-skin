// Read the native DM timeline, including messages virtualized out of the DOM.
// Never persist previews or fetch through a separate account/session.
let dotFeed, dotUnsubscribe, dotLoading = false;
let dotWatermark = Date.now();
const updateDotEffects = clock => {
  const latest = dotMessages[0];
  if (!latest) return;
  const fresh = latest.sent > dotWatermark;
  if (fresh) {
    dotWatermark = latest.sent;
    if (!island.hasAttribute("data-open") && dotDestination()?.ariaCurrent !== "page") {
      const item = {kind:"dot", id:"dot:" + latest.id, title:clock};
      if (!shownNotice || shownNotice.kind === "dot") showNotice(item);
      else {
        const queued = pendingNotices.findIndex(n => n.kind === "dot");
        if (queued < 0) pendingNotices.push(item);
        else pendingNotices[queued] = item;
      }
    }
    if (island.hasAttribute("data-open") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      islandBoard.querySelector(".dot-list button")?.animate(
        [{opacity:0, transform:"translateY(-6px)"},{opacity:1, transform:"none"}],260);
    }
  }
  if (dotDestination()?.ariaCurrent !== "page") return;
  const article = document.querySelector('[data-app-shell-active-page=true] ' + dotSelector +
    '[data-message-id="' + CSS.escape(latest.id) + '"]');
  const paragraph = article?.querySelector("[data-markdown-text-style] p:last-of-type");
  if (!paragraph || !paragraph.getClientRects().length) return;
  if (fresh && !confettiText.has(paragraph)) confettiText.set(paragraph, "");
  updateConfettiText(paragraph, true);
};
const releaseDotFeed = () => {
  dotUnsubscribe?.();
  dotUnsubscribe = dotFeed = null;
};
const readDotHistory = room => {
  if (!room) return dotMessages;
  const aeon = room.slice("builtin:orbit:".length);
  const articles = [...document.querySelectorAll(dotSelector)];
  const props = branchProps(articles.at(-1) || document.querySelector("[data-dot-composer]"),
    p => p.room?.aeon_id === aeon && p.timeline?.getSnapshot && p.timeline.subscribe);
  if (props && props.timeline !== dotFeed) {
    releaseDotFeed();
    dotFeed = props.timeline;
    dotUnsubscribe = dotFeed.subscribe(() => {
      if (!destroyed && !dotFrame) dotFrame = requestAnimationFrame(refreshDot);
    });
  }
  const recent = new Map(dotMessages.map(m => [m.id,m]));
  for (const article of articles) {
    const owner = branchProps(article,p => p.message?.senderAeonId);
    if (owner && owner.message.senderAeonId !== aeon) continue;
    const sent = Date.parse(article.querySelector("time[datetime]")?.dateTime);
    const id = article.dataset.messageId;
    if (!id || !Number.isFinite(sent)) continue;
    const text = article.querySelector("[data-markdown-text-style]")?.textContent.trim().slice(0,2000);
    recent.set(id,{id,sent,text:text || recent.get(id)?.text || "查看原消息"});
  }
  const snapshot = dotFeed?.getSnapshot();
  for (const m of snapshot?.messages || []) {
    if (m.senderAeonId !== aeon || !m.id) continue;
    if (m.deletedAt || m.deliveryError || snapshot.unconfirmedIds?.has(m.id)) {
      recent.delete(m.id);
      continue;
    }
    const sent = Date.parse(m.createdAt);
    if (!Number.isFinite(sent)) continue;
    const text = typeof m.text === "string" ? m.text.trim().slice(0,2000) : "";
    recent.set(m.id,{id:m.id,sent,text:text || recent.get(m.id)?.text || "查看原消息"});
  }
  return [...recent.values()].sort((a,b) => b.sent - a.sent).slice(0,10);
};
const loadDotHistory = async () => {
  refreshDot();
  if (dotLoading || dotFeed?.getSnapshot().loaded && dotMessages.length) return;
  const destination = dotDestination();
  const status = islandBoard.querySelector("[role=status]");
  if (!destination) {
    status.textContent = "未找到 Dot 入口";
    return;
  }
  const id = threadId();
  const returnTo = id && islandRow(id)?.querySelector("[data-interactive-row-button]");
  const open = destination.ariaCurrent !== "page";
  dotLoading = true;
  try {
    if (open) destination.click();
    status.textContent = "正在加载 Dot 消息…";
    const ready = await waitFor(() => destroyed || dotDestination()?.ariaCurrent === "page" &&
      (document.querySelector('[data-app-shell-active-page=true] ' + dotSelector) || dotFeed?.getSnapshot().loaded),8000);
    if (destroyed) return;
    refreshDot();
    status.textContent = ready && dotMessages.length ? "" : "未取得最新消息，可点击上方时间打开 Dot";
    if (open && returnTo && dotDestination()?.ariaCurrent === "page" &&
        island.hasAttribute("data-open") && !islandBoard.querySelector(".dot-list").hidden) {
      islandRow(id)?.querySelector("[data-interactive-row-button]")?.click();
    }
  } finally {
    dotLoading = false;
  }
};
