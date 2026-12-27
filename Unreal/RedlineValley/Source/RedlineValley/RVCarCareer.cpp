// The parts of ARVCar about Career: what a drive pays, what it does to the car, and the Career screen
// with the dealer, the used cars, the workshop, the sponsors and the special parts.
#include "RVCar.h"
#include "RVLegends.h"
#include "RVTrack.h"
#include "RVWorld.h"

using namespace RV;
using namespace RVCareer;

bool ARVCar::Pays() const { return FRVProfile::bShop && (!bAuto || bTestPay); }

int32 ARVCar::Earn(double Amount, const FString& Label)
{
	const int32 N = Pays() ? FMath::RoundToInt(Amount) : 0;
	if (N <= 0) return 0;
	Profile.Coins = int32(FMath::Min<int64>(2000000000, int64(Profile.Coins) + N));
	Profile.Career.Made += N;
	Earned += N;
	if (FRVPay* Old = Slip.FindByPredicate([&](const FRVPay& L) { return L.Label == Label; })) { Old->Amount += N; ++Old->Times; }
	else Slip.Add({Label, N, 1});
	Profile.Save();
	return N;
}

void ARVCar::Gain(int32 Rep)
{
	if (!Pays() || Rep <= 0) return;
	const int32 Was = Profile.Level();
	Profile.Career.Rep += Rep; EarnedRep += Rep;
	const int32 Is = Profile.Level();
	if (Is <= Was) return;
	int32 Bonus = 0;
	for (int32 L = Was + 1; L <= Is; ++L) Bonus += 1000 * L;
	LevelUp = Is;
	Earn(Bonus, FString::Printf(TEXT("Driver level %d"), Is));
	Message(FString::Printf(TEXT("Driver level %d   \u00B7   %s"), Is, Title(Is)));
}

void ARVCar::Work(EGoal Goal, double Amount)
{
	if (!Pays()) return;
	const FSponsor* S = Sponsor(Profile.Career.Sponsor);
	int32 Pay = 0;
	if (!Profile.Progress(Goal, Amount, Pay)) return;
	Earn(Pay, FString(S->Name));
	Gain(S->Rep);
	Message(FString::Printf(TEXT("%s: contract fulfilled"), S->Name));
}

// The day's challenge, looked at whenever something it asks for has happened.
void ARVCar::JudgeDaily(bool bOver)
{
	const int64 Day = Today();
	if (!Pays() || Profile.Career.DailyDone == Day) return;
	const FDaily D = Daily(Day);
	const FRVTrack& T = FRVTrack::Get();
	const bool bHere = T.Ghat == D.Ghat && (T.bDown == D.bDown || T.Info().Second) && StartS <= 0;
	bool bDone = false;
	switch (D.Kind)
	{
	case FDaily::Time: bDone = bOver && bHere && P.Time <= D.Target; break;
	case FDaily::Drift: bDone = DriftSum >= D.Target; break;
	case FDaily::Clean: bDone = CleanRun >= D.Target; break;
	case FDaily::Tidy: bDone = bOver && bHere && P.Damage - StartDamage < D.Target; break;
	}
	if (!bDone) return;
	Profile.Career.DailyDone = Day;
	Message(TEXT("Challenge of the day done"));
	Earn(DailyPay, TEXT("Challenge of the day"));
	Gain(120);
}

// The car starts as the last drive left it. Races with friends are fair: everybody's car is sound.
void ARVCar::Wound()
{
	StartDamage = 0;
	if (!FRVProfile::bShop || Link.IsUp()) return;
	const FRVWear* W = bDeal ? &DealWear : Profile.Career.Wear.Find(Spec().Id);
	if (!W) return;
	P.Damage = StartDamage = FMath::Min(.6, W->Body);
	for (int32 i = 0; i < 4; ++i) P.Dents[i] = W->Dents[i];
	P.Tune.Power *= Health(*W);
}

void ARVCar::OpenBooks()
{
	Slip.Reset();
	Earned = EarnedRep = LevelUp = CleanRun = DriftSum = 0;
	BookFrom = P.Main;
	bBooksOpen = Pays() && Profile.Owns(Spec());
}

