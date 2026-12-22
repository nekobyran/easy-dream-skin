import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { captureDesktopTurns, createLocalRuntimeBridge, readLatestCodexUsage, summarizeTurn, unfinishedDesktopTurn,
  summarizeAnalytics, weeklyMonitor, weeklyReading, weeklyRise, copyHandoffGoal, matchMagpieRoute } from "../scripts/local-runtime-bridge.mjs";
import { attachEmergencyPauseBinding, desktopRecovery, loadPayload, writePauseMarker } from "../scripts/injector.mjs";

const routeLine = {agent:"codex",status:200,provider:"codex",native_session:"main",response_id:"resp_a",
  served:"gpt-6.2-sol",effort:"low"};
const route = matchMagpieRoute(JSON.stringify(routeLine),"main","resp_a","gpt-6.3-astra","high");
assert.equal(route.changed,true);
assert.equal(route.lower,true);
assert.equal(matchMagpieRoute(JSON.stringify({...routeLine,out:240,ms:4000}),"main","resp_a").requestTps,60);
assert.equal(matchMagpieRoute(JSON.stringify(routeLine),"child","resp_a","gpt-6.3-astra","high"),null);
assert.equal(matchMagpieRoute(JSON.stringify(routeLine),"main","resp_b","gpt-6.3-astra","high"),null);
assert.equal(matchMagpieRoute(JSON.stringify(routeLine),"main","resp_a","codex/gpt-6.2-sol","low").changed,false);

const originalGoal = {threadId:"source",objective:"完成本轮验收",status:"active",tokenBudget:100,tokensUsed:25};
let targetGoal = null;
const goalRpc = async (method,params) => {
  if (method === "thread/goal/set") {
    assert.equal(params.threadId,"target");
    assert.equal(targetGoal,null);
    targetGoal = params;
  }
  return {goal:params.threadId === "source" ? {...originalGoal,status:"paused"} : targetGoal};
};
assert.equal(await copyHandoffGoal(goalRpc,"source","target",originalGoal),true);
assert.equal(targetGoal.objective,originalGoal.objective);
assert.equal(targetGoal.status,"active");
assert.equal(targetGoal.tokenBudget,75);
targetGoal = {...targetGoal,objective:"保留已有目标"};
assert.equal(await copyHandoffGoal(goalRpc,"source","target",originalGoal),false);

const turnEvent = (second, type, extra = {}) => JSON.stringify({
  type: type === "turn_context" ? type : "event_msg", timestamp: new Date(second * 1000).toISOString(),
  payload: { type, ...extra },
});
const sample = (second, total, used) => turnEvent(second, "token_count", {
  info: { total_token_usage: { total_tokens: total }, last_token_usage: {
    input_tokens: 1000, cached_input_tokens: 800, output_tokens: 100, reasoning_output_tokens: 30, total_tokens: 1100,
  } },
  rate_limits: { primary: { used_percent: used, window_minutes: 300, resets_at: 12000 } },
});
const log = [sample(1, 1100, 8), turnEvent(2, "task_started"), turnEvent(2, "turn_context", { model: "gpt-6.3-astra" }),
  sample(4, 2200, 8), sample(5, 2200, 8), sample(11, 3300, 9), turnEvent(12, "task_complete")].join("\n");
assert.deepEqual(summarizeTurn(log), { tokens: 2200, tps: 20, usd: 0.01184, quota: [{ label: "5h", percent: 1 }] });
assert.equal(summarizeTurn(log.replace("gpt-6.3-astra", "unknown")).usd, null);
assert.equal(summarizeTurn(log + "\n" + turnEvent(15, "task_started")), null);

