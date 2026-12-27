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
		// The special parts: not from a rival, but from the dealer (RVCareer::Rares).
		{TEXT("chip"), TEXT("Ghatmap engine computer"), TEXT("5% more power, changes gear 10% faster"), 0x2a7f62, .9f, .2f, 1.05, 0, .9, 1, 1, 1},
		{TEXT("slick"), TEXT("Laterite soft slicks"), TEXT("3.5% more grip"), 0x9c3b22, .8f, .3f, 1, 0, 1, 1.035, 1, 1},
		{TEXT("sixpot"), TEXT("Six-piston ghat brakes"), TEXT("Brakes 10% harder, leans 5% less"), 0xd9a520, 1, .16f, 1, 0, 1, 1, .95, 1.1},
		{TEXT("whale"), TEXT("Blue Whale supercharger"), TEXT("8% more power, and more boost with a turbo"), 0x1d4f9e, 1, .12f, 1.08, .04, 1, 1, 1, 1},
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
	auto Set = [&](int32 Row) { return RVRow::Get(B, Row); };
	Swap = Set(RVPart::Swap); Drive = Set(RVPart::Drive);
	Final = 1 + .04 * Set(RVPart::Final);
	bGears = Set(RVPart::Final) != 0;
	for (int32 g = 1; g <= 6; ++g) { const int32 V = Set(RVPart::Gear1 + g - 1); Gear[g] = 1 + .02 * V; bGears |= V != 0; }
	PowerLock = Set(RVPart::PowerLock) / 7.0; CoastLock = Set(RVPart::CoastLock) / 8.0;
	const int32 Lean = Set(RVPart::Camber);
	LeanDeg = 1 + .5 * Lean;
	ToeF = Set(RVPart::ToeFront) / 6.0; ToeR = Set(RVPart::ToeRear) / 6.0;
	ToeFDeg = .3 * ToeF; ToeRDeg = .1 + .3 * ToeR;
	if (Lean)
	{
		// Best near two and a half degrees; the flat tyre of an upright wheel brakes and pulls better.
		Corner = 1 + .03 * (1 - FMath::Square((Lean - 3) / 3.0));
		Bite = 1 - .011 * Lean;
		Rub = 1 + .06 * FMath::Abs(Lean);
	}
	Scrub = .16 * (ToeF * ToeF + ToeR * ToeR);
}

FQuat FRVTune::Stand(bool bFront, bool bLeft, double Turn) const
{
	const double Toe = FMath::DegreesToRadians(bFront ? ToeFDeg : ToeRDeg), Lean = FMath::DegreesToRadians(LeanDeg);
	return FQuat(FVector::UpVector, Turn + (bLeft ? Toe : -Toe)) * FQuat(FVector::ForwardVector, bLeft ? -Lean : Lean);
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
		// Which wheels are driven is this game's own: the browser game knows only the rear ones.
		for (const TCHAR* Id : {TEXT("hatch"), TEXT("chimni"), TEXT("konkan"), TEXT("malvan")}) if (C.Is(Id)) C.Drive = 1;
		for (const TCHAR* Id : {TEXT("suv"), TEXT("vayu"), TEXT("bijli"), TEXT("gadh"), TEXT("raigad"), TEXT("shogun"), TEXT("heritage")}) if (C.Is(Id)) C.Drive = 3;
		// There is no room for an engine where a battery is.
		if (C.Voice == TEXT("electric")) C.Hidden.Add(RVPart::Swap);
		if (const TArray<double>* Side = C.Shots.Find(TEXT("side")))
		{
			TArray<double> Other = *Side, Above = *Side;
			Other[3] = -Other[3];
			Above[3] = 62; Above[4] = 48; Above[1] += .1;
			C.Shots.Add(TEXT("sideR"), Other); C.Shots.Add(TEXT("above"), Above);
		}
		Cars.Add(MoveTemp(C));
	}
	auto After = [&](const TCHAR* Name, const FRVTab& Tab) { const int32 I = Tabs.IndexOfByPredicate([&](const FRVTab& T) { return T.Name == Name; }); if (I >= 0) Tabs.Insert(Tab, I + 1); };
	auto Run = [](int32 From, int32 To) { TArray<int32> R; for (int32 i = From; i <= To; ++i) R.Add(i); return R; };
	if (FRVTab* Power = Tabs.FindByPredicate([](const FRVTab& T) { return T.Name == TEXT("Power"); })) Power->Rows.Append({int32(RVPart::Swap), int32(RVPart::Drive)});
	After(TEXT("Paint"), {TEXT("Vinyl"), TEXT("Your own design"), TEXT(""), Run(RVPart::Layer, RVPart::Words)});
	After(TEXT("Power"), {TEXT("Gears"), TEXT("Gear ratios"), TEXT(""), Run(RVPart::Final, RVPart::Gear6)});
	After(TEXT("Chassis"), {TEXT("Setup"), TEXT("Differential and alignment"), TEXT(""), Run(RVPart::PowerLock, RVPart::ToeRear)});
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
	if (Row == RVPart::Gift) return TEXT("Special part");
	if (Row == RVPart::Livery) return TEXT("Livery");
	if (Row >= RVPart::Swap) return RVRow::Of(Row).Title;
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

