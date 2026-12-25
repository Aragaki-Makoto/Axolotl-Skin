param([ValidateSet('check','launch','restore')][string]$Action)
$ErrorActionPreference = 'Stop'
$package = Get-AppxPackage -Name OpenAI.Codex | Where-Object PublisherId -eq '2p2nqsd0c76g0' | Select-Object -First 1
if (-not $package) { 'missing'; return }
$official = Join-Path $package.InstallLocation 'app\ChatGPT.exe'
if (-not (Test-Path -LiteralPath $official -PathType Leaf)) { 'unsupported'; return }
if ($Action -eq 'check') { 'ready'; return }

function Get-ThemeEndpoint {
    $listeners = @(Get-NetTCPConnection -LocalPort 9222 -State Listen -ErrorAction SilentlyContinue)
    foreach ($listener in $listeners) {
        $owner = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
        if (-not $owner -or $owner.Path -ne $official -or $listener.LocalAddress -notin @('127.0.0.1','::1')) {
            return 'occupied'
        }
    }
    if ($listeners.LocalAddress -contains '127.0.0.1') { return 'online' }
    return 'offline'
}

$status = Get-ThemeEndpoint
if ($status -eq 'occupied' -or $Action -eq 'restore') { $status; return }
$aliasPath = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\chatgpt-desktop.exe'
$allMain = @(Get-CimInstance Win32_Process -Filter 'Name = ''ChatGPT.exe''' -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -eq $official -and $_.CommandLine -notmatch '--type=' })
$unthemed = @($allMain | Where-Object { $_.CommandLine -notmatch '--remote-debugging-port=["'']?9222(["'']|\s|$)' })

if ($status -eq 'offline' -or $unthemed.Count -gt 0) {
    $active = @(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | Where-Object Path -eq $official)
    if ($active.Count -gt 0) {
        $active | Stop-Process -Force -ErrorAction SilentlyContinue
        $stopDeadline = [DateTime]::UtcNow.AddSeconds(8)
        while (@(Get-Process -Name ChatGPT -ErrorAction SilentlyContinue | Where-Object Path -eq $official).Count -gt 0 -and [DateTime]::UtcNow -lt $stopDeadline) {
            Start-Sleep -Milliseconds 200
        }
    }
    if (-not (Test-Path -LiteralPath $aliasPath -PathType Leaf)) { 'alias'; return }
    Start-Process -FilePath $aliasPath -WindowStyle Normal -ArgumentList '--remote-debugging-address=127.0.0.1','--remote-debugging-port=9222'
    $deadline = [DateTime]::UtcNow.AddSeconds(25)
    do {
        Start-Sleep -Milliseconds 500
        $status = Get-ThemeEndpoint
    } while ($status -eq 'offline' -and [DateTime]::UtcNow -lt $deadline)
    $status; return
}

$existing = @(Invoke-RestMethod 'http://127.0.0.1:9222/json/list' -TimeoutSec 2 -ErrorAction SilentlyContinue | Where-Object { $_.type -eq 'page' -and $_.url -eq 'app://-/index.html' })
if ($existing.Count -eq 0 -and (Test-Path -LiteralPath $aliasPath -PathType Leaf)) {
    Start-Process -FilePath $aliasPath -WindowStyle Normal
}
$status
