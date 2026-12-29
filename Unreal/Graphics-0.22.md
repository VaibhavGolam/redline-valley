# Redline Valley • 0.22 graphics integration

## Architecture and ownership

Open RedlineValley/RedlineValley.uproject with UE 5.9 on Windows. Keep Maps/Amboli as the startup map. RVWorld, RVTrack and the town systems assemble and stream the routes at runtime. The shipped road, vehicle and town meshes include procedural sections. They do not become Nanite assets by flipping a project flag and may have incomplete representation in software Lumen. Preserve the existing sky capture, inset car shadows, mirror budget, mesh batching, weather controller, collision and navigation data.

All C++ filenames below live under RedlineValley/Source/RedlineValley. Content paths beginning with /Game map to RedlineValley/Content. SourceArt/ground already supplies 2048 px asphalt albedo, packed surface maps, normals, rock and leafy grass. Preserve the existing sRGB albedo, linear masks and normal-map compression. For future scans, author a 4K hero texture only where a 2K texel-density comparison shows a benefit. Check mip streaming in fast corners.

## Renderer

RedlineValley/Config/DefaultEngine.ini is the source-controlled Engine.ini. Use that file instead of editing generated Saved/Config/Windows/Engine.ini. DefaultGraphicsRHI_DX12, PCD3D_SM6, r.AllowStaticLighting=False, r.GenerateMeshDistanceFields=True, r.Nanite.ProjectEnabled=True and r.RayTracing=False require an editor restart and shader cook. Keep the GPU skin cache off for this software tracing path. The default is the High-compatible path. RVCar.cpp SetGraphics overrides console values at runtime and RVCarMenu.cpp ApplyOptions applies the selected resolution and upscaler. Use Auto scale and TSR in Video. Motion blur remains optional. The actual project file contains the full configuration.

For a Development build or editor console, select Ultra in the menu first so the cloud component is activated. Enter one line at a time. Shipping uses the menu and startup arguments instead of a developer console.

    r.AntiAliasingMethod 4
    r.ScreenPercentage 75
    r.TSR.History.ScreenPercentage 100
    r.DynamicGlobalIlluminationMethod 1
    r.ReflectionMethod 1
    r.Lumen.HardwareRayTracing 0
    r.Lumen.ScreenProbeGather.DownsampleFactor 32
    r.Lumen.Reflections.DownsampleFactor 2
    r.Shadow.Virtual.Enable 1
    r.Shadow.Virtual.MaxPhysicalPages 2048
    r.Shadow.Virtual.ResolutionLodBiasDirectional 0
    r.Streaming.PoolSize 1650
    r.MaxAnisotropy 16
    r.AmbientOcclusionLevels 3
    r.ContactShadows 1
    r.VolumetricFog.GridPixelSize 12
    r.VolumetricFog.GridSizeZ 80

Switch to High for the lower-cost profile. This switches off the volumetric cloud layer and keeps the existing sky artwork. Fog density and volumetric fog activation are weather driven. For comparison use

    r.DynamicGlobalIlluminationMethod 0
    r.ReflectionMethod 2
    r.SSR.Quality 2
    r.SSR.HalfResSceneColor 1
    r.Shadow.Virtual.Enable 0
    r.Shadow.CSM.MaxCascades 3
    r.Shadow.MaxCSMResolution 2048
    r.AmbientOcclusionLevels 2
    r.ScreenPercentage 85
    r.Streaming.PoolSize 1400

Software Lumen supplies indirect shadowing. Do not assume SSAO stacks with it. Check in Lighting Only, Lumen Scene, Mesh Distance Fields, Nanite Overview and Virtual Shadow Map cache views. Profile with stat unit, stat gpu, stat streaming, stat RHI, stat Niagara and ProfileGPU. At 60 FPS budget 16.67 ms per frame and check frame spikes as well as averages. On 6 GB VRAM guard against page overflow, oversubscribed texture pools and extra scene captures. Disable the console override or restart before comparing in-game settings.

## Roads and weather

The project material generator is RedlineValley/Tools/setup_content.py. Edit it first so regenerated materials match. /Game/RV/Materials/M_RV_Road uses metres across and along the road in UV0. Red vertex colour selects solid centre lines and blue suppresses paint. World-space 2.56 m and 10.24 m asphalt samples break up repetition. A near-field normal, filtered cracks, repairs and wheel channels shape the road. The dry roughness range is 0.62–0.95, damp film targets 0.105–0.235, and low puddles approach 0.058. Normal strength drops in water. Raindrop rings fade between 12 and 34 m. The existing skid ribbon system follows the contact patches. MI_RV_Asphalt exposes Aggregate and PuddleDepth. Start at 1 and compare 0.7 to 1.2. Keep asphalt nonmetallic.

