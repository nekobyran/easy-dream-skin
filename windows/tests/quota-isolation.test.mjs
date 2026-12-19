import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  normalizeQuotaIsolationSettings,
  parseCodexConfig,
  modelCatalogUrl,
  resolveQuotaIsolationState,
} from "../assets/quota-isolation.mjs";
import { summarizeOpenCodeMonthly } from "../scripts/local-runtime-bridge.mjs";

const configText = `
model = "opencode-go/deepseek-v4.1-flash"
openai_base_url = "http://127.0.0.1:3425/backend-api/codex"
model_catalog_json = "magpie-desktop-models.json"

[model_providers.magpie]
name = "magpie"
base_url = "http://127.0.0.1:3425/v1"
wire_api = "responses"
experimental_bearer_token = "must-not-leak"
http_headers = { Authorization = "Bearer must-not-leak" }

[mcp_servers.example]
startup_timeout_sec = 30
`;

test("quota settings accept PascalCase and camelCase with safe defaults", () => {
  assert.deepEqual(normalizeQuotaIsolationSettings({}), {
    enabled: true, hideBlockingDialogs: true, hidePurchaseBanners: true,
    repairThirdPartyLock: true, preserveNonReasoning: true,
  });
  assert.deepEqual(normalizeQuotaIsolationSettings({
    QuotaIsolationEnabled: false,
    QuotaIsolationHideDialogs: false,
    QuotaIsolationHideBanners: false,
    QuotaIsolationRepairLock: false,
    QuotaIsolationPreserveNonReasoning: false,
  }), {
    enabled: false, hideBlockingDialogs: false, hidePurchaseBanners: false,
    repairThirdPartyLock: false, preserveNonReasoning: false,
  });
});

test("config parser keeps only routing fields and never captures credentials", () => {
  const parsed = parseCodexConfig(configText);
  assert.equal(parsed.model, "opencode-go/deepseek-v4.1-flash");
  assert.equal(parsed.openaiBaseUrl, "http://127.0.0.1:3425/backend-api/codex");
  assert.equal(parsed.providers.magpie.baseUrl, "http://127.0.0.1:3425/v1");
  assert.equal(parsed.providers.magpie.name, "magpie");
  assert.doesNotMatch(JSON.stringify(parsed), /must-not-leak|Authorization|bearer/i);
});

test("provider resolution uses gateway ownership instead of model display names", async () => {
  const stateRoot = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-quota-state-"));
  const codexHome = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-quota-codex-"));
  try {
    await fs.writeFile(path.join(codexHome, "config.toml"), configText, "utf8");
    const catalog = {
      data: [
        { id: "opencode-go/deepseek-v4.1-flash", owned_by: "opencode-go", display_name: "DeepSeek" },
        { id: "codex/gpt-6.3-astra", owned_by: "codex", display_name: "GPT-6.3 Astra" },
        { id: "mystery/model", owned_by: "", display_name: "Mystery" },
      ],
    };
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(url);
      return new Response(JSON.stringify(catalog), { status: 200, headers: { "content-type": "application/json" } });
    };
    const state = await resolveQuotaIsolationState({
      stateRoot, codexHome, codexVersion: "26.1215.4371.0", fetchImpl,
    });
    assert.equal(state.provider.models["opencode-go/deepseek-v4.1-flash"].kind, "third-party");
    assert.equal(state.provider.models["opencode-go/deepseek-v4.1-flash"].owner, "opencode-go");
    assert.equal(state.provider.models["codex/gpt-6.3-astra"].kind, "official");
    assert.equal(state.provider.models["mystery/model"].kind, "unknown");
    assert.equal(state.provider.modelKind, "third-party");
    assert.equal(state.provider.gateway, true);
    assert.equal(state.codexVersion, "26.1215.4371.0");
    assert.equal(calls[0], "http://127.0.0.1:3425/v1/models");
  } finally {
    await fs.rm(stateRoot, { recursive: true, force: true });
    await fs.rm(codexHome, { recursive: true, force: true });
  }
});

test("unknown gateway model and failed catalog fail closed", async () => {
  const stateRoot = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-quota-state-"));
  const codexHome = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-quota-codex-"));
  try {
    await fs.writeFile(path.join(codexHome, "config.toml"),
      'model = "unlisted/model"\nopenai_base_url = "http://127.0.0.1:3425/backend-api/codex"\n', "utf8");
    const failed = await resolveQuotaIsolationState({
      stateRoot, codexHome,
      fetchImpl: async () => { throw new Error("offline"); },
    });
    assert.equal(failed.provider.modelKind, "unknown");
    assert.equal(failed.compatibility.status, "degraded");
    const unlisted = await resolveQuotaIsolationState({
      stateRoot, codexHome,
      fetchImpl: async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
    });
    assert.equal(unlisted.provider.modelKind, "unknown");
  } finally {
    await fs.rm(stateRoot, { recursive: true, force: true });
    await fs.rm(codexHome, { recursive: true, force: true });
  }
});

test("explicit external provider is confirmed without a catalog; localhost stays unconfirmed", async () => {
  const stateRoot = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-quota-state-"));
  const codexHome = await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-quota-codex-"));
  try {
    await fs.writeFile(path.join(codexHome, "config.toml"),
      'model = "deepseek-chat"\nmodel_provider = "deepseek"\n[model_providers.deepseek]\nbase_url = "https://api.deepseek.com/v1"\n', "utf8");
    const external = await resolveQuotaIsolationState({
      stateRoot, codexHome,
      fetchImpl: async () => new Response("not found", { status: 404 }),
    });
    assert.equal(external.provider.modelKind, "third-party");
    await fs.writeFile(path.join(codexHome, "config.toml"),
      'model = "deepseek-chat"\nmodel_provider = "local"\n[model_providers.local]\nbase_url = "http://127.0.0.1:9999/v1"\n', "utf8");
    const local = await resolveQuotaIsolationState({
      stateRoot, codexHome,
      fetchImpl: async () => new Response("not found", { status: 404 }),
    });
    assert.equal(local.provider.modelKind, "unknown");
  } finally {
    await fs.rm(stateRoot, { recursive: true, force: true });
    await fs.rm(codexHome, { recursive: true, force: true });
  }
});

test("catalog URL derives /v1/models from both Magpie route shapes", () => {
  assert.equal(modelCatalogUrl("http://127.0.0.1:3425/backend-api/codex"), "http://127.0.0.1:3425/v1/models");
  assert.equal(modelCatalogUrl("http://127.0.0.1:3425/v1"), "http://127.0.0.1:3425/v1/models");
  assert.equal(modelCatalogUrl("file:///tmp/config"), null);
});

test("OpenCode monthly allowance aggregates all configured accounts", () => {
  const rows = [
    { windows: [{ label: "5h", remaining: 90, resetsAt: null }, { label: "月", remaining: 80, resetsAt: null }] },
    { windows: [{ label: "7d", remaining: 60, resetsAt: null }, { label: "月", remaining: 50, resetsAt: null }] },
  ];
  assert.deepEqual(summarizeOpenCodeMonthly(rows), {
    configured: 2, reporting: 2, sumRemainingPercent: 130, capacityPercent: 200,
    remainingPercent: 65, usedPercent: 35,
  });
  assert.equal(summarizeOpenCodeMonthly(null), null);
  const partial = summarizeOpenCodeMonthly([
    { windows: [{ label: "月", remaining: 40, resetsAt: null }] },
    { windows: [] },
  ]);
  assert.equal(partial.configured, 2);
  assert.equal(partial.reporting, 1);
  assert.equal(partial.remainingPercent, 40);
});
