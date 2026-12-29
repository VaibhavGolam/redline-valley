# Run in PowerShell from Unreal. All build output is isolated from Build/Windows.
param([switch]$Art,[switch]$Verify,[switch]$SkipCook)
$ErrorActionPreference='Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
New-Item -ItemType Directory -Force Intermediate-people | Out-Null
if($Art){
    if($SkipCook){throw 'Recook after content changes'}
    $PSNativeCommandArgumentPassing='Legacy'
$ErrorActionPreference='Stop'
$p=(Resolve-Path RedlineValley/RedlineValley.uproject).Path
$script=(Resolve-Path RedlineValley/Tools/graphics022.py).Path.Replace('\','/')
& "$env:USERPROFILE/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $p -run=pythonscript "-script=`"$script`"" -rvmaterialsonly -rv022 -AllowCommandletRendering -unattended -nop4 -nosplash -NoSound -stdout -FullStdOutLogOutput *> Intermediate-people/graphics022.log
$code=$LASTEXITCODE
Get-Content Intermediate-people/graphics022.log -Tail 6
if($code){throw 'Nanite or Niagara failed'}
$ErrorActionPreference='Stop'
$p=(Resolve-Path RedlineValley/RedlineValley.uproject).Path
$script=(Resolve-Path RedlineValley/Tools/setup_content.py).Path.Replace('\','/')
& "$env:USERPROFILE/Epic Games/UE_5.9/Engine/Binaries/Win64/UnrealEditor-Cmd.exe" $p -run=pythonscript "-script=`"$script`"" -rvmaterialsonly -rv022 -AllowCommandletRendering -unattended -nop4 -nosplash -NoSound -stdout -FullStdOutLogOutput *> Intermediate-people/material022.log
$code=$LASTEXITCODE
Get-Content Intermediate-people/material022.log -Tail 6
if ($code){throw 'Material update failed'}
    if (Select-String -Path Intermediate-people/material022.log -Pattern 'Failed to compile Material|Redline problem:'){throw 'Review material compiler errors'}
}
$ErrorActionPreference='Stop'
$ue="$env:USERPROFILE/Epic Games/UE_5.9/Engine/Build/BatchFiles"
$p=(Resolve-Path -LiteralPath 'RedlineValley/RedlineValley.uproject').Path
$out=Join-Path (Resolve-Path Intermediate-people) 'Stage022'
$cook=if($SkipCook){'-skipcook'}else{'-cook'}
& "$ue/RunUAT.bat" BuildCookRun "-project=$p" -noP4 -platform=Win64 -clientconfig=Shipping -build $cook -stage -pak -iostore -archive "-archivedirectory=$out" -utf8output -unattended -prereqs *> Intermediate-people/city022.log
$code=$LASTEXITCODE
Get-Content Intermediate-people/city022.log -Tail 7
if ($code) {throw 'Windows build failed'}
if($Verify) {
    ./tools/Test-Graphics.ps1 -Tour -Bench
    ./tools/Test-Graphics.ps1 -Tour -Bench -Ultra
}
} finally { Pop-Location }

