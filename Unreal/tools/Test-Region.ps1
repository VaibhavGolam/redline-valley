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
 $shots=@('sawantwadi 900 valley9 1 3 sky=0','market -61 valley0nav 1 2 sky=0','amboli -16 valley1 1 2 sky=0','summit -25 valley2 1 2 sky=0','bypass -22 valley3 1 2 sky=0','heights -16 valley4nav 1 2 sky=3','pophali -12 valley5 1 2 sky=0','mulshi -12 valley6 1 2 sky=0','climb 8920 valley9 1 2 sky=0','side 15300156 valley9 1 2 sky=0','zoom 100 valley1zoom 1 2 sky=0','atlas 150 valley3atlas 1 2 sky=0','end 105100 valley9 1 2 sky=0')
 Set-Content "$dir/tour.txt" -Encoding ascii -Value $shots
 Invoke-RegionCheck "-tour=""$dir/tour.txt"""
 if((Get-ChildItem $dir -Filter '*.png').Count -ne $shots.Count){throw 'Incomplete regional tour'}
}
if(!$SkipDrive){
 $gps=Get-Content "$dir/roads.txt.gps" -Raw
 Write-Output $gps
 if($gps -notmatch '(\d+) of \1 regional routes, seam 200.0 m' -or $gps -notmatch '149 of 149 streets connected'){throw 'Regional GPS check failed'}
 $report=Get-Content "$dir/roads.txt" -Raw
 if($report -notmatch '149 drives, .* 0 drives with a fault' -or $report -notmatch 'Wrap 1: S=[0-9]\.' -or $report -notmatch 'Wrap -1: S=10511\d\.' -or $report -match 'finished 1'){throw 'Regional drive check failed'}
}