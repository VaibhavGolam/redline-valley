// Career: what things cost, what driving pays, and who pays it. Sandbox uses none of this.
#include "RVCareer.h"
#include "RVFleet.h"
#include "RVLegends.h"
#include "RVDrive.h"
#include "RVDriver.h"
#include "RVLink.h"
#include "RVSettings.h"
#include "RVTrack.h"
#include "HAL/FileManager.h"
#include "Math/RandomStream.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

const TArray<FRVLivery>& RVLivery::List()
{
	// The order is the number of the pattern in the material, from 1.
	static const TArray<FRVLivery> All = {
		{TEXT("stripes"), TEXT("Twin stripes"), 0xf4f1e8, 0xf4f1e8, FRVLivery::Shop, 6000, nullptr},
		{TEXT("coast"), TEXT("Coast road"), 0x0f1216, 0xe23a2e, FRVLivery::Shop, 9000, nullptr},
		{TEXT("rally"), TEXT("Rally split"), 0xf2f0ea, 0xf0a020, FRVLivery::Shop, 12000, nullptr},
		{TEXT("waves"), TEXT("Konkan waves"), 0x0d5f86, 0xdff2f2, FRVLivery::Level, 4, nullptr},
		{TEXT("monsoon"), TEXT("Monsoon"), 0x9fc4d8, 0x2b5f7c, FRVLivery::Sponsor, 0, TEXT("barsaat")},
		{TEXT("flag"), TEXT("Chequered tail"), 0x0c0d0f, 0xf4f3ee, FRVLivery::Sponsor, 0, TEXT("ghatline")},
		{TEXT("contour"), TEXT("Contour lines"), 0xf0c24a, 0xf0c24a, FRVLivery::Level, 8, nullptr},
		{TEXT("king"), TEXT("Ghat King"), 0x08090b, 0xe0ad3c, FRVLivery::Crown, 0, nullptr},
		{TEXT("tiger"), TEXT("Sahyadri tiger"), 0x0d0b09, 0xe2761b, FRVLivery::Sponsor, 0, TEXT("wagh")},
		{TEXT("chai"), TEXT("Cutting chai"), 0x5c2f16, 0xf0d9ae, FRVLivery::Sponsor, 0, TEXT("kadak")},
	};
	return All;
}

FLinearColor RVLivery::Colour(uint32 C) { return FLinearColor(FColor(uint8(C >> 16), uint8(C >> 8), uint8(C))); }

