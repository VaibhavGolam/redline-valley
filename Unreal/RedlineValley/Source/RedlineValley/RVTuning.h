#pragma once

#include "CoreMinimal.h"

struct FRVBuild;
struct FRVCarSpec;
struct FRVTune;
class UTextureRenderTarget2D;
class UFont;
struct FCompositeFont;

// Another car's engine under this bonnet. The strength, sound and picture come from the car it is taken from.
struct FRVSwap
{
	const TCHAR* Name;
	const TCHAR* Donor; // the car's id
	double Mass;        // over the nose: a heavy one turns in later
	int32 Price;
	const TCHAR* Help;
};
namespace RVSwap
{
	const TArray<FRVSwap>& List();                                   // choice 1 is the first
	const FRVCarSpec& Engine(const FRVCarSpec& Car, int32 Swap);     // whose engine runs: the car itself for 0
}

// One layer of the player's own design. Everything but the shape is a small whole number, so it travels well.
struct FRVVinyl
{
	int32 Shape = 0;    // in RVVinyl::Shapes(), 0 for an empty layer
	int32 Place = 0;    // both sides, left, right, top
	int32 Along = 0, Height = 0, Size = 6, Stretch = 0, Turn = 0;
	int32 Ink = 0;
	FString Words;
	bool operator==(const FRVVinyl& O) const { return Shape == O.Shape && Place == O.Place && Along == O.Along && Height == O.Height && Size == O.Size && Stretch == O.Stretch && Turn == O.Turn && Ink == O.Ink && Words == O.Words; }
};

namespace RVVinyl
{
	constexpr int32 Layers = 6;
	struct FInk { const TCHAR* Name; uint32 Hex; };
	const TArray<FString>& Shapes();
	const TArray<FInk>& Inks();
	int32 WordsShape();
	// Draws the sheet that the paint material lays over the car: left side, right side and top, one below the other.
	void Paint(UObject* World, UTextureRenderTarget2D* Onto, const FRVBuild& Build, const FVector& BodySize, UFont* Font, const TSharedPtr<const FCompositeFont>& Face);
	UTextureRenderTarget2D* Sheet(UObject* Owner, bool bLarge);
}

// The rows of the garage beyond the parts of the kit: what they are called, how far they go, where the camera looks.
struct FRVRowInfo
{
	const TCHAR* Title = TEXT("");
	const TCHAR* Help = TEXT("");
	int32 Lo = 0, Hi = 0;
	const TCHAR* Focus = TEXT("full");
	bool bSlide = false;
};
namespace RVRow
{
	const FRVRowInfo& Of(int32 Row); // from RVPart::Swap on
	bool IsVinyl(int32 Row);
	int32 Get(const FRVBuild& B, int32 Row, int32 Layer = 0);
	// Keeps the value inside the row's limits.
	void Set(FRVBuild& B, int32 Row, int32 Value, int32 Layer = 0);
	FString Text(const FRVBuild& B, int32 Row, int32 Layer, int32 Car);
	FString Help(const FRVBuild& B, int32 Row, int32 Layer, int32 Car);
	// Everything on the car that costs money in Career, as row * 100 + choice.
	TArray<int32> Paid(const FRVBuild& B);
	// The key a row's present value is paid under, 0 when it is free.
	int32 Key(const FRVBuild& B, int32 Row);
	int32 Price(int32 Row, int32 Choice);
	int32 Garage(int32 Row, int32 Choice);
}
