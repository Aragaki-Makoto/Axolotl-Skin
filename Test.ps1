param([switch]$Live)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'dist\AxolotlSkin-Setup.exe')).Path
$assembly = [Reflection.Assembly]::LoadFile($exe)
$notice = [IO.StreamReader]::new($assembly.GetManifestResourceStream('notices.txt'))
try {
    if ($notice.ReadToEnd() -cne [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'THIRD_PARTY_NOTICES.txt'))) { throw 'Incorrect notice' }
} finally { $notice.Dispose() }
$notice = [IO.StreamReader]::new($assembly.GetManifestResourceStream('license.txt'))
try {
    if ($notice.ReadToEnd() -cne [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'LICENSE'))) { throw 'Incorrect notice' }
} finally { $notice.Dispose() }
$type = $assembly.GetType('Setup')
$flags = [Reflection.BindingFlags]'Instance,NonPublic'
$root = Join-Path ([IO.Path]::GetTempPath()) ('Axolotl test ' + [char]0x6d4b + [char]0x8bd5 + ' ' + [Guid]::NewGuid().ToString('N'))
$desktop = Join-Path $root 'Desktop'
$programs = Join-Path $root 'Programs'
$local = Join-Path $root 'Local'
$launcher = Join-Path $local 'AxolotlSkin\AxolotlSkin.exe'
New-Item -ItemType Directory -Path $desktop,$programs,$local | Out-Null
$savedHome = $env:CODEX_HOME
$fixture = Join-Path $root 'Alternate Home'
$logDir = Join-Path $fixture 'archived_sessions'
$log = Join-Path $logDir 'rollout-sample.jsonl'
$summary = $assembly.GetType('Activity').GetMethod('Summary')
try {
    $env:CODEX_HOME = $fixture
    if ($summary.Invoke($null,$null) -ne '[]') { throw 'Empty home failed' }
    New-Item -ItemType Directory -Path $logDir | Out-Null
    $sample = @(
        '{"timestamp":"2025-01-01T10:00:00Z","type":"turn_context","payload":{"model":"sample-1"}}'
        '{"timestamp":"2025-01-01T10:00:01Z","type":"response_item","payload":{"role":"user","content":[{"type":"input_text","text":"private-fixture"}]}}'
        '{"timestamp":"2025-01-01T10:00:02Z","type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":8,"output_tokens":2,"total_tokens":10}}}}'
        '{"timestamp":"2025-01-01T10:00:03Z","type":"token_usage_record","payload":{"response_id":"example","usage":{"input_tokens":8,"output_tokens":2,"total_tokens":10}}}'
    )
    foreach ($data in @((0..2),(0,1,2,3,3))) {
        Set-Content -LiteralPath $log -Value ($sample[$data] + @('invalid')) -Encoding ASCII
        $json = $summary.Invoke($null,$null)
        $row = $json | ConvertFrom-Json
        if ($json.Contains('private-fixture') -or $row.tokens -ne 10 -or $row.input -ne 8 -or $row.output -ne 2 -or $row.messages -ne 1 -or $row.model -ne 'sample-1') { throw 'Aggregation failed' }
    }
    $bytes = $assembly.GetType('Activity').GetField('bytesRead')
    $unchanged=$summary.Invoke($null,$null)
    if ($unchanged -ne $json -or $bytes.GetValue($null) -ne 0) { throw 'Unchanged log reread' }
    $extra = $sample[3].Replace('example','second')
    [IO.File]::AppendAllText($log,$extra.Substring(0,40))
    if ($summary.Invoke($null,$null) -ne $json) { throw 'Counted incomplete record' }
    [IO.File]::AppendAllText($log,$extra.Substring(40)+"`n")
    $row = $summary.Invoke($null,$null) | ConvertFrom-Json
    if ($row.tokens -ne 20 -or $row.input -ne 16 -or $row.model -ne 'sample-1' -or $bytes.GetValue($null) -ne ($extra.Length+1)) { throw 'Tail read failed' }
    [IO.File]::AppendAllText($log,$extra+"`n")
    $row = $summary.Invoke($null,$null) | ConvertFrom-Json
    if ($row.tokens -ne 20 -or $bytes.GetValue($null) -ne ($extra.Length+1)) { throw 'Duplicate tail' }
    $sessions=Join-Path $fixture 'sessions'
    New-Item -ItemType Directory -Path $sessions | Out-Null
    $moved=Join-Path $sessions 'rollout-sample.jsonl'
    Move-Item -LiteralPath $log -Destination $moved
    $row=$summary.Invoke($null,$null) | ConvertFrom-Json
    if ($row.tokens -ne 20 -or $bytes.GetValue($null) -ne 0) { throw 'Moved file reread' }
    Move-Item -LiteralPath $moved -Destination $log
    Remove-Item -LiteralPath $sessions
    Set-Content -LiteralPath $log -Value $sample[0..2] -Encoding ASCII
    $row=$summary.Invoke($null,$null) | ConvertFrom-Json
    if ($row.tokens -ne 10) { throw 'Truncation failed' }
    Add-Content -LiteralPath $log -Value ($sample[2].Replace(':10}',':15}').Replace(':8,',':13,')) -Encoding ASCII
    $row=$summary.Invoke($null,$null) | ConvertFrom-Json
    if ($row.tokens -ne 15 -or $row.input -ne 13) { throw 'Cumulative delta failed' }
    'Empty home, archive move, legacy, partial, truncation, duplicate and incremental reads passed'
} finally {
    $env:CODEX_HOME = $savedHome
    if (Test-Path -LiteralPath $log) { Remove-Item -LiteralPath $log }
    if (Test-Path -LiteralPath $logDir) { Remove-Item -LiteralPath $logDir }
    if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture }
}
$setup = $type.GetConstructors($flags)[0].Invoke([object[]]@($local.ToString(),$desktop.ToString(),$programs.ToString(),$exe.ToString()))
$install = $type.GetMethod('Install',$flags)
$remove = $type.GetMethod('Remove',$flags)
$shell = New-Object -ComObject WScript.Shell
$install.Invoke($setup,$null)
$petFolder=Join-Path (Split-Path $launcher) 'Pet'
$petFile=Join-Path $petFolder 'pet.json'
$petDoc=Join-Path $petFolder 'PET.md'
if (!(Test-Path -LiteralPath $petDoc) -or !(Get-Content $petFile -Raw -Encoding UTF8 | ConvertFrom-Json).frames.idle) { throw 'Pet template missing' }
Set-Content -LiteralPath $petFile -Value '{"speed":17}' -Encoding ASCII
$install.Invoke($setup,$null)
if ((Get-Content $petFile | ConvertFrom-Json).speed -ne 17) { throw 'Pet overwritten' }
if ((Get-FileHash $launcher).Hash -ne (Get-FileHash $exe).Hash) { throw 'Installed binary mismatch' }
$links = @(Get-ChildItem -LiteralPath $desktop,$programs -Filter '*.lnk')
if ($links.Count -ne 3) { throw 'Shortcut count mismatch' }
foreach ($link in $links) {
    $entry = $shell.CreateShortcut($link.FullName)
    $expectedAction = if ($link.Name -like '*Restore*') { '/restore' } else { '/launch' }
    if ($entry.TargetPath -ne $launcher -or $entry.Arguments -ne $expectedAction) { throw 'Unexpected link' }
}
'Install and update passed'
$other = Join-Path $desktop 'Axolotl Skin.lnk'
$original = $shell.CreateShortcut($other)
$original.TargetPath = Join-Path $env:SystemRoot 'explorer.exe'
$original.Save()
$blocked = $false
try { $install.Invoke($setup,$null) } catch { $blocked = $true }
if (-not $blocked) { throw 'Shortcut collision was not rejected' }
$marker = Join-Path (Split-Path $launcher) 'keep.txt'
Set-Content -LiteralPath $marker -Value 'test'
$remove.Invoke($setup,$null)
if ((Test-Path $launcher) -or (Get-ChildItem $programs) -or !(Test-Path $marker) -or !(Test-Path $other)) { throw 'Uninstall failed' }
if (!(Test-Path -LiteralPath $petFile)) { throw 'Pet removed' }
Remove-Item -LiteralPath $other,$marker,$petFile,$petDoc
Remove-Item -LiteralPath $petFolder
$remove.Invoke($setup,$null)
Remove-Item -LiteralPath $desktop,$programs,$local
Remove-Item -LiteralPath $root
'Collision and uninstall passed'
$desktopType = $assembly.GetType('Desktop')
$check = $desktopType.GetMethod('Check',[Reflection.BindingFlags]'Static,NonPublic')
$check.Invoke($null,@('check'))
if ($Live) {
    if ($check.Invoke($null,@('restore')) -ne 'online') { throw 'Start the themed client first.' }
    $apply = $desktopType.GetMethod('Apply',[Reflection.BindingFlags]'Static,NonPublic')
    foreach ($restore in @($true,$false)) {
        $task = $apply.Invoke($null,@($restore))
        $count = $task.GetAwaiter().GetResult()
        if ($count -lt 1) { throw 'Missing renderer' }
        "Restore=$restore windows=$count"
    }
}