bool FRVProfile::HasLivery(int32 I) const
{
	if (I == 0 || !bShop) return true;
	if (!RVLivery::List().IsValidIndex(I - 1)) return false;
	const FRVLivery& L = RVLivery::List()[I - 1];
	switch (L.From)
	{
	case FRVLivery::Shop: return Career.Liveries.Contains(L.Key);
	case FRVLivery::Level: return Level() >= L.Need;
	case FRVLivery::Sponsor: return Career.Sponsored.FindRef(L.Who) > 0;
	default: return Rank == 1;
	}
}

FString FRVProfile::CareerFile(const FString& HomeFile) { return FPaths::GetPath(HomeFile) / FPaths::GetBaseFilename(HomeFile) + TEXT("-career.json"); }

namespace
{
	// A damaged file is kept for a look; it is never overwritten silently.
	FObj ReadJson(const FString& File, FString* Raw = nullptr)
	{
		FString Text;
		FObj O;
		if (!FFileHelper::LoadFileToString(Text, *File)) return nullptr;
		if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), O) || !O.IsValid())
		{
			IFileManager::Get().Copy(*(File + TEXT(".damaged")), *File);
			return nullptr;
		}
		if (Raw) *Raw = Text;
		return O;
	}
	FString Written(const FObj& O) { FString Text; FJsonSerializer::Serialize(O.ToSharedRef(), TJsonWriterFactory<>::Create(&Text)); return Text; }
	// Beside it first, then swapped, so a crash can never leave half a file.
	void WriteJson(const FString& File, const FString& Text)
	{
		const FString Fresh = File + TEXT(".new");
		if (FFileHelper::SaveStringToFile(Text, *Fresh, FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM)) IFileManager::Get().Move(*File, *Fresh, true);
	}
}

void FRVProfile::Load()
{
	FString Path;
	if (!FParse::Value(FCommandLine::Get(), TEXT("save="), Path)) Path = FString(FPlatformProcess::UserSettingsDir()) / TEXT("RedlineValley/profile.json");
	LoadFrom(Path);
	// Tests start in the mode they are about.
	if (FParse::Param(FCommandLine::Get(), TEXT("career"))) { if (!bShop) SetMode(true); }
	else if (FParse::Param(FCommandLine::Get(), TEXT("sandbox")) && bShop) SetMode(false);
}

