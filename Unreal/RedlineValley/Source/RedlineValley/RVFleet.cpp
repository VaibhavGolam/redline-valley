#include "RVFleet.h"
#include "RVSettings.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "HAL/PlatformProcess.h"
#include "HAL/FileManager.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonWriter.h"
#include "Serialization/JsonSerializer.h"

using FObj = TSharedPtr<FJsonObject>;
using FValues = TArray<TSharedPtr<FJsonValue>>;

const TArray<FRVGift>& RVGift::List()
{
	// Power, boost, shift time, grip, body roll, brakes.
	static const TArray<FRVGift> All = {
		{TEXT("tara"), TEXT("The Mist's carbon brakes"), TEXT("Brakes 7% harder, holds the road a little better"), 0xc9d2d8, 1, .12f, 1, 0, 1, 1.012, 1, 1.07},
		{TEXT("rane"), TEXT("Thunder's race camshaft"), TEXT("6% more power"), 0x8e1018, 1, .2f, 1.06, 0, 1, 1, 1, 1},
		{TEXT("kabir"), TEXT("Kaze's slide springs"), TEXT("The body leans 18% less in a drift"), 0x5a3f94, 1, .22f, 1, 0, 1, 1.008, .82, 1},
		{TEXT("vidya"), TEXT("Volt's quick shifter"), TEXT("Changes gear 28% faster"), 0x1aa7c4, 1, .16f, 1, 0, .72, 1, 1, 1},
		{TEXT("zoya"), TEXT("Storm's soft tyres"), TEXT("2.5% more grip"), 0x3d566e, 1, .24f, 1, 0, 1, 1.025, 1, 1},
		{TEXT("neil"), TEXT("Skyline's twin turbo"), TEXT("3% more power, and more boost with a turbo"), 0x2f6fd0, 1, .18f, 1.03, .03, 1, 1, 1, 1},
		{TEXT("rocky"), TEXT("Old School flywheel"), TEXT("Lighter: shifts 14% faster, 2% more power"), 0xc79a3e, 1, .2f, 1.02, 0, .86, 1, 1, 1},
		{TEXT("pinky"), TEXT("Pinky's hand-built head"), TEXT("4% more power"), 0xc2487a, 1, .22f, 1.04, 0, 1, 1, 1, 1},
		{TEXT("meera"), TEXT("High Ground dampers"), TEXT("Leans 14% less, brakes 2% harder"), 0x3f6b46, 1, .3f, 1, 0, 1, 1, .86, 1.02},
		{TEXT("bhau"), TEXT("Overload's wide pipe"), TEXT("3.5% more power"), 0xb06a3c, 1, .26f, 1.035, 0, 1, 1, 1, 1},
		{TEXT("chotu"), TEXT("Lemon's short lever"), TEXT("Changes gear 15% faster"), 0xd8c02a, .6f, .24f, 1, 0, .85, 1, 1, 1},
		{TEXT("bablu"), TEXT("Meter Down brake pads"), TEXT("Brakes 4% harder"), 0x22252a, .9f, .3f, 1, 0, 1, 1, 1, 1.04},
	};
	return All;
}

FRVTune::FRVTune(const FRVBuild& B)
{
	// buildStats in parts.mjs.
	static const double Powers[] = {1, 1.085, 1.17, 1.27}, Boosts[] = {0, .125, .215}, Shifts[] = {1, .82, .62, .445};
	static const double Grips[] = {1, 1.044, 1.083, 1.019}, Rolls[] = {1, .79, .61, 1.08}, Drops[] = {0, .013, .024, -.046}, Stops[] = {1, 1.08, 1.155, 1.225};
	auto At = [&](int32 Row, int32 Most) { return FMath::Clamp(B.Part[Row], 0, Most); };
	Motor = At(RVPart::Motor, 3); Turbo = At(RVPart::Turbo, 2); Box = At(RVPart::Box, 3); Pipe = At(RVPart::Pipes, 5);
	const int32 Ride = At(RVPart::Springs, 3);
	Power = Powers[Motor]; Boost = Boosts[Turbo]; Shift = Shifts[Box];
	Grip = Grips[Ride]; Roll = Rolls[Ride]; Drop = Drops[Ride]; Stop = Stops[At(RVPart::Brakes, 3)];
	if (RVGift::List().IsValidIndex(B.Gift - 1))
	{
		const FRVGift& G = RVGift::List()[B.Gift - 1];
		Power *= G.Power; Boost += G.Boost; Shift *= G.Shift; Grip *= G.Grip; Roll *= G.Roll; Stop *= G.Stop;
	}
}

