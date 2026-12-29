param(
    [string]$Game=(Join-Path $PSScriptRoot '../Intermediate-people/Stage022/Windows/RedlineValley.exe'),
    [switch]$Ultra, [switch]$Bench, [switch]$Tour
)
$ErrorActionPreference='Stop'
$exe=(Resolve-Path -LiteralPath $Game).Path
$dir=(Join-Path $env:TEMP ('RV-Render-'+[guid]::NewGuid().ToString('N'))).Replace('\','/')
New-Item -ItemType Directory -Path $dir | Out-Null
Write-Output "Reports in $dir"
$quality=if($Ultra){3}else{2}
function Invoke-RenderCheck([string]$options){
    $common="-windowed -ForceRes -ResX=1920 -ResY=1080 -nosplash -AudioMixer -unattended -save=""$dir/test.json"" -traffic=3 -graphics=$quality -fixedres -upscale=0 -tod=1"
    $app=Start-Process -FilePath $exe -ArgumentList "$common $options" -WindowStyle Hidden -PassThru
    if(!$app.WaitForExit(300000) -or $app.ExitCode -ne 0){throw 'Render test failed'}
}
if($Tour){
    $frames=@('dry 150 chase 1 2 car=suv sky=0','overcast 150 chase 1 2 sky=1','drizzle 150 chase 1 2 sky=2','storm 150 chase 1 2 sky=3','mist 150 chase 1 2 sky=5','snow 150 chase 1 2 sky=6','thunder 150 chase 1 2 sky=7','cabin 150 inside 1 2 sky=3','night 150 chase 4 2 sky=3','rotors 150 chase 4 2 sky=0 heat=121,.4,895 signal=-1','town 0 roam4 1 3 sky=3 ghat=sawantwadi.up')
    Set-Content -LiteralPath "$dir/tour.txt" -Value $frames -Encoding ascii
    Invoke-RenderCheck "-ghat=amboli.up -tour=""$dir/tour.txt"""
    foreach($frame in $frames){
        $name=$frame.Split(' ')[0]
        if(!(Test-Path "$dir/$name.png")){throw "Missing $name"}
    }
    Write-Output '11 captures saved'
}
if($Bench){
    foreach($scene in @('day','rain')){
        $opt=if($scene -eq 'day'){'-weather=0'}else{'-inside -weather=3'}
        Invoke-RenderCheck "-drive -auto -at=1090 -ghat=sawantwadi.up -bench=""$dir/$scene.txt"" -for=30 $opt"
        $stats=Get-Content "$dir/$scene.txt" -Raw
        Write-Output "$scene $stats"
        if($stats -notmatch 'audio playing 1'){throw 'Check audio'}
    }
}