void FRVProfile::LoadFrom(const FString& HomeFile)
{
	*this = FRVProfile();
	bShop = false;
	File = HomeFile;
	Mine = CareerFile(HomeFile);
	Home = ReadJson(File, &HomeText);
	if (Home)
	{
		ReadShared(Home);
		bool bCareer = false;
		Home->TryGetBoolField(TEXT("career"), bCareer);
		if (bCareer) OpenCareer(); else ReadProgress(Home);
	}
	else if (!FPaths::FileExists(File))
	{
		// First run of this version: bring over what the previous one kept beside the game.
		FString Text;
		if (FFileHelper::LoadFileToString(Text, *(FPaths::ProjectSavedDir() / TEXT("best-ascent.txt")))) BestTime = FCString::Atod(*Text);
		if (FFileHelper::LoadFileToString(Text, *(FPaths::ProjectSavedDir() / TEXT("graphics.txt")))) Graphics = FCString::Atoi(*Text);
	}
}

void FRVProfile::OpenCareer()
{
	bShop = true;
	const FObj O = ReadJson(Mine);
	ReadProgress(O);
	if (!O) Coins = RVCareer::StartMoney;
	if (!Owns(FRVFleet::Get().Car(FRVFleet::Get().Find(Current)))) Current = TEXT("sedan");
}

void FRVProfile::SetMode(bool bCareer)
{
	if (bCareer == bShop) return;
	Save();
	if (bCareer) OpenCareer();
	else { bShop = false; ReadProgress(Home); }
	Save();
}

void FRVProfile::ReadShared(const FObj& O)
{
	double N = 0;
	if (O->TryGetNumberField(TEXT("graphics"), N)) Graphics = FMath::RoundToInt(N);
	O->TryGetBoolField(TEXT("manual"), bManual);
	O->TryGetStringField(TEXT("name"), Name);
	Name.LeftInline(14);
	const FObj* Map;
	for (TPair<const TCHAR*, TMap<FString, int32>*> Set : {TPair<const TCHAR*, TMap<FString, int32>*>(TEXT("options"), &Options), {TEXT("driver"), &Look}})
		if (O->TryGetObjectField(Set.Key, Map)) for (const auto& E : (*Map)->Values) if (E.Value->TryGetNumber(N)) Set.Value->Add(FString(E.Key), FMath::RoundToInt(N));
}

void FRVProfile::WriteShared(const FObj& O) const
{
	O->SetNumberField(TEXT("graphics"), Graphics);
	O->SetBoolField(TEXT("manual"), bManual);
	O->SetStringField(TEXT("name"), Name);
	O->SetBoolField(TEXT("career"), bShop);
	for (TPair<const TCHAR*, const TMap<FString, int32>*> Set : {TPair<const TCHAR*, const TMap<FString, int32>*>(TEXT("options"), &Options), {TEXT("driver"), &Look}})
	{
		const FObj One = MakeShared<FJsonObject>();
		for (const auto& E : *Set.Value) One->SetNumberField(E.Key, E.Value);
		O->SetObjectField(Set.Key, One);
	}
}

