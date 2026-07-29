[CmdletBinding()]
param(
    [ValidateSet('Validate', 'Stage', 'DryRun', 'Deploy')]
    [string]$Action = 'Validate',
    [switch]$ConfirmProduction
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$projectRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = [IO.Path]::GetFullPath((Join-Path $projectRoot '..\..'))
$siteRoot = Join-Path $projectRoot 'site'
$stageRoot = Join-Path $siteRoot '.dist'
$dryRunRoot = Join-Path $siteRoot '.wrangler-dryrun'
$configPath = Join-Path $siteRoot 'wrangler.jsonc'
$workerPath = Join-Path $siteRoot 'worker.js'
$repository = 'nekobyran/easy-dream-skin'
$repositoryUrl = "https://github.com/$repository"
$siteUrl = 'https://easydreamskin.nkbr.cc/'
$releaseUrl = "$repositoryUrl/releases/tag/v1.5.6"
$assetUrl = "$repositoryUrl/releases/download/v1.5.6/NahidaCodexDreamSkin-Setup-v1.5.6.exe"
$expectedAssetSha256 = '756d78c685a031f2e408b2e51deef5df1261cbc2f2d23800fdafeee7d89612bd'
$expectedIconSha256 = '33cd74daeeadb8bfcbc14951cfa34b076316589ca4dc27712c89175c2ff17fcd'
$publicFiles = @(
    'index.html',
    '404.html',
    'styles.css',
    'script.js',
    'robots.txt',
    'sitemap.xml',
    '_headers',
    'assets\app-icon.png',
    'assets\product-window.png',
    'assets\forest-wallpaper.jpg'
)

function Assert-ChildPath {
    param(
        [Parameter(Mandatory)][string]$Path,
        [Parameter(Mandatory)][string]$Parent
    )
    $fullPath = [IO.Path]::GetFullPath($Path)
    $fullParent = [IO.Path]::GetFullPath($Parent).TrimEnd('\') + '\'
    if (-not $fullPath.StartsWith($fullParent, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing path outside expected parent: $fullPath"
    }
}

function Invoke-Stage {
    Assert-ChildPath -Path $stageRoot -Parent $siteRoot
    if (Test-Path -LiteralPath $stageRoot) {
        Remove-Item -LiteralPath $stageRoot -Recurse -Force
    }
    foreach ($relative in $publicFiles) {
        $source = Join-Path $siteRoot $relative
        if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
            throw "Missing public file: $relative"
        }
        $target = Join-Path $stageRoot $relative
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
        Copy-Item -LiteralPath $source -Destination $target
    }
    "stage=pass;files=$($publicFiles.Count);path=$stageRoot"
}

function Assert-SiteSource {
    $index = Get-Content -LiteralPath (Join-Path $siteRoot 'index.html') -Raw -Encoding utf8
    $styles = Get-Content -LiteralPath (Join-Path $siteRoot 'styles.css') -Raw -Encoding utf8
    $script = Get-Content -LiteralPath (Join-Path $siteRoot 'script.js') -Raw -Encoding utf8
    $headers = Get-Content -LiteralPath (Join-Path $siteRoot '_headers') -Raw -Encoding utf8
    $worker = Get-Content -LiteralPath $workerPath -Raw -Encoding utf8
    $config = Get-Content -LiteralPath $configPath -Raw -Encoding utf8 | ConvertFrom-Json

    foreach ($required in @(
        'Easy Dream Skin — 让 Codex 住进森林',
        'WINDOWS EDITION · v1.5.6',
        $repositoryUrl,
        $releaseUrl,
        $assetUrl,
        "$repositoryUrl/blob/main/LICENSE",
        'MIT License',
        'assets/app-icon.png',
        'assets/product-window.png',
        'prefers-reduced-motion',
        'data-checksum',
        $expectedAssetSha256
    )) {
        if (-not $index.Contains($required, [StringComparison]::OrdinalIgnoreCase) -and
            -not $styles.Contains($required, [StringComparison]::OrdinalIgnoreCase)) {
            throw "Release page missing required content: $required"
        }
    }
    if (([regex]::Matches($index, 'data-download')).Count -ne 2) {
        throw 'Release page must expose exactly two direct v1.5.6 download actions.'
    }
    if ($index -match '<img\b[^>]*\bsrc\s*=\s*["'']\s*["'']') {
        throw 'Release page contains an empty image source.'
    }
    if ($index -match '(?i)private preview|test build|verification status|smoke|测试版|测试状态|验证状态') {
        throw 'Release page contains internal testing or preview wording.'
    }
    if ($index -match '(?i)(api[_-]?key|access[_-]?token|client[_-]?secret|password)\s*[:=]') {
        throw 'Release page contains a possible secret field.'
    }
    foreach ($required in @(
        'IntersectionObserver',
        'prefers-reduced-motion',
        'visibilitychange',
        'navigator.clipboard',
        'pointermove'
    )) {
        if (-not $script.Contains($required, [StringComparison]::Ordinal)) {
            throw "Release script missing required behavior: $required"
        }
    }
    if ($script -match '(?i)(eval\s*\(|innerHTML\s*=|document\.write\s*\()') {
        throw 'Release page script uses a forbidden dynamic HTML primitive.'
    }
    foreach ($required in @(
        'prefers-reduced-motion',
        'overflow-x: hidden',
        'backdrop-filter: blur(24px)',
        '@media (max-width: 760px)',
        '.reveal-enhanced .reveal-target'
    )) {
        if (-not $styles.Contains($required, [StringComparison]::OrdinalIgnoreCase)) {
            throw "Release styles missing responsive, glass, or motion behavior: $required"
        }
    }
    foreach ($required in @(
        "repository: 'nekobyran/easy-dream-skin'",
        "tag: 'v1.5.6'",
        $expectedAssetSha256,
        '/api/release',
        '/health',
        'env.ASSETS.fetch',
        'Content-Security-Policy',
        'no-transform'
    )) {
        if (-not $worker.Contains($required, [StringComparison]::OrdinalIgnoreCase)) {
            throw "Worker missing required release or security marker: $required"
        }
    }
    if ($headers -notmatch 'Content-Security-Policy:' -or $headers -notmatch 'Strict-Transport-Security:') {
        throw 'Static headers must include CSP and HSTS.'
    }
    if ($config.name -ne 'easy-dream-skin-release' -or
        $config.main -ne './worker.js' -or
        $config.assets.directory -ne './.dist') {
        throw 'Wrangler Worker/static asset configuration is incorrect.'
    }
    if ($config.routes.Count -ne 1 -or
        $config.routes[0].pattern -ne 'easydreamskin.nkbr.cc' -or
        -not $config.routes[0].custom_domain) {
        throw 'Wrangler custom domain configuration is incorrect.'
    }
    $iconHash = (Get-FileHash -LiteralPath (Join-Path $siteRoot 'assets\app-icon.png') -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($iconHash -cne $expectedIconSha256) {
        throw 'Published app icon does not match the verified software icon.'
    }
    foreach ($relative in $publicFiles) {
        if (-not (Test-Path -LiteralPath (Join-Path $siteRoot $relative) -PathType Leaf)) {
            throw "Missing public file: $relative"
        }
    }
    'validation=pass;domain=easydreamskin.nkbr.cc;release=v1.5.6;repository=nekobyran/easy-dream-skin;license=MIT;downloads=2;responsive=pass;reduced_motion=pass;security=pass'
}

function Invoke-Wrangler {
    param([Parameter(Mandatory)][string[]]$Arguments)
    $npmCache = Join-Path $workspaceRoot 'cache\npm'
    New-Item -ItemType Directory -Force -Path $npmCache | Out-Null
    $env:npm_config_cache = $npmCache
    $npx = (Get-Command 'npx.cmd' -ErrorAction Stop).Source
    $global:LASTEXITCODE = 0
    & $npx --yes 'wrangler@4.112.0' @Arguments
    if ($global:LASTEXITCODE -ne 0) {
        throw "Wrangler failed with exit code ${LASTEXITCODE}: $($Arguments -join ' ')"
    }
}

function Invoke-DryRun {
    Invoke-Stage
    Assert-SiteSource
    Assert-ChildPath -Path $dryRunRoot -Parent $siteRoot
    if (Test-Path -LiteralPath $dryRunRoot) {
        Remove-Item -LiteralPath $dryRunRoot -Recurse -Force
    }
    try {
        Invoke-Wrangler -Arguments @('deploy', '--dry-run', '--config', $configPath, '--outdir', $dryRunRoot)
        "dry_run=pass;domain=easydreamskin.nkbr.cc;production_deploy=false"
    } finally {
        if (Test-Path -LiteralPath $dryRunRoot) {
            Remove-Item -LiteralPath $dryRunRoot -Recurse -Force
        }
    }
}

switch ($Action) {
    'Validate' { Assert-SiteSource }
    'Stage' {
        Invoke-Stage
        Assert-SiteSource
    }
    'DryRun' { Invoke-DryRun }
    'Deploy' {
        if (-not $ConfirmProduction) {
            throw 'Production deploy requires the explicit -ConfirmProduction switch.'
        }
        Invoke-Stage
        Assert-SiteSource
        Invoke-Wrangler -Arguments @('whoami')
        Invoke-Wrangler -Arguments @('deploy', '--config', $configPath)
        "deploy=pass;url=$siteUrl"
    }
}