const root = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-local-bridge-"));
const steamRoot = path.join(root, "Steam");
const projectId = "999999999999";
const highResolutionProjectId = "999999999998";
const lowResolutionProjectId = "999999999997";
const traversalProjectId = "999999999996";
const depthBoundaryProjectId = "999999999995";
const workshopRoot = path.join(
  steamRoot,
  "steamapps",
  "workshop",
  "content",
  "431960",
);
const projectRoot = path.join(
  workshopRoot,
  projectId,
);
const codexHome = path.join(root, "codex-home");
const now = new Date();
const localYear = String(now.getFullYear());
const localMonth = String(now.getMonth() + 1).padStart(2, "0");
const localDay = String(now.getDate()).padStart(2, "0");
const sessionRoot = path.join(codexHome, "sessions", localYear, localMonth, localDay);
const oldSessionRoot = path.join(codexHome, "sessions", "2020", "01", "01");
const todayAt = (hour, minute) => new Date(
  now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0,
).toISOString();
const media = Buffer.from("nahida-video-fixture", "utf8");
const pngHeader = (width, height) => {
  const bytes = Buffer.alloc(24);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};
const reset5h = Math.floor(Date.now() / 1000) + 3000;
const reset7d = Math.floor(Date.now() / 1000) + 300000;

await fs.mkdir(projectRoot, { recursive: true });
await fs.mkdir(sessionRoot, { recursive: true });
await fs.mkdir(oldSessionRoot, { recursive: true });
await fs.writeFile(path.join(projectRoot, "wallpaper.mp4"), media);
await fs.writeFile(path.join(projectRoot, "preview.png"), Buffer.from("preview"));
await fs.writeFile(path.join(projectRoot, "project.json"), JSON.stringify({
  title: "Nahida Test Video",
  type: "video",
  file: "wallpaper.mp4",
  preview: "preview.png",
}));
const highResolutionRoot = path.join(workshopRoot, highResolutionProjectId);
await fs.mkdir(path.join(highResolutionRoot, "files"), { recursive: true });
await fs.writeFile(path.join(highResolutionRoot, "preview.png"), pngHeader(160, 160));
await fs.writeFile(path.join(highResolutionRoot, "files", "33.png"), pngHeader(2560, 1440));
await fs.writeFile(path.join(highResolutionRoot, "scene.json"), "{}");
await fs.writeFile(path.join(highResolutionRoot, "project.json"), JSON.stringify({
  title: "Preset-backed scene",
  type: "scene",
  file: "scene.json",
  preview: "preview.png",
  preset: { background: "files/33.png" },
}));
const lowResolutionRoot = path.join(workshopRoot, lowResolutionProjectId);
await fs.mkdir(lowResolutionRoot, { recursive: true });
await fs.writeFile(path.join(lowResolutionRoot, "preview.png"), pngHeader(256, 256));
await fs.writeFile(path.join(lowResolutionRoot, "scene.json"), "{}");
await fs.writeFile(path.join(lowResolutionRoot, "project.json"), JSON.stringify({
  title: "Low-resolution preview only",
  type: "scene",
  file: "scene.json",
  preview: "preview.png",
}));
const traversalRoot = path.join(workshopRoot, traversalProjectId);
await fs.mkdir(traversalRoot, { recursive: true });
await fs.writeFile(path.join(traversalRoot, "preview.png"), pngHeader(160, 160));
await fs.writeFile(path.join(workshopRoot, "outside.png"), pngHeader(3840, 2160));
await fs.writeFile(path.join(traversalRoot, "project.json"), JSON.stringify({
  title: "Traversal must fail closed",
  type: "scene",
  preview: "preview.png",
  preset: { background: "../outside.png" },
}));
const depthBoundaryRoot = path.join(workshopRoot, depthBoundaryProjectId);
const tooDeepRoot = path.join(depthBoundaryRoot, "a", "b", "c", "d", "e");
await fs.mkdir(tooDeepRoot, { recursive: true });
await fs.writeFile(path.join(depthBoundaryRoot, "preview.png"), pngHeader(160, 160));
await fs.writeFile(path.join(tooDeepRoot, "deep.png"), pngHeader(3840, 2160));
await fs.writeFile(path.join(depthBoundaryRoot, "project.json"), JSON.stringify({
  title: "Scan depth must be bounded",
  type: "scene",
  preview: "preview.png",
}));
await fs.writeFile(path.join(sessionRoot, "fixture.jsonl"), [
  JSON.stringify({ timestamp: todayAt(12, 0), payload: { type: "ignored" } }),
  JSON.stringify({
    timestamp: todayAt(12, 1),
    payload: {
      type: "token_count",
      info: {
        last_token_usage: {
          input_tokens: 1200,
          cached_input_tokens: 800,
          output_tokens: 300,
          reasoning_output_tokens: 100,
          total_tokens: 2400,
        },
        total_token_usage: {
          input_tokens: 1200,
          cached_input_tokens: 800,
          output_tokens: 300,
          reasoning_output_tokens: 100,
          total_tokens: 2400,
        },
        model_context_window: 258400,
      },
      rate_limits: {
        plan_type: "test",
        primary: { used_percent: 25, window_minutes: 300, resets_at: reset5h },
        secondary: { used_percent: 60, window_minutes: 10080, resets_at: reset7d },
      },
    },
  }),
].join("\n"));
await fs.writeFile(path.join(sessionRoot, "fixture-2.jsonl"), JSON.stringify({
  timestamp: todayAt(13, 1),
  payload: {
    type: "token_count",
    info: {
      last_token_usage: {
        input_tokens: 300,
        cached_input_tokens: 100,
        output_tokens: 150,
        reasoning_output_tokens: 50,
        total_tokens: 600,
      },
      total_token_usage: {
        input_tokens: 300,
        cached_input_tokens: 100,
        output_tokens: 150,
        reasoning_output_tokens: 50,
        total_tokens: 600,
      },
      model_context_window: 258400,
    },
    rate_limits: {
      plan_type: "test",
      primary: { used_percent: 30, window_minutes: 300, resets_at: reset5h },
      secondary: { used_percent: 65, window_minutes: 10080, resets_at: reset7d },
    },
  },
}));
await fs.writeFile(path.join(oldSessionRoot, "old.jsonl"), JSON.stringify({
  timestamp: "2020-01-01T12:00:00.000Z",
  payload: {
    type: "token_count",
    info: {
      last_token_usage: { input_tokens: 900, total_tokens: 900 },
      total_token_usage: { input_tokens: 900, total_tokens: 900 },
    },
  },
}));