void ARVCar::BookDrive()
{
	if (!bBooksOpen) return;
	bBooksOpen = false;
	const double Km = (Roaming()?CityMetres:FMath::Clamp(P.Main - BookFrom, 0.0, 60000.0)) / 1000;
	CityMetres=0;
	Profile.Career.Km += Km;
	FRVWear& W = Profile.Career.Wear.FindOrAdd(Spec().Id);
	W.Km += Km;
	if (!Link.IsUp())
	{
		W.Body = FMath::Clamp(W.Body + FMath::Max(0.0, P.Damage - StartDamage), 0.0, 1.0);
		for (int32 i = 0; i < 4; ++i) W.Dents[i] = P.Dents[i];
		W.Engine = FMath::Min(1.0, W.Engine + Km * .0024);
	}
	Profile.Save();
}

// Called by Finish, once, for a ghat driven from end to end.
void ARVCar::PayFinish(bool bRecord)
{
	if (!Pays()) return;
	++Profile.Career.Runs;
	Earn(FinishPay, TEXT("Ghat finished"));
	if (bRecord) { Earn(RecordPay, TEXT("Personal best beaten")); Gain(50); Work(EGoal::Record, 1); }
	if (Racing() && Foe < 0 && Placed() == 1 && Field.ContainsByPredicate([](const FRVRacer& F) { return !F.bGone; }))
	{
		++Profile.Career.Wins;
		Earn(FriendPay, TEXT("Friends beaten"));
		Gain(150);
	}
	Gain(100);
	Work(EGoal::Finish, 1);
	if (P.Damage - StartDamage < .02) Work(EGoal::Clean, 1);
	JudgeDaily(true);
}

void ARVCar::SwitchMode()
{
	const bool bNew = !FRVProfile::bShop && !FPaths::FileExists(FRVProfile::CareerFile(Profile.SavePath()));
	Profile.SetMode(!FRVProfile::bShop);
	Profile.Ghat = FRVTrack::Get().Key();
	bDeal = false; Slip.Reset(); Earned = EarnedRep = LevelUp = 0;
	LoadCar(FRVFleet::Get().Find(Profile.Current));
	ToTitle();
	const TArray<FRVMenuRow> Rows = MenuRows();
	for (int32 i = 0; i < Rows.Num(); ++i) if (Rows[i].Id == ERVRow::Mode) MenuIndex = i;
	Message(!FRVProfile::bShop ? FString(TEXT("Sandbox: every car and part is free")) : bNew ? FString::Printf(TEXT("Your career begins: a Sedan and %s"), *Money(Profile.Coins)) : FString::Printf(TEXT("Career: %s"), *Money(Profile.Coins)));
}

// ---- the Career screen

TArray<FString> ARVCar::CareerTabs() { return {TEXT("Today"), TEXT("New cars"), TEXT("Used cars"), TEXT("Workshop"), TEXT("Sponsors"), TEXT("Special")}; }

void ARVCar::OpenCareer(int32 Tab)
{
	Screen = ERVScreen::Career;
	CareerTab = Tab;
	MenuIndex = 0;
	DealSeen.Reset(); DealWant.Reset();
}

void ARVCar::LeaveCareer()
{
	ShowOwn();
	Screen = ERVScreen::Title;
	const TArray<FRVMenuRow> Rows = MenuRows();
	for (int32 i = 0; i < Rows.Num(); ++i) if (Rows[i].Id == ERVRow::Career) MenuIndex = i;
}

// Back in the player's own car, as it is.
void ARVCar::ShowOwn()
{
	const int32 Own = FRVFleet::Get().Find(Profile.Current);
	bDeal = false;
	if (CarIndex != Own) LoadCar(Own);
	else if (const FRVBuild B = Profile.BuildOf(Spec().Id); !(Worn == B)) DressCar(B);
	P = RVDrive::Start(TitleS(), CarIndex, Tune);
	Wound();
}

