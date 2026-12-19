[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$windowsRoot = Split-Path -Parent $PSScriptRoot
$installerRoot = Join-Path $windowsRoot 'installer'
$definitionPath = Join-Path $installerRoot 'codex-dream-skin.iss'
$builderPath = Join-Path $installerRoot 'build-release.ps1'
$bootstrapPath = Join-Path $installerRoot 'setup-bootstrap.ps1'
$communityApplyPath = Join-Path $windowsRoot 'scripts\apply-community-theme.ps1'
$commonPath = Join-Path $windowsRoot 'scripts\common-windows.ps1'
$manifestPath = Join-Path $installerRoot 'node-runtime.json'
$bootstrapAst = $null

foreach ($scriptPath in @($builderPath, $bootstrapPath, $communityApplyPath, $commonPath)) {
  if (-not (Test-Path -LiteralPath $scriptPath -PathType Leaf)) {
    throw "Required installer PowerShell does not exist: $scriptPath"
  }
  $tokens = $null
  $parseErrors = $null
  $scriptAst = [System.Management.Automation.Language.Parser]::ParseFile(
    $scriptPath,
    [ref]$tokens,
    [ref]$parseErrors
  )
  if ($parseErrors.Count -gt 0) {
    throw "Installer PowerShell failed to parse: $scriptPath"
  }
  if ($scriptPath -ceq $bootstrapPath) { $bootstrapAst = $scriptAst }
}

$manifest = [System.IO.File]::ReadAllText($manifestPath) | ConvertFrom-Json
if ("$($manifest.version)" -cne '22.23.1' -or
  "$($manifest.platform)" -cne 'win' -or
  "$($manifest.architecture)" -cne 'x64' -or
  "$($manifest.url)" -cne 'https://nodejs.org/dist/v22.23.1/node-v22.23.1-win-x64.zip' -or
  "$($manifest.sha256)" -cne '7df0bc9375723f4a86b3aa1b7cc73342423d9677a8df4538aca31a049e309c29' -or
  "$($manifest.nodeEntry)" -cne 'node-v22.23.1-win-x64/node.exe' -or
  "$($manifest.licenseEntry)" -cne 'node-v22.23.1-win-x64/LICENSE') {
  throw 'Pinned Node.js manifest is incomplete or changed unexpectedly.'
}

$definition = [System.IO.File]::ReadAllText($definitionPath)
$builder = [System.IO.File]::ReadAllText($builderPath)
$bootstrap = [System.IO.File]::ReadAllText($bootstrapPath)
$common = [System.IO.File]::ReadAllText($commonPath)
if ($definition.Contains('-ExecutionPolicy Bypass') -or
  $builder.Contains('-ExecutionPolicy Bypass') -or
  $bootstrap.Contains('-ExecutionPolicy Bypass') -or
  $common.Contains('-ExecutionPolicy Bypass')) {
  throw 'The installer layer must never bypass the PowerShell execution policy.'
}
if ($definition.Contains('ssPostInstall')) {
  throw 'Installer initialization must not rely on non-fatal ssPostInstall exceptions.'
}
foreach ($requiredDefinition in @(
  'PrivilegesRequired=lowest',
  'ArchitecturesAllowed=x64compatible',
  'ChangesAssociations=yes',
  'AppId={{A585D603-403A-49AD-ACCF-C63037721E8C}',
  'AppUpdatesURL=https://github.com/nekobyran/easy-dream-skin/releases',
  'DefaultDirName={localappdata}\Programs\NahidaCodexDreamSkin',
  'OutputBaseFilename=NahidaCodexDreamSkin-Setup-v{#AppVersion}',
  'Source: "{#StageRoot}\payload\*"',
  'DestDir: "{app}\payload"',
  'Flags: unchecked',
  'Flags: nowait postinstall skipifsilent',
  'english.ConfirmUninstall=Uninstall will close Codex',
  'Name: "chinesesimplified"; MessagesFile: "{#StageRoot}\languages\ChineseSimplified.isl"',
  'chinesesimplified.ConfirmUninstall=',
  '-ExecutionPolicy RemoteSigned',
  'procedure CurStepChanged(CurStep: TSetupStep);',
  "if CurStep <> ssInstall then",
  "ExtractTemporaryFiles('{tmp}\setup-bootstrap.ps1');",
  "ExtractTemporaryFiles('{tmp}\payload\*');",
  "RunBootstrap(TemporaryBootstrap, '-Install', WizardSilent, ExitCode)",
  "RaiseException('Nahida Codex Dream Skin initialization could not be started.');",
  'procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);',
  'if CurUninstallStep <> usUninstall then',
  "RunBootstrap(ExpandConstant('{app}\setup-bootstrap.ps1'), '-Uninstall', True, ExitCode)",
  "'Nahida Codex Dream Skin could not restore Codex (exit code ' +",
  "IntToStr(ExitCode) + '). No installed files were removed.'",
  '[Registry]',
  'Root: HKCU; Subkey: "Software\Classes\dreamskin"',
  'ValueName: "URL Protocol"; ValueData: ""',
  'Software\Classes\dreamskin\shell\open\command',
  '{localappdata}\CodexDreamSkin\engine\scripts\apply-community-theme.ps1',
  '""%1""'
)) {
  if (-not $definition.Contains($requiredDefinition)) {
    throw "Inno Setup definition is missing a release safety contract: $requiredDefinition"
  }
}
if ($definition.Contains('Root: HKLM') -or
  $definition.Contains('dreamskin://apply?url=') -or
  [regex]::Matches($definition, '(?m)^Root: HKCU; Subkey: "Software\\Classes\\dreamskin').Count -ne 4) {
  throw 'The dreamskin protocol must be a four-entry current-user registration with no arbitrary URL contract.'
}
if (-not $definition.Contains('#define PersistentPowerShellPath "{win}\System32\WindowsPowerShell\v1.0\powershell.exe"')) {
  throw 'Persistent shortcuts and URL handlers must use a System32 PowerShell path that 64-bit launchers can access.'
}
$persistentCommandEntries = @(
  'Name: "{group}\Nahida Codex Dream Skin"',
  'Name: "{userstartup}\Nahida Codex Dream Skin"',
  'Subkey: "Software\Classes\dreamskin\shell\open\command"'
)
foreach ($entry in $persistentCommandEntries) {
  $line = ([regex]::Match(
      $definition,
      '(?m)^.*' + [regex]::Escape($entry) + '.*$'
    )).Value
  if (-not $line.Contains('{#PersistentPowerShellPath}')) {
    throw "Persistent command does not use the browser-accessible PowerShell path: $entry"
  }
  if ($line.Contains('{#PowerShellPath}') -or $line.Contains('{sysnative}')) {
    throw "Persistent command still references sysnative, which 64-bit launchers cannot access: $entry"
  }
}

$uninstallStepIndex = $definition.IndexOf(
  'if CurUninstallStep <> usUninstall then',
  [System.StringComparison]::Ordinal
)
$runBootstrapIndex = $definition.IndexOf(
  "RunBootstrap(ExpandConstant('{app}\setup-bootstrap.ps1'), '-Uninstall', True, ExitCode)",
  [System.StringComparison]::Ordinal
)
$uninstallFailureIndex = $definition.LastIndexOf(
  "'Nahida Codex Dream Skin could not restore Codex (exit code ' +",
  [System.StringComparison]::Ordinal
)
if ($uninstallStepIndex -lt 0 -or $runBootstrapIndex -le $uninstallStepIndex -or
  $uninstallFailureIndex -le $runBootstrapIndex -or
  $definition.Contains('function InitializeUninstall(): Boolean;')) {
  throw 'Uninstall restoration must run after confirmation and abort before file deletion on failure.'
}
if ([regex]::Matches($definition, '(?m)^Name: "startup";').Count -ne 1 -or
  [regex]::Matches($definition, '(?m)^Name: "startup";[^\r\n]*Flags: unchecked\r?$').Count -ne 1) {
  throw 'The installer startup task must exist exactly once and remain unchecked by default.'
}
$fileSources = [regex]::Matches($definition, '(?m)^Source: .*$')
if ($fileSources.Count -ne 6 -or
  -not $fileSources[0].Value.Contains('{#StageRoot}\setup-bootstrap.ps1') -or
  -not $fileSources[0].Value.Contains('Flags: dontcopy noencryption') -or
  -not $fileSources[1].Value.Contains('{#StageRoot}\payload\*') -or
  -not $fileSources[1].Value.Contains('Flags: dontcopy noencryption') -or
  -not $fileSources[2].Value.Contains('{#StageRoot}\setup-bootstrap.ps1') -or
  -not $fileSources[3].Value.Contains('{#StageRoot}\LICENSE.txt') -or
  -not $fileSources[4].Value.Contains('{#StageRoot}\NOTICE.md') -or
  -not $fileSources[5].Value.Contains('{#StageRoot}\payload\*') -or
  $definition.Contains('[UninstallRun]')) {
  throw 'The installed app must contain the bootstrap, notices, and one managed-engine seed payload.'
}

foreach ($requiredBuilderContract in @(
  'Release versions differ:',
  "Join-Path `$repositoryRoot 'LICENSE'",
  "Join-Path `$repositoryRoot 'NOTICE.md'",
  'Get-FileHash -LiteralPath $archivePath -Algorithm SHA256',
  'Copy-ZipEntry -Archive $zip -EntryName "$($manifest.nodeEntry)"',
  'Copy-ZipEntry -Archive $zip -EntryName "$($manifest.licenseEntry)"',
  '$publicPresetImageSha256',
  '$publicPresetThemeSha256',
  '$innoChineseLanguageSha256',
  '$innoSetupLicenseSha256',
  'Copy-Item -LiteralPath $innoChineseLanguagePath',
  "'preset-nahida-forest-bloom'",
  "'presets\preset-nahida-forest-bloom'",
  "`$publicPresetTheme.image = 'dream-reference.jpg'",
  '$stagedPublicImageHash',
  'Staged installer payload did not retain the reviewed public release theme.',
  "'assets\theme-package-validator.mjs'",
  "'assets\theme-preferences.mjs'",
  "'assets\appearance-presets.json'",
  "'assets\quota-isolation.mjs'",
  "'assets\control-center.js'",
  "'assets\cdp-json.mjs'",
  "'assets\renderer-readiness.mjs'",
  "'scripts\local-runtime-bridge.mjs'",
  "'assets\safe-css-policy.json'",
  "'assets\safe-css-validator.mjs'",
  "'scripts\validate-safe-css-file.mjs'",
  "'scripts\apply-community-theme.ps1'",
  "'LICENSE.txt'",
  "'NOTICE.md'",
  '$brandIconSha256',
  '"NahidaCodexDreamSkin-Setup-v$version.exe"'
)) {
  if (-not $builder.Contains($requiredBuilderContract)) {
    throw "Windows release builder is missing a required operation: $requiredBuilderContract"
  }
}

foreach ($requiredRepairContract in @(
  '[switch]$Install',
  '$needsInstall = $Install',
  '$requiredEngineFiles',
  'assets\codex-dream-skin.ico',
  'assets\control-center.js',
  'assets\nahida-dream-skin.png',
  'assets\cdp-json.mjs',
  'assets\renderer-readiness.mjs',
  'assets\theme-package-validator.mjs',
  'assets\theme-preferences.mjs',
  'assets\appearance-presets.json',
  'assets\quota-isolation.mjs',
  'assets\safe-css-policy.json',
  'assets\safe-css-validator.mjs',
  'scripts\validate-safe-css-file.mjs',
  'scripts\apply-community-theme.ps1',
  'scripts\localization-windows.ps1',
  'scripts\local-runtime-bridge.mjs',
  'presets\preset-nahida-forest-bloom\theme.json',
  'scripts\start-dream-skin.ps1',
  'scripts\check-update.ps1',
  'runtime\node\node.exe',
  'runtime\node\LICENSE',
  '$missingEngineFiles.Count -eq 0',
  'A newer Codex Dream Skin',
  'The installer payload is missing its bundled Node.js runtime'
)) {
  if (-not $bootstrap.Contains($requiredRepairContract)) {
    throw "Installer same-version repair coverage is missing: $requiredRepairContract"
  }
}

foreach ($requiredUninstallBinding in @(
  '$restoreParameters = @{',
  'Uninstall = $true',
  'ForceRestart = $true',
  'NoRelaunch = $true',
  '$restoreParameters.RestoreBaseTheme = $true',
  '& $engine.Restore @restoreParameters'
)) {
  if (-not $bootstrap.Contains($requiredUninstallBinding)) {
    throw "Installer restore parameter binding is missing: $requiredUninstallBinding"
  }
}
if ($bootstrap.Contains('@restoreArguments')) {
  throw 'Installer restore switches must not use positional array splatting.'
}

foreach ($requiredSecurityBootstrap in @(
  'function Import-DreamSkinPowerShellSecurityModule',
  'Import-Module Microsoft.PowerShell.Security -ErrorAction Stop',
  "Join-Path `$PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1'",
  'Get-Command Get-AuthenticodeSignature -CommandType Cmdlet',
  'Import-DreamSkinPowerShellSecurityModule',
  'Get-AuthenticodeSignature -LiteralPath $Path -ErrorAction Stop'
)) {
  if (-not $common.Contains($requiredSecurityBootstrap)) {
    throw "Node signature validation no longer explicitly loads the PowerShell security module: $requiredSecurityBootstrap"
  }
}
$securityImportIndex = $common.IndexOf('Import-DreamSkinPowerShellSecurityModule', [System.StringComparison]::Ordinal)
$authenticodeIndex = $common.IndexOf('Get-AuthenticodeSignature -LiteralPath $Path -ErrorAction Stop', [System.StringComparison]::Ordinal)
if ($securityImportIndex -lt 0 -or $authenticodeIndex -le $securityImportIndex) {
  throw 'Node signature validation can call Get-AuthenticodeSignature before the security module is loaded.'
}
$unicodeProbeContracts = @(
  'ConvertFrom-DreamSkinUtf8Base64',
  'Buffer.from(process.execPath, ''utf8'').toString(''base64'')',
  'invalid-output', 'path-not-found', 'empty-output', 'probe-exit'
)
foreach ($contract in $unicodeProbeContracts) {
  if (-not $common.Contains($contract)) {
    throw "Unicode-safe bundled Node path validation contract is missing: $contract"
  }
}

foreach ($name in @('ConvertTo-DreamSkinBootstrapSemVer', 'Compare-DreamSkinBootstrapSemVer')) {
  $functionAst = $bootstrapAst.Find({
    param($node)
    $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -ceq $name
  }, $true)
  if ($null -eq $functionAst) { throw "Installer version function is missing: $name" }
  . ([scriptblock]::Create($functionAst.Extent.Text))
}
$installedBeta = ConvertTo-DreamSkinBootstrapSemVer -Value '1.6.0-beta.2'
$olderStable = ConvertTo-DreamSkinBootstrapSemVer -Value '1.5.6'
if ((Compare-DreamSkinBootstrapSemVer -Left $installedBeta -Right $olderStable) -le 0) {
  throw 'The installer could downgrade 1.6.0-beta.2 to 1.5.6.'
}

$brandIconPath = Join-Path $windowsRoot 'assets\codex-dream-skin.ico'
$brandIconHash = (Get-FileHash -LiteralPath $brandIconPath -Algorithm SHA256).Hash.ToLowerInvariant()
if ($brandIconHash -cne 'cee55b3ba3338f6cc3d299a274a773b9db3b90a50dd194216da04a64f013abef' -or
  $builder.Contains('Write-DreamSkinIcon -Path')) {
  throw 'The release builder must retain the reviewed Nahida icon without replacing it.'
}

Write-Host 'PASS: Windows installer manifest, policy, bootstrap, uninstall, startup, and build contracts.'
