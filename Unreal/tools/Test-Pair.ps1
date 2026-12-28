param([string]$Game='Unreal/Intermediate-people/Stage021/Windows/RedlineValley.exe',[switch]$SkipPair,[switch]$SkipCabins)
$ErrorActionPreference='Stop'
$exe=(Resolve-Path -LiteralPath $Game).Path
$dir=($env:TEMP+'/RV-Pair-'+[guid]::NewGuid().ToString('N')).Replace('\','/')
New-Item -Path $dir -ItemType Directory | Out-Null
Write-Output "Reports in $dir"
$common="-AudioMixer -windowed -ForceRes -ResX=1280 -ResY=720 -nosplash -paced -unattended -graphics=1 -fixedres -tod=1 -ghat=amboli.up"
if(!$SkipPair){
 $clients=@()
 foreach($peer in @('host','nearby')){
  $traffic=if($peer -eq 'host'){3}else{0}
  $p="$dir/$peer"
  New-Item -Path $p -ItemType Directory|Out-Null
  $options="$common -rvpair -auto -link=$peer -linkshots=""$p"" -save=""$p/test.json"" -traffic=$traffic"
  $clients+=Start-Process -FilePath $exe -ArgumentList $options -WindowStyle Hidden -PassThru
  Start-Sleep -Seconds 2
 }
 foreach($client in $clients){if(!$client.WaitForExit(200000) -or $client.ExitCode -ne 0){throw "Pair test failed"}}
 node "$PSScriptRoot/check-pair.mjs" $dir
 if($LASTEXITCODE){throw 'Pair data failed'}
}
if(!$SkipCabins){
 $fleet=Get-Content "$PSScriptRoot/../RedlineValley/Content/Data/Cars/fleet.json" -Raw|ConvertFrom-Json
 $i=0
 $shots=foreach($car in $fleet.cars){
  $choice=@(0,2,3,4,1)[$i%5]
  "$($car.id) 120 inside 1 1.2 car=$($car.id) build=4:$choice sky=0"
  $i++
 }
 Set-Content "$dir/tour.txt" -Encoding ascii -Value $shots
 $options="$common -tour=""$dir/tour.txt"" -save=""$dir/test.json"" -traffic=1"
 $client=Start-Process -FilePath $exe -ArgumentList $options -WindowStyle Hidden -PassThru
 if(!$client.WaitForExit(260000) -or $client.ExitCode -ne 0){throw 'Cockpit test failed'}
 if((Get-ChildItem -LiteralPath $dir -Filter '*.png').Count -ne $shots.Count){throw 'Missing cockpit views'}
 Write-Output "Verified $($shots.Count) cockpit captures"
}