// The car on the road is the one the list is about. Building one takes a moment: only when the choice has rested.
void ARVCar::ShowDeal()
{
	if (Screen != ERVScreen::Career || Covered()) return;
	const TArray<FRVMenuRow> Rows = MenuRows();
	const FRVMenuRow* R = Rows.IsValidIndex(MenuIndex) ? &Rows[MenuIndex] : nullptr;
	FString Want = TEXT("own ") + Profile.Current;
	if (R && (R->Id == ERVRow::NewCar || R->Id == ERVRow::UsedCar || R->Id == ERVRow::Special || R->Id == ERVRow::Paintwork)) Want = FString::Printf(TEXT("%d %d %d"), int32(R->Id), R->Index, int32(R->Id == ERVRow::NewCar && Profile.Owns(FRVFleet::Get().Car(R->Index))));
	if (Want != DealWant) { DealWant = Want; DealSince = Now(); }
	if (Want == DealSeen || Now() - DealSince < .24) return;
	DealSeen = Want;
	if (Want.StartsWith(TEXT("own"))) { ShowOwn(); return; }
	FRVBuild B;
	int32 C = FRVFleet::Get().Find(Profile.Current);
	bDeal = R->Id == ERVRow::NewCar || R->Id == ERVRow::UsedCar;
	DealWear = FRVWear();
	if (R->Id == ERVRow::NewCar)
	{
		C = R->Index;
		if (Profile.Owns(FRVFleet::Get().Car(C))) { bDeal = false; B = Profile.BuildOf(FRVFleet::Get().Car(C).Id); }
	}
	else if (R->Id == ERVRow::UsedCar)
	{
		const TArray<FUsed> All = Used(Today());
		if (!All.IsValidIndex(R->Index)) return;
		C = All[R->Index].Car; DealWear = All[R->Index].Wear;
		for (const int32 V : All[R->Index].Parts) B.Part[V / 100] = V % 100;
	}
	else
	{
		B = Profile.BuildOf(Profile.Current);
		if (R->Id == ERVRow::Special) B.Gift = Rares()[R->Index].Gift; else B.Livery = R->Index;
	}
	LoadCar(C, &B);
	P = RVDrive::Start(TitleS(), CarIndex, Tune);
	Wound();
}

// Large sums are asked about once more.
bool ARVCar::Sure(const FString& Key, const FString& Question)
{
	if (SureOf == Key && Now() < SureUntil) { SureOf.Reset(); return true; }
	SureOf = Key; SureUntil = Now() + 4;
	Message(Question);
	NoticeUntil = GetWorld()->GetRealTimeSeconds() + 4;
	return false;
}

bool ARVCar::Afford(int32 Price)
{
	if (Profile.Coins >= Price) return true;
	Message(FString::Printf(TEXT("You need %s more"), *Money(Price - Profile.Coins)));
	return false;
}