namespace RVCareer
{

int32 LegendPay(int32 Legend, bool bFirst)
{
	// 15,000 for the twelfth up to 50,000 for the first; a rematch pays about a third.
	const double Up = FMath::Clamp((11 - Legend) / 11.0, 0.0, 1.0), Pay = (15000 + 35000 * Up) * (bFirst ? 1 : .3);
	return FMath::RoundToInt(Pay / 500) * 500;
}

int32 DriftPay(int32 Points) { return FMath::Clamp(Points / 3, 0, 5000); }

int32 CarPrice(const FRVCarSpec& Car)
{
	// The five first cars never had a price. The Sedan is what everybody starts with.
	static const TPair<const TCHAR*, int32> First[] = {{TEXT("sedan"), 0}, {TEXT("suv"), 35000}, {TEXT("e30"), 48000}, {TEXT("hatch"), 65000}, {TEXT("skynix"), 125000}};
	for (const auto& F : First) if (Car.Is(F.Key)) return F.Value;
	return Car.Price * 10;
}

int32 PartPrice(int32 Row, int32 Choice)
{
	if (Row >= RVPart::Swap) return RVRow::Price(Row, Choice);
	const TArray<TArray<int32>>& C = FRVFleet::Get().Cost;
	return Choice > 0 && C.IsValidIndex(Row) && C[Row].IsValidIndex(Choice) ? C[Row][Choice] * 3 : 0;
}

int32 RepFor(int32 Level) { return 75 * Level * (Level - 1); }

int32 LevelOf(int32 Rep)
{
	int32 L = 1;
	while (L < Levels && Rep >= RepFor(L + 1)) ++L;
	return L;
}

const TCHAR* Title(int32 Level)
{
	static const TCHAR* Names[] = {TEXT("Newcomer"), TEXT("Village driver"), TEXT("Ghat regular"), TEXT("Known name"), TEXT("Hairpin artist"), TEXT("Ghat racer"), TEXT("Monsoon master"), TEXT("Konkan star"), TEXT("Pride of the Sahyadri"), TEXT("Living legend")};
	return Names[FMath::Clamp((Level - 1) / 3, 0, 9)];
}

const TArray<FGarage>& Garages()
{
	static const TArray<FGarage> All = {
		{TEXT("Roadside shed"), 2, 0, 0, TEXT("Room for two cars. Fits first-stage engine, gearbox and brake parts.")},
		{TEXT("Town garage"), 5, 40000, 10, TEXT("Room for five cars, second-stage parts, engine swaps, gears and differentials, repairs 10% cheaper.")},
		{TEXT("Highway workshop"), 10, 120000, 25, TEXT("Room for ten cars, every stage of every part, the big engines and all-wheel drive, repairs 25% cheaper.")},
		{TEXT("Ghat headquarters"), 40, 300000, 40, TEXT("Room for the whole collection, repairs 40% cheaper.")},
	};
	return All;
}

int32 NeedsGarage(int32 Row, int32 Choice)
{
	if (Row >= RVPart::Swap) return RVRow::Garage(Row, Choice);
	if (Row == RVPart::Motor || Row == RVPart::Box || Row == RVPart::Brakes) return FMath::Clamp(Choice - 1, 0, 2);
	if (Row == RVPart::Turbo) return Choice >= 2 ? 2 : 0;
	return 0;
}

const TArray<FSponsor>& Sponsors()
{
	static const TArray<FSponsor> All = {
		{TEXT("kadak"), TEXT("Kadak Cutting Chai"), 1, EGoal::Finish, 3, 3000, 12000, 120, TEXT("Finish three ghats. Their stalls are at both ends of every road.")},
		{TEXT("barsaat"), TEXT("Barsaat Tyres"), 2, EGoal::CleanKm, 25, 4000, 15000, 150, TEXT("Drive 25 clean kilometres, with nothing touched.")},
		{TEXT("masala"), TEXT("Tikhat Masala Co."), 3, EGoal::Drift, 25000, 5000, 18000, 180, TEXT("Bank 25,000 drift points. They like it hot.")},
		{TEXT("ghatline"), TEXT("Ghatline Fuels"), 4, EGoal::Finish, 6, 6000, 26000, 240, TEXT("Finish six ghats with their fuel in the tank.")},
		{TEXT("sagar"), TEXT("Sagar Lahari Radio"), 6, EGoal::Record, 3, 7500, 28000, 280, TEXT("Beat your own best time three times, live on air.")},
		{TEXT("wagh"), TEXT("Wagh Energy"), 8, EGoal::Legend, 3, 10000, 45000, 400, TEXT("Beat three of the Ghat Legends. Rematches count.")},
		{TEXT("kavach"), TEXT("Kavach Helmets"), 10, EGoal::Clean, 4, 12000, 50000, 450, TEXT("Finish four ghats without damaging the car.")},
		{TEXT("shikhar"), TEXT("Shikhar Motors"), 13, EGoal::Finish, 10, 20000, 90000, 700, TEXT("The works contract: finish ten ghats in their colours.")},
	};
	return All;
}

const FSponsor* Sponsor(const FString& Key) { return Sponsors().FindByPredicate([&](const FSponsor& S) { return Key == S.Key; }); }

int64 Today()
{
	int32 Day = 0;
	if (FParse::Value(FCommandLine::Get(), TEXT("rvday="), Day)) return Day;
	return FDateTime::Now().GetTicks() / ETimespan::TicksPerDay;
}

FDaily Daily(int64 Day)
{
	FDaily D;
	FRandomStream R(int32(Day * 7919 + 17));
	for (int32 i = 0; i < 4; ++i) R.FRand();
	// A different kind every day of four, a random road.
	D.Kind = FDaily::EKind(Day % 4);
	D.Ghat = R.RandHelper(8); // the ghats alone, without the long way from the town
	D.bDown = R.RandHelper(2) == 1;
	const FRVGhat& G = FRVTrack::Ghats()[D.Ghat];
	const FString Road = G.Second ? FString(G.Name) : FString(G.Name) + (D.bDown ? TEXT(", downhill") : TEXT(", uphill"));
	switch (D.Kind)
	{
	case FDaily::Time:
	{
		// What a careful driver manages on each road in a plain car, km/h.
		static const TMap<FString, double> Pace = {{TEXT("amboli"), 72}, {TEXT("kumbharli"), 65}, {TEXT("varandha"), 61}, {TEXT("karul"), 67}, {TEXT("bhuibawada"), 71}, {TEXT("gaganbawada"), 67}, {TEXT("tamhini"), 95}, {TEXT("amba"), 71}};
		const double* V = Pace.Find(G.Key);
		D.Target = FMath::CeilToDouble(G.Km * 3600 / (V ? *V : 65) / 5) * 5;
		D.Text = FString::Printf(TEXT("Finish %s in under %d:%02d."), *Road, int32(D.Target) / 60, int32(D.Target) % 60);
		D.Short = FString::Printf(TEXT("%s under %d:%02d"), G.Name, int32(D.Target) / 60, int32(D.Target) % 60);
		break;
	}
	case FDaily::Drift:
		D.Target = 4000 + 1000 * R.RandHelper(5);
		D.Text = FString::Printf(TEXT("Bank %s drift points in one drive, on any road."), *RV::Money(int32(D.Target)).Mid(1));
		D.Short = FString::Printf(TEXT("%s drift points in one drive"), *RV::Money(int32(D.Target)).Mid(1));
		break;
	case FDaily::Clean:
		D.Target = 4 + R.RandHelper(4);
		D.Text = FString::Printf(TEXT("Drive %d clean kilometres in a row, on any road."), int32(D.Target));
		D.Short = FString::Printf(TEXT("%d clean km in a row"), int32(D.Target));
		break;
	default:
		D.Target = .05;
		D.Text = FString::Printf(TEXT("Finish %s with less than 5%% new damage."), *Road);
		D.Short = FString::Printf(TEXT("%s without damage"), G.Name);
	}
	return D;
}

TArray<FUsed> Used(int64 Day)
{
	const FRVFleet& F = FRVFleet::Get();
	FRandomStream R(int32(Day * 104729 + 5));
	for (int32 i = 0; i < 4; ++i) R.FRand();
	TArray<int32> Pool;
	for (int32 i = 0; i < F.Cars.Num(); ++i) if (CarPrice(F.Cars[i]) > 0) Pool.Add(i);
	TArray<FUsed> All;
	while (All.Num() < 5 && Pool.Num())
	{
		const int32 At = R.RandHelper(Pool.Num());
		FUsed U;
		U.Car = Pool[At];
		Pool.RemoveAt(At);
		U.Wear.Body = R.FRandRange(.06f, .5f); U.Wear.Engine = R.FRandRange(.2f, .85f);
		U.Wear.Km = FMath::RoundToInt(R.FRandRange(18, 190)) * 1000;
		for (double& D : U.Wear.Dents) D = U.Wear.Body * R.FRandRange(.1f, 1.f);
		// Some were somebody's project.
		static const int32 Rows[] = {RVPart::Paint, RVPart::Rims, RVPart::Motor, RVPart::Turbo, RVPart::Brakes, RVPart::Springs, RVPart::Pipes};
		const int32 Extras = R.RandHelper(4);
		for (int32 k = 0; k < Extras; ++k)
		{
			const int32 Row = Rows[R.RandHelper(UE_ARRAY_COUNT(Rows))];
			if (F.Cars[U.Car].Hidden.Contains(Row) || U.Parts.ContainsByPredicate([&](int32 V) { return V / 100 == Row; })) continue;
			const int32 Most = Row == RVPart::Motor || Row == RVPart::Turbo || Row == RVPart::Brakes ? 1 : F.Options[Row].Num() - 1;
			U.Parts.Add(Row * 100 + 1 + R.RandHelper(Most));
		}
		double Worth = CarPrice(F.Cars[U.Car]) * (.8 - .22 * U.Wear.Body - .2 * U.Wear.Engine) * R.FRandRange(.92f, 1.04f);
		for (const int32 V : U.Parts) Worth += PartPrice(V / 100, V % 100) * .3;
		U.Price = FMath::RoundToInt(Worth / 500) * 500;
		All.Add(U);
	}
	return All;
}

const TArray<FRare>& Rares()
{
	static const TArray<FRare> All = {{15, 90000, 4}, {13, 120000, 5}, {14, 150000, 7}, {16, 250000, 10}};
	return All;
}

bool IsRareOpen(int32 I, int64 Day) { return (Day + I) % 2 == 0; }

namespace
{
	int32 Cost(double Full, double Part, int32 Garage)
	{
		if (Part < .005) return 0;
		const int32 Off = Garages()[FMath::Clamp(Garage, 0, Garages().Num() - 1)].Off;
		return FMath::Max(50, FMath::RoundToInt(Full * Part * (100 - Off) / 100 / 50) * 50);
	}
}
int32 BodyCost(int32 CarPrice, const FRVWear& W, int32 Garage) { return Cost(5000 + CarPrice * .05, W.Body, Garage); }
int32 EngineCost(int32 CarPrice, const FRVWear& W, int32 Garage) { return Cost(5000 + CarPrice * .04, W.Engine, Garage); }
double Health(const FRVWear& W) { return 1 - .14 * FMath::Clamp((W.Engine - .25) / .75, 0.0, 1.0); }

FString Check(const FString& File)
{
	FString Report;
	int32 Bad = 0;
	auto Is = [&](bool bOk, const TCHAR* What) { Bad += !bOk; Report += FString(bOk ? TEXT("PASS  ") : TEXT("FAIL  ")) + What + TEXT("\n"); };
	const TGuardValue<bool> Keep(FRVProfile::bShop, false);
	const FString Home = File + TEXT(".save.json"), Mine = FRVProfile::CareerFile(Home);
	auto Clear = [&] { for (const FString& F : {Home, Mine, Home + TEXT(".damaged"), Mine + TEXT(".damaged")}) IFileManager::Get().Delete(*F, false, true, true); };
	auto Read = [](const FString& F) { FString T; FFileHelper::LoadFileToString(T, *F); return T; };
	Clear();
	const FRVFleet& F = FRVFleet::Get();
	const FRVCarSpec &Vayu = F.Car(F.Find(TEXT("vayu"))), &Taxi = F.Car(F.Find(TEXT("taxi"))), &Sedan = F.Car(F.Find(TEXT("sedan")));

	// A save from version 0.10, with a field this version does not know.
	FFileHelper::SaveStringToFile(TEXT("{\"coins\":1500,\"bestTime\":612.5,\"bestDrift\":4321,\"rank\":7,\"car\":\"vayu\",\"name\":\"Asha\",\"beaten\":{\"bablu\":2},\"times\":{\"amba.down\":580},\"builds\":{\"vayu\":{\"parts\":[3,2,1,0,0,3,2,3,1,3],\"plate\":\"MH 07\",\"gift\":12}},\"options\":{},\"driver\":{},\"later\":42}"), *Home);
	FRVProfile A;
	A.LoadFrom(Home);
	Is(!FRVProfile::bShop && A.Current == TEXT("vayu") && A.BestTime == 612.5 && A.BestDrift == 4321 && A.Rank == 7 && A.Beaten.FindRef(TEXT("bablu")) == 2 && A.BuildOf(TEXT("vayu")).Gift == 12, TEXT("a save from 0.10 opens in Sandbox with everything in it"));
	Is(A.Owns(Vayu) && A.Quote(TEXT("vayu"), FRVBuild()) == 0 && A.HasGift(13) && A.HasLivery(8) && A.Blocked(A.BuildOf(TEXT("vayu"))).IsEmpty(), TEXT("in Sandbox every car, part and livery is free"));
	FRVBuild Styled = A.BuildOf(TEXT("vayu")); Styled.Livery = 4;
	A.Fit(TEXT("vayu"), Styled);
	A.SetMode(true);
	Is(FRVProfile::bShop && A.Coins == StartMoney && A.Current == TEXT("sedan") && A.Rank == 0 && A.Beaten.Num() == 0 && A.BestTime == 0 && A.Name == TEXT("Asha"), TEXT("Career starts fresh: 25,000, a Sedan, no records, the same driver"));
	Is(A.Owns(Sedan) && !A.Owns(Vayu) && !A.HasGift(12) && !A.HasGift(13) && !A.HasLivery(1), TEXT("in Career things have to be earned"));

	// Money.
	Is(!A.Buy(Taxi) && A.Coins == StartMoney, TEXT("a car that costs too much is refused, nothing is charged"));
	A.Coins = CarPrice(Taxi) + 7000;
	Is(A.Buy(Taxi) && A.Coins == 7000 && A.Buy(Taxi) && A.Coins == 7000, TEXT("a car is charged once"));
	A.Coins = 9000000;
	Is(!A.HasRoom() && !A.Buy(Vayu) && A.Coins == 9000000, TEXT("the shed holds two cars"));
	FRVBuild B;
	B.Part[RVPart::Motor] = 2;
	Is(!A.Blocked(B).IsEmpty() && !A.Fit(TEXT("taxi"), B), TEXT("a second-stage engine needs the town garage"));
	Is(A.Upgrade() && A.Career.Garage == 1 && A.Coins == 9000000 - 40000 && A.Buy(Vayu), TEXT("a better garage has room"));
	int32 Had = A.Coins;
	const int32 Price = A.Quote(TEXT("taxi"), B);
	Is(Price == PartPrice(RVPart::Motor, 2) && A.Fit(TEXT("taxi"), B) && A.Coins == Had - Price && A.Quote(TEXT("taxi"), FRVBuild()) == 0 && A.Fit(TEXT("taxi"), FRVBuild()) && A.Quote(TEXT("taxi"), B) == 0 && A.Quote(TEXT("sedan"), B) == Price, TEXT("parts are charged once and belong to one car"));

	// Wear and repairs.
	FRVWear& W = A.Career.Wear.FindOrAdd(TEXT("taxi"));
	W.Body = .4; W.Engine = 1; W.Dents[1] = .7;
	Had = A.Coins;
	const int32 Body = A.BodyCost(TEXT("taxi")), Engine = A.EngineCost(TEXT("taxi"));
	Is(Body > 0 && Engine > 0 && FMath::IsNearlyEqual(Health(W), .86) && A.Repair(TEXT("taxi"), true, false) && A.Coins == Had - Body && A.Career.Wear[TEXT("taxi")].Dents[1] == 0 && A.EngineCost(TEXT("taxi")) == Engine, TEXT("a body repair clears the dents and leaves the engine"));
	A.Coins = Engine - 1;
	Is(!A.Repair(TEXT("taxi"), false, true) && A.Coins == Engine - 1, TEXT("a service that cannot be paid is refused"));
	Is(A.Repair(TEXT("sedan"), true, true), TEXT("repairing a sound car costs nothing"));

	// The daily things are the same all day and make sense.
	bool bUsed = true, bDaily = true, bRare = true;
	for (int64 Day = 740000; Day < 740400; ++Day)
	{
		const TArray<FUsed> U = Used(Day), Again = Used(Day);
		bUsed &= U.Num() == 5;
		for (int32 i = 0; i < U.Num(); ++i)
		{
			const int32 New = CarPrice(F.Car(U[i].Car));
			bUsed &= U[i].Price == Again[i].Price && U[i].Car == Again[i].Car && U[i].Price >= New * .3 && U[i].Price < New + 25000 && New > 0;
			for (const int32 V : U[i].Parts) bUsed &= F.Options.IsValidIndex(V / 100) && V % 100 > 0 && V % 100 < F.Options[V / 100].Num();
		}
		const FDaily D = Daily(Day);
		bDaily &= D.Target > 0 && FRVTrack::Ghats().IsValidIndex(D.Ghat) && !D.Text.IsEmpty() && (D.Kind != FDaily::Time || (D.Target > 400 && D.Target < 1300));
		int32 Open = 0;
		for (int32 i = 0; i < Rares().Num(); ++i) Open += IsRareOpen(i, Day);
		bRare &= Open == 2;
	}
	Is(bUsed, TEXT("400 days of used cars: five a day, fair prices, parts that exist"));
	Is(bDaily, TEXT("400 days of challenges that can be driven"));
	Is(bRare, TEXT("two special parts on the shelf every day"));
	{
		A.Coins = 9000000;
		const TArray<FUsed> U = Used(740001);
		const FUsed* One = U.FindByPredicate([&](const FUsed& Q) { return !A.Owns(F.Car(Q.Car)); });
		Had = A.Coins;
		Is(One && A.BuyUsed(*One) && A.Coins == Had - One->Price && A.Owns(F.Car(One->Car)) && A.Career.Wear.FindRef(F.Car(One->Car).Id).Engine == One->Wear.Engine && A.Quote(F.Car(One->Car).Id, A.BuildOf(F.Car(One->Car).Id)) == 0, TEXT("a used car comes with its wear and its parts"));
		const FString Id = One ? F.Car(One->Car).Id : FString();
		const int32 Back = A.SaleValue(Id);
		Had = A.Coins;
		Is(Back > 0 && Back < One->Price && A.Sell(Id) && A.Coins == Had + Back && !A.Cars.Contains(Id) && !A.Career.Wear.Contains(Id), TEXT("selling pays less than buying, and the car is gone"));
		Is(!A.Sell(TEXT("sedan")), TEXT("the Sedan cannot be sold"));
	}

	// Reputation, sponsors, liveries.
	bool bLevels = LevelOf(0) == 1 && LevelOf(100000000) == Levels;
	for (int32 L = 2; L <= Levels; ++L) bLevels &= LevelOf(RepFor(L)) == L && LevelOf(RepFor(L) - 1) == L - 1;
	Is(bLevels, TEXT("thirty driver levels, each reached at its mark"));
	Is(LegendPay(11, true) == 15000 && LegendPay(0, true) == 50000 && LegendPay(0, false) == 15000, TEXT("Legends pay 15,000 to 50,000"));
	Had = A.Coins;
	Is(!A.Sign(TEXT("wagh")) && A.Sign(TEXT("kadak")) && A.Coins == Had + 3000 && A.Career.Sponsor == TEXT("kadak"), TEXT("a contract needs its level and pays on signing"));
	int32 Paid = 0;
	A.Progress(EGoal::Drift, 99999, Paid); const bool bNone = Paid == 0 && A.Career.SponsorDone == 0;
	A.Progress(EGoal::Finish, 1, Paid); A.Progress(EGoal::Finish, 1, Paid);
	Is(bNone && Paid == 0 && A.Progress(EGoal::Finish, 1, Paid) && Paid == 12000 && A.Career.Sponsor.IsEmpty() && A.HasLivery(10), TEXT("only the right goal counts; the third finish pays and brings the livery"));
	Had = A.Coins;
	Is(A.Sign(TEXT("kadak")) && A.Coins == Had, TEXT("signing again brings no second bonus"));
	A.Coins = 6000;
	Is(A.BuyLivery(1) && A.Coins == 0 && A.HasLivery(1) && !A.BuyLivery(2) && !A.HasLivery(8), TEXT("liveries are bought or earned"));
	A.Rank = 1;
	Is(A.HasLivery(8), TEXT("the top of the board wears the Ghat King"));
	A.Coins = 90000; A.Career.Rep = RepFor(4);
	Is(!A.BuyRare(0, 1) && A.BuyRare(0, 2) && A.Coins == 0 && A.HasGift(15) && !A.HasGift(13), TEXT("special parts: only when on the shelf, only with the level"));

	// Everything comes back, and the two modes never mix.
	A.BestTime = 555; A.Career.Km = 123.5; A.Career.DailyDone = 740001; A.SetOpt(RVOpt::ChaseFov, 500); A.Look.Add(TEXT("hair"), 3);
	FRVBuild L; L.Livery = 1; L.Gift = 15; A.Fit(TEXT("taxi"), L);
	A.Save();
	FRVProfile C;
	C.LoadFrom(Home);
	Is(FRVProfile::bShop && C.Coins == A.Coins && C.Career.Garage == 1 && C.Career.Rep == A.Career.Rep && C.Career.Km == 123.5 && C.Career.DailyDone == 740001 && C.Career.Sponsor == TEXT("kadak") && C.HasGift(15) && C.HasLivery(1) && C.BuildOf(TEXT("taxi")) == L && FMath::IsNearlyEqual(C.Career.Wear.FindRef(TEXT("taxi")).Engine, 1) && C.BestTime == 555, TEXT("the game reopens in Career with everything in place"));
	C.SetMode(false);
	Is(C.BestTime == 612.5 && C.Rank == 7 && C.BuildOf(TEXT("vayu")) == Styled && C.Current == TEXT("vayu") && C.Opt(RVOpt::ChaseFov) == 110 && C.Look.FindRef(TEXT("hair")) == 3, TEXT("Sandbox is as it was left; settings and clothes are shared"));
	C.BestDrift = 5000; C.Save();
	Is(Read(Mine).Contains(TEXT("555")) && !Read(Home).Contains(TEXT("\"garage\"")), TEXT("the two saves stay apart"));
	FFileHelper::SaveStringToFile(TEXT("{ broken"), *Mine);
	C.SetMode(true);
	Is(C.Coins == StartMoney && FPaths::FileExists(Mine + TEXT(".damaged")), TEXT("a damaged Career file is kept aside"));
	C.SetMode(false);
	Is(C.BestTime == 612.5 && C.BestDrift == 5000, TEXT("and Sandbox is not touched by it"));
	// The set-up of 0.12.
	{
		int32 Fronts = 0, Alls = 0;
		for (const FRVCarSpec& Q : F.Cars) { Fronts += Q.Drive == 1; Alls += Q.Drive == 3; }
		Is(F.Cars.Num() == 25 && Fronts == 4 && Alls == 7, TEXT("25 cars: 4 pulled by the front wheels, 7 by all four, 14 pushed by the rear"));
		const FRVTune Plain;
		FRVBuild S;
		bool bSame = true, bOrder = true, bLimits = true;
		const FRVTune None(S);
		bSame &= !None.bGears && None.Corner == 1 && None.Bite == 1 && None.Rub == 1 && None.Scrub == 0 && None.ToeF == 0 && None.ToeR == 0 && None.PowerLock == 0 && None.CoastLock == 0;
		FRandomStream R(12);
		for (int32 n = 0; n < 600; ++n)
		{
			FRVBuild Q;
			for (int32 Row = RVPart::Swap; Row <= RVPart::ToeRear; ++Row) { const FRVRowInfo& I = RVRow::Of(Row); RVRow::Set(Q, Row, R.RandRange(I.Lo - 3, I.Hi + 3)); const int32 V = RVRow::Get(Q, Row); bLimits &= V >= I.Lo && V <= I.Hi; }
			const FRVTune T(Q);
			const int32 Car = n % F.Cars.Num();
			for (int32 g = 1; g <= RVDrive::Gears(Car); ++g)
			{
				const double A0 = RVDrive::Geared(Car, T, g), B0 = RVDrive::Geared(Car, T, g + 1), Old = RVDrive::Geared(Car, None, g);
				bOrder &= A0 > 0 && FMath::Abs(A0 / Old - 1) < .45 && (g == RVDrive::Gears(Car) || (B0 < A0 && B0 > A0 * .45));
			}
			bLimits &= T.Corner > .9 && T.Corner < 1.05 && T.Bite > .9 && T.Bite < 1.05 && RVDrive::Strength(Car, T) > .6 && RVDrive::Strength(Car, T) < 2.2;
		}
		Is(bSame, TEXT("a car nobody touched has a neutral set-up"));
		Is(bOrder, TEXT("600 random gearboxes: every gear stays between its neighbours"));
		Is(bLimits, TEXT("600 random set-ups stay within their limits"));

		FRVProfile D;
		D.LoadFrom(Home);
		RVRow::Set(S, RVPart::Swap, 5); RVRow::Set(S, RVPart::Drive, 3); RVRow::Set(S, RVPart::Final, 3); RVRow::Set(S, RVPart::Gear2, -2); RVRow::Set(S, RVPart::PowerLock, 4); RVRow::Set(S, RVPart::Camber, 3); RVRow::Set(S, RVPart::ToeRear, -1);
		RVRow::Set(S, RVPart::Shape, 4, 0); RVRow::Set(S, RVPart::Along, -7, 0); RVRow::Set(S, RVPart::Ink, 5, 0);
		RVRow::Set(S, RVPart::Shape, RVVinyl::WordsShape(), 3); S.Vinyl[3].Words = TEXT("KONKAN 07");
		D.Fit(TEXT("taxi"), S);
		FRVProfile E;
		E.LoadFrom(Home);
		Is(E.BuildOf(TEXT("taxi")) == S && E.BuildOf(TEXT("vayu")) == Styled && E.BestTime == 612.5, TEXT("a set-up and a vinyl come back from the save; the other cars are as they were"));
		E.SetMode(true);
		E.Coins = 9000000;
		Is(!E.Blocked(S).IsEmpty(), TEXT("a big engine and all-wheel drive need the highway workshop"));
		E.Career.Garage = 2;
		const int32 All = E.Quote(TEXT("sedan"), S), Want = RVSwap::List()[4].Price + 90000 + 12000 + 15000 + 3000 + 2 * 1000;
		Had = E.Coins;
		Is(All == Want && E.Fit(TEXT("sedan"), S) && E.Coins == Had - Want, TEXT("each part of the set-up is charged once"));
		FRVBuild Other = S;
		RVRow::Set(Other, RVPart::Final, -4); RVRow::Set(Other, RVPart::Gear4, 2); RVRow::Set(Other, RVPart::CoastLock, 5); RVRow::Set(Other, RVPart::ToeFront, 3); Other.Vinyl[3] = FRVVinyl(); RVRow::Set(Other, RVPart::Shape, 8, 5);
		Is(E.Quote(TEXT("sedan"), Other) == 0 && E.Quote(TEXT("sedan"), FRVBuild()) == 0, TEXT("adjusting what has been bought is free"));
		RVRow::Set(Other, RVPart::Swap, 6); RVRow::Set(Other, RVPart::Shape, 9, 1);
		Is(E.Quote(TEXT("sedan"), Other) == RVSwap::List()[5].Price + 1000, TEXT("another engine and a third layer cost their own price"));
	}
	{
		const FString Told = FRVLink::Check();
		Is(Told.IsEmpty(), *(FString(TEXT("the other player's car arrives as it was sent, and damaged messages do no harm")) + (Told.IsEmpty() ? TEXT("") : TEXT(": ")) + Told));
	}
	{ const FString Told = FRVDriver::Check(); Is(Told.StartsWith(TEXT("wheel 270 ")) || Told.StartsWith(TEXT("wheel 269 ")), *(FString(TEXT("the steering wheel: ")) + Told)); }
	Is(RV::Money(1234567) == TEXT("\u20B912,34,567"), TEXT("Indian digit grouping"));
	Clear();
	return FString::Printf(TEXT("%s\n"), Bad ? TEXT("FAILED") : TEXT("ALL PASSED")) + Report;
}

}