const FRVFleet& FRVFleet::Get()
{
	static const FRVFleet One;
	return One;
}

FRVFleet::FRVFleet()
{
	const FString Path = FPaths::ProjectContentDir() / TEXT("Data/Cars/fleet.json");
	FString Text;
	FObj Root;
	if (!FFileHelper::LoadFileToString(Text, *Path) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Root) || !Root.IsValid())
	{
		Error = TEXT("Missing ") + Path;
		return;
	}
	auto Strings = [](const FValues& A) { TArray<FString> R; for (const auto& V : A) R.Add(V->AsString()); return R; };
	auto Ints = [](const FValues& A) { TArray<int32> R; for (const auto& V : A) R.Add(FMath::RoundToInt(V->AsNumber())); return R; };
	Titles = Strings(Root->GetArrayField(TEXT("titles")));
	Details = Strings(Root->GetArrayField(TEXT("details")));
	Focus = Strings(Root->GetArrayField(TEXT("focus")));
	for (const auto& V : Root->GetArrayField(TEXT("options"))) Options.Add(Strings(V->AsArray()));
	for (const auto& V : Root->GetArrayField(TEXT("cost"))) Cost.Add(Ints(V->AsArray()));
	for (const auto& V : Root->GetArrayField(TEXT("colors"))) Paints.Add(FColor::FromHex(V->AsString()));
	for (const auto& V : Root->GetArrayField(TEXT("tabs")))
	{
		const FObj& O = V->AsObject();
		Tabs.Add({O->GetStringField(TEXT("name")), O->GetStringField(TEXT("title")), O->GetStringField(TEXT("help")), Ints(O->GetArrayField(TEXT("rows")))});
	}
	for (const auto& V : Root->GetArrayField(TEXT("cars")))
	{
		const FObj& O = V->AsObject();
		auto Num = [&](const TCHAR* Name) { return O->GetNumberField(Name); };
		FRVCarSpec C;
		C.Id = O->GetStringField(TEXT("id")); C.Name = O->GetStringField(TEXT("name"));
		C.Voice = O->GetStringField(TEXT("voice")); C.Plate = O->GetStringField(TEXT("plate"));
		C.Colour = FColor::FromHex(O->GetStringField(TEXT("colour")));
		C.Price = FMath::RoundToInt(Num(TEXT("price")));
		const FValues& Rate = O->GetArrayField(TEXT("ratings"));
		for (int32 i = 0; i < 3 && i < Rate.Num(); ++i) C.Ratings[i] = Rate[i]->AsNumber();
		const FValues& Size = O->GetArrayField(TEXT("size"));
		C.Width = Size[0]->AsNumber(); C.Length = Size[1]->AsNumber();
		C.Wheel = Num(TEXT("wheel")); C.Lift = Num(TEXT("lift")); C.Pitch = Num(TEXT("pitch"));
		C.bMade = Num(TEXT("pull")) > 0;
		if (C.bMade) { C.Pull = Num(TEXT("pull")); C.Turn = Num(TEXT("turn")); C.Hold = Num(TEXT("hold")); C.Stop = Num(TEXT("stop")); C.Max = Num(TEXT("max")); }
		for (const auto& L : O->GetObjectField(TEXT("labels"))->Values) C.Labels.Add(FCString::Atoi(*FString(L.Key)), Strings(L.Value->AsArray()));
		for (const auto& L : O->GetObjectField(TEXT("titles"))->Values) C.Titles.Add(FCString::Atoi(*FString(L.Key)), L.Value->AsString());
		C.Hidden = Ints(O->GetArrayField(TEXT("hidden")));
		for (const auto& L : O->GetObjectField(TEXT("shots"))->Values)
		{
			TArray<double> S;
			for (const auto& N : L.Value->AsArray()) S.Add(N->AsNumber());
			if (S.Num() >= 6) C.Shots.Add(FString(L.Key), S);
		}
		Cars.Add(MoveTemp(C));
	}
}