TArray<FRVMenuRow> ARVCar::CareerRows() const
{
	TArray<FRVMenuRow> Rows;
	const FRVFleet& F = FRVFleet::Get();
	const FRVCareer& Life = Profile.Career;
	const int32 Level = Profile.Level();
	auto Add = [&](ERVRow Id, const FString& Label, const FString& Value, const FString& Help, int32 Index = 0) -> FRVMenuRow&
	{
		FRVMenuRow& R = Rows.AddDefaulted_GetRef();
		R.Id = Id; R.Label = Label; R.Value = Value; R.Help = Help; R.Index = Index; R.bPlain = true;
		return R;
	};
	const FString Id = Profile.Current;
	const FRVWear Wear = Life.Wear.FindRef(Id);
	const FRVCarSpec& Own = F.Car(F.Find(Id));
	auto Share = [](double V) { return FString::Printf(TEXT("%d%%"), FMath::RoundToInt32(100 - V * 100)); };
	const FSponsor* Mine = Sponsor(Life.Sponsor);
	auto Done = [&](const FSponsor& S) { return S.Goal == EGoal::Drift ? FString::Printf(TEXT("%s of %s"), *Money(int32(Life.SponsorDone)).Mid(1), *Money(S.Count).Mid(1)) : FString::Printf(TEXT("%d of %d"), int32(Life.SponsorDone), S.Count); };
	switch (CareerTab)
	{
	case 0:
	{
		const FDaily D = Daily(Today());
		const bool bDone = Life.DailyDone == Today(), bRoad = D.Kind == FDaily::Time || D.Kind == FDaily::Tidy;
		Add(ERVRow::Daily, TEXT("Challenge"), bDone ? FString(TEXT("Done")) : Money(DailyPay), D.Text + (bDone ? TEXT(" Done; a new one comes tomorrow.") : bRoad ? TEXT(" Press Enter to go to that road.") : TEXT(" A new one comes every day.")));
		Add(ERVRow::Contract, TEXT("Sponsor"), Mine ? Done(*Mine) : FString(TEXT("None")), Mine ? FString(Mine->Name) + TEXT(". ") + Mine->About : FString(TEXT("No contract yet. Press Enter to see who is asking.")));
		Add(ERVRow::Condition, TEXT("Your car"), FString::Printf(TEXT("Body %s, engine %s"), *Share(Wear.Body), *Share(Wear.Engine)), TEXT("Damage and a tired engine cost power. Press Enter for the workshop."));
		Add(ERVRow::Info, TEXT("Ghats finished"), FString::FromInt(Life.Runs), FString::Printf(TEXT("Every ghat pays %s, a clean kilometre %s, a beaten personal best %s, a win against friends %s."), *Money(FinishPay), *Money(CleanPay), *Money(RecordPay), *Money(FriendPay)));
		Add(ERVRow::Info, TEXT("Races won"), FString::FromInt(Life.Wins), TEXT("Against the Ghat Legends and against friends. A Legend pays \u20B915,000 to \u20B950,000 the first time."));
		Add(ERVRow::Info, TEXT("Driven"), FString::Printf(TEXT("%.0f km"), Life.Km), TEXT("In your career, all cars together."));
		Add(ERVRow::Info, TEXT("Earned in all"), Money(int32(FMath::Min(2e9, Life.Made))), TEXT("Prizes, drifts and sponsors."));
		break;
	}
	case 1:
		for (int32 i = 0; i < F.Cars.Num(); ++i)
		{
			const bool bYours = Profile.Owns(F.Cars[i]);
			Add(ERVRow::NewCar, F.Cars[i].Name, bYours ? F.Cars[i].Id == Id ? TEXT("In use") : TEXT("Yours") : Money(CarPrice(F.Cars[i])), bYours ? FString(TEXT("Press Enter to drive this one.")) : FString::Printf(TEXT("New, with nothing worn. Your garage holds %d of %d cars."), Profile.Garaged(), Garages()[Life.Garage].Slots), i);
		}
		break;
	case 2:
	{
		const TArray<FUsed> All = Used(Today());
		for (int32 i = 0; i < All.Num(); ++i)
		{
			const FUsed& U = All[i];
			FString Extra;
			for (const int32 V : U.Parts) { const TArray<FString>& L = F.Labels(U.Car, V / 100); if (L.IsValidIndex(V % 100)) Extra += (Extra.IsEmpty() ? TEXT("") : TEXT(", ")) + F.Title(U.Car, V / 100).ToLower() + TEXT(" ") + L[V % 100]; }
			Add(ERVRow::UsedCar, F.Car(U.Car).Name, Profile.Owns(F.Car(U.Car)) ? FString(TEXT("Yours")) : Money(U.Price),
				FString::Printf(TEXT("%s km. Body %s, engine %s. New %s.%s"), *Money(int32(U.Wear.Km)).Mid(1), *Share(U.Wear.Body), *Share(U.Wear.Engine), *Money(CarPrice(F.Car(U.Car))), *(Extra.IsEmpty() ? FString() : TEXT(" Comes with ") + Extra + TEXT("."))), i);
		}
		break;
	}
	case 3:
	{
		const int32 Panels = Profile.BodyCost(Id), Engine = Profile.EngineCost(Id), Off = Garages()[Life.Garage].Off;
		const FString Cheaper = Off ? FString::Printf(TEXT(" Your garage takes %d%% off."), Off) : FString();
		Add(ERVRow::Car, TEXT("Car"), Own.Name, TEXT("Left and right for your other cars.")).bPlain = false;
		Add(ERVRow::Repair, TEXT("Body repair"), Panels ? Money(Panels) : FString(TEXT("Sound")), FString::Printf(TEXT("Body %s. Straightens the panels and gives back the power lost to damage."), *Share(Wear.Body)) + Cheaper);
		Add(ERVRow::Service, TEXT("Engine service"), Engine ? Money(Engine) : FString(TEXT("Fresh")), FString::Printf(TEXT("Engine %s, %s km. Below 75%% it loses power, up to 14%% when worn out."), *Share(Wear.Engine), *Money(int32(Wear.Km)).Mid(1)) + Cheaper);
		Add(ERVRow::FixAll, TEXT("Everything"), Panels + Engine ? Money(Panels + Engine) : FString(TEXT("Nothing to do")), TEXT("Body and engine together."));
		if (Garages().IsValidIndex(Life.Garage + 1)) Add(ERVRow::Grow, Garages()[Life.Garage + 1].Name, Money(Garages()[Life.Garage + 1].Price), FString(TEXT("The next garage. ")) + Garages()[Life.Garage + 1].About);
		else Add(ERVRow::Info, Garages()[Life.Garage].Name, TEXT("Yours"), Garages()[Life.Garage].About);
		const int32 Worth = Profile.SaleValue(Id);
		Add(ERVRow::Sell, TEXT("Sell this car"), Worth ? Money(Worth) : FString(TEXT("Not for sale")), Worth ? TEXT("With all its parts. It cannot be undone.") : TEXT("The Sedan you began with stays with you."));
		break;
	}
	case 4:
		for (int32 i = 0; i < Sponsors().Num(); ++i)
		{
			const FSponsor& S = Sponsors()[i];
			const int32 Before = Life.Sponsored.FindRef(S.Key);
			const FRVLivery* L = RVLivery::List().FindByPredicate([&](const FRVLivery& Q) { return Q.From == FRVLivery::Sponsor && FString(Q.Who) == S.Key; });
			FString Help = FString(S.About) + FString::Printf(TEXT(" Pays %s"), *Money(Profile.SponsorPay(S)));
			if (!Life.Sponsored.Contains(S.Key)) Help += FString::Printf(TEXT(", and %s for signing"), *Money(S.Sign));
			Help += TEXT(".");
			if (L && !Before) Help += FString::Printf(TEXT(" Brings the livery \"%s\"."), L->Name);
			if (Level < S.Level) Help = FString::Printf(TEXT("They sign drivers of level %d and up. "), S.Level) + Help;
			else if (Mine && Mine != &S) Help += FString::Printf(TEXT(" Signing ends the work for %s."), Mine->Name);
			Add(ERVRow::Contract, S.Name, Mine == &S ? Done(S) : Level < S.Level ? FString::Printf(TEXT("Level %d"), S.Level) : Before ? FString(TEXT("Sign again")) : FString(TEXT("Sign")), Help, i);
		}
		break;
	default:
		for (int32 i = 0; i < Rares().Num(); ++i)
		{
			const FRare& Q = Rares()[i];
			const FRVGift& G = RVGift::List()[Q.Gift - 1];
			const bool bOpen = IsRareOpen(i, Today());
			Add(ERVRow::Special, G.Name, Profile.HasGift(Q.Gift) ? FString(TEXT("Yours")) : !bOpen ? FString(TEXT("Tomorrow")) : Level < Q.Level ? FString::Printf(TEXT("Level %d"), Q.Level) : Money(Q.Price),
				FString(G.Does) + TEXT(". Fits every car, in Garage, Power. ") + (Profile.HasGift(Q.Gift) ? FString() : FString::Printf(TEXT("%s, from level %d.%s"), *Money(Q.Price), Q.Level, bOpen ? TEXT("") : TEXT(" Not on the shelf today."))), i);
		}
		for (int32 i = 1; i <= RVLivery::List().Num(); ++i)
		{
			const FRVLivery& L = RVLivery::List()[i - 1];
			const FSponsor* Who = L.From == FRVLivery::Sponsor ? Sponsor(L.Who) : nullptr;
			const FString How = L.From == FRVLivery::Shop ? Money(L.Need) : L.From == FRVLivery::Level ? FString::Printf(TEXT("Level %d"), L.Need) : Who ? FString(TEXT("Sponsor")) : FString(TEXT("Number 1"));
			FRVMenuRow& R = Add(ERVRow::Paintwork, FString(L.Name) + TEXT(" livery"), Profile.HasLivery(i) ? FString(TEXT("Yours")) : How,
				(L.From == FRVLivery::Shop ? FString(TEXT("On sale. ")) : L.From == FRVLivery::Level ? FString::Printf(TEXT("Comes with driver level %d. "), L.Need) : Who ? FString::Printf(TEXT("From %s, when their contract is fulfilled. "), Who->Name) : FString(TEXT("Only for the driver at the top of the Ghat Legends. "))) + TEXT("Fits every car, in Garage, Paint."), i);
			R.bSwatch = true; R.Swatch = RVLivery::Colour(L.B);
		}
	}
	return Rows;
}

