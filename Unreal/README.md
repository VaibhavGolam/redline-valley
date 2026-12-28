# Redline Valley: Unreal Engine 5 version

## 0.17.0 Connected Konkan

Free Roam loads a closed region once. Race geometry and records stay separate. Run `node Unreal/tools/build-region.mjs` from the repository root to regenerate the road, town graph and elevation raster under Content/Data. The generator rotates the seven road traces, rescales their heights to meet the towns and joins them with cubic approach roads. Sawantwadi retains its local coordinates.

Use tools/Test-Region.ps1 to check the loop seam, run simulated street drives and capture each district with busy traffic and audio. Use tools/Test-City.ps1 to check race roads and Sawantwadi GPS separately.

## 0.16.0 Ghat Racing

Races and Free roam share seven shortened passes, the Gaganbawada double crossing and Sawantwadi City. See READ ME FIRST.txt for the loop. Free roam suggests a connecting pass by matching regional endpoint names. Each transition loads one terrain. Road samples retain their local coordinates and original heights. Stage records have a separate pass16 namespace. Multiplayer protocol 7 requires matching builds.

The default Konkan S uses the sedan asset ID to retain garage choices. Rebuild with node Unreal/tools/export-vehicles.mjs sedan from the repository root. Older version notes below are historical.

To play, open `Unreal/Build/Windows/RedlineValley.exe`. Keep the whole `Windows` folder together; the .exe needs the files beside it.

## 0.14.1 Frame pacing

Particle effects reuse quad buffers. Mirror captures and pedestrian mesh updates are staggered. The mixer skips preparation when its queue is full.

Run `./Unreal/tools/Test-City.ps1 -Benchmark -SkipRoads -Traffic 3 -WithAudio` from Gamedev for heavy traffic and audio verification. Add `-Paced` to include the normal frame limit. The benchmark logs long frames, active engine playback, generated 10 ms blocks and empty queue observations. Empty checks are sampled once per game tick and cannot detect every device dropout.

## 0.14.0 Sawantwadi Living City

- In free roam, G opens the navigation map. Click a road or choose a landmark to start guidance. F moves the car immediately, Delete clears a route. Directions are also available in Settings > Audio in English or Marathi.
- RVCity builds a junction graph for the current track serial. It splits edges at the player and destination, and recalculates a shortest path every 320 ms during navigation. Distances use the in-game road geometry. ETA assumes typical road speeds.
- RVServices precomputes local traffic lanes and uses the existing traffic meshes. The traffic setting selects 0, 5, 11 or 16 additional vehicles. Nearby vehicles check crossing traffic, people on marked crossings and the player. RVTownLife limits animated pedestrian updates by distance and batches shop shutters.
- The bilingual cues and town voices in Content/Data/city.pcm are original Sound recordings downmixed to mono signed 16-bit PCM at 48 kHz. Cue positions are in ARVCar::TownAudio. The staged game needs no online speech provider.
- Run `./Unreal/tools/Test-City.ps1 -Tour -Benchmark` in PowerShell from Gamedev for a packaged-build regression check with a separate temporary save. This does a 15-second warm-up, then records 30 seconds in each view at 1920 x 1080 High with fixed 85% render scale. It leaves reports and screenshots in the printed temporary directory.
- To check the network run the packaged executable with `-ghat=sawantwadi.up -rvroads=C:/Temp/roads.txt -rvroad=sawantwadi -checkcity -save=C:/Temp/city-test.json` in a writable test directory. Check the .gps report alongside the road test. Tour word `gps2` shows the route to the ST bus stand from Moti Talav.

## 0.13.1 Free roam

- **Free roam** in the main menu: twelve places on a map of Sawantwadi, no clock and no finish. `FRVTrack::Places` lists them, `FRVTrack::Beside` finds the street, `ARVCar::StartRoam` begins there. The pause menu now offers GPS and fast travel.
- `-rvroads=FILE -rvroad=sawantwadi` also drives away from every start. Tour words: `roam3`, `places3`, `placed3`, `rested3`, `roamend`.
- Same network version as 0.13.0 (6).

