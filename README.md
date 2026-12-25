# Redline Valley

## Play or upload V28

Open [Releases/V28](Releases/V28/) for the current browser game.

| Goal | File or folder |
| --- | --- |
| Play as a Windows program | [Redline-Valley-V28.exe](Releases/V28/Redline-Valley-V28.exe) |
| Play in a browser | [Redline-Valley-V28.html](Releases/V28/Redline-Valley-V28.html) |
| Pick a GPU preference on Windows | [Choose-Redline-GPU.cmd](Releases/V28/Choose-Redline-GPU.cmd) |
| Launch with the high-performance preference | [Play-Redline-RTX.cmd](Releases/V28/Play-Redline-RTX.cmd) |
| Upload to Netlify | [Site folder](Releases/V28/Redline-Valley-V28-Netlify/) or [Netlify ZIP](Releases/V28/Redline-Valley-V28-Netlify.zip) |
| Copy the Windows browser game to another PC | [RTX ZIP](Releases/V28/Redline-Valley-V28-RTX.zip) |

The Windows launchers use Node.js and Chrome. Keep the two command files, the HTML and `redline-rtx.mjs` together. Use a hosted game link for multiplayer.

## V28 · New driver, realistic streets and a Windows program

- **Windows program.** `Redline-Valley-V28.exe` is the whole game in one file. It needs no Node.js or Chrome, asks for the high-performance graphics chip and starts in full screen. **F11** switches to a window. Saves are in `%LOCALAPPDATA%\Redline Valley` and are separate from the browser's. It uses the WebView2 Runtime that comes with Windows 11. The file is not signed, so Windows may show a SmartScreen notice on other PCs. Source: [Desktop](Desktop/). Build it with `npm run build` and then `npm run build:exe`. Test it with `npm run test:exe`.
- **Driver.** A realistic human figure with joints replaces the old sculpt, with new hair, beards, eyes, clothes and footwear. The same body stands in the Driver screen, sits in every car, rides the bike and holds the wheel in the cockpit. Saved looks still work.
- **Cars.** All 15 cars have see-through windows, an interior and a driver seated to fit that car. Code: [figure.mjs](Web/figure.mjs), [driver-model.mjs](Web/driver-model.mjs), [hair.mjs](Web/hair.mjs), [cabin.mjs](Web/cabin.mjs).
- **Streets.** Wider city roads, photo-based asphalt, walls, stone, ground and bark, and glass that mirrors the sky.
- **View distance.** You can see further on every graphics level.
- **World map.** Rivers, lakes, villages, peaks, the railway and the Konkan passes, with filter buttons. Click a pass to drive it.
- **Drifting.** Slides are shorter and grip returns sooner.
- **Controls bar.** Short, and clear of the FPS display. All keys are listed when you pause.

The figure starts from Blender Studio's Human Base Meshes (CC0) and is prepared by [human.py](Assets/Blender/human.py). Photo textures come from Poly Haven (CC0): [CREDITS.md](Assets/Textures/CREDITS.md). The WebView2 files are Microsoft's: [LICENSE.txt](Desktop/WebView2/LICENSE.txt).

## V27 · Races, radio and people