void FRVProfile::ReadProgress(const FObj& O)
{
	CityJobs=CityIncome=0; CityFuel=100; Parked=-1; Receipt.Reset();
	Coins = Rank = BestDrift = 0; BestTime = 0;
	Current = TEXT("sedan"); Ghat.Reset();
	Cars.Reset(); Builds.Reset(); Parts.Reset(); Times.Reset(); Beaten.Reset(); RivalTimes.Reset();
	Career = FRVCareer();
	if (!O) return;
	double N = 0;
	const FObj* Map; const FObj* One; const FValues* List;
	auto Texts = [&](const FObj& From, const TCHAR* Key, TSet<FString>& Into) { if (From->TryGetArrayField(Key, List)) for (const auto& V : *List) { FString S; if (V->TryGetString(S)) Into.Add(S); } };
	auto Real = [&](const FObj& From, const TCHAR* Key, double Lo, double Hi, double Else) { return From->TryGetNumberField(Key, N) && FMath::IsFinite(N) ? FMath::Clamp(N, Lo, Hi) : Else; };
	auto Whole = [&](const FObj& From, const TCHAR* Key, int32 Hi = 2000000000) { return FMath::RoundToInt(Real(From, Key, 0, Hi, 0)); };
	Coins = Whole(O, TEXT("coins"));
	CityJobs=Whole(O,TEXT("cityJobs"));
	CityIncome=Whole(O,TEXT("cityIncome"));
	CityFuel=Real(O,TEXT("cityFuel"),0,100,100);
	Parked=Whole(O,TEXT("cityParking"),12)-1;
	O->TryGetStringField(TEXT("cityReceipt"),Receipt);
	BestTime = Real(O, TEXT("bestTime"), 0, 1e6, 0);
	BestDrift = Whole(O, TEXT("bestDrift"));
	O->TryGetStringField(TEXT("ghat"), Ghat);
	Rank = Whole(O, TEXT("rank"));
	if (O->TryGetObjectField(TEXT("times"), Map)) for (const auto& E : (*Map)->Values) if (E.Value->TryGetNumber(N) && N > 0) Times.Add(FString(E.Key), N);
	if (O->TryGetObjectField(TEXT("rivalTimes"), Map)) for (const auto& E : (*Map)->Values) if (E.Value->TryGetNumber(N) && N > 0) RivalTimes.Add(FString(E.Key), N);
	if (O->TryGetObjectField(TEXT("beaten"), Map)) for (const auto& E : (*Map)->Values) if (E.Value->TryGetNumber(N)) Beaten.Add(FString(E.Key), FMath::RoundToInt(N));
	O->TryGetStringField(TEXT("car"), Current);
	Texts(O, TEXT("cars"), Cars);
	if (O->TryGetObjectField(TEXT("life"), Map))
	{
		const FObj& L = *Map;
		Career.Rep = Whole(L, TEXT("rep")); Career.Garage = Whole(L, TEXT("garage"), RVCareer::Garages().Num() - 1);
		Career.DailyDone = Whole(L, TEXT("daily")); Career.Runs = Whole(L, TEXT("runs")); Career.Wins = Whole(L, TEXT("wins"));
		Career.Km = Real(L, TEXT("km"), 0, 1e9, 0); Career.Made = Real(L, TEXT("made"), 0, 1e12, 0);
		L->TryGetStringField(TEXT("sponsor"), Career.Sponsor);
		if (!RVCareer::Sponsor(Career.Sponsor)) Career.Sponsor.Reset();
		Career.SponsorDone = Career.Sponsor.IsEmpty() ? 0 : Real(L, TEXT("sponsorDone"), 0, 1e9, 0);
		Texts(L, TEXT("rare"), Career.Rare); Texts(L, TEXT("liveries"), Career.Liveries);
		const FObj* In;
		if (L->TryGetObjectField(TEXT("sponsored"), In)) for (const auto& E : (*In)->Values) if (E.Value->TryGetNumber(N)) Career.Sponsored.Add(FString(E.Key), FMath::Max(0, FMath::RoundToInt(N)));
		if (L->TryGetObjectField(TEXT("wear"), In)) for (const auto& E : (*In)->Values)
		{
			if (!E.Value->TryGetObject(One)) continue;
			FRVWear W;
			W.Body = Real(*One, TEXT("body"), 0, 1, 0); W.Engine = Real(*One, TEXT("engine"), 0, 1, 0); W.Km = Real(*One, TEXT("km"), 0, 1e9, 0);
			if ((*One)->TryGetArrayField(TEXT("dents"), List)) for (int32 i = 0; i < 4 && i < List->Num(); ++i) if ((*List)[i]->TryGetNumber(N)) W.Dents[i] = FMath::Clamp(N, 0.0, 1.0);
			Career.Wear.Add(FString(E.Key), W);
		}
	}
	if (O->TryGetObjectField(TEXT("builds"), Map)) for (const auto& E : (*Map)->Values)
	{
		if (!E.Value->TryGetObject(One)) continue;
		FRVBuild B;
		if ((*One)->TryGetArrayField(TEXT("parts"), List))
			for (int32 i = 0; i < RVPart::Plate && i < List->Num(); ++i)
			{
				const int32 Most = FRVFleet::Get().Options.IsValidIndex(i) ? FRVFleet::Get().Options[i].Num() - 1 : 0;
				const int32 V = (*List)[i]->TryGetNumber(N) ? FMath::RoundToInt(N) : 0;
				B.Part[i] = V >= 0 && V <= Most ? V : 0;
			}
		(*One)->TryGetStringField(TEXT("plate"), B.Plate);
		B.Plate = RV::CleanPlate(B.Plate);
		if ((*One)->TryGetNumberField(TEXT("gift"), N) && HasGift(FMath::RoundToInt(N))) B.Gift = FMath::RoundToInt(N);
		if ((*One)->TryGetNumberField(TEXT("livery"), N) && RVLivery::List().IsValidIndex(FMath::RoundToInt(N) - 1)) B.Livery = FMath::RoundToInt(N);
		// The set-up and the vinyls came with 0.12. Every number is brought back into its limits.
		auto Small = [&](const TSharedPtr<FJsonValue>& V) { double D = 0; return V->TryGetNumber(D) && FMath::IsFinite(D) ? FMath::RoundToInt32(FMath::Clamp(D, -1000.0, 1000.0)) : 0; };
		if ((*One)->TryGetArrayField(TEXT("setup"), List)) for (int32 i = 0; i < List->Num() && i < RVPart::Layer - RVPart::Swap; ++i) RVRow::Set(B, RVPart::Swap + i, Small((*List)[i]));
		if ((*One)->TryGetArrayField(TEXT("vinyl"), List)) for (int32 k = 0; k < List->Num() && k < RVVinyl::Layers; ++k)
		{
			const FValues* Q;
			if (!(*List)[k]->TryGetArray(Q)) continue;
			for (int32 i = 0; i < Q->Num() && i <= RVPart::Ink - RVPart::Shape; ++i) RVRow::Set(B, RVPart::Shape + i, Small((*Q)[i]), k);
			FString S;
			if (Q->Num() && Q->Last()->TryGetString(S) && Q->Num() > RVPart::Words - RVPart::Shape) B.Vinyl[k].Words = RV::CleanPlate(S);
		}
		Builds.Add(FString(E.Key), B);
	}
	if (O->TryGetObjectField(TEXT("bought"), Map)) for (const auto& E : (*Map)->Values)
	{
		if (!E.Value->TryGetArray(List)) continue;
		TSet<int32>& Have = Parts.FindOrAdd(FString(E.Key));
		for (const auto& V : *List) if (V->TryGetNumber(N)) Have.Add(FMath::RoundToInt(N));
	}
}

