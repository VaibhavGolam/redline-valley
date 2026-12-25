#pragma once

#include "CoreMinimal.h"

// How far the start has come. The world reports, the loading screen draws from its own thread.
struct REDLINELOADING_API FRVLoading
{
	static void Reach(float Part, const TCHAR* What); // What must be a literal
	static float Part();
	static const TCHAR* What();
	static int32 Picture();       // which of the four backdrops was chosen
	static const TArray<FString>& Tips();
	static constexpr int32 Pictures = 4;
};