- **Closed race roads.** When a race starts, barriers close every side road. Only the course stays open, on the road and on the map.
- **One map for all towns.** **Tab** opens the map close to your car. Scroll or press **−** to see all seven towns and the highways. The Konkan passes are separate drives and are not on it. The round minimap on a pass shows every stretch of road inside the circle.
- **Drifting.** Above 25 km/h, steer and tap **Space**, or steer with the brake and accelerator together. Steering sets the angle, steering the other way swings the car over, and letting go straightens it. Long drifts and swings raise the multiplier up to ×8.
- **Burnout.** Stand still and hold **W** and **S**. Steer to spin the car, release **S** to launch.
- **Radio.** Eight stations with original music written by the game itself in [composer.mjs](Web/composer.mjs). **T** changes station, **Y** skips the song. The volume is the same in every camera. **Live radio** plays public internet stations found through [Radio Browser](https://www.radio-browser.info/). It needs a connection and is contacted only when selected. The streams belong to the stations: get permission before selling a version that includes them.
- **Driving screen.** An arrow above the car and a turn card guide you. Times and tasks appear only during a race, timed run or lift.
- **Lifts.** Stop beside someone waving. They walk over, open the door, sit down, and get out at the end.
- **People and buildings.** Jointed people with their own clothes, and city buildings with balconies, arches, terraces and roof gardens. Code: [people.mjs](Web/Blackwater/people.mjs), [facades.mjs](Web/Blackwater/facades.mjs).
- **Keep 60 FPS** in Settings lowers sharpness and distant detail slightly when the graphics chip falls behind.

Run `node Tests/v27-drift.mjs` to check the drift model.

## V26 · Life on the streets

- **One connected map.** Seven highways join the six towns and Blackwater Lake. Drive through a tunnel and you come out in the next town. **World map** on the map screen shows the network and sets a route to any town.
- **Coins and unlocks.** Drifts, near misses, challenges, races, fares and escapes pay coins. The ten newer cars and all garage parts now cost coins. The original vehicles are free. Cars and builds you already saved stay yours.
- **Garage, respray and car wash.** Look for G, S and W on the map. Stop on the painted ring and press **E**.
- **Police.** Speeding past a patrol car, ramming and reckless driving earn stars. Break line of sight and stay hidden, or lose them and get a respray. The respray shop turns you away while an officer can see you. Higher levels bring roadblocks and spikes.
- **Breakable traps.** Clip a water tower, hoarding, timber stack or scaffold during a chase to drop it across the road behind you.
- **Street races.** Three per town against four rivals, from the chequered lines. Entry fees and prizes are shown before you start.
- **Challenges and ghosts.** Speed cameras, drift zones and jumps award up to three stars each. Timed descents and Konkan passes save your best run as a ghost car.
- **Lifts.** People at landmarks ask for a ride. The taxi earns 50% more.
- **Konkan roads.** Cows, dogs, langurs, walkers, tea stall customers, drifting mist and festival lights. Sound the horn (**H**) and the cows make way.
- **Photo mode** is **O**. Standard game controllers work: triggers drive and brake, left stick steers, X is the handbrake, B is the action button.
- **Records** on Home lists your bests. The online leaderboard stays hidden until [service.mjs](Web/Street/service.mjs) has a Supabase address and publishable key. The table is in [scores.sql](Web/Street/scores.sql).

The code is in [Web/Street](Web/Street/) and [ghat-life.mjs](Web/ghat-life.mjs). Police, races and coins are for single player. Private rooms work as before.

## V25 · New graphics

- **Graphics** has three settings. **Ultra** adds contact shadows, longer and sharper sun shadows and more grass. **High** keeps the glow and film-style colour. **Performance** draws straight to the screen with plain surfaces, for speed. Strong graphics cards start on Ultra. On built-in graphics chips, High also skips the glow and film colour.
- Trees, palms, shrubs, grass, ferns and boulders come from [nature.py](Assets/Blender/nature.py). The more detailed buildings come from [valleys.py](Assets/Blender/valleys.py). [valleys-light.mesh.json](Assets/Blender/valleys-light.mesh.json) holds the V24 buildings, used at mid distance and in the lighter settings.
- Ten more cars: **Vayu Hypercar**, **Rudra V8**, **Toofan RS**, **Kaze GT**, **Bijli EV**, **Kaali-Peeli Taxi**, **Chimni**, **Gadh 4×4**, **Bhaar Pickup** and **Pravas Van**. Use the arrows beside the vehicle name on Home. The bars compare speed, launch and grip. All ten work in the garage. Their sizes and driving traits are in [fleet.mjs](Web/fleet.mjs) and their bodies are built by [forge.mjs](Web/forge.mjs).
- Every map now shows the real game world. The town maps are photographed from straight above the 3D scenes. The ghat maps are shaded from the surveyed heights. After changing a town, run `node Assets/Blackwater/chart.mjs` and then `npm run build`.
- The Home camera stands on the road, so tarmac fills the foreground on every route.
- The graphics code is in [finish.mjs](Web/finish.mjs) (glow, contact shadows, colour), [detail.mjs](Web/detail.mjs) (surface texture and windows), [nature.mjs](Web/nature.mjs) (plants) and [meadow.mjs](Web/Blackwater/meadow.mjs) (grass around the player).

## V24 · Six towns and the lake

[Open the drive guide with screenshots and links to each town](Media/V24/Drives.html)

Choose **Free roam**, click the **town name** or the red chevron, then select your destination. The six new maps total about 103 km of drivable roads. Each covers a 3 × 3 km area. Since V26, highways and tunnels connect them. **Blackwater Lake** keeps the V23 network and Pine Drop. **Konkan routes** still contains the real-world drives and private races.

| Destination | Explore | Downhill time trial | Road elevations |
| --- | --- | --- | --- |
| [Blackwater City](Releases/V27/Redline-Valley-V27.html#harbor) | Waterfront, container port, university, high-rise shopping streets | Heights Sprint | 28–172 m |
| [Pine Valley](Releases/V27/Redline-Valley-V27.html#pine) | Pine Lake, forest station, lumber mill, lookout towers | Forest Peak | 28–165 m |
| [Blackwood](Releases/V27/Redline-Valley-V27.html#blackwood) | Town square, logging camp, rail yard, factory | Logging Pass | 12–141 m |
| [Silver Hills](Releases/V27/Redline-Valley-V27.html#silver) | Ring roads, observatory, college and quarry | Observatory Run | 47–179 m |
| [Redstone Valley](Releases/V27/Redline-Valley-V27.html#redstone) | Wind farm, ranch, refinery, canyon | Canyon Run | 14–143 m |
| [Dead Valley](Releases/V27/Redline-Valley-V27.html#dead) | Outpost, abandoned mine, truck yard and radio tower | Quarry Rush | 43–172 m |

- Open **View world map** from Home, press **Tab** while driving or tap the minimap. Select a road or pick a landmark for GPS routing to the closest road. The cream and orange lines show the playable routes. Distances, heights and roads are adapted for driving at game scale. Landmark buildings are scenery.
- From the home map, choose **Drive from summit**. Cross the starting arch, three gates and the finish line in order. Best times are stored separately on this device. The reverse drive is untimed. **Esc → Restart** returns you to the summit. Driving back through the starting arch also restarts the clock.
- The browser build embeds the aerial maps and the Blender meshes. Rebuild the meshes with Blender in background mode using the script in [Assets/Blender](Assets/Blender/valleys.py). The editable scene is [Valleys.blend](Assets/Blender/Valleys.blend). Run **npm run build** after changes.
- Benches, stalls, bus shelters, planters and cactuses are solid. Traffic takes turns at junctions and drives around you when you park. Street lamps light the road at night. On integrated graphics, set **Graphics** to **Performance**: it shortens the detail distance and refreshes reflections less often.
- Run **npm test** to check road connectivity, lane clearance, traffic, street furniture, both directions of each timed road and the earlier driving tests. **npm run test:valleys** checks the standalone file in Chrome. **node Tests/v24-scenery.mjs** captures landmark views using a test-only camera.

## V23 · Blackwater City

Choose **Blackwater** for single-player free roam. **Konkan routes** keeps the Moti Talav circuit and the existing ghat drives in their own selector. Multiplayer continues to use those routes. Select **Free Roam** to spawn on King Street facing the Skybridge junction. Follow the left bend across the lake, turn right for the airport, or head back into the city grid.

- Press **Tab** or tap the minimap. Select a road to plot a path, then close the map to drive.
- Try **Pine Drop start** in the map. Drive through the start arch downhill, pass the three gates and cross the finish arch. Your fastest time is saved locally. Driving uphill or leaving the event keeps you in free roam.
- **R** returns you to a recent road position. **Esc → Restart** takes you back to the Waterfront. Use **F** to repair damage. The downtown grid, industrial blocks, Old Town, Waterfront and airport share one connected road network.
- [City map](Media/V23/Blackwater-City.jpg) · [Waterfront](Media/V23/Waterfront.jpg) · [Skybridge](Media/V23/Skybridge.jpg) · [Previous V22 build](Releases/V22/)

The supplied regional concept is kept in `Assets/Blackwater/world.png` for reference and is no longer part of the game. The world uses original procedural scenery and elevations. The road plan, map and collisions are in `Web/Blackwater`.

## V22 · Drifting, sound and controls

On dry tarmac, try a bend at 60–80 km/h. Turn in, tap **Space**, then release and use a little throttle. Steer against the slide to recover. Wet roads break traction earlier. At low speeds the lever mostly brakes. In the cockpit the driver reaches over with the left hand and keeps the right hand on the steering wheel. The touch handbrake uses the same controls.

**Esc**, **P** or **Pause** freezes the current view. Resume with the same key or the Resume button. Restart, Settings and End drive are available in solo play. In a private race either player can pause and resume for both. The host excludes the pause interval from the countdown and the finish time. Leaving the race ends it for the pair.

All cars share the garage controls. After saving a build on one car, select another and use **Paint → Copy build from**. It previews the saved parts using the receiving car's fittings and keeps that car's plate. Choose **Save build** to commit the copy.

- Hold **Hold to rev** in **Power** or **Body** and release to hear the overrun. The Skynix uses an RB26-inspired synthesized straight-six. Engine stages shape intake and exhaust harmonics. Pipes change resonance and overrun. Fit a turbo to enable spool and lift sounds, then choose Street or Sport in Settings.
- Choose **Cabin → Test handbrake** to inspect the reach and lever movement.
- The Sahyadri has a new subdivided body and roof. Traffic includes sculpted cargo trucks, sedans and hatchbacks.

[Stock Skynix](Media/V22/Skynix-stock.mp3) · [Stage 3 with twin turbo and titanium exhaust](Media/V22/Skynix-stage3-twins.mp3) · [Handbrake animation](Media/V22/Handbrake.mp4) · [Screenshots](Media/V22/) · [V21 release](Releases/V21/) · [V21 source](Archive/V21-source/Web/)

## V21 · Skynix Coupé and garage

Choose **Skynix Coupé** from the vehicle list and open **Garage**. The SUV is now the **Sahyadri**. It still uses the same save slot. Each of the five cars has its own build, shared between single player and private rooms. The Roadster bike retains its equipment choices.

| Tab | What to try |
| --- | --- |
| Paint | Pick a finish, set the headlight tone and enter up to 12 letters, digits, spaces or hyphens. Clear the plate for factory text. Custom plates are visible to the other driver online. |
| Power | Open the bonnet, swap engine stages, add one or two turbos and inspect the transmission on its stand. The three transmission upgrades change the gear ratios and shift times. |
| Chassis | Choose wheels and rim colour. The wheel slides out to show the suspension and brakes. Spring choice adjusts ride height, roll and grip. Brakes change pedal stopping power. |
| Body | Choose independent front and rear bumper parts, skirts, spoiler, mirror housings and exhaust tips. |
| Cabin | Preview the front seats, upholstery colour, stitch pattern and dashboard ornament. |

Drag across the car or use the rotation slider. **Full view** returns to the whole car. **Factory** previews a reset for the selected vehicle. **Save build** commits it to the current browser and site. **Cancel** discards unsaved changes. The old paint, rim, wing, kit and dashboard selections load automatically. A fitted turbo builds boost under throttle. **Settings → Fitted turbo sound** controls the sound separately. The garage respects the device's reduced motion setting.

[Watch the garage preview](Media/V21/Skynix-Garage.mp4) · [Gameplay screenshots](Media/V21/) · [V20 release](Releases/V20/) · [V20 source](Archive/V20-source/Web/)

[Garage.blend](Assets/Blender/Garage.blend) contains the subdivision shells for the Skynix and Sahyadri. The [Blender script](Assets/Blender/garage.py) regenerates the file and the exported mesh data. Save a separate copy before editing the blend file manually. The game adds wheel arches, moving bonnets, trim, glass, wheels and fitted parts at runtime.

## V20 mountain roads

Open **Change route** on the home screen. Choose **Uphill** or **Downhill** for any pass. Amboli and Moti Talav are still available.

| New pass | Length | Lower gate → upper gate | Net rise |
| --- | ---: | ---: | ---: |
| Kumbharli | 11.94 km | 125 → 724 m | 599 m |
| Varandha | 15.05 km | 51 → 795 m | 744 m |
| Karul | 11.29 km | 138 → 620 m | 482 m |
| Bhuibawada | 10.14 km | 129 → 620 m | 491 m |
| Tamhini | 16.78 km | 81 → 601 m | 520 m |
| Amba | 13.56 km | 96 → 621 m | 525 m |

For a continuous **21.43 km** drive, select **Karul ↔ Bhuibawada** and choose **Karul first** or **Bhuibawada first**. Climb the first pass, follow the signs through Gaganbawada and descend the second pass. The timer and weather continue through the town. The side road towards Kolhapur is closed. The mini-map shows upcoming tight bends and the altitude profile marks the junction.

For a two-player race, both players need V27 on a hosted site. The host selects a direction in **Multiplayer** and creates a room. Entering the room code loads that same road for the guest. Only the Moti Talav circuit has a lap count.

[Route and gameplay screenshots](Media/V20/) · [Road preparation and terrain sources](Assets/Tracks/WesternGhats/README.md) · [Previous release](Releases/V19/) · [V19 browser source](Archive/V19-source/Web/)

## Home and driver

Choose a vehicle and press **Start drive**. Garage, Driver, Multiplayer and Settings are in the top bar. Startup shows five loading stages through the first rendered frame. Multiplayer connection attempts can be cancelled while waiting.

Open **Driver** for Face, Hair & gear, and Outfit. Select colours, switch between the close-up and full body views, and drag or use the arrow buttons to rotate the preview. Changing hairstyles removes headwear so you can see the new style. **Shuffle** previews a random look. **Save driver** stores it in the current browser. **Cancel** restores the previous look. The HUD portrait reacts to driving. The cockpit and motorcycle use the selected clothing colours and the motorcycle keeps its helmet.

[View driver screenshots](Media/V19/). The editable Blender model is [Driver.blend](Assets/Blender/Driver.blend). The [Blender script](Assets/Blender/driver.py) regenerates the subdivision cages and driver.mesh.json. Running the script replaces both files. Save a separate copy before manually editing the model. The game uses the exported mesh and adds hair, glasses, expressions and clothing details in [driver-model.mjs](Web/driver-model.mjs). Blender is only needed to rebuild the mesh.

## Story mode in V18

Story mode is paused in V20. [V18](Releases/V18/Redline-Valley-V18.html) keeps the campaign, city drives and film archive. V20 leaves the original browser story save untouched. Old story links open Amboli Ghat in V20. Story assets remain under [Assets/Story](Assets/Story/), with a [V18 browser source snapshot](Archive/V18-source/Web/).

Open **Story mode** from the route menu. **Begin story** starts the 9 minute 40 second pickup. Accelerate to start the clock. Brake below 12 km/h within 25 m of the amber gate. The second run turns the car around automatically. When three cars follow, keep moving until the police checkpoint.

- **Mission** continues the next stage or decision. Open **Menu** or press **Esc** to pause. **R** restarts the current run.
- **Side jobs** offers eight activities as your reputation, territory and trust grow. Use a car for the drift challenge.
- **Case file** tracks evidence, the five crews and choices. A plus sign indicates an open investigation. **Explore all 18 km** lets you look for the five blue search markers.
- **Garage** spends credits on vehicles and repairs. **Customize** opens the existing workshop. Cosmetic changes are shared with free drive.
- **Settings** includes button or wheel steering. Mission weather and time are scripted.
- **Redline Valley** returns to the original routes and multiplayer. The campaign is single-player.

Story progress saves after each stage, choice, clue and purchase. Stay in the same browser profile and on the same site address to keep your save. An unfinished drive restarts at its beginning. The final choice locks that ending for the save.

To start over, choose **Reset story** in the Story Mode header or pause menu, confirm **Reset to Chapter 1**, then choose **Begin story**. This clears story progress, including choices, evidence, cars, credits and race records on this browser. Your free drive settings stay intact. **Keep my save** or **Esc** cancels the reset.

The single-player campaign has 15 chapters, 24 campaign stages and 11 side stages. V18 adds five street races and opens up five towns on the existing 18 km pass. The original Moti Talav and Amboli Ghat routes, including multiplayer, stay separate. V17 is still available in [Releases/V17](Releases/V17/).

### Chapter 1 · The Package

The opening, the pickup and the police checkpoint play as in-engine scenes. Use **Space** to pause, **Esc** to skip, or the on-screen controls. Dialogue has subtitles. Toggle voices in Settings. **Case file → Film archive** replays the scenes as they unlock. If you've already completed the chapter you can watch all three without resetting your save. The later chapters keep their illustrated dialogue and radio text.

Alex Carter, Ryan Miller and Dispatch have distinct synthetic English voices. The game includes [17 local recordings](Assets/Story/Chapter01/), with 13 lines in the scenes and four on the road. Playing and building use the recorded MP3s directly. To re-record after editing the dialogue, [generate-voice.py](Assets/Story/generate-voice.py) uses the local Kokoro ONNX runtime, model and voice bank in `Tests/Output/Speech` and FFmpeg on PATH. Keep that directory for future recording sessions.

### Drive around town

Open **Story mode → Free roam**. Choose a valley, select a destination and press **Drive**. Follow the highlighted path on the minimap. **G** or **Map** opens the street map while driving. Pick another destination or continue along the mountain pass to the next town. Gold crossings span the river. A star marks the local landmark.

Pull into the coloured box and slow below 6 km/h. Use **E** or tap **Park** to enter a service. Choose **Leave** to pull back out. You stay in the vehicle during exploration.

| Marker | Stop | What you can do |
| --- | --- | --- |
| G | Garage | Buy, switch, repair or customize a car |
| P | Police station | Check the case file and lower suspicion |
| F | Fuel and service | Repair the car for 50 credits |
| H | Medical centre | Rest to reduce suspicion |
| R | Race club | Enter the local street race or choose a side job |

**Street race** on the map also starts a race directly. Drive through the yellow gates in order and beat three opponents. The first win in each town earns 600 credits and 10 reputation. Your best winning time is saved for that circuit. [See V18 screenshots](Media/V18/).

## Folder guide

| Folder | Contents |
| --- | --- |
| [Web](Web/) | Browser source, menus and build script. Start with [main.mjs](Web/main.mjs). [Story](Web/Story/) contains mission rules, dialogue, terrain and interface. |
| [Assets](Assets/) | Blender models and generators, track data, branding and the [story PDF](Assets/Story/Valley_Run_Undercover_Game_Story.pdf) with cast art |
| [Releases](Releases/) | Playable builds and upload packages by version, from Talao V04 through Redline Valley V27 |
| [Media](Media/) | Saved screenshots by version, early previews and audio samples |
| [Tests](Tests/) | Current checks, legacy scripts and performance reports. Fresh screenshots and audio go to `Tests/Output`. |
| [Unreal](Unreal/README.md) | Separate Unreal project, exporters, Windows build and build instructions |
| [Archive](Archive/) | V09 hosting files and logs, early source tools, the [move list](Archive/File-moves.csv) and a pre-sort source snapshot |
| node_modules | Installed dependencies shared by the browser game, tests and Unreal export tools |

## Development

Run these commands from the Gamedev folder.

| Command | Purpose |
| --- | --- |
| `npm run test:blackwater` | Exercise the Blackwater menu, touch layout, GPS, cockpit, districts and return to Konkan in Chrome. |
| `npm run build` | Regenerate the standalone and Netlify HTML files in Releases/V27. ZIPs remain separate release snapshots. |
| `npm run build -- --check` | Compare a fresh build to both HTML files without rewriting them |
| `npm test` | Run driving, collision and transmission checks and simulate all 16 mountain drives |
| `npm run tracks:check` | Rebuild the road geometry in memory and compare it with the saved data |
| `npm run test:routes` | Drive each route in Chrome and check the route picker and multiplayer menu |
| `npm run test:landmarks` | Check hairpins, finish gates and both Gaganbawada crossings in an instrumented build |
| `npm run test:streets` | Visit the shops, lose the police with a respray, win a race, buy a car and drive to the next town in Chrome |
| `npm run test:room` | Start a two-player race in Chrome using local signalling and a WebRTC loopback connection |
| `npm run test:audio` | Check 55 Web Audio renders and export two simulated Skynix drives using Chrome and FFmpeg |
| `npm run test:models` | Check animated hand contact and render traffic models |
| `node Tests/v22-lever.mjs` | Record the handbrake preview using Chrome and FFmpeg |
| `npm run test:garage` | Exercise the original car builds and the bike (add vehicle ids to test others), save, cancel, drive and inspect the cockpit in Chrome |
| `npm run test:tuning` | Measure simulated acceleration and braking, check suspension, ratios and older saves |
| `node Tests/v21-preview.mjs` | Record an 18-second silent garage demo in Chrome using FFmpeg |
| `npm run test:driver` | Check startup, route changes, editor, persistence, ride previews and a cancelled connection in Chrome |
| `npm run test:story` | Simulate all 35 story and side runs, failure conditions, evidence and ending requirements |
| `npm run test:story-ui` | Check the archived V18 campaign, autosave, garage and reset in Chrome |
| `npm run test:film` | Replay all three scenes, check pause and verify 13 decoded voice clips |
| `npm run test:city` | Simulate routes, parking in all 25 bays and all five street races |
| `npm run test:city-ui` | Exercise map selection, drive-in services and race start in Chrome |
| `node Tests/story-scenes.mjs` | Check scene landmarks and checkpoint transitions with an instrumented test build |
| `npm run test:ui` | Check desktop menus and smaller layouts in Chrome |
| `npm run test:touch` | Check touch steering, pedals and rotation in Chrome emulation |

For deployment, upload only the Netlify site folder or its ZIP. The archive contains local hosting configuration and logs.