## 0.13.0 Sawantwadi

- **A real town**: 30.18 km from Sawantwadi to Amboli, with 50 side streets, Moti Talav and the river. `tools/export-town.mjs` turns the map data in `Assets/Tracks/Sawantwadi` into `Content/Data/sawantwadi_*` (road, heights, streets). Map data (C) OpenStreetMap contributors (ODbL).
- Streets live on the same distance axis as the main road, 100 km apart (`FRVTrack::Apart`), so the driving code sees one road at a time. `Around` finds every street near a point, `Surface` blends their heights at crossings, `MainAt` gives the place on the main road, and `FRVCarState::Main` is the progress along it. Races close the side streets (`OpenStreets`).
- `tools/town-models.mjs` holds the building kit and `tools/export-buildings.mjs` the sign sheet and the layout; together they write `Content/Data/Cars/town.rvc`. `--look [names]` draws the models, `--map` the plan, both into the folder named by `RV_LOOK`. Landmarks stand at mapped places; their shapes are interpretations and shop names are invented.
- `RVTown` builds ground, streets, lake and river; `RVTownLife` the buildings (instanced, two levels of detail), wires, lamps, people and parked vehicles.
- Tests: `-rvroads=FILE -rvroad=sawantwadi` drives one road only and wanders through every side street, reporting jumps, height steps and places off the street. In a tour list, `air90` looks down from 90 m and `see-476:725:48` looks at a spot from 48 m away.
- The network version is 6: 0.12 and 0.13 cannot race each other. Saves from older versions open unchanged.

## 0.12.0 Vehicle Expansion

- **Ten new cars** in `tools/kits/newcars.mjs` (shapes) and `newsets.mjs` (their garage parts), added to the web game's fleet at export time by `hook.mjs`. The browser game is not changed.
- `RVTuning` lists the engine swaps and every garage row of this version: name, limits, help, price and the garage it needs. The values sit in `FRVBuild::More` and `FRVBuild::Vinyl`; `FRVTune` turns them into factors. With nothing changed, every factor is exactly neutral.
- `RVDrive` knows front-, rear- and all-wheel drive (`FRVCarSpec::Drive`), the player's gears, swapped engines, the differential and the alignment. `-rvtrace` drives every car by its rear wheels, so it can be compared with earlier versions: the 15 older cars came out the same as in 0.11.0 to the last digit.
- `RVVinyl` draws a car's design onto one sheet (left side, right side, top), and `M_RV_Paint` lays it over the body (`VINYL` in `setup_content.py`). Both use the same measurements. Cars without a design have no sheet.
- `RVDriver` turns the wheel 270 degrees at most. Each hand stays on its own half of the rim and slides back for a new hold.
- The state bus in `tools/traffic-models.mjs` is new, modelled after photographs of the red Konkan depot buses: open window bays with sliding sashes, seats and passengers inside. It carries invented names and number plates. `-rvmeet=bus` (or another traffic name) stands one ahead of the car in each lane, and `export-traffic.mjs --look bus` draws it without the game.
- The network version is 5: 0.11 and 0.12 cannot race each other. Saves from older versions open unchanged.
- The self-check of 0.11 below also covers all of this.

## 0.11.0 Career and Economy

- Two modes, switched on the title screen. **Sandbox** is the old game, with everything free, and stays in `profile.json`. **Career** has its own money, cars, parts, wear and records in `profile-career.json` beside it, with its own ghosts. Settings, name and clothes are shared.
- `RVCareer` holds the rules and numbers: prices, pay, levels, garages, sponsors, the daily challenge and used cars (both worked out from the date, so there is no server), special parts and liveries. `FRVProfile` in `RVFleet` buys, sells, repairs and saves. `RVCarCareer` pays out drives and runs the Career screen.
- Wear is booked once per drive. Body damage and dents carry over up to 60%; engine wear costs up to 14% of the power. Friend races neither use nor add wear.
- Liveries are drawn by number in `M_RV_Paint` (`LIVERY` in `setup_content.py`), in the order of `RVLivery::List()`.
- The network version is 4: 0.10 and 0.11 cannot race each other.
- Self-check: `-rv011test=ABSOLUTE_REPORT_PATH -save=UNUSED_PROFILE_PATH -unattended -nosound`. `-career` and `-sandbox` choose the mode, `-rvday=N` the day, `-rvpay` pays the test driver.