In a level Blueprint, on BeginPlay get Actor of Class RVWorld and save the result as WeatherWorld. On a weather selection event check IsValid and call Transition Weather on that reference. Set bNow false for a live transition. Use IDs 0 clear, 1 overcast, 2 light rain, 3 monsoon, 4 changing, 5 fog, 6 snow, 7 thunderstorm. For a material preview use three buttons that call Set Road Film with 0, 0.5 and 1. Pass -1 to resume weather control. Road Film returns the smoothed value. The preview override affects grip too, so keep it out of multiplayer. Do not write directly to MPC_RV every tick in Blueprint. RVWorld owns Wet, Rain and Snow. Snow is a visual winter preset with wet grip and melting coverage. There is no separate ice or deep-snow tyre simulation. Sky, sunlight, fog, delayed thunder and the day cycle use the existing clock.

## Vehicle and effects

M_RV_Paint keeps the livery, vinyl and four damage inputs. Coat roughness responds to the wetness collection and RoadGrime scalar. RVCar applies grime to player body paint and resets it at drive start. M_RV_Glass uses per-pixel translucent lighting with a Fresnel tint. Existing cabin gauges, steering and dashboard objects remain attached to their original mounts. RVCarModel splits lamps by side. Comma and period toggle the amber override on existing lamps. Disc heat is an emissive annulus inside the rotating wheel above 460 C. Test with a wheel with open spokes. RVCarStage deforms the panels from factory vertices. M_RV_Tyre displaces the four spinning wheel meshes in the vertex shader. The lower 2.3% of the measured radius flattens against the ground and the sidewall expands up to 4.9 mm. This is visual deformation using world up. It does not follow bank angle, load or tyre pressure. Collision shapes and the handling model stay unchanged.

RVEffects retains pooled batched smoke, dirt, flames and skid geometry. The rain and snow quads are moved by the GPU. Water spray remains the existing dedicated shader. /Game/RV/FX/NS_Impact is the Niagara burst for player impacts. In the Niagara editor check the renderer and local axes on a barrier strike. For further art direction use a one-shot emitter, a 12–24 particle burst, warm additive elongated sprites with velocity alignment, lifetime 0.08–0.28 seconds and fixed bounds of 3 m. Test before enabling particle collision. Do not duplicate the spawn in Blueprint. RVCar handles pooling and cooldown. Camera shake stays coupled to impact force and speed blur to the existing player preference. RVSynth uses filtered noise for tyre roll, wind and wet hiss alongside its engine, thunder, cabin and rain mix.

## Future world authoring workflow

This section is an editor workflow for expanding scenery. The live map retains its runtime streaming system.

1. Create an isolated Open World authoring map in a development copy. Enable World Partition streaming and One File Per Actor. Keep it out of the shipping map list. Register a streaming source on a test car. Start with 256 m cells and a 768 m load radius. Drive the fastest car across cell boundaries and record IO before tuning.
2. Export the existing road centreline, longitudinal grade, widths, tunnel portals, town junctions and bridge spans from the route data. Match centimetres, origin and up axis. Use these splines as guides. Preserve the driving mesh as the surface of record.
3. For each 2.016 km tile, use a 2017 × 2017 16-bit heightfield with 100 cm XY scale, 63 quads per section, 2 × 2 sections per component and 16 × 16 components. Calibrate Z scale to the elevation range in cm divided by 512. Offset the mean to the measured road elevation. Use non-destructive Landscape edit layers for cuts and embankments. Mask terrain under tunnels and avoid filling bridge spans.
4. Blend grass, soil and aggregate using landscape weights, use slope-driven triplanar basalt on cuts, and share MPC_RV for wetness and snow. Check mismatches at the seam in wireframe, in rain, and under headlights. Bake only approved background elements.
5. Enable PCG in the authoring project. Build a graph from Get Landscape Data → Surface Sampler → slope and altitude filters → Difference against buffered road, junction, building and water splines → seeded Transform Points → Static Mesh Spawner. Use separate canopy, shrub, rock and verge passes. Keep shoulders, signs, sightlines and junctions clear. Bake to partitioned instances. Exclude duplicated runtime spawns.
6. Use Nanite on opaque rock clusters, detailed facades, bridge piers and tunnel shells. Retain tiers and distance culling for alpha-heavy foliage, animated geometry and thin railings. Assemble modular shops, pitched roofs, signs, sidewalks, culverts, hazard stripes and reflective studs with shared trims. Keep lighting movable and keep headlight shadow ranges short. Profile WPO shadow invalidation before increasing forest density.
7. Generate HLODs for static blocks and distant towns, keep lights and gameplay actors separate, then test both directions at speed, day/night, heavy rain, cockpit, mirrors and multiplayer. Export proven assets back into the runtime route streamer in small batches. A full partition conversion requires validating the game mode and save positions separately.

