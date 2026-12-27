#pragma once

#include "CoreMinimal.h"
#include "RVCareer.h"
#include "RVTuning.h"

class FJsonObject;

// The garage rows, in the web game's order (parts.mjs). From Swap on they are this game's own (RVTuning.cpp).
namespace RVPart
{
	enum : int32 { Paint, Rims, Wing, Skirts, Ornament, Motor, Turbo, Box, Springs, Brakes, RimTint, Leather, Pattern, Lamps, Housing, Pipes, Nose, Tail, Plate, Gift, Livery,
		Swap, Drive, Final, Gear1, Gear2, Gear3, Gear4, Gear5, Gear6, PowerLock, CoastLock, Camber, ToeFront, ToeRear,
		Layer, Shape, Place, Along, Height, Size, Stretch, Turn, Ink, Words, Num };
}

// A part won from one of the twelve on the ghat board, in the board's order. It fits every car, drives a little
// better and puts the rival's own finish on the wheels. After the twelve come the special parts of the dealer.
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
	int32 Gift = 0; // 1..12, a part won from a rival; after that the special parts
	int32 Livery = 0; // in RVLivery::List(), from 1
	int32 More[RVPart::Layer - RVPart::Swap] = {}; // from RVPart::Swap on, 0 as it left the factory
	FRVVinyl Vinyl[RVVinyl::Layers];
	int32 Vinyls() const { int32 N = 0; for (const FRVVinyl& V : Vinyl) N += V.Shape != 0; return N; }
	bool SameVinyl(const FRVBuild& O) const { for (int32 i = 0; i < RVVinyl::Layers; ++i) if (!(Vinyl[i] == O.Vinyl[i])) return false; return true; }
	bool operator==(const FRVBuild& O) const { return FMemory::Memcmp(Part, O.Part, sizeof(Part)) == 0 && Plate == O.Plate && Gift == O.Gift && Livery == O.Livery && FMemory::Memcmp(More, O.More, sizeof(More)) == 0 && SameVinyl(O); }
};

// How the fitted parts change the driving. The defaults are the factory car.
struct FRVTune
{
	int32 Motor = 0, Turbo = 0, Box = 0, Pipe = 0;
	double Power = 1, Boost = 0, Shift = 1, Grip = 1, Roll = 1, Drop = 0, Stop = 1;
	// The set-up. Everything is exactly neutral as long as nothing has been touched.
	int32 Swap = 0, Drive = 0;                 // the engine, and the driven wheels when they were changed
	bool bGears = false;
	double Final = 1, Gear[7] = {1, 1, 1, 1, 1, 1, 1};
	double PowerLock = 0, CoastLock = 0;       // of the differential, around the factory's own
	double ToeF = 0, ToeR = 0;                 // -1..1
	double Corner = 1, Bite = 1, Rub = 1, Scrub = 0; // grip in bends, on the brakes and off the line; wear; drag
	double LeanDeg = 1, ToeFDeg = 0, ToeRDeg = .1;    // what can be seen
	// How a wheel stands in the car, steered by Turn.
	FQuat Stand(bool bFront, bool bLeft, double Turn = 0) const;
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
	int32 Drive = 2; // driven wheels: 1 front, 2 rear, 3 all four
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
// Sandbox lives in profile.json, as it always has. Career has a file of its own beside it, with its own cars,
// parts and records. The settings, the name and the driver's clothes belong to both and stay in profile.json.
struct FRVProfile
{
	int32 Coins = 0;
	int32 CityJobs=0, CityIncome=0, Parked=-1;
	double CityFuel=100;
	FString Receipt;
	FRVCareer Career;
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
	static constexpr int32 Won = 12;      // how many of the gifts come from rivals
	bool HasGift(int32 Gift) const { return RVGift::List().IsValidIndex(Gift - 1) && (Gift <= Won ? Beaten.Contains(RVGift::List()[Gift - 1].Key) : !bShop || Career.Rare.Contains(RVGift::List()[Gift - 1].Key)); }
	bool HasLivery(int32 Livery) const;
	int32 Level() const { return RVCareer::LevelOf(Career.Rep); }
	int32 Opt(int32 Id) const;
	void SetOpt(int32 Id, int32 Value);

	void Load();
	void LoadFrom(const FString& HomeFile);
	void Save() const;
	void SetMode(bool bCareer); // keeps the one and opens the other
	static FString CareerFile(const FString& HomeFile);
	// True in Career: cars and parts cost money, driving pays. In Sandbox everything is free.
	static bool bShop;
	const FString& SavePath() const { return bShop ? Mine : File; }
	bool Owns(const FRVCarSpec& Car) const { return !bShop || RVCareer::CarPrice(Car) <= 0 || Cars.Contains(Car.Id); }
	bool Buy(const FRVCarSpec& Car);
	int32 Garaged() const { return 1 + Cars.Num(); }
	bool HasRoom() const { return Garaged() < RVCareer::Garages()[Career.Garage].Slots; }
	bool Upgrade();
	bool BuyUsed(const RVCareer::FUsed& U);
	int32 SaleValue(const FString& Id) const; // 0 when it cannot be sold
	bool Sell(const FString& Id);
	int32 BodyCost(const FString& Id) const;
	int32 EngineCost(const FString& Id) const;
	bool Repair(const FString& Id, bool bBody, bool bEngine);
	bool Sign(const FString& Sponsor);
	// Work done for the sponsor. True when that fulfils the contract; the pay is for the caller to hand out.
	bool Progress(RVCareer::EGoal Goal, double Amount, int32& Pay);
	int32 SponsorPay(const RVCareer::FSponsor& S) const; // less when it has been fulfilled before
	bool BuyLivery(int32 Livery);
	bool BuyRare(int32 I, int64 Day);
	int32 PartCost(const FString& Id, int32 Row, int32 Choice) const; // 0 when it is owned already
	int32 KeyCost(const FString& Id, int32 Key) const;                // the same, by row * 100 + choice
	FString Blocked(const FRVBuild& Want) const; // why the garage cannot fit this, empty when it can
	FRVBuild BuildOf(const FString& Id) const { const FRVBuild* B = Builds.Find(Id); return B ? *B : FRVBuild(); }
	// The price of a build over the fitted one. Parts bought before are free.
	int32 Quote(const FString& Id, const FRVBuild& Want) const;
	bool Fit(const FString& Id, const FRVBuild& Want);

private:
	FString File, Mine;
	// profile.json as it was read, so that Career can write the shared part without touching the rest.
	mutable TSharedPtr<FJsonObject> Home;
	mutable FString HomeText;
	void ReadProgress(const TSharedPtr<FJsonObject>& O);
	void WriteProgress(const TSharedPtr<FJsonObject>& O) const;
	void ReadShared(const TSharedPtr<FJsonObject>& O);
	void WriteShared(const TSharedPtr<FJsonObject>& O) const;
	void OpenCareer();
};

namespace RV
{
	FString Clock(double Seconds); // 7:05.32
	FString Money(int32 N); // ₹1,23,456
	FString CleanPlate(const FString& S);
}