## 0.10.0 Racing and Driving Overhaul

See [the player guide](./READ%20ME%20FIRST.txt) for the controls. The Race and Wheel tabs sit after Game. In Camera, the default mirror cadence is adaptive. The centre mirror targets 9 to 24 Hz on Auto and the door mirror half that rate. Fixed choices are 12, 24 and 40 Hz. Higher detail restores shadowed mirror views. The main camera retains its own graphics setting.

- `RVStage` records the player's pose at 20 Hz for up to an hour. Separate files beside the profile hold each direction's fastest recorded solo drive (`.ghost`) and sector and challenge results (`.times`). They follow the profile chosen by `-save`. Back them up with your profile. Practice, automatic test drives, Legends and friend races cannot write solo ghost or zone results.
- `RVCarStage` handles ghost rendering, replay cameras, deforming panels and mirror scheduling. Replays use the current scene, without recording traffic, rivals or weather history.
- `RVDrive` includes compound-dependent grip, heat and wear, brake fade and spring-damped chassis motion. The legacy browser trajectory comparison is no longer an exact target.
- `RVWheel` polls a Windows DirectInput driving device. Feedback uses short, bounded constant-force commands while the driving window has focus.
- For a standalone check run the game with `-rv010test=ABSOLUTE_REPORT_PATH -save=UNUSED_PROFILE_PATH -unattended -nosound`. For screenshot tests use `-auto -rvtestprofile -rv010demo=OUTPUT_DIRECTORY -save=UNUSED_PROFILE_PATH`. Use a separate empty folder. The demo writes options to the chosen test profile.