References from Epic
- [Lumen performance](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-performance-guide-for-unreal-engine)
- [Nanite](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)
- [Virtual Shadows](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine)
- [TSR](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine)
- [World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine)
- [Landscape](https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-overview)


## Reproduce and verify on this PC

From a PowerShell prompt in the Unreal directory, with the editor closed, use

    .\tools\Build-Graphics.ps1 -Art -Verify

This uses the installed UE 5.9 binary engine at $env:USERPROFILE/Epic Games/UE_5.9. On a fresh checkout first compile RedlineValleyEditor Win64 Development and create Intermediate-people. The art step calls Tools/graphics022.py to enable the ten static rock assets and create NS_Impact, then Tools/setup_content.py with -rvmaterialsonly -rv022. The next step invokes BuildCookRun for Win64 Shipping DX12 SM6 and archives to Intermediate-people/Stage022/Windows. Logs are graphics022.log, material022.log and city022.log in Intermediate-people. Run again without -Art for changes already saved to Content. Use -SkipCook only for code-only iterations after a successful cook. Run the staged game independently with

    .\Intermediate-people\Stage022\Windows\RedlineValley.exe -drive -ghat=amboli.up -graphics=2 -upscale=0 -weather=3 -traffic=3 -AudioMixer -ResX=1920 -ResY=1080 -windowed -ForceRes -fixedres -save="$env:TEMP/RV022-test.json"

Run either group independently with

    .\tools\Test-Graphics.ps1 -Tour -Bench
    .\tools\Test-Graphics.ps1 -Tour -Bench -Ultra

Each test writes to a unique temporary folder. Review the eleven PNGs, including the cockpit, snow, rainy night and fog, and compare day.txt and rain.txt. The .renderer files beside each report record the active console variables and adapter. The two runs use the same output resolution with the preset render scales. For identical internal resolutions set Scale manually on both and benchmark separately. Check for default grey checkerboards, black paint, excessive fog, water inside tunnels, missing geometry, and shadow crawling. Verify inputs, transition pacing, signal cancellation, sparks, panel damage and tyre behaviour in a manual drive. A still screenshot cannot verify temporal effects. Re-run the existing road and private room tests before distributing.

## Blueprint hooks

To preview weather from the Level Blueprint, add a custom event named PreviewWeather with one integer Preset input. Drag from its execution pin into Get Actor Of Class, choose RVWorld, then feed the Return Value to Is Valid. From the valid pin, call Transition Weather with Return Value as Target and Preset from the event. Leave bNow unchecked. Bind the event to the chosen UMG button OnClicked. Repeat with a float PreviewFilm input connected to Set Road Film. The existing C++ menus already call the controller, so these sample buttons are for art review only. For a new Blueprint-only display sample Road Film with a 0.2 s timer and pass the float to Set Percent on a progress bar. Remove the timer in EndPlay.

## Windows measurements on the RTX 4050 Laptop GPU

The release captures, frame reports and renderer values are under Build/Previews/0.22.0. Compare each column vertically. Each value is average FPS / slowest 1% FPS / longest frame in ms.

| Build and preset | Dry chase | Monsoon cockpit |
| --- | --- | --- |
| 0.21.1 High | 139.0 / 93.7 / 16.2 | 121.0 / 73.0 / 16.9 |
| 0.22 High | 113.9 / 69.6 / 23.7 | 84.5 / 51.1 / 22.0 |
| 0.22 Ultra | 103.1 / 66.2 / 19.2 | 83.4 / 45.5 / 30.9 |

These are individual 30-second automated runs on sawantwadi.up starting at 1090 m with traffic 3, 1920 × 1080 output and audio enabled. High used 85% internal scale and Ultra used 75% in 0.22. No audio queue empties were observed. None of the measured frames exceeded 33.33 ms. Both new presets dipped below 60 FPS in rain. These runs do not establish sustained performance across a full race, multiplayer, high-speed streaming or every weather transition.

To repeat using the installed package from the Unreal folder in PowerShell, run

    .\tools\Test-Graphics.ps1 -Game .\Build\Windows\RedlineValley.exe -Tour -Bench
    .\tools\Test-Graphics.ps1 -Game .\Build\Windows\RedlineValley.exe -Tour -Bench -Ultra
