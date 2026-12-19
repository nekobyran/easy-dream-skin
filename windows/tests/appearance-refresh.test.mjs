import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { attachEmergencyPauseBinding } from "../scripts/injector.mjs";

const source = await fs.readFile(new URL("../scripts/injector.mjs", import.meta.url), "utf8");
const start = source.indexOf("async function runWatch(options) {");
const end = source.indexOf('\nif (path.resolve(process.argv[1]', start);
assert.ok(start > 0 && end > start);
let tick = 100000;
let polls = 0;
let revision = "initial";
let preferences = {};
let firstRefresh = true;
const handlers = new Map();
const applications = [];
const verifications = [];
const failures = [];
const connections = [];
const bridge = {
  config: { control: {} },
  refreshUsage: async () => ({}),
  closed: false,
  close() { this.closed = true; },
};
const anchor = { closed: false, close() { this.closed = true; } };
const candidate = () => ({
  fingerprint: revision, sourceStamp: "same", theme: { id: "fixture" }, preferences,
});
const context = {
  Map, Set, Math, JSON, Promise, setInterval, clearInterval, os, path,
  Date: { now: () => tick },
  process: {
    env: { LOCALAPPDATA: "/fixture/local-app-data" },
    on: (name, callback) => handlers.set(name, callback),
    off(name, callback) {
      assert.equal(handlers.get(name), callback);
      handlers.delete(name);
    },
  },
  createLocalRuntimeBridge: async () => bridge,
  attachEmergencyPauseBinding,
  console: { log() {}, warn() {}, error(message) { failures.push(message); } },
  QUOTA_ISOLATION_DEFAULTS: { enabled: false },
  resolveQuotaIsolationState: async () => ({
    schemaVersion: 1,
    enabled: false,
    settings: { enabled: false },
    codexVersion: null,
    defaultModel: null,
    provider: {
      providerId: null, baseUrlHost: null, gateway: false, model: null,
      modelKind: "unknown", detail: "fixture", models: {},
    },
    compatibility: { status: "disabled", detail: "fixture" },
  }),
  writeQuotaIsolationStatus: async () => {},
  updateQuotaIsolationInSession: async () => null,
  quotaIsolationFallbackStatus: () => ({ enabled: false, active: false, status: "disabled" }),
  optimizerRuntimeConfig: () => ({ defaultModel: null, models: [] }),
  updateOptimizerInSession: async () => false,
  STRONG_THEME_AUDIT_MS: 30000,
  CdpIdentityMismatchError: class extends Error {},
  connectBrowserIdentityAnchor: async () => anchor,
  fileExists: async () => false,
  listAppTargets: async () => [{ id: "one" }, { id: "two" }],
  readThemePreferences: async () => preferences,
  themePreferencesPath: () => "/fixture/preferences.json",
  readThemeSourceStamp: async () => "same",
  loadTheme: async () => candidate(),
  loadPayload: async (_directory, loaded, config) => {
    assert.equal(config, bridge.config);
    const theme = loaded ?? candidate();
    return { ...theme, payload: theme.fingerprint, revision: theme.fingerprint };
  },
  connectTarget: async ({ id }) => {
    const session = {
      id, installed: null, closed: false,
      on() {}, evaluate: async () => false, close() { this.closed = true; },
    };
    connections.push(session);
    return session;
  },
  registerEarlyPayload: async () => "early",
  removeEarlyPayload: async () => {},
  earlyPayloadFor: (_payload, generation) => generation,
  waitForCodexProbe: async () => ({ codex: true }),
  applyToSession: async (session, payload) => {
    session.installed = payload;
    applications.push([session.id, payload]);
  },
  waitForVerifiedSession: async (session, id, _timeout, _theme, expectedRevision) => {
    verifications.push([id, expectedRevision]);
    if (expectedRevision === "next" && id === "one" && firstRefresh) {
      firstRefresh = false;
      return { pass: false };
    }
    return { pass: session.installed === expectedRevision };
  },
  setTimeout(callback) {
    polls += 1;
    tick += 1200;
    if (polls === 1) {
      revision = "next";
      preferences = { appearanceOverrides: { composerBlur: 0 } };
    }
    if (polls >= 4) handlers.get("SIGTERM")();
    queueMicrotask(callback);
  },
};
await vm.runInNewContext(`${source.slice(start, end)}\nrunWatch({ themeDir: "/fixture", timeoutMs: 100 });`, context);
for (const id of ["one", "two"]) {
  assert.ok(verifications.some(([target, revision]) => target === id && revision === "initial"));
  assert.ok(verifications.some(([target, revision]) => target === id && revision === "next"));
}
assert.equal(applications.filter(([id, revision]) => id === "one" && revision === "next").length, 2);
assert.equal(applications.filter(([id, revision]) => id === "two" && revision === "next").length, 1);
assert.ok(failures.some((message) => message.includes("Theme refresh verification failed")));
assert.ok(connections.every((session) => session.closed));
assert.equal(anchor.closed, true);
assert.equal(bridge.closed, true);
assert.equal(handlers.size, 0);
console.log("PASS: Windows polls appearance-only changes, verifies initial and refreshed payloads, and reconnects after failed verification");
