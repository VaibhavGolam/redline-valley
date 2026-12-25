#pragma once

#include "CoreMinimal.h"
#include "Async/Future.h"

class USoundWaveProcedural;
class FRVBand;

// The car radio: eight stations that write and play their own songs while the game runs. It is the
// web game's composer.mjs; every instrument is made here, so the music belongs to the game.
class FRVRadio
{
public:
	static constexpr int32 Rate = 44100;
	static const TArray<FString>& Stations();          // names, without "Off"
	static FString Kind(int32 Station);                // "Synthwave"
	FRVRadio();
	~FRVRadio();
	void Tune(int32 Station);                          // -1 is off
	void Skip();                                       // the next song
	void Feed(USoundWaveProcedural* Wave);             // every frame
	int32 Station() const { return On; }
	FString Song() const { return Title; }
	// Writes half a minute of each station for a listen (-rvradio=folder).
	static void Test(const FString& Folder);

private:
	TSharedPtr<FRVBand> Band;
	TFuture<TArray<int16>> Making;
	int32 On = -1;
	FString Title;
	bool bFresh = false;
};
