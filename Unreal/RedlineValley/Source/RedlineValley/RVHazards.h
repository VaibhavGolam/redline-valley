#pragma once

#include "CoreMinimal.h"

struct FRVCarState;

// Trouble on the road: soil and rock that came down, a fallen tree, a stream crossing, broken tarmac,
// cows lying in the lane. Their places come from the road alone, so every player in a race has the same ones.
struct FRVHazard
{
	enum : int32 { Slide, Tree, Stream, Holes, Cows };
	int32 Kind = 0, Set = 1; // two sets take turns from one drive to the next
	int32 Side = 1;          // +1 the left lane, on the way to the finish
	double S = 0, Half = 5;  // where, and how far it reaches along the road
	double From = 0;         // it covers this side of the road from here outwards, metres from the middle
	struct FHole { double S, U, R; };
	TArray<FHole> Pits;
	uint32 Seed = 0;
	bool Blocks() const { return Kind == Slide || Kind == Tree || Kind == Cows; }
	FString Name() const;    // "Landslide"
	FString Advice() const;  // "keep right"
};

namespace RVHazards
{
	TArray<FRVHazard>& All();
	int32 Live();              // the set on the road now, 0 for none
	void SetLive(int32 Set);
	inline bool IsLive(const FRVHazard& H) { return H.Set == Live(); }
	// The next one for somebody driving in direction Dir (+1 or -1), or the one they are passing.
	const FRVHazard* Next(double S, int32 Dir, double Reach, bool bBlocking);
	// Keeps a driver who steers for Lane out of trouble. Half is half the car's width.
	void Guide(double S, double V, double Half, double& Lane, double& Room);
	// What the road does to a car this frame. Bump 0..1 is a wheel dropping into a hole.
	struct FFeel { double Wet = 0, Bump = 0, Drag = 0; bool bSplash = false; };
	FFeel Feel(FRVCarState& P, double& Rest, double Dt);
}
