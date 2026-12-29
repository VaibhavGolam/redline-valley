#include "RVSettings.h"
#include "RVRadio.h"
#include "HAL/IConsoleManager.h"
#include "RHI.h"

// DLSS comes with NVIDIA's plugin and works on RTX cards only. Without the plugin the choice is not there.
bool RVSettings::HasDlss()
{
	return IConsoleManager::Get().FindConsoleVariable(TEXT("r.NGX.DLSS.Enable")) && GRHIAdapterName.Contains(TEXT("RTX"));
}

const TArray<FString>& RVSettings::Tabs()
{
	static const TArray<FString> Names = {TEXT("Video"), TEXT("Audio"), TEXT("Camera"), TEXT("Game"), TEXT("Race"), TEXT("Wheel")};
	return Names;
}

const TArray<FRVOption>& RVSettings::List()
{
	static const TArray<FString> OffOn = {TEXT("Off"), TEXT("On")};
	auto Slide = [](const TCHAR* Key, int32 Tab, const TCHAR* Label, const TCHAR* Help, int32 Default, int32 Min, int32 Max, int32 Step, const TCHAR* Suffix) { return FRVOption{Key, Tab, Label, Help, Default, Min, Max, Step, Suffix}; };
	auto Pick = [](const TCHAR* Key, int32 Tab, const TCHAR* Label, const TCHAR* Help, int32 Default, TArray<FString> Choices) { const int32 Most = Choices.Num() - 1; return FRVOption{Key, Tab, Label, Help, Default, 0, Most, 1, TEXT(""), MoveTemp(Choices)}; };
	TArray<FString> Dial = {TEXT("Off")};
	Dial.Append(FRVRadio::Stations());
	static const TArray<FRVOption> All = {
		Pick(TEXT("quality"), 0, TEXT("Graphics"), TEXT("High for racing. Ultra adds Lumen, virtual shadows and volumetric clouds."), 2, {TEXT("Low"), TEXT("Medium"), TEXT("High"), TEXT("Ultra")}),
		Pick(TEXT("upscale"), 0, TEXT("Upscaling"), HasDlss() ? TEXT("How the picture is brought up to your screen's size. DLSS suits your RTX card; at a resolution scale of 100% it only smooths edges.") : TEXT("How the picture is brought up to your screen's size. TSR is sharper, TAA is faster."), 0, HasDlss() ? TArray<FString>{TEXT("TSR"), TEXT("TAA"), TEXT("DLSS")} : TArray<FString>{TEXT("TSR"), TEXT("TAA")}),
		Slide(TEXT("scale"), 0, TEXT("Resolution scale"), TEXT("Automatic lowers it a little when the game drops under 60 frames a second."), 45, 45, 100, 5, TEXT("%")),
		Pick(TEXT("window"), 0, TEXT("Display"), TEXT("Borderless makes switching to other programs quicker."), 0, {TEXT("Fullscreen"), TEXT("Borderless"), TEXT("Window")}),
		Pick(TEXT("resolution"), 0, TEXT("Resolution"), TEXT("The size of the picture in fullscreen and in a window."), 0, {TEXT("Screen")}),
		Pick(TEXT("vsync"), 0, TEXT("Vertical sync"), TEXT("Stops the picture tearing. Turn it off for the quickest response."), 0, OffOn),
		Pick(TEXT("limit"), 0, TEXT("Frame limit"), TEXT("A lower limit keeps a laptop cooler and quieter."), 3, {TEXT("60"), TEXT("75"), TEXT("90"), TEXT("120"), TEXT("144"), TEXT("165"), TEXT("240"), TEXT("None")}),
		Slide(TEXT("brightness"), 0, TEXT("Brightness"), TEXT("Lightens or darkens the whole picture."), 50, 0, 100, 5, TEXT("%")),
		Pick(TEXT("blur"), 0, TEXT("Motion blur"), TEXT("Softens what rushes past the car."), 0, {TEXT("Off"), TEXT("Light"), TEXT("Full")}),
		Pick(TEXT("fps"), 0, TEXT("FPS counter"), TEXT("Shows frames per second above the map. F3 switches it while driving."), 0, OffOn),

		Slide(TEXT("master"), 1, TEXT("Overall volume"), TEXT("Everything you hear."), 90, 0, 100, 5, TEXT("%")),
		Slide(TEXT("engine"), 1, TEXT("Engine"), TEXT("Engine, exhaust and turbo."), 100, 0, 150, 5, TEXT("%")),
		Slide(TEXT("tyres"), 1, TEXT("Tyres"), TEXT("Tyres sliding, and spray on a wet road."), 100, 0, 150, 5, TEXT("%")),
		Slide(TEXT("rain"), 1, TEXT("Rain and thunder"), TEXT("Rain on the road and on the roof."), 100, 0, 150, 5, TEXT("%")),
		Slide(TEXT("effects"), 1, TEXT("Horn and knocks"), TEXT("Horn, gear lever and bumps."), 100, 0, 150, 5, TEXT("%")),
		Pick(TEXT("radio"), 1, TEXT("Radio station"), TEXT("X and Z turn the dial while driving, B skips the song. Every station plays the game's own music."), 3, Dial),
		Slide(TEXT("radioVolume"), 1, TEXT("Radio volume"), TEXT("The car radio."), 60, 0, 150, 5, TEXT("%")),
		Pick(TEXT("unfocused"), 1, TEXT("Sound in background"), TEXT("Whether you still hear the game while using another program."), 0, OffOn),

		Pick(TEXT("view"), 2, TEXT("Camera"), TEXT("Where a drive begins. C changes it while driving."), 0, {TEXT("Chase, near"), TEXT("Chase, far"), TEXT("Bonnet"), TEXT("Bumper"), TEXT("Cockpit")}),
		Slide(TEXT("fovChase"), 2, TEXT("Outside view angle"), TEXT("Wider shows more road and feels faster."), 88, 70, 110, 2, TEXT("\u00B0")),
		Slide(TEXT("fovCockpit"), 2, TEXT("Cockpit view angle"), TEXT("Wider shows more of the cabin and mirrors."), 100, 75, 120, 1, TEXT("\u00B0")),
		Slide(TEXT("seatHeight"), 2, TEXT("Seat height"), TEXT("Raises or lowers your eyes in the cockpit."), 0, -6, 6, 1, TEXT(" cm")),
		Slide(TEXT("seatReach"), 2, TEXT("Seat position"), TEXT("Moves your eyes towards the wheel or away from it."), 0, -10, 10, 1, TEXT(" cm")),
		Slide(TEXT("look"), 2, TEXT("Look into bends"), TEXT("Turns your head with the steering in the cockpit."), 40, 0, 100, 10, TEXT("%")),
		Slide(TEXT("shake"), 2, TEXT("Camera movement"), TEXT("Shake from bumps, and the lean in fast bends."), 100, 0, 150, 10, TEXT("%")),
		Pick(TEXT("mirrors"), 2, TEXT("Live mirrors"), TEXT("Off gives a few more frames a second in the cockpit."), 1, OffOn),

		Pick(TEXT("gearbox"), 3, TEXT("Transmission"), TEXT("Manual: hold left click for the clutch and move the mouse like a gear lever. 1 to 5, N and 0 work too."), 0, {TEXT("Automatic"), TEXT("Manual")}),
		Pick(TEXT("time"), 3, TEXT("Time of day"), TEXT("Day passes goes from morning to night by itself, with fog at dusk and dawn. T changes it while driving."), 1, {TEXT("Sunrise"), TEXT("Morning"), TEXT("Afternoon"), TEXT("Evening"), TEXT("Night"), TEXT("Day passes")}),
		Pick(TEXT("weather"), 3, TEXT("Weather"), TEXT("Rain makes the road slippery. Changing lets showers pass over as you climb."), 4, {TEXT("Clear"), TEXT("Overcast"), TEXT("Light rain"), TEXT("Monsoon"), TEXT("Changing"), TEXT("Fog"), TEXT("Snow"), TEXT("Thunderstorm")}),
		Pick(TEXT("traffic"), 3, TEXT("Traffic"), TEXT("Buses, lorries, cars and two-wheelers in both directions. Races are always without."), 2, {TEXT("Off"), TEXT("Light"), TEXT("Normal"), TEXT("Busy")}),
		Pick(TEXT("hazards"), 3, TEXT("Road hazards"), TEXT("Landslides, fallen trees, streams, potholes and cows in the lane. They change places from drive to drive, and are there in races too."), 1, OffOn),
		Pick(TEXT("units"), 3, TEXT("Speed"), TEXT("What the speedometer counts in."), 0, {TEXT("km/h"), TEXT("mph")}),
		Pick(TEXT("hints"), 3, TEXT("Key reminders"), TEXT("The strip of keys at the start of a drive."), 1, OffOn),
		Slide(TEXT("hud"), 3, TEXT("Display size"), TEXT("The size of the map, gauge and texts."), 100, 70, 130, 5, TEXT("%")),
		Pick(TEXT("mirrorDetail"), 2, TEXT("Mirror detail"), TEXT("Changes both mirror resolutions and draw distances."), 1, {TEXT("Economy"), TEXT("Balanced"), TEXT("High")}),
		Pick(TEXT("mirrorRate"), 2, TEXT("Mirror refresh"), TEXT("Centre mirror target. Door mirror runs at half rate. Auto slows updates on busy frames."), 0, {TEXT("Auto"),TEXT("12 Hz"),TEXT("24 Hz"),TEXT("40 Hz")}),
		Pick(TEXT("compound"), 4, TEXT("Tyres"), TEXT("Fitted on the next start. Soft warms quickly, hard lasts longer. Wet clears standing water."), 1, {TEXT("Soft"), TEXT("Medium"), TEXT("Hard"), TEXT("Wet")}),
		Pick(TEXT("abs"), 4, TEXT("Anti-lock brakes"), TEXT("Preserves steering under heavy foot braking. Does not release the handbrake."), 1, OffOn),
		Pick(TEXT("traction"), 4, TEXT("Traction control"), TEXT("Reduces excess drive torque under power. Handbrake drifts stay available."), 1, OffOn),
		Pick(TEXT("stability"), 4, TEXT("Stability control"), TEXT("Damps excess rotation and helps the rear tyres regain grip."), 1, OffOn),
		Slide(TEXT("practiceKm"), 4, TEXT("Solo start"), TEXT("0 for a timed run. Other positions start practice without records, up to 300 m before the finish."), 0, 0, 50, 1, TEXT(" km")),
		Pick(TEXT("ghost"), 4, TEXT("Personal ghost"), TEXT("Chase your fastest recorded solo run on this road and direction."), 1, OffOn),
		Pick(TEXT("wheel"), 5, TEXT("USB wheel"), TEXT("Windows DirectInput driving wheels. Centre the rim and release the pedals before starting."), 0, OffOn),
		Pick(TEXT("pedals"), 5, TEXT("Pedal axes"), TEXT("Match throttle / brake to your wheel driver. Separate pedals rest at maximum unless marked +."), 0, {TEXT("Y / Rz"),TEXT("Y / Z"),TEXT("Z / Rz"),TEXT("Combined Y"),TEXT("Y / Z +"),TEXT("Z / Rz +")}),
		Slide(TEXT("force"), 5, TEXT("Force feedback"), TEXT("Opt in to steering forces on constant-force wheels. Start low. Zero disables the effect."), 0, 0, 100, 5, TEXT("%")),
		Slide(TEXT("wheelGain"), 5, TEXT("Steering gain"), TEXT("Higher values require less physical rotation."), 100, 50, 300, 10, TEXT("%")),
		Pick(TEXT("gpsVoice"), 1, TEXT("GPS voice"), TEXT("Spoken directions in Sawantwadi. Press G during free roam to set a route."), 1, {TEXT("Off"),TEXT("English"),TEXT("Marathi")}),
		Slide(TEXT("cityLevel"), 1, TEXT("City ambience"), TEXT("Market calls, bus announcements and temple bells."), 80, 0, 100, 5, TEXT("%")),
	};
	check(All.Num() == RVOpt::Num);
	return All;
}

FString RVSettings::Text(int32 Id, int32 Value)
{
	const FRVOption& O = List()[Id];
	if (O.Choices.Num()) return O.Choices[FMath::Clamp(Value, 0, O.Choices.Num() - 1)];
	if (Id == RVOpt::PracticeKm && !Value) return TEXT("Full stage");
	if (Id == RVOpt::Scale && Value <= O.Min) return TEXT("Automatic");
	return FString::FromInt(Value) + O.Suffix;
}