int32 FRVFleet::Find(const FString& Id) const
{
	const int32 I = Cars.IndexOfByPredicate([&](const FRVCarSpec& C) { return C.Id == Id; });
	return I >= 0 ? I : FMath::Max(0, Cars.IndexOfByPredicate([](const FRVCarSpec& C) { return C.Id == TEXT("sedan"); }));
}

const TArray<FString>& FRVFleet::Labels(int32 I, int32 Row) const
{
	static const TArray<FString> None;
	if (const TArray<FString>* Own = Car(I).Labels.Find(Row)) return *Own;
	return Options.IsValidIndex(Row) ? Options[Row] : None;
}

FString FRVFleet::Title(int32 I, int32 Row) const
{
	if (Row == RVPart::Gift) return TEXT("Won part");
	if (const FString* Own = Car(I).Titles.Find(Row)) return *Own;
	return Titles.IsValidIndex(Row) ? Titles[Row] : FString();
}

FString RV::Clock(double S)
{
	const int64 Ms = FMath::RoundToInt64(FMath::Max(0.0, S) * 1000);
	return FString::Printf(TEXT("%lld:%05.2f"), Ms / 60000, (Ms % 60000) / 1000.0);
}

FString RV::Money(int32 N)
{
	// Indian grouping: the last three digits, then pairs.
	FString S = FString::FromInt(FMath::Abs(N)), Out;
	if (S.Len() > 3)
	{
		Out = TEXT(",") + S.Right(3);
		S.LeftChopInline(3);
		while (S.Len() > 2) { Out = TEXT(",") + S.Right(2) + Out; S.LeftChopInline(2); }
	}
	return (N < 0 ? TEXT("-\u20B9") : TEXT("\u20B9")) + S + Out;
}

FString RV::CleanPlate(const FString& Text)
{
	FString Out;
	for (const TCHAR Raw : Text)
	{
		const TCHAR C = FChar::ToUpper(Raw);
		if ((C >= 'A' && C <= 'Z') || (C >= '0' && C <= '9') || C == '-' || (C == ' ' && !Out.IsEmpty() && !Out.EndsWith(TEXT(" ")))) Out.AppendChar(C);
	}
	return Out.Left(12).TrimEnd();
}

bool FRVProfile::bShop = false;

int32 FRVProfile::Opt(int32 Id) const
{
	const FRVOption& O = RVSettings::List()[Id];
	const int32* V = Options.Find(O.Key);
	return V ? FMath::Clamp(*V, O.Min, O.Max) : O.Default;
}

void FRVProfile::SetOpt(int32 Id, int32 Value)
{
	const FRVOption& O = RVSettings::List()[Id];
	Options.Add(O.Key, FMath::Clamp(Value, O.Min, O.Max));
}