const previousSteamPath = process.env.STEAM_PATH;
process.env.STEAM_PATH = steamRoot;
let bridge;
try {
  const week = (usedPercent, accountId = "one") => weeklyReading({
    accountId, rateLimits:{ limitId:"codex", primary:{ windowDurationMins:10080, usedPercent, resetsAt:2000000000 } },
  });
  assert.equal(weeklyRise(null, week(0)), false);
  assert.equal(weeklyRise(week(20), week(21)), false);
  assert.equal(weeklyRise(week(20), week(0, "other")), false);
  assert.equal(weeklyRise(week(20), week(10)), true);
  assert.equal(weeklyRise(week(0.4), week(0)), true);
  assert.equal(weeklyRise(week(0), { ...week(0), reset:2000000001 }), false);
  assert.equal(weeklyRise(week(0), { ...week(0), reset:2000604800 }), true);
  let quota = week(20), probes = 0;
  const connect = async (_, dir, run) => run(async () => quota, async () => { probes++; return week(1); });
  const watch = () => weeklyMonitor(root, "fixture", () => true, connect);
  const monitor = watch();
  await monitor.tick(80);
  assert.equal(monitor.status, null);
  assert.deepEqual(monitor.windows.map(w => [w.label,w.remainingPercent]), [["7d",80]]);
  assert.equal(probes, 0);
  await fs.writeFile(path.join(root, "weekly-probe.enabled"), Buffer.from([1]));
  await monitor.tick(80);
  assert.equal(probes, 0);
  quota = week(0);
  await Promise.all([monitor.tick(100), monitor.tick(100)]);
  assert.equal(monitor.status.result, "decreased");
  assert.equal(monitor.windows[0].remainingPercent, 99);
  await watch().tick(100);
  assert.equal(probes, 1);
  for (const stage of ["thread_start","turn_start","turn_failed"]) {
    const account = "fixture-" + stage;
    let attempts = 0;
    const simulate = async (_, dir, run) => run(async () => quota, async () => {
      if (++attempts === 1) throw Object.assign(new Error("fixture"), { stage, rpcCode:-32001 });
      return { ...week(0,account), replied:true };
    });
    const probeMonitor = () => weeklyMonitor(root,"fixture",() => true,simulate);
    quota = week(40,account);
    await probeMonitor().tick(60);
    quota = week(0,account);
    const raised = probeMonitor();
    await raised.tick(100);
    await probeMonitor().tick(100);
    if (stage === "thread_start") {
      assert.equal(attempts,2);
      assert.equal(raised.status.result,"completed");
      assert.equal(raised.status.probeInfo.replied,true);
    } else {
      assert.equal(attempts,1);
      assert.equal(raised.status.result,"failed");
      assert.equal(raised.status.probeInfo.stage,stage);
      assert.equal(raised.status.probeInfo.rpcCode,-32001);
      const file = path.join(root, "weekly-probe.json");
      const saved = JSON.parse(await fs.readFile(file, "utf8"));
      saved.sent -= 180000;
      await fs.writeFile(file, JSON.stringify(saved));
      const retried = probeMonitor();
      await retried.tick(100);
      assert.equal(attempts, stage === "turn_failed" ? 2 : 1);
      if (stage === "turn_failed") assert.equal(retried.status.probeInfo.replied, true);
    }
  }
  const checkpoint = path.join(root, "desktop-turns.json");
  const id = "019abcde-1234-4567-8abc-0123456789ab";
  const turn = "019abcde-1234-4567-8abc-0123456789ac";
  const started = turnEvent(1, "task_started", { turn_id: turn });
  assert.equal(unfinishedDesktopTurn(started, id), turn);
  for (const type of ["task_complete", "turn_aborted", "request_user_input", "error"]) {
    assert.equal(unfinishedDesktopTurn(started + "\n" + turnEvent(2, type), id), null);
  }
  const bridgeState = { recoveryTurn: async () => turn, hasSession: () => true };
  const pendingSession = { evaluate: async code => {
    if (code.includes("URLSearchParams")) return { codex: true };
    if (code.includes("const busy")) return false;
    return true;
  } };
  const first = desktopRecovery(checkpoint, "before", bridgeState);
  await first.tick(pendingSession, new Set([id]));
  const next = desktopRecovery(checkpoint, "after", bridgeState);
  await next.tick(pendingSession, new Set());
  const state = JSON.parse(await fs.readFile(checkpoint, "utf8"));
  assert.equal(state.pending[0].turn, turn, "A missing Continue button must leave the turn pending");
  state.pending[0].retry = 0;
  await fs.writeFile(checkpoint, JSON.stringify(state));
  let clicks = 0;
  const readySession = { evaluate: async code => {
    if (code.includes("URLSearchParams")) return { codex: true };
    if (code.includes("button.click()")) {
      clicks++;
      bridgeState.recoveryTurn = async () => id;
      return "clicked";
    }
    return true;
  } };
  const reloaded = desktopRecovery(checkpoint, "after", bridgeState);
  await reloaded.tick(readySession, new Set());
  await reloaded.tick(readySession, new Set([id]));
  assert.equal(clicks, 1);
  assert.equal(JSON.parse(await fs.readFile(checkpoint, "utf8")).pending.length, 0);

  const ordinaryFile = path.join(sessionRoot, "rollout-" + id + ".jsonl");
  const meta = JSON.stringify({ type: "session_meta", payload: { id, source: "vscode", originator: "Codex Desktop" } });
  await fs.writeFile(ordinaryFile, meta + "\n" + started + "\n");
  assert.deepEqual(await captureDesktopTurns(null, codexHome, 2000), []);
  const rows = await captureDesktopTurns(null, codexHome, 500);
  assert.deepEqual(rows, [{ id, turn }]);
  const plain = path.join(root, "plain-test.json");
  await fs.writeFile(plain + ".plain", JSON.stringify({ version: 2, browserId: "plain", at: Date.now(), rows, pending: [] }));
  bridgeState.recoveryTurn = async () => turn;
  await desktopRecovery(plain, "managed", bridgeState).tick(readySession, new Set());
  await desktopRecovery(plain, "managed", bridgeState).tick(readySession, new Set());
  assert.equal(clicks, 2, "A plain desktop snapshot is handed off exactly once");
  await fs.appendFile(ordinaryFile, turnEvent(2, "turn_aborted") + "\n");
  assert.deepEqual(await captureDesktopTurns(null, codexHome, 500), []);

  const usage = await readLatestCodexUsage(codexHome);
  assert.equal(usage.windows.length, 2);
  assert.deepEqual(usage.windows.map((entry) => entry.label), ["5h", "7d"]);
  assert.deepEqual(usage.windows.map((entry) => entry.remainingPercent), [70, 35]);
  assert.equal(usage.tokens.total, 3000);
  assert.equal(usage.tokens.input, 1500);
  assert.equal(usage.tokens.period, "today");
  assert.equal(usage.tokens.day, `${localYear}-${localMonth}-${localDay}`);
  assert.equal(usage.tokens.contextWindow, 258400);

  const payloadWithoutUsage = await loadPayload(undefined, null, {});
  const payloadWithUsage = await loadPayload(undefined, null, { usage });
  const oneShotPayload = await loadPayload();
  assert.equal(payloadWithUsage.revision, payloadWithoutUsage.revision,
    "Dynamic usage data must not change the visual verification revision.");
  assert.equal(payloadWithUsage.revision, oneShotPayload.revision,
    "A one-shot verifier must agree with the watcher's visual revision.");
  assert.equal(Object.hasOwn(oneShotPayload.theme, "runtime"), false,
    "A one-shot injection must leave an existing watcher runtime available to the renderer.");
  assert.ok(payloadWithUsage.payload.includes(`"runtime":${JSON.stringify({ usage })}`),
    "The renderer payload must contain the current local usage snapshot.");
  assert.notEqual(payloadWithUsage.payload, payloadWithoutUsage.payload,
    "Dynamic usage data must still reach the renderer payload.");

  const quotaSample = (reset, used, total) => turnEvent(reset - 500, "token_count", {
    rate_limits: { limit_id:"codex", primary:{ window_minutes:10080, resets_at:reset, used_percent:used } },
    info: { last_token_usage:{ input_tokens:10000, output_tokens:0, total_tokens:10000 }, total_token_usage:{ total_tokens:total } },
  });
  const mixedWeek = [
    turnEvent(1699998000,"turn_context",{model:"gpt-6.3-astra"}),
    quotaSample(1700000000,25,10000),
    quotaSample(1700000120,50,10000),
    turnEvent(1699999621,"turn_context",{model:"opencode-go/deepseek-v4.1-flash"}),
    quotaSample(1700000122,95,20000),
    turnEvent(1699999623,"turn_context",{model:"codex-auto-review"}),
    quotaSample(1700000124,99,30000),
    turnEvent(1699999625,"turn_context",{model:"codex/gpt-6.3-astra"}),
    quotaSample(1700000126,50,40000),
  ];
  const events = mixedWeek.map(line => JSON.parse(line)).map(record => ({
    type:record.type, time:Date.parse(record.timestamp), data:record.payload,
  }));
  const summary = summarizeAnalytics([{events}], {
    windowMinutes:10080, resetsAt:1700000000, usedPercent:50, limitId:"codex",
  },1699999800000);
  assert.deepEqual(summary.models, [{model:"gpt-6.3-astra", total:20000, usd:0.16,
    estimatedTokens:40000, estimatedUsd:0.32}]);
  await fs.writeFile(path.join(oldSessionRoot,"weekly.jsonl"), [
    ...mixedWeek,
    quotaSample(1700604800,0,50000),
  ].join("\n") + "\n");
  const chatItem = (type,text) => turnEvent(3,"item_completed", {
    item:{type,content:[{type:type === "UserMessage" ? "text" : "Text",text}]},
  });
  await fs.appendFile(ordinaryFile, [
    chatItem("UserMessage","新聊天😺"), chatItem("AgentMessage","收到"),
    chatItem("CommandExecution","工具输出不计入对话长度"),
  ].join("\n") + "\n");
  bridge = await createLocalRuntimeBridge({ codexHome });
  let history = bridge.config.usage.history;
  for (let attempt = 0; history.loading && attempt < 40; attempt++) {
    await new Promise(resolve => setTimeout(resolve,25));
    history = (await bridge.refreshUsage()).history;
  }
  assert.deepEqual(history.weeks.filter(row => row.reset < 1701000000), [
    { reset:1700604800, used:0, usd:0.08, estimatedUsd:null },
    { reset:1700000000, used:50, usd:0.16, estimatedUsd:0.32 },
  ]);
  assert.equal((await bridge.turnUsage(id)).messageCount,2);
  const responseRecord = (model, fingerprint, turnId = turn) => JSON.stringify({
    timestamp: new Date().toISOString(), type:"token_usage_record",
    payload:{ thread_id:id, turn_id:turnId, response_id:"resp_test", model, system_fingerprint:fingerprint },
  });
  await fs.appendFile(ordinaryFile, [started,turnEvent(2,"turn_context",{model:"selected"}),
    responseRecord("served","fp_1"), responseRecord(null,"fp_1"), responseRecord("old","fp_other","other")
  ].join("\n") + "\n");
  const detected = await bridge.turnUsage(id);
  assert.equal(detected.responseModel,"served");
  assert.equal(detected.fingerprint,"fp_1");
  assert.equal(detected.inferred,true);
  await fs.appendFile(ordinaryFile,responseRecord("other","fp_1") + "\n");
  assert.equal((await bridge.turnUsage(id)).responseModel,"other");
  await fs.appendFile(ordinaryFile,responseRecord(null,"fp_1") + "\n");
  assert.equal((await bridge.turnUsage(id)).responseModel,null);
  await fs.appendFile(ordinaryFile,turnEvent(5,"task_started",{turn_id:"next"}) + "\n");
  assert.equal((await bridge.turnUsage(id)).fingerprint,undefined);
  assert.equal((await bridge.turnUsage(id)).sessionBytes, (await fs.stat(ordinaryFile)).size);
  await fs.appendFile(ordinaryFile, "日志追加\n");
  assert.equal((await bridge.turnUsage(id)).sessionBytes, (await fs.stat(ordinaryFile)).size);
  const segment = path.join(sessionRoot,"rollout-" + id + "_" + turn + ".jsonl");
  await fs.writeFile(segment,meta + "\n" + log + "\n");
  await fs.utimes(segment,new Date(),new Date(Date.now()+1000));
  await bridge.refreshUsage();
  const resumed = await bridge.turnUsage(id);
  assert.equal(resumed.tps,20);
  assert.equal(resumed.sessionBytes,(await fs.stat(segment)).size);
  assert.match(
    bridge.config.dreamSkinIconUrl,
    /^app:\/\/fs\/@fs\/(?:[A-Za-z]:)?\/.*\/assets\/nahida-dream-skin\.png$/,
  );
  assert.match(
    bridge.config.control.pauseBinding,
    /^__CODEX_DREAM_SKIN_PAUSE_[a-f0-9]{32}$/,
    "Every watcher must expose an unguessable per-process pause binding.",
  );
  const sent = [];
  let bindingListener;
  let pauseRequests = 0;
  const session = {
    on(method, listener) {
      assert.equal(method, "Runtime.bindingCalled");
      bindingListener = listener;
    },
    async send(method, params) { sent.push({ method, params }); },
  };
  await attachEmergencyPauseBinding(session, bridge.config.control.pauseBinding, () => { pauseRequests += 1; });
  assert.deepEqual(sent, [{
    method: "Runtime.addBinding", params: { name: bridge.config.control.pauseBinding },
  }]);
  bindingListener({ name: "unrelated" });
  bindingListener({ name: bridge.config.control.pauseBinding });
  assert.equal(pauseRequests, 1);

  const pauseDirectory = path.join(root, "pause-state");
  const pauseFile = path.join(pauseDirectory, "paused");
  await fs.mkdir(pauseDirectory);
  await writePauseMarker(pauseFile);
  await writePauseMarker(pauseFile);
  assert.equal((await fs.readFile(pauseFile, "utf8")).trim(), "paused");
  const linkedDirectory = path.join(root, "linked-pause-state");
  await fs.symlink(pauseDirectory, linkedDirectory, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(writePauseMarker(path.join(linkedDirectory, "other-marker")), /unsafe pause marker directory/);
  const item = bridge.config.wallpaperEngine.catalog.find((entry) => entry.id === projectId);
  assert.ok(item?.playable);
  assert.equal(item.title, "Nahida Test Video");
  assert.match(item.contentUrl, /^http:\/\/127\.0\.0\.1:\d+\/[A-Za-z0-9_-]{32}\/wallpaper\//);
  assert.match(
    item.appContentUrl,
    /^app:\/\/fs\/@fs\/(?:[A-Za-z]:)?\/.*\/wallpaper\.mp4$/,
    "Codex media elements need an app:// URL because renderer CSP blocks loopback media.",
  );
  assert.match(item.appPreviewUrl, /^app:\/\/fs\/@fs\/(?:[A-Za-z]:)?\/.*\/preview\.png$/);
  assert.equal("contentPath" in item, false);
  assert.equal("previewPath" in item, false);
  assert.equal("workshopRoot" in item, false);

  const highResolutionItem = bridge.config.wallpaperEngine.catalog
    .find((entry) => entry.id === highResolutionProjectId);
  assert.equal(highResolutionItem?.playable, true);
  assert.equal(highResolutionItem?.usable, true);
  assert.deepEqual(highResolutionItem?.resolution, { width: 2560, height: 1440 });
  assert.equal(highResolutionItem?.quality, "high");
  assert.equal(highResolutionItem?.qualitySource, "metadata");
  assert.match(highResolutionItem?.appContentUrl, /\/files\/33\.png$/);

  const lowResolutionItem = bridge.config.wallpaperEngine.catalog
    .find((entry) => entry.id === lowResolutionProjectId);
  assert.equal(lowResolutionItem?.playable, false);
  assert.equal(lowResolutionItem?.usable, false);
  assert.deepEqual(lowResolutionItem?.resolution, { width: 256, height: 256 });
  assert.equal(lowResolutionItem?.quality, "low");
  assert.equal(lowResolutionItem?.qualitySource, "preview");
  assert.match(lowResolutionItem?.appPreviewUrl, /\/preview\.png$/);

  for (const rejectedId of [traversalProjectId, depthBoundaryProjectId]) {
    const rejectedItem = bridge.config.wallpaperEngine.catalog
      .find((entry) => entry.id === rejectedId);
    assert.equal(rejectedItem?.playable, false);
    assert.equal(rejectedItem?.usable, false);
    assert.equal(rejectedItem?.qualitySource, "preview");
    assert.equal(rejectedItem?.appContentUrl, null);
  }

  const response = await fetch(item.contentUrl, { headers: { Range: "bytes=0-5" } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-range"), `bytes 0-5/${media.length}`);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), media.subarray(0, 6));

  const invalidUrl = new URL(item.contentUrl);
  invalidUrl.pathname = invalidUrl.pathname.replace(
    /^\/[A-Za-z0-9_-]{32}\//,
    `/${"x".repeat(32)}/`,
  );
  assert.equal((await fetch(invalidUrl)).status, 404);
} finally {
  await bridge?.close();
  if (previousSteamPath === undefined) delete process.env.STEAM_PATH;
  else process.env.STEAM_PATH = previousSteamPath;
  await fs.rm(root, { recursive: true, force: true });
}

console.log("PASS: local Wallpaper Engine media bridge and Codex usage parsing are bounded.");