void FRVProfile::WriteProgress(const FObj& O) const
{
	O->SetNumberField(TEXT("coins"), Coins);
	O->SetNumberField(TEXT("cityJobs"),CityJobs);
	O->SetNumberField(TEXT("cityIncome"),CityIncome);
	O->SetNumberField(TEXT("cityFuel"),CityFuel);
	O->SetNumberField(TEXT("cityParking"),Parked+1);
	O->SetStringField(TEXT("cityReceipt"),Receipt);
	O->SetNumberField(TEXT("bestTime"), BestTime);
	O->SetNumberField(TEXT("bestDrift"), BestDrift);
	O->SetStringField(TEXT("ghat"), Ghat);
	O->SetNumberField(TEXT("rank"), Rank);
	FValues List;
	auto Texts = [&](const FObj& To, const TCHAR* Key, const TSet<FString>& From) { List.Reset(); for (const FString& S : From) List.Add(MakeShared<FJsonValueString>(S)); To->SetArrayField(Key, List); };
	{
		const FObj T = MakeShared<FJsonObject>(), R = MakeShared<FJsonObject>(), B = MakeShared<FJsonObject>();
		for (const auto& E : Times) T->SetNumberField(E.Key, E.Value);
		for (const auto& E : RivalTimes) R->SetNumberField(E.Key, E.Value);
		for (const auto& E : Beaten) B->SetNumberField(E.Key, E.Value);
		O->SetObjectField(TEXT("times"), T); O->SetObjectField(TEXT("rivalTimes"), R); O->SetObjectField(TEXT("beaten"), B);
	}
	O->SetStringField(TEXT("car"), Current);
	Texts(O, TEXT("cars"), Cars);
	const FObj Fitted = MakeShared<FJsonObject>(), Bought = MakeShared<FJsonObject>();
	for (const auto& E : Builds)
	{
		const FObj One = MakeShared<FJsonObject>();
		List.Reset();
		for (const int32 V : E.Value.Part) List.Add(MakeShared<FJsonValueNumber>(V));
		One->SetArrayField(TEXT("parts"), List);
		One->SetStringField(TEXT("plate"), E.Value.Plate);
		if (E.Value.Gift) One->SetNumberField(TEXT("gift"), E.Value.Gift);
		if (E.Value.Livery) One->SetNumberField(TEXT("livery"), E.Value.Livery);
		bool bSet = false;
		List.Reset();
		for (const int32 V : E.Value.More) { List.Add(MakeShared<FJsonValueNumber>(V)); bSet |= V != 0; }
		if (bSet) One->SetArrayField(TEXT("setup"), List);
		if (E.Value.Vinyls())
		{
			List.Reset();
			for (int32 k = 0; k < RVVinyl::Layers; ++k)
			{
				FValues Q;
				for (int32 i = RVPart::Shape; i <= RVPart::Ink; ++i) Q.Add(MakeShared<FJsonValueNumber>(RVRow::Get(E.Value, i, k)));
				Q.Add(MakeShared<FJsonValueString>(E.Value.Vinyl[k].Words));
				List.Add(MakeShared<FJsonValueArray>(Q));
			}
			One->SetArrayField(TEXT("vinyl"), List);
		}
		Fitted->SetObjectField(E.Key, One);
	}
	for (const auto& E : Parts)
	{
		List.Reset();
		for (const int32 V : E.Value) List.Add(MakeShared<FJsonValueNumber>(V));
		Bought->SetArrayField(E.Key, List);
	}
	O->SetObjectField(TEXT("builds"), Fitted);
	O->SetObjectField(TEXT("bought"), Bought);
	if (!bShop) return;
	const FObj L = MakeShared<FJsonObject>(), Done = MakeShared<FJsonObject>(), Worn = MakeShared<FJsonObject>();
	L->SetNumberField(TEXT("rep"), Career.Rep); L->SetNumberField(TEXT("garage"), Career.Garage); L->SetNumberField(TEXT("daily"), double(Career.DailyDone));
	L->SetNumberField(TEXT("runs"), Career.Runs); L->SetNumberField(TEXT("wins"), Career.Wins); L->SetNumberField(TEXT("km"), Career.Km); L->SetNumberField(TEXT("made"), Career.Made);
	L->SetStringField(TEXT("sponsor"), Career.Sponsor); L->SetNumberField(TEXT("sponsorDone"), Career.SponsorDone);
	Texts(L, TEXT("rare"), Career.Rare); Texts(L, TEXT("liveries"), Career.Liveries);
	for (const auto& E : Career.Sponsored) Done->SetNumberField(E.Key, E.Value);
	for (const auto& E : Career.Wear)
	{
		const FObj One = MakeShared<FJsonObject>();
		One->SetNumberField(TEXT("body"), E.Value.Body); One->SetNumberField(TEXT("engine"), E.Value.Engine); One->SetNumberField(TEXT("km"), E.Value.Km);
		List.Reset();
		for (const double V : E.Value.Dents) List.Add(MakeShared<FJsonValueNumber>(V));
		One->SetArrayField(TEXT("dents"), List);
		Worn->SetObjectField(E.Key, One);
	}
	L->SetObjectField(TEXT("sponsored"), Done); L->SetObjectField(TEXT("wear"), Worn);
	O->SetObjectField(TEXT("life"), L);
}

