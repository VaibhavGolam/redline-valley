# Reproducible shipping-build tests. Every run has its own profile and output.
param(
    [string]$Game = (Join-Path $PSScriptRoot '..\Build\Windows\RedlineValley.exe'),
    [switch]$Tour, [switch]$Benchmark, [switch]$SkipRoads,
    [switch]$WithAudio, [switch]$Paced, [ValidateRange(0,3)][int]$Traffic=2
)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath $Game).Path
$dir = (Join-Path $env:TEMP ('RV-City-' + [Guid]::NewGuid().ToString('N'))).Replace('\','/')
New-Item -ItemType Directory -Path $dir | Out-Null
Write-Output "Reports in $dir"
function Invoke-CityCheck([string]$options) {
    $sound = if ($WithAudio) { '-AudioMixer' } else { '-nosound' }
    $pace = if ($Paced) { '-paced' } else { '' }
    $common = "-windowed -ForceRes -ResX=1920 -ResY=1080 -nosplash $sound $pace -unattended -save=`"$dir/test.json`" -at=1090 -ghat=sawantwadi.up -graphics=2 -traffic=$Traffic -fixedres -tod=1"
    $app = Start-Process -FilePath $exe -ArgumentList "$common $options" -WindowStyle Hidden -PassThru
    if (!$app.WaitForExit(240000)) { throw 'Game did not exit within 4 minutes' }
    if ($app.ExitCode -ne 0) { throw "Game exited with $($app.ExitCode)" }
}
if (!$SkipRoads) {
    Invoke-CityCheck "-rvroads=`"$dir/roads.txt`" -checkcity"
    $report = Get-Content -LiteralPath "$dir/roads.txt"
    $gps = Get-Content -LiteralPath "$dir/roads.txt.gps" -Raw
    $report | Select-String 'wander:|places:'
    Write-Output $gps
    Write-Output "Completed runs $(($report | Select-String ' done ').Count) / 72"
    if (($report | Select-String ' done ').Count -ne 72 -or
        ($report | Select-String 'places: 12 of 12 right').Count -ne 2 -or
        ($report | Select-String 'wander: .*, 0 drives with a fault').Count -ne 2 -or
        ($report | Select-String 'sawantwadi\.(up|down) +\w+ .*done ').Count -ne 8 -or
        $gps -notmatch '144 of 144 place routes, 51 of 51 streets connected') { throw 'Road or navigation check failed' }
}
if ($Tour) {
    Set-Content -LiteralPath "$dir/tour.txt" -Encoding ascii -Value @(
        'home 0 title 1 2 sky=0','races 0 races 1 1','network 0 network 1 1','gate 0 gate 1 1','route 0 gps4 1 3 sky=0','map 0 placed3 1 1','stand 0 roam2 1 3 sky=0',
        'night 0 roam4 4 2 sky=0','monsoon 0 roam7 1 3 sky=3','market 0 roam4 1 3 sky=0','audio 0 settings1 1 1',
        'pass 65 chase 1 2 sky=0 ghat=amboli.up car=sedan','next 0 gate 1 1','reverse 0 gate 1 1 ghat=karul.down',
        'connected 0 connect 1 7','sliding 0 driftattack 1 1','clean 0 cleanrace 1 1'
    )
    Invoke-CityCheck "-tour=`"$dir/tour.txt`""
    if ((Get-ChildItem -LiteralPath $dir -Filter '*.png').Count -ne 17) { throw 'Missing tour screenshots' }
}
if ($Benchmark) {
    foreach ($scene in @('day','rain')) {
        $opt = if ($scene -eq 'day') { '-weather=0' } else { '-inside -weather=3' }
        Invoke-CityCheck "-drive -auto -bench=`"$dir/$scene.txt`" -for=30 $opt"
        $stats=Get-Content -LiteralPath "$dir/$scene.txt" -Raw
        Write-Output "$scene  $stats"
        if ($WithAudio -and ($stats -notmatch 'audio playing 1, 10ms blocks (\d+)' -or [int]$Matches[1] -lt 2700)) {
            throw 'Expected active engine audio throughout the benchmark'
        }
    }
}
