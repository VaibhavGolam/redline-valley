#pragma once

#include "CoreMinimal.h"

// Every option in the settings menu. Values are whole numbers, kept in the profile by key.
namespace RVOpt
{
	enum : int32
	{
		Quality, Upscale, Scale, Window, Resolution, VSync, Limit, Brightness, MotionBlur, Fps, // video
		Master, Engine, Tyres, RainSound, Effects, Radio, RadioVolume, Unfocused,                                   // audio
		View, ChaseFov, CockpitFov, SeatHeight, SeatReach, Look, Shake, Mirrors,                // camera
		Gearbox, Time, Weather, Traffic, Hazards, Units, Hints, HudSize,                                          // game
		MirrorDetail, MirrorRate, Compound, Abs, Traction, Stability, PracticeKm, Ghost, Wheel, Pedals, Force, WheelGain, Navigation, CityVolume,
		Num
	};
	enum : int32 { ChaseNear, ChaseFar, Bonnet, Bumper, Cockpit, NumViews };
}

struct FRVOption
{
	const TCHAR* Key;
	int32 Tab;
	const TCHAR* Label;
	const TCHAR* Help;
	int32 Default = 0, Min = 0, Max = 0, Step = 1;
	const TCHAR* Suffix = TEXT("");
	TArray<FString> Choices; // empty for a sliding number
};

namespace RVSettings
{
	bool HasDlss();
	const TArray<FRVOption>& List(); // in the order of RVOpt
	const TArray<FString>& Tabs();
	FString Text(int32 Id, int32 Value);
}