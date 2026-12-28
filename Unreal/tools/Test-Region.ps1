# Shipping checks use a disposable profile, never the player's save.
param([string]$Game=(Join-Path $PSScriptRoot '../Build/Windows/RedlineValley.exe'),[switch]$SkipDrive,[switch]$SkipTour)
$ErrorActionPreference='Stop'
$exe=(Resolve-Path -LiteralPath $Game).Path
$dir=(Join-Path $env:TEMP ('RV-Region-'+[guid]::NewGuid().ToString('N'))).Replace('\','/')
New-Item -ItemType Directory -Path $dir | Out-Null
Write-Output "Reports in $dir"
function Invoke-RegionCheck([string]$options) {
 $common="-rvregion -AudioMixer -windowed -ForceRes -ResX=1920 -ResY=1080 -nosplash -paced -unattended -save=""$dir/check.json"" -graphics=2 -traffic=3 -fixedres -tod=1 -ghat=sawantwadi.up"
 $app=Start-Process -FilePath $exe -ArgumentList "$common $options" -WindowStyle Hidden -PassThru
 if(!$app.WaitForExit(360000)){throw 'Runtime exceeded six minutes'}
 if($app.ExitCode -ne 0){throw "Exit $($app.ExitCode)"}
}
if(!$SkipDrive){
 Invoke-RegionCheck "-rvroads=""$dir/roads.txt"""
 Get-Content "$dir/roads.txt" -First 6
}
if(!$SkipTour){
 $shots=@('dry 7250 valley9 1 2 sky=0','rain 7250 valley9 1 2 sky=3','pump 44700004 valley9 1 2 sky=0','offer -18 valley0 1 2 sky=0','bump 10 valley0bump 1 1 sky=0','pass 10 valley0pass 1 3 sky=0','block 10 valley0block 1 1 sky=0','grid 10 valley0sprint 1 2 sky=0','launch 10 valley0sprint 1 7 sky=0 speed=1','reverse 20 valley1backrun 1 2 sky=0','flag 10 valley0flag 1 2 sky=0','loss 10 valley5loss 1 2 sky=0','finish 30 valley1podium 1 2 sky=0','events 90 valley1events 1 2 sky=0')
 Set-Content "$dir/tour.txt" -Encoding ascii -Value $shots
 Invoke-RegionCheck "-tour=""$dir/tour.txt"""
 Get-ChildItem $dir -Filter '*.race' | ForEach-Object {Write-Output ($_.Name+' '+(Get-Content $_.FullName -Raw))}
 if((Get-Content "$dir/grid.race" -Raw) -notmatch 'cars=3 traffic=[1-9]' -or
    (Get-Content "$dir/bump.race" -Raw) -match 'damage=0.000' -or
    (Get-Content "$dir/pass.race" -Raw) -notmatch 'position=2 damage=0.000 lane=-' -or
    (Get-Content "$dir/finish.race" -Raw) -notmatch 'position=1' -or
    (Get-Content "$dir/loss.race" -Raw) -notmatch 'position=3'){throw 'Sprint traffic, contact, passing or result check failed'}
 if((Get-ChildItem $dir -Filter '*.png').Count -ne $shots.Count){throw 'Incomplete regional tour'}
}
if(!$SkipDrive){
 $gps=Get-Content "$dir/roads.txt.gps" -Raw
 Write-Output $gps
 if($gps -notmatch 'contact OK' -or $gps -notmatch '18 of 18 town sprints' -or $gps -notmatch '(\d+) of \1 regional routes, seam 200.0 m' -or $gps -notmatch '160 of 160 streets connected'){throw 'Regional GPS check failed'}
 $report=Get-Content "$dir/roads.txt" -Raw
 if($report -notmatch '160 drives, .* 0 drives with a fault' -or $report -notmatch 'Wrap 1: S=[0-9]\.' -or $report -notmatch 'Wrap -1: S=10511\d\.' -or $report -match 'finished 1'){throw 'Regional drive check failed'}
}