void FRVProfile::Load()
{
	if (!FParse::Value(FCommandLine::Get(), TEXT("save="), File)) File = FString(FPlatformProcess::UserSettingsDir()) / TEXT("RedlineValley/profile.json");
	FString Text;
	FObj O;
	if (FFileHelper::LoadFileToString(Text, *File))
	{
		if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), O) || !O.IsValid())
		{
			// Keep a damaged file for a look; never overwrite it silently.
			IFileManager::Get().Copy(*(File + TEXT(".damaged")), *File);
			return;
		}
		double N = 0;
		if (O->TryGetNumberField(TEXT("coins"), N)) Coins = FMath::Max(0, FMath::RoundToInt(N));
		if (O->TryGetNumberField(TEXT("bestTime"), N)) BestTime = N;
		if (O->TryGetNumberField(TEXT("bestDrift"), N)) BestDrift = FMath::RoundToInt(N);
		if (O->TryGetNumberField(TEXT("graphics"), N)) Graphics = FMath::RoundToInt(N);
		O->TryGetBoolField(TEXT("manual"), bManual);
		O->TryGetStringField(TEXT("ghat"), Ghat);
		if (O->TryGetNumberField(TEXT("rank"), N)) Rank = FMath::Max(0, FMath::RoundToInt(N));
		const FObj* Kept;
		if (O->TryGetObjectField(TEXT("times"), Kept)) for (const auto& E : (*Kept)->Values) if (E.Value->TryGetNumber(N) && N > 0) Times.Add(FString(E.Key), N);
		if (O->TryGetObjectField(TEXT("rivalTimes"), Kept)) for (const auto& E : (*Kept)->Values) if (E.Value->TryGetNumber(N) && N > 0) RivalTimes.Add(FString(E.Key), N);
		if (O->TryGetObjectField(TEXT("beaten"), Kept)) for (const auto& E : (*Kept)->Values) if (E.Value->TryGetNumber(N)) Beaten.Add(FString(E.Key), FMath::RoundToInt(N));
		O->TryGetStringField(TEXT("car"), Current);
		O->TryGetStringField(TEXT("name"), Name);
		Name.LeftInline(14);
		const FValues* List;
		if (O->TryGetArrayField(TEXT("cars"), List)) for (const auto& V : *List) Cars.Add(V->AsString());
		const FObj* Map;
		if (O->TryGetObjectField(TEXT("builds"), Map)) for (const auto& E : (*Map)->Values)
		{
			const FObj* One;
			if (!E.Value->TryGetObject(One)) continue;
			FRVBuild B;
			if ((*One)->TryGetArrayField(TEXT("parts"), List))
				for (int32 i = 0; i < RVPart::Plate && i < List->Num(); ++i)
				{
					const int32 Most = FRVFleet::Get().Options.IsValidIndex(i) ? FRVFleet::Get().Options[i].Num() - 1 : 0;
					const int32 V = FMath::RoundToInt((*List)[i]->AsNumber());
					B.Part[i] = V >= 0 && V <= Most ? V : 0;
				}
			(*One)->TryGetStringField(TEXT("plate"), B.Plate);
			B.Plate = RV::CleanPlate(B.Plate);
			if ((*One)->TryGetNumberField(TEXT("gift"), N) && HasGift(FMath::RoundToInt(N))) B.Gift = FMath::RoundToInt(N);
			Builds.Add(FString(E.Key), B);
		}
		for (TPair<const TCHAR*, TMap<FString, int32>*> Set : {TPair<const TCHAR*, TMap<FString, int32>*>(TEXT("options"), &Options), {TEXT("driver"), &Look}})
			if (O->TryGetObjectField(Set.Key, Map)) for (const auto& E : (*Map)->Values) if (E.Value->TryGetNumber(N)) Set.Value->Add(FString(E.Key), FMath::RoundToInt(N));
		if (O->TryGetObjectField(TEXT("bought"), Map)) for (const auto& E : (*Map)->Values)
		{
			if (!E.Value->TryGetArray(List)) continue;
			TSet<int32>& Have = Parts.FindOrAdd(FString(E.Key));
			for (const auto& V : *List) Have.Add(FMath::RoundToInt(V->AsNumber()));
		}
		return;
	}
	// First run of this version: bring over what the previous one kept beside the game.
	if (FFileHelper::LoadFileToString(Text, *(FPaths::ProjectSavedDir() / TEXT("best-ascent.txt")))) BestTime = FCString::Atod(*Text);
	if (FFileHelper::LoadFileToString(Text, *(FPaths::ProjectSavedDir() / TEXT("graphics.txt")))) Graphics = FCString::Atoi(*Text);
}

