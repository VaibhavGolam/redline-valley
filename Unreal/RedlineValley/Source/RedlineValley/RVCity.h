#pragma once
#include "CoreMinimal.h"

struct FRVCarState;

// Street distances stay in FRVTrack coordinates. A route only crosses between
// streets at one of the openings actually cut into the kerbs.
namespace RVCity
{
	struct FLeg { double From, To; };
	bool Route(double From, double To, TArray<FLeg>& Out);
	double Snap(FVector2D Goal);
	double Stop(int32 Place);
	FString Check();
	struct FTarget { double S; FString Name; };
	TArray<FTarget> Destinations(int32 Town);
	int32 NearestTown(double S);
}

struct FRVNavigator
{
	double Goal = -1, Left = 0, Next = 0, Seconds = 0, Refresh = 0, LastCue = -1, LastDistance = 0;
	FString Name, Turn;
	TArray<FVector2D> Line;
	int32 Cue = -1;
	bool Active() const { return Goal >= 0; }
	void Set(double S, const FString& Label);
	void Update(const FRVCarState& Car, float Dt);
};