void FRVProfile::Save() const
{
	if (File.IsEmpty()) return;
	// A new player in Career has no Sandbox yet: an empty one is written.
	if (!Home) { Home = MakeShared<FJsonObject>(); if (bShop) { const TGuardValue<bool> Free(bShop, false); FRVProfile().WriteProgress(Home); } }
	if (!bShop) WriteProgress(Home);
	WriteShared(Home);
	const FString Text = Written(Home);
	if (Text != HomeText) { WriteJson(File, Text); HomeText = Text; }
	if (!bShop) return;
	const FObj O = MakeShared<FJsonObject>();
	WriteProgress(O);
	WriteJson(Mine, Written(O));
}

bool FRVProfile::Buy(const FRVCarSpec& Car)
{
	if (Owns(Car)) return true;
	const int32 Price = RVCareer::CarPrice(Car);
	if (Coins < Price || !HasRoom()) return false;
	Coins -= Price;
	Cars.Add(Car.Id);
	Builds.Remove(Car.Id); Parts.Remove(Car.Id); Career.Wear.Remove(Car.Id);
	Save();
	return true;
}

bool FRVProfile::BuyUsed(const RVCareer::FUsed& U)
{
	const FRVCarSpec& C = FRVFleet::Get().Car(U.Car);
	if (Owns(C) || Coins < U.Price || !HasRoom()) return false;
	Coins -= U.Price;
	Cars.Add(C.Id);
	FRVBuild B;
	TSet<int32> Have;
	for (const int32 V : U.Parts) { B.Part[V / 100] = V % 100; Have.Add(V); }
	Builds.Add(C.Id, B); Parts.Add(C.Id, Have); Career.Wear.Add(C.Id, U.Wear);
	Save();
	return true;
}