void FRVProfile::Save() const
{
	if (File.IsEmpty()) return;
	const FObj O = MakeShared<FJsonObject>();
	O->SetNumberField(TEXT("coins"), Coins);
	O->SetNumberField(TEXT("bestTime"), BestTime);
	O->SetNumberField(TEXT("bestDrift"), BestDrift);
	O->SetNumberField(TEXT("graphics"), Graphics);
	O->SetBoolField(TEXT("manual"), bManual);
	O->SetStringField(TEXT("ghat"), Ghat);
	O->SetNumberField(TEXT("rank"), Rank);
	{
		const FObj T = MakeShared<FJsonObject>(), R = MakeShared<FJsonObject>(), B = MakeShared<FJsonObject>();
		for (const auto& E : Times) T->SetNumberField(E.Key, E.Value);
		for (const auto& E : RivalTimes) R->SetNumberField(E.Key, E.Value);
		for (const auto& E : Beaten) B->SetNumberField(E.Key, E.Value);
		O->SetObjectField(TEXT("times"), T); O->SetObjectField(TEXT("rivalTimes"), R); O->SetObjectField(TEXT("beaten"), B);
	}
	O->SetStringField(TEXT("car"), Current);
	O->SetStringField(TEXT("name"), Name);
	FValues List;
	for (const FString& C : Cars) List.Add(MakeShared<FJsonValueString>(C));
	O->SetArrayField(TEXT("cars"), List);
	const FObj Fitted = MakeShared<FJsonObject>(), Bought = MakeShared<FJsonObject>();
	for (const auto& E : Builds)
	{
		const FObj One = MakeShared<FJsonObject>();
		List.Reset();
		for (const int32 V : E.Value.Part) List.Add(MakeShared<FJsonValueNumber>(V));
		One->SetArrayField(TEXT("parts"), List);
		One->SetStringField(TEXT("plate"), E.Value.Plate);
		if (E.Value.Gift) One->SetNumberField(TEXT("gift"), E.Value.Gift);
		Fitted->SetObjectField(E.Key, One);
	}
	for (const auto& E : Parts)
	{
		List.Reset();
		for (const int32 V : E.Value) List.Add(MakeShared<FJsonValueNumber>(V));
		Bought->SetArrayField(E.Key, List);
	}
	for (TPair<const TCHAR*, const TMap<FString, int32>*> Set : {TPair<const TCHAR*, const TMap<FString, int32>*>(TEXT("options"), &Options), {TEXT("driver"), &Look}})
	{
		const FObj One = MakeShared<FJsonObject>();
		for (const auto& E : *Set.Value) One->SetNumberField(E.Key, E.Value);
		O->SetObjectField(Set.Key, One);
	}
	O->SetObjectField(TEXT("builds"), Fitted);
	O->SetObjectField(TEXT("bought"), Bought);
	FString Text;
	FJsonSerializer::Serialize(O.ToSharedRef(), TJsonWriterFactory<>::Create(&Text));
	// Write beside it, then swap, so a crash can never leave half a file.
	const FString Fresh = File + TEXT(".new");
	if (FFileHelper::SaveStringToFile(Text, *Fresh, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM)) IFileManager::Get().Move(*File, *Fresh, true);
}

bool FRVProfile::Buy(const FRVCarSpec& Car)
{
	if (Owns(Car)) return true;
	if (Coins < Car.Price) return false;
	Coins -= Car.Price;
	Cars.Add(Car.Id);
	Save();
	return true;
}

int32 FRVProfile::Quote(const FString& Id, const FRVBuild& Want) const
{
	if (!bShop) return 0;
	const FRVFleet& F = FRVFleet::Get();
	const FRVBuild Now = BuildOf(Id);
	const TSet<int32>* Have = Parts.Find(Id);
	int32 Sum = 0;
	for (int32 i = 0; i < RVPart::Plate; ++i)
	{
		const int32 V = Want.Part[i];
		if (!V || V == Now.Part[i] || (Have && Have->Contains(i * 100 + V))) continue;
		if (F.Cost.IsValidIndex(i) && F.Cost[i].IsValidIndex(V)) Sum += F.Cost[i][V];
	}
	return Sum;
}

bool FRVProfile::Fit(const FString& Id, const FRVBuild& Want)
{
	const int32 Price = Quote(Id, Want);
	if (Price > Coins) return false;
	Coins -= Price;
	TSet<int32>& Have = Parts.FindOrAdd(Id);
	for (const FRVBuild& B : {BuildOf(Id), Want}) for (int32 i = 0; i < RVPart::Plate; ++i) if (B.Part[i]) Have.Add(i * 100 + B.Part[i]);
	Builds.Add(Id, Want);
	Save();
	return true;
}

