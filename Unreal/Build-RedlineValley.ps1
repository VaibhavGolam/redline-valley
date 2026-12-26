# Builds Redline Valley (Unreal) into a folder with RedlineValley.exe.
#   powershell -ExecutionPolicy Bypass -File Unreal\Build-RedlineValley.ps1
# Steps: export data from the web game -> compile C++ -> create materials and map -> cook and package.
param(
  [switch]$SkipExport,
  [switch]$SkipSetup,
  [switch]$SkipPackage,
  [string]$EnginePath,
  [ValidateSet('Development', 'Shipping')][string]$Config = 'Shipping'
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$gamedev = Split-Path -Parent $here
$project = Join-Path $here 'RedlineValley\RedlineValley.uproject'
$out = Join-Path $here 'Build'

function Find-Engine {
  if ($EnginePath) { return $EnginePath }
  foreach ($ver in '5.9', '5.8', '5.7') {
    foreach ($key in "HKLM:\SOFTWARE\EpicGames\Unreal Engine\$ver", "HKLM:\SOFTWARE\WOW6432Node\EpicGames\Unreal Engine\$ver") {
      $dir = (Get-ItemProperty $key -ErrorAction SilentlyContinue).InstalledDirectory
      if ($dir -and (Test-Path "$dir\Engine\Build\BatchFiles\RunUAT.bat")) { return $dir }
    }
    foreach ($dir in "$env:USERPROFILE\Epic Games\UE_$ver", "$env:ProgramFiles\Epic Games\UE_$ver", "D:\Epic Games\UE_$ver", "E:\Epic Games\UE_$ver") {
      if (Test-Path "$dir\Engine\Build\BatchFiles\RunUAT.bat") { return $dir }
    }
  }
  throw 'Unreal Engine 5.7+ not found. Pass -EnginePath "<folder containing Engine>".'
}

$ue = Find-Engine
Write-Host "Unreal Engine: $ue"

if (-not $SkipExport) {
  Push-Location $gamedev
  try {
    node Unreal/tools/export-track.mjs; if ($LASTEXITCODE) { throw 'Track export failed' }
    node Unreal/tools/export-town.mjs; if ($LASTEXITCODE) { throw 'Town export failed' }
    node Unreal/tools/export-buildings.mjs; if ($LASTEXITCODE) { throw 'Town building export failed' }
    node Unreal/tools/export-vehicles.mjs; if ($LASTEXITCODE) { throw 'Car export failed' }
  } finally { Pop-Location }
}

Write-Host '== Compiling the editor module'
& "$ue\Engine\Build\BatchFiles\Build.bat" RedlineValleyEditor Win64 Development "-Project=$project" -WaitMutex -NoHotReloadFromIDE
if ($LASTEXITCODE) { throw "Editor build failed ($LASTEXITCODE)" }

if (-not $SkipSetup) {
  Write-Host '== Creating materials and map'
  # Forward slashes: Unreal's parser eats backslash sequences like \07 in "C:\Vaibhav\07 Games".
  $script = (Join-Path $here 'RedlineValley\Tools\setup_content.py').Replace('\', '/')
  & "$ue\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" $project -run=pythonscript "-script=`"$script`"" -AllowCommandletRendering -unattended -nop4 -nosplash -NoSound -stdout -FullStdOutLogOutput
  if ($LASTEXITCODE) { throw "Content setup failed ($LASTEXITCODE)" }
}

if ($SkipPackage) { Write-Host '== Skipping packaging'; return }
# Files from the previous version would otherwise stay in the folder.
foreach ($old in 'Engine', 'RedlineValley\Binaries', 'RedlineValley\Content') {
  $path = Join-Path $out "Windows\$old"
  if (Test-Path $path) { Remove-Item $path -Recurse -Force }
}
Write-Host "== Cooking and packaging ($Config)"
& "$ue\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun "-project=$project" -noP4 -platform=Win64 "-clientconfig=$Config" -build -cook -stage -pak -iostore -archive "-archivedirectory=$out" -utf8output -unattended -prereqs
if ($LASTEXITCODE) { throw "Packaging failed ($LASTEXITCODE)" }

# Files the engine adds that the game never uses: debug layers for graphics programmers, the ARM installer, debug symbols.
$game = Join-Path $out 'Windows'
foreach ($extra in 'Engine\Binaries\ThirdParty\Vulkan', 'Engine\Extras\GPUDumpViewer', 'Engine\Extras\Redist\en-us\vc_redist.arm64.exe', 'RedlineValley\Binaries\Win64\D3D12\x64\d3d12SDKLayers.dll') {
  $path = Join-Path $game $extra
  if (Test-Path $path) { Remove-Item $path -Recurse -Force }
}
Get-ChildItem $game -Recurse -File -Include *.pdb, Manifest_*.txt | Remove-Item -Force

Copy-Item (Join-Path $here 'READ ME FIRST.txt') $game -Force
$exe = Get-ChildItem $out -Recurse -Filter RedlineValley.exe | Select-Object -First 1
Write-Host "== Done: $($exe.FullName)"