void ARVCar::ChooseCareer(const FRVMenuRow& Row, int32 Step)
{
	const FRVFleet& F = FRVFleet::Get();
	const FString Id = Profile.Current;
	if (Step && Row.Id != ERVRow::Car) return;
	switch (Row.Id)
	{
	case ERVRow::Car:
		PickCar(Step ? Step : 1);
		break;
	case ERVRow::Daily:
	{
		const FDaily D = Daily(Today());
		if (D.Kind != FDaily::Time && D.Kind != FDaily::Tidy) { Message(TEXT("Any road will do")); break; }
		ShowOwn();
		OpenRoad(D.Ghat, D.bDown, [this] { ToTitle(); });
		break;
	}
	case ERVRow::Condition: CareerTab = 3; MenuIndex = 0; break;
	case ERVRow::Contract:
	{
		if (CareerTab == 0) { CareerTab = 4; MenuIndex = 0; break; }
		const FSponsor& S = Sponsors()[Row.Index];
		if (Profile.Career.Sponsor == S.Key) { Message(TEXT("You already drive for them")); break; }
		if (Profile.Level() < S.Level) { Message(FString::Printf(TEXT("They sign drivers of level %d and up"), S.Level)); break; }
		if (Profile.Career.SponsorDone > 0 && !Sure(FString(TEXT("sign ")) + S.Key, TEXT("Your present contract would end. Press again to sign"))) break;
		if (Profile.Sign(S.Key)) { Message(FString::Printf(TEXT("Signed with %s"), S.Name)); Synth.Knock(1); }
		break;
	}
	case ERVRow::NewCar:
	{
		const FRVCarSpec& C = F.Car(Row.Index);
		if (Profile.Owns(C)) { Profile.Current = C.Id; Profile.Save(); DealSeen.Reset(); Message(TEXT("You drive the ") + C.Name); break; }
		const int32 Price = CarPrice(C);
		if (!Afford(Price)) break;
		if (!Profile.HasRoom()) { Message(TEXT("Your garage is full. A bigger one is in the workshop tab")); break; }
		if (!Sure(TEXT("buy ") + C.Id, FString::Printf(TEXT("%s for the %s. Press again to buy"), *Money(Price), *C.Name))) break;
		if (Profile.Buy(C)) { Profile.Current = C.Id; Profile.Save(); DealSeen.Reset(); Message(C.Name + TEXT(" is yours")); Synth.Knock(1); }
		break;
	}
	case ERVRow::UsedCar:
	{
		const TArray<FUsed> All = Used(Today());
		if (!All.IsValidIndex(Row.Index)) break;
		const FUsed& U = All[Row.Index];
		const FRVCarSpec& C = F.Car(U.Car);
		if (Profile.Owns(C)) { Message(TEXT("You already have one of these")); break; }
		if (!Afford(U.Price)) break;
		if (!Profile.HasRoom()) { Message(TEXT("Your garage is full. A bigger one is in the workshop tab")); break; }
		if (!Sure(TEXT("used ") + C.Id, FString::Printf(TEXT("%s for this %s. Press again to buy"), *Money(U.Price), *C.Name))) break;
		if (Profile.BuyUsed(U)) { Profile.Current = C.Id; Profile.Save(); DealSeen.Reset(); Message(C.Name + TEXT(" is yours")); Synth.Knock(1); }
		break;
	}
	case ERVRow::Repair: case ERVRow::Service: case ERVRow::FixAll:
	{
		const bool bBody = Row.Id != ERVRow::Service, bEngine = Row.Id != ERVRow::Repair;
		const int32 Price = (bBody ? Profile.BodyCost(Id) : 0) + (bEngine ? Profile.EngineCost(Id) : 0);
		if (!Price) { Message(TEXT("Nothing to do here")); break; }
		if (!Afford(Price) || !Profile.Repair(Id, bBody, bEngine)) break;
		ShowOwn();
		Message(bBody && bEngine ? TEXT("Good as new") : bBody ? TEXT("Body repaired") : TEXT("Engine serviced"));
		Synth.Knock(1);
		break;
	}
	case ERVRow::Grow:
	{
		const FGarage& G = Garages()[FMath::Min(Profile.Career.Garage + 1, Garages().Num() - 1)];
		if (!Afford(G.Price)) break;
		if (!Sure(TEXT("grow"), FString::Printf(TEXT("%s for the %s. Press again to buy"), *Money(G.Price), *FString(G.Name).ToLower()))) break;
		if (Profile.Upgrade()) { Message(FString(TEXT("The ")) + FString(G.Name).ToLower() + TEXT(" is yours")); Synth.Knock(1); }
		break;
	}
	case ERVRow::Sell:
	{
		const int32 Worth = Profile.SaleValue(Id);
		if (!Worth) { Message(TEXT("This one is not for sale")); break; }
		const FString Name = F.Car(F.Find(Id)).Name;
		if (!Sure(TEXT("sell ") + Id, FString::Printf(TEXT("Sell the %s for %s? Press again"), *Name, *Money(Worth)))) break;
		if (Profile.Sell(Id)) { DealSeen.Reset(); ShowOwn(); Message(Name + TEXT(" sold")); }
		break;
	}
	case ERVRow::Special:
	{
		const FRare& Q = Rares()[Row.Index];
		if (Profile.HasGift(Q.Gift)) { Message(TEXT("Yours already. Fit it in Garage, Power")); break; }
		if (!IsRareOpen(Row.Index, Today())) { Message(TEXT("Not on the shelf today")); break; }
		if (Profile.Level() < Q.Level) { Message(FString::Printf(TEXT("From driver level %d"), Q.Level)); break; }
		if (!Afford(Q.Price)) break;
		if (!Sure(FString::Printf(TEXT("rare %d"), Row.Index), FString::Printf(TEXT("%s. Press again to buy"), *Money(Q.Price)))) break;
		if (Profile.BuyRare(Row.Index, Today())) { Message(FString(RVGift::List()[Q.Gift - 1].Name) + TEXT(" is yours")); Synth.Knock(1); }
		break;
	}
	case ERVRow::Paintwork:
	{
		const FRVLivery& L = RVLivery::List()[Row.Index - 1];
		if (!Profile.HasLivery(Row.Index))
		{
			if (L.From != FRVLivery::Shop) { Message(TEXT("This one has to be earned")); break; }
			if (!Afford(L.Need) || !Sure(FString(TEXT("livery ")) + L.Key, FString::Printf(TEXT("%s. Press again to buy"), *Money(L.Need)))) break;
			Profile.BuyLivery(Row.Index);
			Synth.Knock(1);
		}
		// It goes straight on the car in use.
		FRVBuild B = Profile.BuildOf(Id);
		B.Livery = Row.Index;
		Profile.Fit(Id, B);
		Message(FString(L.Name) + TEXT(" is on your ") + F.Car(F.Find(Id)).Name);
		break;
	}
	default: break;
	}
}