int32 FRVProfile::SaleValue(const FString& Id) const
{
	if (!bShop || !Cars.Contains(Id)) return 0;
	const FRVWear W = Career.Wear.FindRef(Id);
	double Worth = RVCareer::CarPrice(FRVFleet::Get().Car(FRVFleet::Get().Find(Id))) * (.55 - .15 * W.Body - .13 * W.Engine);
	if (const TSet<int32>* Have = Parts.Find(Id)) for (const int32 V : *Have) Worth += RVCareer::PartPrice(V / 100, V % 100) * .15;
	return FMath::Max(500, FMath::FloorToInt(Worth * .8 / 500) * 500);
}

bool FRVProfile::Sell(const FString& Id)
{
	const int32 Worth = SaleValue(Id);
	if (Worth <= 0) return false;
	Coins += Worth;
	Cars.Remove(Id); Builds.Remove(Id); Parts.Remove(Id); Career.Wear.Remove(Id);
	if (Current == Id) Current = TEXT("sedan");
	Save();
	return true;
}

bool FRVProfile::Upgrade()
{
	if (!RVCareer::Garages().IsValidIndex(Career.Garage + 1)) return false;
	const int32 Price = RVCareer::Garages()[Career.Garage + 1].Price;
	if (Coins < Price) return false;
	Coins -= Price;
	++Career.Garage;
	Save();
	return true;
}

int32 FRVProfile::BodyCost(const FString& Id) const { return RVCareer::BodyCost(RVCareer::CarPrice(FRVFleet::Get().Car(FRVFleet::Get().Find(Id))), Career.Wear.FindRef(Id), Career.Garage); }
int32 FRVProfile::EngineCost(const FString& Id) const { return RVCareer::EngineCost(RVCareer::CarPrice(FRVFleet::Get().Car(FRVFleet::Get().Find(Id))), Career.Wear.FindRef(Id), Career.Garage); }

bool FRVProfile::Repair(const FString& Id, bool bBody, bool bEngine)
{
	const int32 Price = (bBody ? BodyCost(Id) : 0) + (bEngine ? EngineCost(Id) : 0);
	if (Price > Coins) return false;
	Coins -= Price;
	if (FRVWear* W = Career.Wear.Find(Id))
	{
		if (bBody) { W->Body = 0; for (double& D : W->Dents) D = 0; }
		if (bEngine) W->Engine = 0;
	}
	Save();
	return true;
}

int32 FRVProfile::SponsorPay(const RVCareer::FSponsor& S) const { return Career.Sponsored.FindRef(S.Key) > 0 ? FMath::RoundToInt(S.Pay * .6 / 500) * 500 : S.Pay; }

