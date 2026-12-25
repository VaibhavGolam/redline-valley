#pragma once

#include "CoreMinimal.h"
#include "RVLink.h"

// When a rival speaks during the race.
namespace RVTaunt { enum : int32 { PassYou, YouPass, Lead, Close, Crash, Half, Last, Win, Lose, Num }; }

// The twelve drivers on the ghat board. Each has a car of their own, set up their own way, and a home road.
// Beat one and you take their place; you may challenge up to three places above yours.
struct FRVLegend
{
	const TCHAR* Key;
	const TCHAR* Name;
	const TCHAR* Nick;
	const TCHAR* Car;
	const TCHAR* Road;     // "amboli.up"
	const TCHAR* Build;    // "row=choice row=choice", as in the garage
	const TCHAR* Plate;
	const TCHAR* Look;     // "hair=3 top=1"
	double Skill, Flair;   // how quick, and how fond of going sideways
	double Push;           // extra engine power, so slow cars stay a match
	const TCHAR* Says;
	const TCHAR* Style;
	const TCHAR* Lines[RVTaunt::Num];
};

namespace RVLegends
{
	const TArray<FRVLegend>& List();       // number 1 first
	FRVCard Card(const FRVLegend& L);      // the car, parts and clothes to show
	constexpr int32 Reach = 3;
}