## What's in it
- **Eight ghats, 16 routes**: Amboli, Kumbharli, Varandha, Karul, Bhuibawada, Gaganbawada, Tamhini and Amba, each uphill and downhill. *Road* on the title screen chooses one.
- **Ghat Legends**: a board of twelve rivals, each with a car, parts, driving style and home road of their own. Beat one there to take their place; you can challenge up to three places above your own. A short scene introduces each race (Enter skips it), the rival talks to you on the way up, and the first win brings a **special part** of theirs: twelve in all, fitted in the garage under *Power > Special part*, one at a time on any car. The places, lines and looks are in `RVLegends.cpp`, the parts in `RVFleet.cpp`.
- **Road hazards**: landslides, fallen trees, waterfalls that run over the road, potholes and cows in the lane, 27 or so on a ghat. A sign warns of each one and says which side is free. They come in two sets that take turns from drive to drive; traffic and rivals go around them. Settings > Game turns them off.
- **Car radio**: seven stations (Valley Pulse, Coast FM, Night Run, Apex FM, Konkan Beats, Redline Rock, Bass District). The game composes and plays the music itself, so there are no recordings and no licences.
- **Fire from the exhaust**: with a better engine, turbo, gearbox or exhaust, the pipes pop and flame on gear changes and when you lift off. The electric Bijli has none.
- **Road and terrain**, built when the level loads from the web game's data: the road from OpenStreetMap, the hills from SRTM. The game adds painted asphalt, stone retaining walls on the hill side, steel rails on the valley side, bend boards, kilometre stones and a finish gantry.
- **Forest**: about 434,000 trees, plants, grass clumps and rocks from scanned Poly Haven models.
- **25 cars**, 15 from V28 (all but the motorcycle) and ten made for this version, each with its cockpit, moving steering wheel and dials, driver and working mirrors. In Sandbox every car and part is free; in Career they are bought. The Skynix has a new interior modelled in Blender; the others keep the earlier one.
- **Garage**: paint, wheels, wings, skirts, bumpers, lamps, exhausts, seats, dashboard ornament, number plate, engine, turbo, gearbox, suspension and brakes. Every car has **its own set**, with its own names: six wheels, five wings or roof and tail parts, four sills, five exhausts (none on the electric Bijli), three front and three rear parts, and its own engine covers. The taxi has a marigold garland and a luggage rack, the Gadh 4×4 a kangaroo bar and rock sliders, the Skynix neon blades. Parts change how the car looks, drives and sounds. The engine, turbo, gearbox, wheels, brakes and suspension move while you look at them.
- **Drift scoring**: longer slides chain up to ×8, a crash loses them. In Career drifts are paid.
- **Race friends**: two to six players, each on their own PC, with no server or account (below).
- **Traffic**: cars, buses, trucks, rickshaws, bikes and scooters both ways, up to 13 in each direction. They overtake, queue, move aside, sound the horn and use lights at night, and hitting one does damage. Settings has Off, Light, Normal and Busy. It is off in friend races.
- **Roadside life**: twelve lay-bys with tea stalls, viewpoints, parked vehicles and people; walkers, cows, dogs, langurs and kites.
- **Rain**: wet road with puddles, spray, drops and wipers on the windscreen, lightning you can see and thunder that follows by its distance. The default, Changing, lets showers pass over.
- **Fog** at dusk, through the night's edges and at dawn. It clears before rain starts.
- **Loading screens**: one with the climb drawn on a map while the game starts, and a short one between menu, garage and road.
- **Driver**: hand-over-hand steering, gear changes and pedals; a wardrobe with a man or a woman, four faces each, 22 hairstyles, beards, clothes, racing suit, helmet, racing gloves and shoes.
- **Settings**: video, audio, camera and game; an FPS counter above the map (F3).
- **Handling**: `drive.mjs` and `slide.mjs` in C++ at 120 Hz: automatic and manual gears, drifts, burnouts, barrier damage. The handbrake also stops the car in a straight line.
- **Credits** at the bottom of the title screen, each a link to that person's Steam page.
- **Display**: speedometer with gear badge, rev arc, route map, stage timer, title, pause and finish menus.
- **Five times of day**, with headlights at night, and *Day passes*, which moves from one to the next.
- **Sound**: the web game's engine synthesizer, so every car, exhaust and turbo has its own note; horn, tyres and barrier hits.

## Controls
| Keyboard | Gamepad | Action |
|---|---|---|
| W / S or ↑ / ↓ | RT / LT | Accelerate / brake (hold S at rest to reverse) |
| A / D or ← / → | Left stick | Steer |
| Space | B | Handbrake, drift |
| W + S at rest | RT + LT | Burnout |
| C | Y | Chase / cockpit camera |
| M, 1-5, N, 0, Shift | Back, LB / RB | Manual gearbox, gears, clutch |
| Left mouse button + mouse | | In manual: clutch, and the gear lever through its gate |
| H | L3 | Horn |
| T | | Time of day |
| R | X | Restart |
| Z / X | D-pad left / right | Radio station |
| B | D-pad up | Next song |
| Esc / P | Start | Pause |
| F3 | | Frame rate |

In menus: W / S to choose, A / D to change, Enter to select. In the garage: Q / E change section, C shows the whole car, F goes back to factory parts, Space revs, drag with the mouse to look around, Enter buys and fits, Esc leaves without buying.

Progress is saved in `%LOCALAPPDATA%\RedlineValley` (`profile.json`, and `profile-career.json` for Career), so a new version of the game keeps them.

## Racing friends
All players need the same version of the game. Title menu, **Race friends**:
- **Same Wi-Fi or hotspot**: one chooses *Host a race*, the others *Find on this Wi-Fi*.
- **Over the internet**: the host copies the code and sends the same one to everybody; each friend copies it and chooses *Join with a code*. If nothing happens, the friend sends the *reply code* back and the host chooses *Paste reply code*.
- Pick cars and choose *Ready*. The host's time of day and weather, and the road hazards, count for all. The grid has rows of two in the order people joined.

