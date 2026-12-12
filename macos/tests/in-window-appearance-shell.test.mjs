import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const execute = promisify(execFile);
const quote = (value) => "'" + value.replaceAll("'", "'\\''") + "'";

test("native Safe CSS validation uses the signed-runtime launcher", async () => {
  const source = await fs.readFile(new URL("../menubar-app/Sources/CodexDreamSkinMenuBar/AppDelegate+ThemeAppearance.swift", import.meta.url), "utf8");
  assert.match(source, /bundledScript\(named: "edit-appearance-macos\.sh"\)/);
  assert.match(source, /process\.arguments = \[validatorScript\.path, "--validate-css", tempURL\.path\]/);
  assert.doesNotMatch(source, /\/opt\/homebrew\/bin\/node|\/usr\/local\/bin\/node/);
});

test("native shell uses the saved verified port and keeps discovery diagnostics off the protocol", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "dreamskin-appearance-shell-"));
  try {
    const script = path.join(directory, "edit-appearance-macos.sh");
    const injector = path.join(directory, "injector.mjs");
    const state = path.join(directory, "state.json");
    await fs.copyFile(new URL("../scripts/edit-appearance-macos.sh", import.meta.url), script);
    await fs.writeFile(state, "{}");
    await fs.writeFile(injector, `process.stdout.write(JSON.stringify(process.argv.slice(2)) + '\\n');`);
    await fs.writeFile(path.join(directory, "common-macos.sh"), `
NODE=${quote(process.execPath)}
SCRIPT_DIR=${quote(directory)}
INJECTOR=${quote(injector)}
STATE_PATH=${quote(state)}
THEME_DIR=${quote(path.join(directory, "theme"))}
discover_codex_app() { printf 'discover\\n'; }
require_macos_runtime() { printf 'verify-runtime\\n'; [ "\$DREAMSKIN_TEST_RUNTIME" = valid ]; }
state_field() { [ "\$1" = port ]; printf '%s' "\$DREAMSKIN_TEST_PORT"; }
verified_cdp_endpoint() { printf 'verify-endpoint\\n'; [ "\$1" = 9456 ]; }
fail() { printf '%s\\n' "\$*" >&2; exit 1; }
`);
    const environment = { ...process.env, DREAMSKIN_TEST_RUNTIME: "valid", DREAMSKIN_TEST_PORT: "9456" };
    const result = await execute("/bin/bash", [script], { env: environment });
    assert.deepEqual(JSON.parse(result.stdout), ["--edit-appearance", "--port", "9456", "--theme-dir",
      path.join(directory, "theme"), "--timeout-ms", "30000"]);
    assert.equal(result.stderr, "discover\nverify-runtime\nverify-endpoint\n");
    const validator = path.join(directory, "validate-safe-css-file.mjs");
    await fs.writeFile(validator, "process.stdout.write(JSON.stringify(process.argv.slice(2)));\n");
    const css = path.join(directory, "theme.css");
    const validation = await execute("/bin/bash", [script, "--validate-css", css], { env: environment });
    assert.deepEqual(JSON.parse(validation.stdout), [css]);
    assert.equal(validation.stderr, "discover\nverify-runtime\n");
    await assert.rejects(execute("/bin/bash", [script, "--validate-css", css], {
      env: { ...environment, DREAMSKIN_TEST_RUNTIME: "invalid" },
    }), (error) => error.code === 1 && error.stdout === "");
    for (const override of [{ DREAMSKIN_TEST_RUNTIME: "invalid" }, { DREAMSKIN_TEST_PORT: "9341" },
      { DREAMSKIN_TEST_PORT: "1" }, { DREAMSKIN_TEST_PORT: "9456;command" }, { DREAMSKIN_TEST_PORT: "9999999999" }]) {
      await assert.rejects(execute("/bin/bash", [script], { env: { ...environment, ...override } }), (error) => {
        assert.equal(error.stdout, "");
        return error.code === 1;
      });
    }
    await assert.rejects(execute("/bin/bash", [script, "--theme-dir", "/untrusted"], { env: environment }));
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
