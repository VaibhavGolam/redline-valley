#pragma once

#include "CoreMinimal.h"

// The garage rows, in the web game's order (parts.mjs).
namespace RVPart
{
	enum : int32 { Paint, Rims, Wing, Skirts, Ornament, Motor, Turbo, Box, Springs, Brakes, RimTint, Leather, Pattern, Lamps, Housing, Pipes, Nose, Tail, Plate, Gift, Num };
}

// A part won from one of the twelve on the ghat board, in the board's order. It fits every car, drives a little
// better and puts the rival's own finish on the wheels.
struct FRVGift
{
	const TCHAR* Key;  // whose it was
	const TCHAR* Name;
	const TCHAR* Does;
	uint32 Colour;     // 0xRRGGBB
	float Metal, Rough;
	double Power = 1, Boost = 0, Shift = 1, Grip = 1, Roll = 1, Stop = 1;
};
namespace RVGift { const TArray<FRVGift>& List(); }

// What is fitted to one car. Every row is 0 for the factory part.
struct FRVBuild
{
	int32 Part[RVPart::Plate] = {};
	FString Plate; // empty for the factory plate
	int32 Gift = 0; // 1..12, a part won from a rival
	bool operator==(const FRVBuild& O) const { return FMemory::Memcmp(Part, O.Part, sizeof(Part)) == 0 && Plate == O.Plate && Gift == O.Gift; }
};

// How the fitted parts change the driving. The defaults are the factory car.
struct FRVTune
{
	int32 Motor = 0, Turbo = 0, Box = 0, Pipe = 0;
	double Power = 1, Boost = 0, Shift = 1, Grip = 1, Roll = 1, Drop = 0, Stop = 1;
	FRVTune() = default;
	explicit FRVTune(const FRVBuild& B);
};

struct FRVCarSpec
{
	FString Id, Name, Voice, Plate;
	FColor Colour = FColor::White;
	int32 Price = 0;
	double Ratings[3] = {7, 7, 7}; // speed, launch, grip out of ten
	// Half width and half length, and how it drives next to the sedan. bMade: one of the ten later cars.
	double Width = .89, Length = 1.98, Pull = 1, Turn = 1, Hold = 1, Stop = 1, Max = 58, Wheel = .337, Lift = 0, Pitch = 1;
	bool bMade = false;
	TMap<int32, TArray<FString>> Labels;
	TMap<int32, FString> Titles;
	TArray<int32> Hidden;
	TMap<FString, TArray<double>> Shots; // garage cameras: x, y, z, angle, height angle, width
	bool Is(const TCHAR* Name0) const { return Id == Name0; }
};

struct FRVTab { FString Name, Title, Help; TArray<int32> Rows; };

// Content/Data/Cars/fleet.json, exported from the web game.
class FRVFleet
{
public:
	static const FRVFleet& Get();
	TArray<FRVCarSpec> Cars;
	TArray<FString> Titles, Details, Focus;
	TArray<TArray<FString>> Options;
	TArray<TArray<int32>> Cost;
	TArray<FRVTab> Tabs;
	TArray<FColor> Paints;
	FString Error;

	int32 Find(const FString& Id) const; // the sedan when there is no such car
	const FRVCarSpec& Car(int32 I) const { return Cars.IsValidIndex(I) ? Cars[I] : Spare; }
	const TArray<FString>& Labels(int32 Car, int32 Row) const;
	FString Title(int32 Car, int32 Row) const;

private:
	FRVFleet();
	FRVCarSpec Spare;
};

// Coins, cars, parts and records, kept outside the game folder so a new version keeps them.
struct FRVProfile
{
	int32 Coins = 1500;
	FString Current = TEXT("sedan");
	TSet<FString> Cars;                   // bought ones
	TMap<FString, FRVBuild> Builds;       // what is fitted
	TMap<FString, TSet<int32>> Parts;     // parts paid for: row * 100 + choice
	double BestTime = 0;                  // Amboli, bottom to top
	TMap<FString, double> Times;          // the other roads, by "amba.down"
	double Best(const FString& Road) const { const double* T = Road == TEXT("amboli.up") ? &BestTime : Times.Find(Road); return T ? *T : 0; }
	void SetBest(const FString& Road, double Time) { if (Road == TEXT("amboli.up")) BestTime = Time; else Times.Add(Road, Time); }
	FString Ghat;                         // the road driven last
	int32 Rank = 0;                       // the place on the ghat ladder, 0 for a newcomer
	TMap<FString, int32> Beaten;          // rivals, and how often
	TMap<FString, double> RivalTimes;     // the best winning time against each
	int32 BestDrift = 0, Graphics = -1;
	bool bManual = false;
	FString Name;                         // what a friend sees
	TMap<FString, int32> Options;         // the settings menu, by key
	TMap<FString, int32> Look;            // the driver's clothes, hair and face
	bool HasGift(int32 Gift) const { return RVGift::List().IsValidIndex(Gift - 1) && Beaten.Contains(RVGift::List()[Gift - 1].Key); }
	int32 Opt(int32 Id) const;
	void SetOpt(int32 Id, int32 Value);

	void Load();
	void Save() const;
	bool Owns(const FRVCarSpec& Car) const { return !bShop || Car.Price <= 0 || Cars.Contains(Car.Id); }
	bool Buy(const FRVCarSpec& Car);
	// Everything is free until the game goes on sale; the shop itself is finished and tested.
	static bool bShop;
	const FString& SavePath() const { return File; }
	FRVBuild BuildOf(const FString& Id) const { const FRVBuild* B = Builds.Find(Id); return B ? *B : FRVBuild(); }
	// The price of a build over the fitted one. Parts bought before are free.
	int32 Quote(const FString& Id, const FRVBuild& Want) const;
	bool Fit(const FString& Id, const FRVBuild& Want);

private:
	FString File;
};

namespace RV
{
	FString Clock(double Seconds); // 7:05.32
	FString Money(int32 N); // ₹1,23,456
	FString CleanPlate(const FString& S);
	void TestShop(); // buys and fits on a throwaway profile (-rvshop -save=...) and logs what went wrong
}