The others talk only to the host, whose game passes every car on to the rest, so the host should have the best connection. If the host leaves, the race ends for all; anybody else can leave without stopping it.

If Windows asks about the network, choose Allow. The games send UDP straight to each other (port 7787 to 7790, or any free one). A code holds the computer's internet address, so share it only with friends. To learn that address the game asks a public STUN server (Google, Cloudflare) once a player hosts or joins. Some mobile and office networks block direct links; the same Wi-Fi or a hotspot works there.

## Graphics budget
Aimed at a laptop RTX 3050 with 4 GB at 1080p. Lumen, ray tracing, Nanite, virtual shadow maps and volumetric clouds are off. The **Graphics** row in the menus has Low, Medium, High and Ultra; the first run picks Medium on cards under 5 GB and High above. While driving, the game lowers its internal resolution by itself when the frame rate drops.

Packaged 0.13.0, 1080p Medium, RTX 4050 Laptop, normal traffic (average / slowest 1%): Sawantwadi by day 132 / 111, by night from the cockpit 131 / 97; Amboli outside from km 1.5 113 / 99, the same as 0.12.0 measured on the same day (112 / 99). Packaged 0.12.0, 1080p Medium, RTX 4050 Laptop, normal traffic (average / slowest 1%): cockpit 151 / 116, outside 148 / 129; 0.11.0 gave 151 / 118 and 148 / 130. Packaged 0.9.0, 1080p, RTX 4050 Laptop (average / slowest 1%): Medium 146 / 112 and High 114 / 99 with normal traffic and hazards, Medium 126 / 71 in a six-car race. Packaged 0.8.0, 1080p, RTX 4050 Laptop, Amboli from km 1.5 in the Skynix with normal traffic (average / slowest 1%, frames a second): Medium 149 / 128, High 114 / 101, with about 1.1 to 1.3 GB of video memory for the whole PC and 2 GB of RAM. Earlier, packaged 0.7.0, 1080p, RTX 4050 Laptop, from km 1.5 in the Skynix with normal traffic (average / slowest 1%, frames a second): Low 184 / 111, Medium 138 to 148 / 65 to 108, High 119 / 96 to 101. The slowest-1% figure moves with what else the PC is doing. Measured in 0.6.0 only: Ultra 66 / 60; Medium in a monsoon from the cockpit 98 / 75, and at night with busy traffic 124 / 105. About 1.1 to 1.5 GB of video memory for the whole PC and 2 GB of RAM. A laptop RTX 3050 has not been measured.

## DLSS
NVIDIA has only a beta plugin for Unreal 5.9, which it says is not for shipping. It was tried in a separate copy, not in this project. With the plugin in `RedlineValley/Plugins` (DLSS and StreamlineNGXCommon) and enabled in the .uproject, Settings > Video > Upscaling shows DLSS on RTX cards; without it nothing changes.

## Building the .exe
You need **Unreal Engine 5.9**, **Visual Studio 2022** with C++ and the Windows SDK, and Node. From the `Gamedev` folder:

```powershell
powershell -ExecutionPolicy Bypass -File Unreal\Build-RedlineValley.ps1
```

The script exports the road, terrain and cars from the web game, compiles the C++, imports `SourceArt` and creates the materials, then packages the game. Add `-SkipExport -SkipSetup` when only C++ changed. It makes a Shipping build, which is much smaller and writes no log; `-Config Development` makes one with logs for testing. Engine files the game never uses (Vulkan debug layers, the ARM installer, debug symbols) are removed at the end, and unused engine plugins are switched off in the .uproject.

To save disk space you can delete `RedlineValley/Intermediate`, `RedlineValley/Saved/StagedBuilds` and `RedlineValley/Saved/Cooked` at any time. The next build makes them again and takes longer once.