bool FRVProfile::Sign(const FString& Key)
{
	const RVCareer::FSponsor* S = RVCareer::Sponsor(Key);
	if (!S || Level() < S->Level || Career.Sponsor == Key) return false;
	Career.Sponsor = Key; Career.SponsorDone = 0;
	// The bonus comes once, however often the contract is taken up again.
	if (!Career.Sponsored.Contains(Key)) { Career.Sponsored.Add(Key, 0); Coins += S->Sign; Career.Made += S->Sign; }
	Save();
	return true;
}

bool FRVProfile::Progress(RVCareer::EGoal Goal, double Amount, int32& Pay)
{
	Pay = 0;
	const RVCareer::FSponsor* S = RVCareer::Sponsor(Career.Sponsor);
	if (!S || S->Goal != Goal) return false;
	Career.SponsorDone += Amount;
	if (Career.SponsorDone < S->Count) return false;
	Pay = SponsorPay(*S);
	Career.Sponsored.FindOrAdd(S->Key)++;
	Career.Sponsor.Reset(); Career.SponsorDone = 0;
	return true;
}

bool FRVProfile::BuyLivery(int32 I)
{
	if (HasLivery(I)) return true;
	if (!RVLivery::List().IsValidIndex(I - 1)) return false;
	const FRVLivery& L = RVLivery::List()[I - 1];
	if (L.From != FRVLivery::Shop || Coins < L.Need) return false;
	Coins -= L.Need;
	Career.Liveries.Add(L.Key);
	Save();
	return true;
}

bool FRVProfile::BuyRare(int32 I, int64 Day)
{
	if (!RVCareer::Rares().IsValidIndex(I)) return false;
	const RVCareer::FRare& R = RVCareer::Rares()[I];
	if (HasGift(R.Gift)) return true;
	if (!RVCareer::IsRareOpen(I, Day) || Level() < R.Level || Coins < R.Price) return false;
	Coins -= R.Price;
	Career.Rare.Add(RVGift::List()[R.Gift - 1].Key);
	Save();
	return true;
}

int32 FRVProfile::PartCost(const FString& Id, int32 Row, int32 V) const
{
	return V && Row < RVPart::Plate ? KeyCost(Id, Row * 100 + V) : 0;
}

int32 FRVProfile::KeyCost(const FString& Id, int32 Key) const
{
	if (!bShop || !Key || RVRow::Paid(BuildOf(Id)).Contains(Key)) return 0;
	const TSet<int32>* Have = Parts.Find(Id);
	return Have && Have->Contains(Key) ? 0 : RVCareer::PartPrice(Key / 100, Key % 100);
}

int32 FRVProfile::Quote(const FString& Id, const FRVBuild& Want) const
{
	int32 Sum = 0;
	for (const int32 Key : RVRow::Paid(Want)) Sum += KeyCost(Id, Key);
	return Sum;
}

FString FRVProfile::Blocked(const FRVBuild& Want) const
{
	if (!bShop) return FString();
	int32 Need = 0;
	for (const int32 Key : RVRow::Paid(Want)) Need = FMath::Max(Need, RVCareer::NeedsGarage(Key / 100, Key % 100));
	return Need > Career.Garage ? FString(TEXT("Needs the ")) + FString(RVCareer::Garages()[Need].Name).ToLower() : FString();
}

bool FRVProfile::Fit(const FString& Id, const FRVBuild& Want)
{
	const int32 Price = Quote(Id, Want);
	// What came with a used car stays on it, whatever the garage can do.
	if (Price > Coins || (Price && !Blocked(Want).IsEmpty())) return false;
	Coins -= Price;
	TSet<int32>& Have = Parts.FindOrAdd(Id);
	for (const FRVBuild& B : {BuildOf(Id), Want}) for (const int32 Key : RVRow::Paid(B)) Have.Add(Key);
	Builds.Add(Id, Want);
	Save();
	return true;
}
