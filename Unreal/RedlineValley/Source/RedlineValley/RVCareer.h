#pragma once

#include "CoreMinimal.h"

struct FRVCarSpec;
struct FRVBuild;

// How worn one of the player's cars is. Only Career keeps it; in Sandbox every drive starts in a new car.
struct FRVWear
{
	double Body = 0, Engine = 0, Km = 0; // 0..1, 0..1, driven by the player and before
	double Dents[4] = {};
};

// What Career keeps on top of the coins, cars and records.
struct FRVCareer
{
	int32 Rep = 0;                    // reputation; the driver's level comes from it
	int32 Garage = 0;                 // which of RVCareer::Garages
	int64 DailyDone = 0;              // the day whose challenge has been paid
	FString Sponsor;                  // the contract that runs now
	double SponsorDone = 0;
	TMap<FString, int32> Sponsored;   // contracts signed before, and how often fulfilled
	TMap<FString, FRVWear> Wear;
	TSet<FString> Rare;               // bought special parts, by key
	TSet<FString> Liveries;           // bought ones, by key
	int32 Runs = 0, Wins = 0;         // ghats finished, races won
	double Km = 0, Made = 0;          // money earned in all
};

// A line of the pay slip after a drive.
struct FRVPay { FString Label; int32 Amount = 0, Times = 1; };

// A design over the paint. The pattern itself is in the paint material, by number.
struct FRVLivery
{
	enum EFrom : uint8 { Shop, Level, Sponsor, Crown };
	const TCHAR* Key;
	const TCHAR* Name;
	uint32 A, B;       // 0xRRGGBB
	EFrom From;
	int32 Need;        // the price, or the level
	const TCHAR* Who;  // the sponsor's key
};
namespace RVLivery { const TArray<FRVLivery>& List(); FLinearColor Colour(uint32 Hex); }

namespace RVCareer
{
	constexpr int32 StartMoney = 25000, FinishPay = 5000, CleanPay = 250, RecordPay = 2500, FriendPay = 8000, DailyPay = 5000, Levels = 30;
	int32 LegendPay(int32 Legend, bool bFirst); // 0 is the top of the board
	int32 DriftPay(int32 Points);
	int32 CarPrice(const FRVCarSpec& Car);
	int32 PartPrice(int32 Row, int32 Choice);
	int32 LevelOf(int32 Rep);
	int32 RepFor(int32 Level);
	const TCHAR* Title(int32 Level);

	struct FGarage { const TCHAR* Name; int32 Slots, Price, Off; const TCHAR* About; }; // Off: percent off repairs
	const TArray<FGarage>& Garages();
	// Which garage a stage of a part needs: 0 for any.
	int32 NeedsGarage(int32 Row, int32 Choice);

	enum class EGoal : uint8 { Finish, CleanKm, Drift, Record, Legend, Clean };
	struct FSponsor { const TCHAR* Key; const TCHAR* Name; int32 Level; EGoal Goal; int32 Count, Sign, Pay, Rep; const TCHAR* About; };
	const TArray<FSponsor>& Sponsors();
	const FSponsor* Sponsor(const FString& Key);

	// Days since year one, on the player's own clock. -rvday= sets it in tests.
	int64 Today();
	struct FDaily { enum EKind : uint8 { Time, Drift, Clean, Tidy } Kind = Time; int32 Ghat = 0; bool bDown = false; double Target = 0; FString Text, Short; };
	FDaily Daily(int64 Day);
	struct FUsed { int32 Car = 0, Price = 0; FRVWear Wear; TArray<int32> Parts; }; // Parts: row * 100 + choice
	TArray<FUsed> Used(int64 Day);
	struct FRare { int32 Gift; int32 Price, Level; }; // Gift as in FRVBuild
	const TArray<FRare>& Rares();
	bool IsRareOpen(int32 I, int64 Day); // two of them are on the shelf each day

	int32 BodyCost(int32 CarPrice, const FRVWear& W, int32 Garage);
	int32 EngineCost(int32 CarPrice, const FRVWear& W, int32 Garage);
	// What is left of the engine's power.
	double Health(const FRVWear& W);

	// Buys, earns, wears out, repairs and restarts on throwaway files; one line per check.
	FString Check(const FString& File);
}