## Layout
- `RedlineValley/Source/RedlineValley/`
  - `RVTrack`: road and terrain (port of `track.mjs`)
  - `RVDrive`: driving model (port of `drive.mjs` and `slide.mjs`)
  - `RVWorld`: builds the ghat, planting, sky and light
  - `RVCar`: cameras, input, sound and game flow; `RVCarGarage`: changing cars, the garage, coins and drift scoring
  - `RVCarModel`: loads an exported `.rvc` car and dresses it in the fitted parts
  - `RVLink`: the connection between the games; `RVRival`: another player's or a legend's car; `RVCarLobby`: lobby, start and contact
  - `RVTuning`, `RVVinyl`: engine swaps, set-up and the player's own designs; `RVCareer`, `RVCarCareer`: money, dealers and repairs
  - `RVDriver`, `RVFigure`: what the driver does, and the body and clothes; `RVSettings`: the settings list
  - `RVFleet`: car and part lists, prices, and the saved profile
  - `RVSynth`: engine sound (port of `engine.mjs`)
  - `RVStudio`: the garage building
  - `RVLegends`, `RVCarLegends`: the twelve rivals, and racing them
  - `RVRadio`: the radio stations and their music
  - `RVEffects`: exhaust fire, smoke, spray and lights
  - `RVHUD`: menus and driving display
  - `RVHazards`: where the hazards are and what they do to a car
  - `RVTraffic`: traffic, lay-bys, people and animals
- `RedlineValley/Source/RedlineLoading/`: the loading screen, a module of its own because it runs before the engine is ready
- `RedlineValley/SourceArt/`: textures and models before import
- `RedlineValley/Tools/setup_content.py`: imports the art and creates materials
- `tools/`: exporters from the web game (`export-track`, `export-vehicles`, `export-traffic`, `export-ui`), Blender scripts that made `SourceArt`, `kits/` (each car's own garage parts: `catalogue.mjs` lists them, `shop.mjs` builds them to fit the body, `look.mjs <folder> [car ...]` draws them without the game), `export-ghats` (the other seven roads), `driver/` (the driver's body, clothes and hair, see its README), `cabins/` (the Skynix interior: `skynix.py` in Blender, then `fit.mjs`), `check-drive.mjs`, which compares the driving with the web game, and `check-sound.mjs`, which compares the engine notes

## Testing flags
`-drive` skips the title, `-at=5000` starts 5 km up, `-inside`, `-tod=0..4`, `-auto` drives itself, `-fps`, `-bench=C:/file.txt` measures 30 seconds, `-shot=C:/file.png -after=10` saves a picture, `-tour=C:/list.txt` saves many, `-rvtrace=C:/file.csv` records the driving model, `-rvsound=C:/folder` saves engine notes, `-rvshop` tests buying and saving, `-rvlever` the mouse gear lever, `-rvmenus=C:/folder` pictures the menus and loading curtain. `-traffic=0..3` sets the traffic, `-rvbolt` holds a lightning strike in rain. `-weather=0..4` sets the sky, `-upscale=0..2` the upscaling. `-link=host` with `-link=nearby` (or the code) in a second copy races by itself with `-auto`; `-linkshots=C:/folder` saves pictures of it, `-linkbots=4` adds drivers who join over the network, `-linkwait=5` waits for that many, `-linkrounds=2` races twice. `-hazards=0..2` picks the hazards. `-ghat=karul.down` picks a road, `-rvroads=C:/file.txt` has computer drivers drive every road, `-rvradio=C:/folder` saves the stations as sound, `-rvboard` lets a self-driven race count on the Legends board. `-car=vayu` picks a car, `-graphics=0..3` a level, `-fixedres` stops the automatic resolution. Add `-save=C:/file.json` to every test so your own profile stays untouched.

## Credits
Map data © OpenStreetMap contributors (ODbL). Terrain: SRTM via AWS Terrain Tiles. Trees, plants, rocks and ground textures: Poly Haven (CC0). Font: Roboto (Apache 2.0). Driver bodies and heads: MetaHuman content that comes with Unreal Engine, for use in the Unreal version only.
