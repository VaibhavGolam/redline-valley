# Run against the installed Windows build. Each run uses a new test profile.
$ErrorActionPreference='Stop'
$dir=(Join-Path $env:TEMP ('Redline-Test-'+[Guid]::NewGuid().ToString('N'))).Replace('\','/')
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$game=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Build/Windows/RedlineValley.exe')).Path
Write-Output "Isolated test output $dir"
function Invoke-ValleyTest([string]$label,[string]$params){
 $app=Start-Process -FilePath $game -ArgumentList "-windowed -ResX=1920 -ResY=1080 -nosplash -nosound -unattended $params" -WindowStyle Hidden -PassThru
 if(!$app.WaitForExit(115000)){throw 'Timeout'}
 Write-Output "$label exit $($app.ExitCode)"
 if($app.ExitCode -ne 0){throw "Error launching $label"}
}
Invoke-ValleyTest 'stage' "-save=`"$dir/isolated.json`" -rv010test=`"$dir/stage.txt`""
Get-Content -LiteralPath "$dir/stage.txt"
Invoke-ValleyTest 'demo' "-save=`"$dir/stage.txt.test`" -auto -ghat=amboli.up -car=skynix -graphics=2 -traffic=0 -hazards=0 -tod=1 -weather=0 -rvtestprofile -rv010demo=`"$dir`""
Get-Content -LiteralPath "$dir/restore.txt"
Invoke-ValleyTest 'roads' "-save=`"$dir/isolated.json`" -rvroads=`"$dir/roads.txt`""
(Get-Content -LiteralPath "$dir/roads.txt"|Measure-Object).Count
Select-String -Path "$dir/roads.txt" -Pattern "STUCK" | ForEach-Object Line
$routes=Get-Content -LiteralPath "$dir/roads.txt"
if (($routes | Where-Object {$_ -match ' done '}).Count -ne 64 -or
    (Get-Content "$dir/restore.txt" -Raw).Trim() -ne 'PASS' -or
    (Select-String -Path "$dir/stage.txt" -Pattern 'FAIL') -or
    !(Test-Path -LiteralPath "$dir/finish.png")) { throw 'Check the isolated test results' }
Write-Output 'All automated checks passed.'
