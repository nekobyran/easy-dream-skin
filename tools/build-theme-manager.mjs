#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = spawnSync(process.env.DOTNET || "dotnet", [
  "publish", path.join(root, "windows/theme-manager/App/DreamSkin.ThemeManager.csproj"),
  "-c", "Release", "-r", "win-x64", "--self-contained", "true",
  "-p:PublishSingleFile=true", "-p:IncludeNativeLibrariesForSelfExtract=true",
  "-p:DebugType=None", "-p:DebugSymbols=false",
  "-o", path.join(root, "windows/assets/theme-manager"),
], { cwd: root, stdio: "inherit", shell: false });
if (result.error) console.error(`Unable to run .NET SDK: ${result.error.message}`);
if (result.status !== 0) process.exit(result.status ?? 1);

// The Store activation helper is loaded by Windows PowerShell 5.1 (.NET Framework).
// Build it here so applying a theme never needs to spawn the C# compiler.
const compiler = path.join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe");
const launcher = spawnSync(compiler, [
  "/nologo", "/target:library", "/optimize+",
  "/out:" + path.join(root, "windows/assets/theme-manager/DreamSkin.PackageLauncher.dll"),
  path.join(root, "windows/theme-manager/PackageLauncher.cs"),
], { cwd: root, stdio: "inherit", shell: false });
if (launcher.error) console.error(launcher.error.message);
process.exit(launcher.status ?? 1);