void RV::TestShop()
{
	FString File;
	if (!FParse::Value(FCommandLine::Get(), TEXT("save="), File)) { UE_LOG(LogTemp, Error, TEXT("Redline: shop test needs -save=")); return; }
	IFileManager::Get().Delete(*File);
	const TGuardValue<bool> Selling(FRVProfile::bShop, true);
	int32 Bad = 0, Done = 0;
	auto Check = [&](bool bOk, const TCHAR* What) { ++Done; if (!bOk) { ++Bad; UE_LOG(LogTemp, Error, TEXT("Redline: shop test failed: %s"), What); } };
	const FRVFleet& F = FRVFleet::Get();
	const FRVCarSpec &Vayu = F.Car(F.Find(TEXT("vayu"))), &Taxi = F.Car(F.Find(TEXT("taxi"))), &Sedan = F.Car(F.Find(TEXT("sedan")));
	FRVProfile A;
	A.Load();
	Check(F.Cars.Num() == 15, TEXT("fifteen cars"));
	Check(A.Coins == 1500 && A.Owns(Sedan) && !A.Owns(Vayu) && !A.Owns(Taxi), TEXT("a new player has 1500 and the free cars"));
	Check(!A.Buy(Taxi) && A.Coins == 1500, TEXT("a car that costs too much is refused and nothing is charged"));
	A.Coins = Taxi.Price + 700;
	Check(A.Buy(Taxi) && A.Coins == 700 && A.Owns(Taxi), TEXT("buying a car charges its price"));
	Check(A.Buy(Taxi) && A.Coins == 700, TEXT("a car is never charged twice"));
	FRVBuild B;
	B.Part[RVPart::Paint] = 3;
	const int32 Paint = A.Quote(TEXT("taxi"), B);
	Check(Paint > 0 && A.Fit(TEXT("taxi"), B) && A.Coins == 700 - Paint, TEXT("fitting a part charges its price"));
	Check(A.Quote(TEXT("taxi"), FRVBuild()) == 0 && A.Fit(TEXT("taxi"), FRVBuild()) && A.Quote(TEXT("taxi"), B) == 0, TEXT("factory parts and parts bought before are free"));
	Check(A.Quote(TEXT("sedan"), B) == Paint, TEXT("parts belong to one car"));
	FRVBuild All;
	for (int32 i = 0; i < RVPart::Plate; ++i) All.Part[i] = F.Options[i].Num() - 1;
	const int32 Left = A.Coins;
	Check(!A.Fit(TEXT("sedan"), All) && A.Coins == Left && A.BuildOf(TEXT("sedan")) == FRVBuild(), TEXT("a build that costs too much changes nothing"));
	B.Plate = CleanPlate(TEXT("  mh 07!!  ab-12345678"));
	Check(B.Plate == TEXT("MH 07 AB-123"), TEXT("plates are tidied and cut at 12"));
	A.Fit(TEXT("taxi"), B);
	A.BestTime = 700.25;
	A.Current = TEXT("taxi");
	A.SetOpt(RVOpt::ChaseFov, 500);
	A.SetOpt(RVOpt::SeatHeight, -4);
	A.Look.Add(TEXT("hair"), 3);
	A.Save();
	FRVProfile C;
	C.Load();
	Check(C.Coins == A.Coins && C.Owns(Taxi) && !C.Owns(Vayu) && C.Current == TEXT("taxi") && C.BestTime == 700.25 && C.BuildOf(TEXT("taxi")) == B && C.Quote(TEXT("taxi"), B) == 0, TEXT("everything comes back after a restart"));
	Check(C.Opt(RVOpt::ChaseFov) == 110 && C.Opt(RVOpt::SeatHeight) == -4 && C.Opt(RVOpt::Master) == 90 && C.Look.FindRef(TEXT("hair")) == 3, TEXT("settings and clothes come back too"));
	{
		const TGuardValue<bool> Free(FRVProfile::bShop, false);
		FRVProfile E;
		Check(E.Owns(Vayu) && E.Quote(TEXT("vayu"), All) == 0 && E.Coins == 1500, TEXT("with the shop closed every car and part is free"));
	}
	FFileHelper::SaveStringToFile(TEXT("{ broken"), *File);
	FRVProfile D;
	D.Load();
	Check(D.Coins == 1500 && FPaths::FileExists(File + TEXT(".damaged")), TEXT("a damaged save is kept aside and the game starts fresh"));
	Check(Money(1234567) == TEXT("\u20B912,34,567"), TEXT("Indian digit grouping"));
	UE_LOG(LogTemp, Display, TEXT("Redline: shop test %s, %d of %d checks"), Bad ? TEXT("FAILED") : TEXT("passed"), Done - Bad, Done);
}
