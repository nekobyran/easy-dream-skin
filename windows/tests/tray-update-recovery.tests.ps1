[CmdletBinding()]
param([string]$Root = (Split-Path -Parent $PSScriptRoot))

$ErrorActionPreference = 'Stop'
$trayPath = Join-Path $Root 'scripts\tray-dream-skin.ps1'
$tokens = $null
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($trayPath, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw $errors[0] }
$definition = $ast.Find({
  param($node)
  $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and
    $node.Name -eq 'Sync-DreamSkinPlainReader'
}, $true)
if (-not $definition) { throw 'Missing tray function: Sync-DreamSkinPlainReader' }

$script:desktopPath = 'C:\fixture\ChatGPT.exe'
$script:desktopStart = [datetime]'2026-12-19T09:27:44'
$script:desktopPid = 15972
$script:commandLine = '"C:\fixture\ChatGPT.exe" --codex-update-attempt=fixture-attempt'
$script:processes = @()
$script:codexInstall = [pscustomobject]@{ Executable = $script:desktopPath }
$script:paused = $false
$script:verified = $false
$script:updateApplyCalls = 0
$script:updateRestart = $false
$script:plainStarts = 0
$script:trayStartedAt = $script:desktopStart.AddMinutes(-5)
$script:lastDesktop = ''
$script:plainReader = $null
$StateRoot = 'C:\fixture\state'
$Port = 9335

function Get-Process {
  [CmdletBinding()] param([string]$Name)
  return @($script:processes)
}
function Get-CimInstance {
  [CmdletBinding()] param([string]$ClassName, [string]$Filter)
  return [pscustomobject]@{ CommandLine = $script:commandLine }
}
function Get-DreamSkinCodexInstall { return $script:codexInstall }
function Test-DreamSkinPathEqual { param([string]$Left, [string]$Right); return $Left -ceq $Right }
function Test-DreamSkinPaused { param([string]$StateRoot); return $script:paused }
function Get-DreamSkinVerifiedCdpIdentityForAnyRegistered {
  param([int]$Port)
  if ($script:verified) { return [pscustomobject]@{ BrowserId = 'fixture-browser' } }
  return $null
}
function Get-DreamSkinNodeRuntime {
  return [pscustomobject]@{ Path = 'C:\fixture\node.exe' }
}
function Assert-DreamSkinNoReparseComponents { param([string]$Path) }
function ConvertTo-DreamSkinProcessArgument { param([string]$Value); return $Value }
function Start-DreamSkinVerifiedTrayApply {
  param([string]$ThemeName = '', [string]$ThemeDirectory = '', [switch]$UpdateRestart)
  $script:updateApplyCalls++
  $script:updateRestart = [bool]$UpdateRestart
  $script:trayApplyPending = $true
}
function Start-Process {
  [CmdletBinding()] param([string]$FilePath, [string]$ArgumentList, [string]$WindowStyle, [switch]$PassThru)
  $script:plainStarts++
  $script:plainArguments = $ArgumentList
  return [pscustomobject]@{ HasExited = $false }
}

. ([scriptblock]::Create($definition.Extent.Text.Replace('$PSScriptRoot', "'C:\fixture\scripts'")))

function Reset-Fixture {
  $script:processes = @([pscustomobject]@{
    Id = $script:desktopPid; StartTime = $script:desktopStart; Path = $script:desktopPath
    MainWindowHandle = [IntPtr]123; HasExited = $false
  })
  $script:commandLine = '"C:\fixture\ChatGPT.exe" --codex-update-attempt=fixture-attempt'
  $script:verified = $false
  $script:paused = $false
  $script:trayApplyPending = $false
  $script:updateApplyCalls = 0
  $script:updateRestart = $false
  $script:plainStarts = 0
  $script:plainReader = $null
  $script:lastDesktop = ''
  $script:trayStartedAt = $script:desktopStart.AddMinutes(-5)
}
$born = ([DateTimeOffset]$script:desktopStart).ToUnixTimeMilliseconds()
$identity = "$($script:desktopPid)-$born"

Reset-Fixture
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 1 -or -not $script:updateRestart -or $script:plainStarts -ne 0 -or
    $script:lastDesktop -ne $identity) { throw 'Update recovery did not start the explicit restart path.' }

Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 1) { throw 'Same update process launched more than one recovery.' }

Reset-Fixture
$script:trayStartedAt = $script:desktopStart.AddSeconds(1)
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 0) { throw 'An update process that predated this tray was restarted unexpectedly.' }

Reset-Fixture
$script:paused = $true
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 0) { throw 'A paused user was overridden by update recovery.' }

Reset-Fixture
$script:verified = $true
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 0) { throw 'An already verified skin was restarted by update recovery.' }

Reset-Fixture
$script:trayApplyPending = $true
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 0) { throw 'A pending apply was duplicated by update recovery.' }

Reset-Fixture
$script:commandLine = '"C:\fixture\ChatGPT.exe" --type=renderer'
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 0) { throw 'A non-main process triggered update recovery.' }

Reset-Fixture
$script:commandLine = '"C:\fixture\ChatGPT.exe"'
Sync-DreamSkinPlainReader
if ($script:updateApplyCalls -ne 0 -or $script:plainStarts -ne 1) {
  throw 'Ordinary desktop launch lost its conversation observer or triggered update recovery.'
}

Write-Output 'Tray update recovery tests passed.'