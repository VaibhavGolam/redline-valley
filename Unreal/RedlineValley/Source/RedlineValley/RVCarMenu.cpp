// The parts of ARVCar that are about menus: rows, tabs, keys, mouse and the settings.
#include "RVCar.h"
#include "RVSettings.h"
#include "RVLegends.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "HAL/PlatformApplicationMisc.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

using namespace RV;

namespace
{
	int32 UpperLimit(int32 Id)
	{
		const int32 Max=RVSettings::List()[Id].Max;
		return Id==RVOpt::PracticeKm ? FMath::Clamp(FMath::FloorToInt((FRVTrack::Get().Length()-300.)/1000.),0,Max) : Max;
	}
	void SetVar(const TCHAR* Name, float Value)
	{
		if (IConsoleVariable* V = IConsoleManager::Get().FindConsoleVariable(Name)) V->Set(Value, ECVF_SetByCode);
	}
	// A key counts again and again while it is held, for sliders.
	bool Held(const APlayerController* PC, const FKey& Key)
	{
		if (PC->WasInputKeyJustPressed(Key)) return true;
		const float For = PC->GetInputKeyTimeDown(Key), Dt = PC->GetWorld()->GetDeltaSeconds();
		return For > .4f && FMath::FloorToInt(For / .06f) != FMath::FloorToInt((For - Dt) / .06f);
	}
}

FString ARVCar::GraphicsName() const { return RVSettings::Text(RVOpt::Quality, Graphics); }

// ---- settings

int32 ARVCar::Option(int32 Id) const
{
	switch (Id)
	{
	case RVOpt::PracticeKm: return FMath::Min(Profile.Opt(Id),UpperLimit(Id));
	case RVOpt::Quality: return Graphics;
	case RVOpt::Gearbox: return bWantManual ? 1 : 0;
	case RVOpt::Window: return WantMode;
	case RVOpt::Resolution: return FMath::Max(0, Sizes.Find(WantSize));
	default: return Profile.Opt(Id);
	}
}

TArray<FString> ARVCar::OptionChoices(int32 Id) const
{
	if (Id != RVOpt::Resolution) return RVSettings::List()[Id].Choices;
	TArray<FString> Names;
	for (const FIntPoint& S : Sizes) Names.Add(FString::Printf(TEXT("%d \u00D7 %d"), S.X, S.Y));
	return Names;
}

void ARVCar::SetOption(int32 Id, int32 Value)
{
	switch (Id)
	{
	case RVOpt::Quality: SetGraphics(Value); break;
	case RVOpt::Gearbox: Profile.bManual = bWantManual = Value != 0; if (Behind == ERVScreen::Paused) { if (bWantManual) { P.bManual = true; P.Gear = FMath::Min(P.Gear, 5); } else RVDrive::Automatic(P); } break;
	// A new screen mode waits a moment, so stepping through the list does not flash each one.
	case RVOpt::Window: WantMode = FMath::Clamp(Value, 0, 2); ScreenChangeAt = GetWorld()->GetRealTimeSeconds() + .9; return;
	case RVOpt::Resolution: if (Sizes.IsValidIndex(Value)) { WantSize = Sizes[Value]; ScreenChangeAt = GetWorld()->GetRealTimeSeconds() + .9; } return;
	default: Profile.SetOpt(Id, Value);
	}
	if (Id == RVOpt::Time && World.IsValid()) World->SetTimeOfDay(Value);
	if (Id == RVOpt::Weather && World.IsValid()) World->SetWeather(Value);
	if (Id == RVOpt::View) ViewMode = Value;
	if (!bSliding) Profile.Save();
	ApplyOptions();
}

void ARVCar::ApplyOptions()
{
	const bool bTest = FParse::Param(FCommandLine::Get(), TEXT("fixedres"));
	const int32 Scale = Option(RVOpt::Scale);
	const bool bAutomatic = Scale <= RVSettings::List()[RVOpt::Scale].Min;
	if (!bAutomatic) { bSteady = false; DrawScale = Scale; SetVar(TEXT("r.ScreenPercentage"), Scale); }
	else if (!bSteady || bTest) { bSteady = !bTest; DrawScale = BaseScale(); SetVar(TEXT("r.ScreenPercentage"), DrawScale); }
	int32 Upscale = Option(RVOpt::Upscale);
	FParse::Value(FCommandLine::Get(), TEXT("upscale="), Upscale); // testing
	SetVar(TEXT("r.AntiAliasingMethod"), Upscale == 1 ? 2 : 4);
	if (RVSettings::HasDlss()) SetVar(TEXT("r.NGX.DLSS.Enable"), Upscale == 2);
	SetVar(TEXT("r.VSync"), Option(RVOpt::VSync));
	static const int32 Limits[] = {60, 75, 90, 120, 144, 165, 240, 0};
	const bool bMeasure = FCString::Stristr(FCommandLine::Get(), TEXT("-bench=")) || FCString::Stristr(FCommandLine::Get(), TEXT("-tour="));
	SetVar(TEXT("t.MaxFPS"), bMeasure && !FParse::Param(FCommandLine::Get(),TEXT("paced")) ? 0 : Limits[Option(RVOpt::Limit)]);
	static const float Blur[] = {0, .22f, .45f};
	SetVar(TEXT("r.MotionBlurQuality"), Option(RVOpt::MotionBlur) ? 3 : 0);
	if (World.IsValid()) World->SetPicture(1 + (Option(RVOpt::Brightness) - 50) / 50.f * 1.3f, Blur[Option(RVOpt::MotionBlur)]);
	bShowFps = Option(RVOpt::Fps) != 0;
	FApp::SetUnfocusedVolumeMultiplier(Option(RVOpt::Unfocused) ? 1.f : 0.f);
}

float ARVCar::BaseScale() const
{
	static const float Base[] = {60, 72, 85, 75};
	return Base[FMath::Clamp(Graphics, 0, 3)];
}

void ARVCar::ReadScreen()
{
	UGameUserSettings* G = GEngine ? GEngine->GetGameUserSettings() : nullptr;
	if (!G) return;
	WantMode = FMath::Clamp(int32(G->GetFullscreenMode()), 0, 2);
	WantSize = G->GetScreenResolution();
	Sizes.Reset();
	TArray<FIntPoint> All;
	UKismetSystemLibrary::GetSupportedFullscreenResolutions(All);
	for (const FIntPoint& S : All) if (S.Y >= 720) Sizes.AddUnique(S);
	Sizes.AddUnique(WantSize);
	Sizes.Sort([](const FIntPoint& A, const FIntPoint& B) { return A.X != B.X ? A.X < B.X : A.Y < B.Y; });
}

void ARVCar::ApplyScreen()
{
	if (ScreenChangeAt <= 0 || GetWorld()->GetRealTimeSeconds() < ScreenChangeAt) return;
	ScreenChangeAt = 0;
	if (UGameUserSettings* G = GEngine ? GEngine->GetGameUserSettings() : nullptr)
	{
		G->SetFullscreenMode(EWindowMode::ConvertIntToWindowMode(WantMode));
		// Borderless always fills the desktop.
		G->SetScreenResolution(WantMode == 1 ? G->GetDesktopResolution() : WantSize);
		G->ApplyResolutionSettings(false);
		G->ConfirmVideoMode();
		G->SaveSettings();
	}
}

void ARVCar::SetView(int32 Mode)
{
	ViewMode = FMath::Clamp(Mode, 0, RVOpt::NumViews - 1);
	bInside = ViewMode == RVOpt::Cockpit && (Screen == ERVScreen::Driving || Screen == ERVScreen::Paused || (Screen == ERVScreen::Settings && Behind == ERVScreen::Paused));
}

void ARVCar::OpenSettings()
{
	Behind = Screen;
	BehindRow = MenuIndex;
	ReadScreen();
	Screen = ERVScreen::Settings;
	MenuIndex = 0;
}

void ARVCar::CloseSettings()
{
	Profile.Save();
	Screen = Behind;
	MenuIndex = BehindRow;
	SetView(ViewMode);
}

// ---- rows

TArray<FString> ARVCar::TabNames() const
{
	TArray<FString> Names;
	if (Screen == ERVScreen::Settings) Names = RVSettings::Tabs();
	if (Screen == ERVScreen::Garage) for (const auto& T : FRVFleet::Get().Tabs) Names.Add(T.Name);
	if (Screen == ERVScreen::Wardrobe) Names = RVLook::Tabs();
	if (Screen == ERVScreen::Career) Names = CareerTabs();
	return Names;
}

TArray<FRVMenuRow> ARVCar::MenuRows() const
{
	TArray<FRVMenuRow> Rows;
	auto Add = [&](ERVRow Id, const TCHAR* Label, const TCHAR* Icon = nullptr, const TCHAR* Help = TEXT("")) -> FRVMenuRow&
	{
		FRVMenuRow& R = Rows.AddDefaulted_GetRef();
		R.Id = Id; R.Label = Label; R.Icon = Icon; R.Help = Help;
		return R;
	};
	const FRVFleet& F = FRVFleet::Get();
	const FRVCarSpec& C = Spec();
	switch (Screen)
	{
	case ERVScreen::Title:
		if (bRacePicker)
		{
			auto& Road = Add(ERVRow::Road, TEXT("Choose road"), TEXT("i-road"), TEXT("Change the pass and direction."));
			Road.Value = FRVTrack::Get().Info().Name; Road.bPlain = true;
			Add(ERVRow::Start, Option(RVOpt::PracticeKm) ? TEXT("Practice") : TEXT("Time trial"), TEXT("i-time"), TEXT("Race your best time. Set a practice start in Settings."));
			Add(ERVRow::Sprint,TEXT("Town sprints"),TEXT("i-rival"),TEXT("Challenge one or three rivals on open roads between towns."));
			Add(ERVRow::Board, TEXT("Ghat Legends"), TEXT("i-rival"), TEXT("Challenge twelve local rivals on their home passes.")).Value = FString::Printf(TEXT("#%d"), Place());
			Rows.Last().bPlain = true;
			Add(ERVRow::DriftRace, TEXT("Drift attack"), TEXT("i-drive"), TEXT("Chain slides and bank the target score before the finish."));
			Add(ERVRow::CleanRace, TEXT("Clean sprint"), TEXT("i-time"), TEXT("Average 72 km/h or better. Each impact costs five seconds."));
			Add(ERVRow::Friends, TEXT("Race friends"), TEXT("i-friends"), TEXT("Two to six players, online or on the same Wi-Fi."));
			Add(ERVRow::Back, TEXT("Back"), TEXT("i-quit"));
			break;
		}
		Add(ERVRow::Mode, TEXT("Races"), TEXT("i-drive"), TEXT("Ghat Legends, time trials, drift, clean sprints and multiplayer."));
		Add(ERVRow::Network, TEXT("Free roam"), TEXT("i-road"), TEXT("Explore Sawantwadi and seven linked passes. No clock."));
		Add(ERVRow::Car, TEXT("Car"), TEXT("i-car"), FRVProfile::bShop ? TEXT("Your own cars. Left and right to change; more are under Career.") : TEXT("Every car is unlocked. Left and right to change.")).Value = C.Name;
		if (FRVProfile::bShop) { FRVMenuRow& R = Add(ERVRow::Career, TEXT("Career"), TEXT("i-rival"), TEXT("The day's challenge, the dealer, used cars, the workshop, sponsors and special parts.")); R.Value = FString::Printf(TEXT("Level %d"), Profile.Level()); R.bPlain = true; }
		Add(ERVRow::Garage, TEXT("Garage"), TEXT("i-garage"), TEXT("Engine, turbo, gearbox, wheels, brakes, springs, paint and more."));
		Add(ERVRow::Driver, TEXT("Driver"), TEXT("i-driver"), TEXT("Clothes, racing colours, shoes, hair and face."));
		Add(ERVRow::Settings, TEXT("Settings"), TEXT("i-settings"), TEXT("Video, audio, camera and game."));
		Add(ERVRow::Quit, TEXT("Quit"), TEXT("i-quit"));
		break;
	case ERVScreen::Paused:
		Add(ERVRow::Resume, TEXT("Resume"), TEXT("i-drive"));
		if (!Racing() && Stage.Tape.Num()>2) Add(ERVRow::Replay, TEXT("Watch replay"), TEXT("i-time"));
		if (Sprint.Active) Add(ERVRow::Retire,TEXT("End sprint"),TEXT("i-road"));
		else if (Roaming()) Add(ERVRow::Network, TEXT("Ghat network"), TEXT("i-road"));
		if (!Sprint.Active && Roaming() && FRVTrack::Get().Town > 0 && FRVTrack::Get().District(P.S)<0 && FRVTrack::Get().InTown(P.S)) Add(ERVRow::Roam, TEXT("GPS & fast travel"), TEXT("i-road"));
		if (!Racing() || Foe >= 0) Add(ERVRow::Restart, Sprint.Active ? TEXT("Restart sprint") : Roaming() ? TEXT("Back to the start") : TEXT("Restart"), TEXT("i-time"));
		{ FRVMenuRow& R = Add(ERVRow::Option, TEXT("Radio"), TEXT("i-radio")); R.Index = RVOpt::Radio; R.Value = RVSettings::Text(RVOpt::Radio, Option(RVOpt::Radio)); }
		Add(ERVRow::Settings, TEXT("Settings"), TEXT("i-settings"));
		if (Foe >= 0) Add(ERVRow::Board, TEXT("Leave the race"), TEXT("i-rival")); else if (Racing()) Add(ERVRow::Leave, TEXT("Leave the race"), TEXT("i-friends")); else Add(ERVRow::Menu, TEXT("Main menu"), TEXT("i-garage"));
		Add(ERVRow::Quit, TEXT("Quit game"), TEXT("i-quit"));
		break;
	case ERVScreen::Finished:
		if (Racing() && Link.IsUp()) { Add(ERVRow::Friends, TEXT("Race again"), TEXT("i-friends")); Add(ERVRow::Leave, TEXT("Leave"), TEXT("i-garage")); break; }
		Add(ERVRow::Restart, Foe >= 0 ? TEXT("Race again") : TEXT("Drive again"), TEXT("i-drive"));
		if (!Racing() && Stage.Tape.Num()>2) Add(ERVRow::Replay, TEXT("Watch replay"), TEXT("i-time"));
		if (Foe >= 0) Add(ERVRow::Board, TEXT("Ghat Legends"), TEXT("i-rival"));
		Add(ERVRow::Menu, TEXT("Main menu"), TEXT("i-garage"));
		break;
	case ERVScreen::Lobby:
		if (Link.IsUp()) Add(ERVRow::Ready, TEXT("Ready"), TEXT("i-drive")).Value = bReady ? TEXT("Yes") : TEXT("Not yet");
		if (Link.IsUp() && Link.IsHost() && Link.HasRoom())
		{
			Add(ERVRow::Code, TEXT("Copy the code"), TEXT("i-friends"));
			Add(ERVRow::Paste, TEXT("Paste reply code"), TEXT("i-drive"));
		}
		if (Link.IsUp()) {}
		else if (Link.Mode() == FRVLink::EMode::Off)
		{
			Add(ERVRow::Host, TEXT("Host a race"), TEXT("i-friends"));
			Add(ERVRow::Join, TEXT("Join with a code"), TEXT("i-drive"));
			Add(ERVRow::Nearby, TEXT("Find on this Wi-Fi"), TEXT("i-settings"));
		}
		else
		{
			if (Link.Mode() != FRVLink::EMode::Nearby) Add(ERVRow::Code, Link.IsHost() ? TEXT("Copy the code") : TEXT("Copy reply code"), TEXT("i-friends"));
			if (Link.IsHost()) Add(ERVRow::Paste, TEXT("Paste reply code"), TEXT("i-drive"));
		}
		Add(ERVRow::Car, TEXT("Car"), TEXT("i-car")).Value = C.Name;
		if (Link.IsHost() || Link.Mode() == FRVLink::EMode::Off)
		{
			FRVMenuRow& Q = Add(ERVRow::Road, TEXT("Road"), TEXT("i-road")); Q.Value = FRVTrack::Get().Info().Name; Q.bPlain = true;
			for (const int32 i : {int32(RVOpt::Time), int32(RVOpt::Weather)}) { FRVMenuRow& R = Add(ERVRow::Option, RVSettings::List()[i].Label, i == RVOpt::Time ? TEXT("i-time") : TEXT("i-rain")); R.Index = i; R.Value = RVSettings::Text(i, Option(i)); }
		}
		Add(ERVRow::Name, TEXT("Your name"), TEXT("i-driver")).Value = bTyping ? Typed + TEXT("_") : Profile.Name.IsEmpty() ? FString(TEXT("Type it")) : Profile.Name;
		if (Link.Mode() != FRVLink::EMode::Off) Add(ERVRow::Leave, TEXT("Leave"), TEXT("i-quit"));
		else Add(ERVRow::Back, TEXT("Back"), TEXT("i-quit"));
		break;
	case ERVScreen::Career: Rows = CareerRows(); break;
	case ERVScreen::Legends:
		for (int32 i = 0; i < RVLegends::List().Num(); ++i)
		{
			const FRVLegend& L = RVLegends::List()[i];
			FRVMenuRow& R = Add(ERVRow::Legend, *FString::Printf(TEXT("%d   %s"), i + 1, L.Name));
			R.Index = i; R.bPlain = true;
			R.Value = Profile.Beaten.Contains(L.Key) ? TEXT("Beaten") : MayRace(i) ? TEXT("Open") : TEXT("Locked");
		}
		break;
	case ERVScreen::Roads:
		for (int32 g = 0; g < FRVTrack::Ghats().Num(); ++g)
		{
			FRVMenuRow& R = Add(ERVRow::Ghat, FRVTrack::Ghats()[g].Name);
			R.Index = g;
			if (g == MenuIndex) R.Value = FRVTrack::WayOf(g, bWantDown);
			else { const double A = Profile.Best(bSprintPicker ? RVSprint::Course(g,bWantDown).Key : FRVTrack::KeyOf(g, bWantDown)); if (A > 0) { R.Value = RV::Clock(A); R.bPlain = true; } }
		}
		break;
	case ERVScreen::Roam:
		if(Roaming() && FRVTrack::Get().bRegion && AtlasTown!=0)
		{
			if(AtlasTown<0)
			{
				Add(ERVRow::Place,TEXT("Sawantwadi")).Index=0;
				int32 TownIndex=1;
				for(const auto& H:FRVTrack::Get().Hubs) Add(ERVRow::Place,*H.Name).Index=TownIndex++;
			}
			else
			{
				int32 Site=0;
				for(const auto& Goal:RVCity::Destinations(AtlasTown)) Add(ERVRow::Place,*Goal.Name).Index=Site++;
			}
			break;
		}
		for (int32 i = 0; i < FRVTrack::Places().Num(); ++i) Add(ERVRow::Place, FRVTrack::Places()[i].Name).Index = i;
		break;
	case ERVScreen::Settings:
		for (int32 i = 0; i < RVOpt::Num; ++i)
		{
			const FRVOption& O = RVSettings::List()[i];
			if (O.Tab != SettingsTab) continue;
			FRVMenuRow& R = Add(ERVRow::Option, O.Label, nullptr, O.Help);
			R.Index = i;
			const int32 V = Option(i);
			if (i == RVOpt::Resolution) { const TArray<FString> Names = OptionChoices(i); R.Value = WantMode == 1 ? FString(TEXT("Desktop")) : Names.IsValidIndex(V) ? Names[V] : FString(); }
			else R.Value = RVSettings::Text(i, V);
			if (O.Choices.Num() == 0) R.Part = float(V - O.Min) / FMath::Max(1, UpperLimit(i) - O.Min);
		}
		Add(ERVRow::Defaults, TEXT("Reset this page"), nullptr, TEXT("Puts everything on this page back the way it came."));
		break;
	case ERVScreen::Wardrobe:
		for (int32 i = 0; i < RVLook::Num; ++i)
		{
			const FRVLookRow& L = RVLook::List()[i];
			if (L.Tab != LookTab || (i == RVLook::Beard && Person.IsWoman())) continue;
			const int32 V = RVLook::Value(Profile.Look, i);
			FRVMenuRow& R = Add(ERVRow::Look, L.Label);
			R.Index = i;
			R.Value = L.Names[V];
			R.bSwatch = L.Colours.Num() > 0 && L.Colours.IsValidIndex(V) && !(i == RVLook::Gloves && V == 0);
			if (R.bSwatch) R.Swatch = RVLook::Swatch(i, V);
		}
		break;
	case ERVScreen::Garage:
		for (const int32 Part : TabRows())
		{
			FRVMenuRow& R = Add(ERVRow::Part, *F.Title(CarIndex, Part));
			R.Index = Part;
			if (Part >= RVPart::Swap)
			{
				const FRVRowInfo& I = RVRow::Of(Part);
				const int32 V = RVRow::Get(Draft, Part, VinylLayer);
				R.Value = RVRow::Text(Draft, Part, VinylLayer, CarIndex);
				if (Part == RVPart::Words) R.Value = bTyping ? Typed : R.Value.IsEmpty() ? FString(TEXT("Type them")) : R.Value;
				if (I.bSlide) R.Part = float(V - I.Lo) / (I.Hi - I.Lo);
				R.bSwatch = Part == RVPart::Ink;
				if (R.bSwatch) R.Swatch = RVLivery::Colour(RVVinyl::Inks()[V].Hex);
				R.Help = bTyping ? FString(TEXT("Up to 12 letters, digits, spaces or hyphens. Enter when done.")) : RVRow::Help(Draft, Part, VinylLayer, CarIndex);
				if (const int32 Key = RVRow::Key(Draft, Part); const int32 Cost = Profile.KeyCost(C.Id, Key))
				{
					const int32 Need = RVCareer::NeedsGarage(Key / 100, Key % 100);
					R.Help = Need > Profile.Career.Garage ? FString::Printf(TEXT("%s. Needs the %s."), *Money(Cost), *FString(RVCareer::Garages()[Need].Name).ToLower())
						: Money(Cost) + (RVRow::IsVinyl(Part) ? TEXT(" for this layer. ") : I.bSlide ? TEXT(", once for this car. ") : TEXT(". ")) + R.Help;
				}
				continue;
			}
			if (Part == RVPart::Livery)
			{
				const FRVLivery* L = RVLivery::List().IsValidIndex(Draft.Livery - 1) ? &RVLivery::List()[Draft.Livery - 1] : nullptr;
				R.Value = L ? FString(L->Name) : FString(TEXT("None"));
				R.Help = FRVProfile::bShop ? TEXT("A design over the paint. The dealer sells some; sponsors, driver levels and the Ghat Legends bring the others.") : TEXT("A design over the paint. It goes with every colour.");
				R.bSwatch = L != nullptr;
				if (L) R.Swatch = RVLivery::Colour(L->B);
				continue;
			}
			if (Part == RVPart::Gift)
			{
				const FRVGift* G = RVGift::List().IsValidIndex(Draft.Gift - 1) ? &RVGift::List()[Draft.Gift - 1] : nullptr;
				R.Value = G ? FString(G->Name) : FString(TEXT("None"));
				R.Help = G ? FString(G->Does) + TEXT(". The wheels take the finish of its last owner.") : FString(TEXT("Won from the Ghat Legends or bought at the dealer. One at a time, on any car."));
				R.bSwatch = G != nullptr;
				if (G) R.Swatch = FLinearColor(FColor(uint8(G->Colour >> 16), uint8(G->Colour >> 8), uint8(G->Colour)));
				continue;
			}
			if (Part == RVPart::Plate) R.Value = Draft.Plate.IsEmpty() ? C.Plate : Draft.Plate;
			else
			{
				const TArray<FString>& L = F.Labels(CarIndex, Part);
				R.Value = L.IsValidIndex(Draft.Part[Part]) ? L[Draft.Part[Part]] : FString();
			}
			const int32 V = Part < RVPart::Plate ? Draft.Part[Part] : 0;
			R.bSwatch = (Part == RVPart::Paint || (Part == RVPart::RimTint && V)) && F.Paints.IsValidIndex(V);
			if (R.bSwatch) R.Swatch = FLinearColor(V ? F.Paints[V] : C.Colour);
			R.Help = bTyping ? FString(TEXT("Type up to 12 letters, digits, spaces or hyphens. Enter when done."))
				: Part == RVPart::Plate ? FString(TEXT("Press Enter to type a new number. Leave it empty for the factory plate."))
				: Part == RVPart::Motor ? FString(TEXT("Engine stages add torque. Hard launches can break rear traction."))
				: Part == RVPart::Turbo ? FString(TEXT("Boost builds while you hold the accelerator."))
				: F.Details.IsValidIndex(Part) && !F.Details[Part].IsEmpty() ? F.Details[Part] : F.Tabs[GarageTab].Help;
			if (const int32 Cost = bTyping || Part == RVPart::Plate ? 0 : Profile.PartCost(C.Id, Part, V))
			{
				FRVBuild One;
				One.Part[Part] = V;
				const FString Why = Profile.Blocked(One);
				R.Help = Money(Cost) + TEXT(". ") + (Why.IsEmpty() ? R.Help : Why + TEXT("."));
			}
		}
		break;
	default: break;
	}
	return Rows;
}

void ARVCar::PickTab(int32 I)
{
	const int32 Num = TabNames().Num();
	if (Num == 0) return;
	I = (I + Num) % Num;
	if (Screen == ERVScreen::Garage) { GarageTab = I; GarageRow = 0; bWholeCar = false; bTyping = false; }
	else { (Screen == ERVScreen::Settings ? SettingsTab : Screen == ERVScreen::Career ? CareerTab : LookTab) = I; MenuIndex = 0; }
}

void ARVCar::PickRow(int32 I)
{
	if (I == RowNow()) return;
	if (Screen == ERVScreen::Garage) { GarageRow = I; bWholeCar = bTyping = false; }
	else MenuIndex = I;
}

// A new value for a set-up or vinyl row.
void ARVCar::SetPart(int32 Row, int32 V)
{
	if (RVRow::Get(Draft, Row, VinylLayer) == V) return;
	FRVVinyl& L = Draft.Vinyl[FMath::Clamp(VinylLayer, 0, RVVinyl::Layers - 1)];
	if (Row == RVPart::Shape && V == 0) L = FRVVinyl();
	else RVRow::Set(Draft, Row, V, VinylLayer);
	if (Row == RVPart::Shape && V == RVVinyl::WordsShape() && L.Words.IsEmpty()) L.Words = TEXT("KONKAN");
	FitPart(Row);
}

void ARVCar::StepPart(int32 Row, int32 Step)
{
	if (Row >= RVPart::Swap)
	{
		const FRVRowInfo& I = RVRow::Of(Row);
		const int32 Num = I.Hi - I.Lo + 1;
		int32 V = RVRow::Get(Draft, Row, VinylLayer);
		if (Row == RVPart::Words) return;
		if (Row == RVPart::Layer) { VinylLayer = (VinylLayer + Step + Num) % Num; return; }
		if (I.bSlide) V = FMath::Clamp(V + Step, I.Lo, I.Hi);
		else
		{
			// The car's own engine and wheels are the factory choice already.
			do V = (V + Step + Num) % Num; while ((Row == RVPart::Swap && V && Spec().Is(RVSwap::List()[V - 1].Donor)) || (Row == RVPart::Drive && V == Spec().Drive));
		}
		SetPart(Row, V);
		return;
	}
	if (Row == RVPart::Gift)
	{
		// Only what has been won.
		const int32 All = RVGift::List().Num() + 1;
		do Draft.Gift = (Draft.Gift + Step + All) % All; while (Draft.Gift && !Profile.HasGift(Draft.Gift));
		FitPart(Row);
		return;
	}
	if (Row == RVPart::Livery)
	{
		const int32 All = RVLivery::List().Num() + 1;
		do Draft.Livery = (Draft.Livery + Step + All) % All; while (!Profile.HasLivery(Draft.Livery));
		FitPart(Row);
		return;
	}
	const int32 Num = Row < RVPart::Plate ? FRVFleet::Get().Labels(CarIndex, Row).Num() : 0;
	if (!Num) return;
	Draft.Part[Row] = (Draft.Part[Row] + Step + Num) % Num;
	FitPart(Row);
}

// Step is 0 for Enter, or -1 and 1 for left and right on a row with a value.
void ARVCar::ChooseMenu(int32 Step)
{
	const TArray<FRVMenuRow> Rows = MenuRows();
	if (!Rows.IsValidIndex(RowNow())) return;
	const FRVMenuRow Row = Rows[RowNow()];
	if (Step && Step!=2 && Row.Value.IsEmpty()) return;
	const int32 Go = Step ? Step : 1;
	if (Screen == ERVScreen::Career) { ChooseCareer(Row, Step); return; }
	switch (Row.Id)
	{
	case ERVRow::Start: if (!Step) Through(FRVTrack::Get().Info().Name, [this] { StartSolo(); }); break;
	case ERVRow::Career: OpenCareer(); break;
	case ERVRow::Mode: bRacePicker = true; MenuIndex = 1; break;
	case ERVRow::Retire: StopSprint(); Resume(); Message(TEXT("Sprint ended")); break;
	case ERVRow::Sprint: OpenRoads(); bSprintPicker=true; break;
	case ERVRow::Network: Junction(false); break;
	case ERVRow::DriftRace:
	case ERVRow::CleanRace:
		Challenge = Row.Id == ERVRow::DriftRace ? 1 : 2;
		Through(Row.Label, [this] { StartSolo(); });
		break;
	case ERVRow::Road: bNetwork = false; OpenRoads(); break;
	case ERVRow::Roam: OpenRoam(); break;
	case ERVRow::Place:
		if (Step) break;
		if(Roaming() && FRVTrack::Get().bRegion && AtlasTown!=0)
		{
			NavTown=AtlasTown<0 ? Row.Index : AtlasTown;
			NavSite=AtlasTown<0 ? 0 : Row.Index;
			const auto Goal=RVCity::Destinations(NavTown)[NavSite];
			Navigate(Goal.S,Goal.Name);
			break;
		}
		if (Roaming()) { NavTown=0; NavSite=Row.Index+1; Navigate(RVCity::Stop(Row.Index), FRVTrack::Places()[Row.Index].Name); }
		else Travel(Row.Index);
		break;
	case ERVRow::Board: if (Screen == ERVScreen::Title) OpenLegends(); else Through(TEXT("Ghat Legends"), [this] { OpenLegends(); }); break;
	case ERVRow::Legend: if (!Step) RaceLegend(Row.Index); break;
	case ERVRow::Ghat:
		if (Step && Step!=2) { bWantDown = !bWantDown; break; }
		WantGhat = Row.Index;
		if(bSprintPicker)
		{
			bSprintPicker=false; bRacePicker=false;
			const int32 Road=WantGhat; const bool Down=bWantDown;
			OpenRoad(FRVTrack::TownGhat(),false,[this,Road,Down]{
				StartSprint(Road,Down,RVSprint::Course(Road,Down).From);
			},true);
			break;
		}
		if (bNetwork)
		{
			bNetwork = false;
			bRacePicker = false; Challenge = 0;
			const bool CityStart = Step==2;
			auto Launch = [this,CityStart] {
				const auto& T = FRVTrack::Get();
				Roam = PassDrive;
				StartS = T.Spawn(WantGhat,bWantDown,bReverseSpawn);
				if (CityStart)
				{
					const auto& G = FRVTrack::Ghats()[WantGhat];
					const FString City=bWantDown ? G.Top : G.Foot;
					StartS=900;
					for (const auto& H:T.Hubs) if (City==H.Name) StartS=H.Centre+(bReverseSpawn ? 42 : -42);
				}
				StartDrive();
				Message(T.RegionLabel(P.S,P.A));
			};
			if (FRVTrack::Get().bRegion) Launch();
			else OpenRoad(FRVTrack::TownGhat(),false,Launch,true);
			break;
		}
		OpenRoad(WantGhat, bWantDown, [this] { if (RoadsFrom == ERVScreen::Lobby) { ToTitle(); OpenLobby(); } else { ToTitle(); bRacePicker = true; MenuIndex = 1; } });
		break;
	case ERVRow::Car: PickCar(Go); break;
	case ERVRow::Garage: Through(TEXT("Garage"), [this] { OpenGarage(); }); break;
	case ERVRow::Settings: OpenSettings(); break;
	case ERVRow::Driver: Through(TEXT("Driver"), [this] { OpenWardrobe(); }); break;
	case ERVRow::Look: StepLook(Row.Index, Go); break;
	case ERVRow::Resume: Resume(); break;
	case ERVRow::Replay: if (!Step) Watch(); break;
	case ERVRow::Restart: if(Sprint.Active) StartSprint(Sprint.Road,Sprint.Down,Sprint.Driver); else if (Foe >= 0) StartLegend(Foe); else if (!Racing()) StartSolo(); break;
	case ERVRow::Menu:
		if (FRVTrack::Get().bRegion)
		{
			int32 Last = 0; bool Down = false;
			FRVTrack::Read(Profile.Ghat, Last, Down);
			OpenRoad(Last, Down, [this] { ToTitle(); });
		}
		else if (Racing() && Foe < 0) ToTitle(); else Through(TEXT("Redline Valley"), [this] { ToTitle(); }); break;
	case ERVRow::Quit: BookDrive(); Profile.Save(); UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false); break;
	case ERVRow::Part:
		if (!Step && (Row.Index == RVPart::Plate || Row.Index == RVPart::Words)) { bTyping = true; Typed = Row.Index == RVPart::Plate ? Draft.Plate : Draft.Vinyl[VinylLayer].Words; }
		else if (Step || Row.Part < 0) StepPart(Row.Index, Go);
		break;
	case ERVRow::Option:
	{
		const FRVOption& O = RVSettings::List()[Row.Index];
		const int32 V = Option(Row.Index), Num = OptionChoices(Row.Index).Num();
		if (Num) SetOption(Row.Index, (V + Go + Num) % Num);
		else if (Step) SetOption(Row.Index, FMath::Clamp(V + Step * O.Step, O.Min, UpperLimit(Row.Index)));
		break;
	}
	case ERVRow::Back: Back(); break;
	case ERVRow::Friends: case ERVRow::Host: case ERVRow::Join: case ERVRow::Nearby: case ERVRow::Code: case ERVRow::Paste: case ERVRow::Ready: case ERVRow::Leave: case ERVRow::Name: LobbyRow(Row, Step); break;
	case ERVRow::Defaults:
		for (int32 i = 0; i < RVOpt::Num; ++i)
		{
			const FRVOption& O = RVSettings::List()[i];
			if (O.Tab != SettingsTab || i == RVOpt::Window || i == RVOpt::Resolution) continue;
			SetOption(i, i == RVOpt::Quality ? FirstLevel() : O.Default);
		}
		Message(TEXT("Page reset"));
		break;
	default: break;
	}
}

// Each endpoint shares a regional hub with the next pass. Preselect the
// onward road, including its direction, but allow any fast travel choice.
void ARVCar::Junction(bool bArrival, bool bReverse)
{
	const auto& T = FRVTrack::Get();
	if (Screen == ERVScreen::Driving) Screen = ERVScreen::Paused;
	OpenRoads();
	bNetwork = true;
	if (!Roaming()) { MenuIndex = FRVTrack::TownGhat(); bWantDown = false; return; }
	if (!bArrival) return;
	const FString City = T.bDown != bReverse ? T.Info().Foot : T.Info().Top;
	const auto& Roads = FRVTrack::Ghats();
	for (int32 I = 0; I < Roads.Num(); ++I)
	{
		const auto& R = Roads[I];
		if (I == T.Ghat || R.Second || (T.Info().Second && (I == 3 || I == 4))) continue;
		if (City == R.Foot || City == R.Top) { MenuIndex = I; bWantDown = City == R.Top; break; }
	}
}

void ARVCar::OpenRoads()
{
	const FRVTrack& T = FRVTrack::Get();
	bSprintPicker=false; RoadsFrom = Screen;
	WantGhat = T.Ghat; bWantDown = T.bDown;
	Screen = ERVScreen::Roads;
	MenuIndex = WantGhat;
}

void ARVCar::Resume()
{
	Screen = ERVScreen::Driving;
	SetView(ViewMode);
}

void ARVCar::Back()
{
	switch (Screen)
	{
	case ERVScreen::Driving: Screen = ERVScreen::Paused; MenuIndex = 0; break;
	case ERVScreen::Paused: Resume(); break;
	case ERVScreen::Settings: CloseSettings(); break;
	case ERVScreen::Garage: Through(FRVTrack::Get().Info().Name, [this] { CloseGarage(false); }); break;
	case ERVScreen::Wardrobe: Through(FRVTrack::Get().Info().Name, [this] { CloseWardrobe(false); }); break;
	case ERVScreen::Career: LeaveCareer(); break;
	case ERVScreen::Lobby: LeaveLobby(); ToTitle(); break;
	case ERVScreen::Legends: Screen = ERVScreen::Title; MenuIndex = 0; break;
	case ERVScreen::Title: bRacePicker = false; MenuIndex = 0; break;
	case ERVScreen::Roads: bSprintPicker=false; bNetwork = false; Screen = RoadsFrom; MenuIndex = 0; break;
	case ERVScreen::Roam: RoamRow = MenuIndex; Screen = bGPSMap ? ERVScreen::Driving : RoamFrom; MenuIndex = 1; break;
	default: break;
	}
}

// ---- keys and mouse

void ARVCar::MoveLever(bool bClutch, double Dx, double Dy)
{
	if (!bClutch) { Hands.Stick.bHeld = false; return; }
	if (!Hands.Stick.bHeld) Hands.Stick.Take(P.Gear);
	// A quick flick arrives as one big step: take it in small ones so the lever follows the gate.
	const int32 N = FMath::Clamp(FMath::CeilToInt(FMath::Max(FMath::Abs(Dx), FMath::Abs(Dy)) / .08), 1, 60);
	for (int32 i = 0; i < N; ++i)
	{
		const int32 G = Hands.Stick.Push(Dx / N, Dy / N, P.Gear);
		if (G == P.Gear) continue;
		if (RVDrive::SelectGear(P, G)) { P.Shift = FMath::Min(P.Shift, .06); continue; }
		// Too fast for that gear: it grinds and pops back out.
		if (Hands.Stick.Grind < .3) { Synth.Knock(1.4f); Shake = FMath::Max(Shake, .12); Message(G == 0 ? FString(TEXT("Stop first for reverse")) : FString::Printf(TEXT("Too fast for gear %d"), G)); }
		Hands.Stick.Refuse();
	}
}

void ARVCar::HandleKeys(APlayerController* PC)
{
	auto Hit = [&](const FKey& Key) { return PC->WasInputKeyJustPressed(Key); };
	if (bReplay)
	{
		if(Hit(EKeys::Escape) || Hit(EKeys::Gamepad_FaceButton_Right)) StopFilm();
		else if(Hit(EKeys::C) || Hit(EKeys::Gamepad_FaceButton_Top)) FilmView=(FilmView+1)%3;
		else if(Hit(EKeys::SpaceBar) || Hit(EKeys::Gamepad_FaceButton_Bottom)) bFrozen=!bFrozen;
		else if(Hit(EKeys::Left) || Hit(EKeys::Right)) FilmTime=FMath::Clamp(FilmTime+(Hit(EKeys::Left)?-5.:5.),0.,Stage.Tape.Last().M.T);
		else if(Hit(EKeys::Home)) FilmTime=0;
		return;
	}
	ApplyScreen();
	MouseKeys(PC);
	if(Screen==ERVScreen::Lobby && Link.IsHost() && !bTyping && Hit(EKeys::O))
	{ Link.Requested=(Link.Requested+1)%3; bReady=false; return; }
	if(Hit(EKeys::O) && ((Screen==ERVScreen::Roads && bSprintPicker) ||
		(Screen==ERVScreen::Driving && Roaming() && !Sprint.Active && Sprint.Result<=0 && LocalTown>=0)))
	{ Opponents=4-Opponents; return; }
	if(bReplay) return;
	if (Screen==ERVScreen::Roads && bNetwork && (Hit(EKeys::F) || Hit(EKeys::Gamepad_FaceButton_Top))) { ChooseMenu(2); return; }
	if(Roaming() && Screen==ERVScreen::Driving && FRVTrack::Get().bRegion)
	{
		if(Sprint.Active)
		{
			if(Hit(EKeys::J)) { StopSprint(); Message(TEXT("Sprint ended")); return; }
			if(Hit(EKeys::Tab)||Hit(EKeys::G)||Hit(EKeys::F6)||Hit(EKeys::Delete)||Hit(EKeys::LeftBracket)||Hit(EKeys::RightBracket)) return;
		}
		else if(Hit(EKeys::J)||Hit(EKeys::K)||Hit(EKeys::L))
		{
			if(Sprint.Result>0) { if(Hit(EKeys::J)) StartSprint(Sprint.Road,Sprint.Down,Sprint.Driver); else Sprint.Result=0; return; }
			if(LocalTown<0) { Message(TEXT("Enter a town to challenge a local driver")); return; }
			if(Hit(EKeys::K)) LocalDriver=(LocalDriver+1)%8;
			else if(Hit(EKeys::L)) bReturnTrip=!bReturnTrip;
			else { int32 Road=0; bool Down=false; SprintOffer(Road,Down); StartSprint(Road,Down,LocalDriver); }
			return;
		}
	}
	if (Roaming() && Screen==ERVScreen::Driving && Hit(EKeys::Tab)) { Junction(false); return; }
	if (Roaming() && Screen==ERVScreen::Driving && FRVTrack::Get().bRegion)
	{
		if(Hit(EKeys::Delete)) { GPS={}; NavTown=-1; Message(TEXT("GPS cleared")); return; }
		if(Hit(EKeys::F6)) { OpenRoam(); return; }
		const int32 StepTown=Hit(EKeys::G) ? (PC->IsInputKeyDown(EKeys::LeftShift)||PC->IsInputKeyDown(EKeys::RightShift) ? -1:1):0;
		const int32 StepSite=Hit(EKeys::RightBracket)?1:Hit(EKeys::LeftBracket)?-1:0;
		if(StepTown||StepSite)
		{
			const int32 Count=FRVTrack::Get().Hubs.Num()+1;
			if(!GPS.Active()||NavTown<0) { NavTown=RVCity::NearestTown(P.S); NavSite=0; }
			NavTown=(NavTown+StepTown+Count)%Count;
			const auto Sites=RVCity::Destinations(NavTown);
			NavSite=StepTown ? 0 : (NavSite+Sites.Num()+StepSite)%Sites.Num();
			Navigate(Sites[NavSite].S,Sites[NavSite].Name);
			return;
		}
	}
	if (Roaming() && Hit(EKeys::G) && (Screen==ERVScreen::Driving || Screen==ERVScreen::Roam)) { if(Screen==ERVScreen::Driving) OpenRoam(); else Back(); return; }
	if(Screen==ERVScreen::Roam && Roaming())
	{
		if(FRVTrack::Get().bRegion)
		{
			if(Hit(EKeys::F6)) { if(AtlasTown<0) { AtlasTown=MenuIndex; MenuIndex=0; } else { MenuIndex=AtlasTown; AtlasTown=-1; } return; }
			const int32 Pan=Hit(EKeys::RightBracket)?1:Hit(EKeys::LeftBracket)?-1:0;
			if(Pan) { AtlasTown=((AtlasTown<0 ? MenuIndex:AtlasTown)+8+Pan)%8; MenuIndex=0; return; }
		}
		if(Hit(EKeys::Delete) || Hit(EKeys::Gamepad_FaceButton_Left)) { GPS={}; Screen=ERVScreen::Driving; return; }
		if(Hit(EKeys::F) || Hit(EKeys::Gamepad_FaceButton_Top)) { if(!FRVTrack::Get().bRegion || AtlasTown==0) Travel(MenuIndex); else if(AtlasTown<0) { AtlasTown=MenuIndex; MenuIndex=0; } else { MenuIndex=AtlasTown; AtlasTown=-1; } return; }
	}
	if (Hit(EKeys::F3)) { SetOption(RVOpt::Fps, bShowFps ? 0 : 1); }
	if (bTyping) { TypeKeys(PC); return; }
	const bool bSelect = Hit(EKeys::Enter) || Hit(EKeys::Gamepad_FaceButton_Bottom);
	const bool bLeave = Hit(EKeys::Escape) || Hit(EKeys::Gamepad_FaceButton_Right);

	if (Screen == ERVScreen::Driving && InIntro())
	{
		if (bSelect || bLeave || Hit(EKeys::SpaceBar) || Hit(EKeys::LeftMouseButton)) { EndIntro(); GoAt = Now() + 3.6; TauntNext = GoAt + 7; }
		return;
	}
	if (Screen == ERVScreen::Driving)
	{
		if (Hit(EKeys::Escape) || Hit(EKeys::P) || Hit(EKeys::Gamepad_Special_Right)) { Back(); return; }
		if (Hit(EKeys::T) && World.IsValid() && !Racing()) { SetOption(RVOpt::Time, (World->GetTimeOfDay() + 1) % 6); Message(World->TimeName()); }
		if (Hit(EKeys::Comma) || Hit(EKeys::Period))
		{
			const int32 Direction = Hit(EKeys::Comma) ? -1 : 1;
			TurnSignal = TurnSignal == Direction ? 0 : Direction;
			Message(TurnSignal == 0 ? TEXT("Indicators off") : TurnSignal < 0 ? TEXT("Left indicator") : TEXT("Right indicator"));
		}
		if (Hit(EKeys::C) || Hit(EKeys::Gamepad_FaceButton_Top)) { SetView((ViewMode + 1) % RVOpt::NumViews); Message(RVSettings::Text(RVOpt::View, ViewMode)); }
		if (Hit(EKeys::X) || Hit(EKeys::Gamepad_DPad_Right)) TurnDial(1);
		if (Hit(EKeys::Z) || Hit(EKeys::Gamepad_DPad_Left)) TurnDial(-1);
		if ((Hit(EKeys::B) || Hit(EKeys::Gamepad_DPad_Up)) && Radio.Station() >= 0) { Radio.Skip(); RadioShown = Now(); }
		if (Hit(EKeys::R) || Hit(EKeys::Gamepad_FaceButton_Left)) { if(Sprint.Active) StartSprint(Sprint.Road,Sprint.Down,Sprint.Driver); else if (Foe >= 0) StartLegend(Foe); else if (!Racing()) StartSolo(); }
		if (Hit(EKeys::M) || Hit(EKeys::Gamepad_Special_Left))
		{
			if (P.bManual) { RVDrive::Automatic(P); Message(TEXT("Automatic \u00B7 hold S at rest for reverse")); }
			else { P.bManual = true; if (P.Gear < 0) P.Gear = 1; P.Gear = FMath::Min(P.Gear, 5); Message(TEXT("Manual \u00B7 1-5, N, 0 for reverse \u00B7 hold left click for the clutch, move the mouse to change gear")); }
			bWantManual = P.bManual;
		}
		static const FKey Digits[] = {EKeys::Zero, EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five};
		for (int32 g = 0; g <= 5; ++g) if (Hit(Digits[g])) Shift(g);
		if (Hit(EKeys::N)) Shift(-1);
		// A real lever: the left button is the clutch, and the mouse takes the lever through the gate.
		if (PC->WasInputKeyJustPressed(EKeys::LeftMouseButton) && !P.bManual) Message(TEXT("Automatic \u00B7 press M for manual gears"));
		float Mx = 0, My = 0;
		if (P.bManual && PC->IsInputKeyDown(EKeys::LeftMouseButton)) PC->GetInputMouseDelta(Mx, My);
		MoveLever(P.bManual && PC->IsInputKeyDown(EKeys::LeftMouseButton), Mx * .17, My * .17);
		bGlance = bTestGlance || PC->IsInputKeyDown(EKeys::V) || PC->IsInputKeyDown(EKeys::Gamepad_RightThumbstick);
		// Hold the right mouse button to look around from the driver's seat.
		float Dx = 0, Dy = 0;
		if (bInside && PC->IsInputKeyDown(EKeys::RightMouseButton))
		{
			PC->GetInputMouseDelta(Dx, Dy);
			FreeYaw = FMath::Clamp(FreeYaw + Dx * 2.2, -115.0, 115.0);
			FreePitch = FMath::Clamp(FreePitch + Dy * 2.2, -50.0, 40.0);
		}
		else { const double K = FMath::Exp(-6 * GetWorld()->GetDeltaSeconds()); FreeYaw *= K; FreePitch *= K; }
		if (P.bManual && Hit(EKeys::Gamepad_RightShoulder)) Shift(P.Gear < 0 ? 1 : FMath::Min(5, P.Gear + 1));
		if (P.bManual && Hit(EKeys::Gamepad_LeftShoulder)) Shift(P.Gear <= 1 ? -1 : P.Gear - 1);
		return;
	}
	// The finish can be reached with keys held down: wait a moment before they choose anything.
	if (Screen == ERVScreen::Finished && GetWorld()->GetRealTimeSeconds() - FinishedAt < 1.2) return;

	// Menus: arrows or stick pad to move, Enter to choose, left and right to change a value.
	const int32 Tab = (Hit(EKeys::E) || Hit(EKeys::Gamepad_RightShoulder) ? 1 : 0) - (Hit(EKeys::Q) || Hit(EKeys::Gamepad_LeftShoulder) ? 1 : 0);
	if (Tab) PickTab(TabNow() + Tab);
	const TArray<FRVMenuRow> List = MenuRows();
	const int32 Rows = FMath::Max(1, List.Num());
	const int32 Move = (Held(PC, EKeys::Down) || Held(PC, EKeys::S) || Hit(EKeys::Gamepad_DPad_Down) ? 1 : 0) - (Held(PC, EKeys::Up) || Held(PC, EKeys::W) || Hit(EKeys::Gamepad_DPad_Up) ? 1 : 0);
	if (Move) PickRow((RowNow() + Move + Rows) % Rows);
	const bool bSlider = List.IsValidIndex(RowNow()) && List[RowNow()].Part >= 0;
	auto Go = [&](const FKey& Key) { return bSlider ? Held(PC, Key) : Hit(Key); };
	const int32 Side = (Go(EKeys::Right) || Go(EKeys::D) || Go(EKeys::Gamepad_DPad_Right) ? 1 : 0) - (Go(EKeys::Left) || Go(EKeys::A) || Go(EKeys::Gamepad_DPad_Left) ? 1 : 0);
	if (Side) ChooseMenu(Side);
	if (Screen == ERVScreen::Garage)
	{
		if (Hit(EKeys::F)) { Draft = FRVBuild(); DressCar(Draft); }
		if (Hit(EKeys::C) || Hit(EKeys::Gamepad_FaceButton_Top)) bWholeCar = !bWholeCar;
		Look();
		Orbit -= PC->GetInputAnalogKeyState(EKeys::Gamepad_RightX) * 2;
		if (bSelect && (ActiveRow() == RVPart::Plate || ActiveRow() == RVPart::Words) && Hit(EKeys::Enter)) ChooseMenu();
		else if (bSelect) CloseGarage(true);
		else if (bLeave) CloseGarage(false);
		return;
	}
	if (Screen == ERVScreen::Wardrobe)
	{
		if (Hit(EKeys::F) || Hit(EKeys::Gamepad_FaceButton_Top)) ShuffleLook();
		Orbit -= PC->GetInputAnalogKeyState(EKeys::Gamepad_RightX) * 2;
		if (bSelect) CloseWardrobe(true);
		else if (bLeave) CloseWardrobe(false);
		return;
	}
	if (bSelect) ChooseMenu();
	else if ((Screen == ERVScreen::Roads || Screen == ERVScreen::Roam) && Hit(EKeys::BackSpace)) Back();
	else if (bLeave || (Screen == ERVScreen::Paused && (Hit(EKeys::P) || Hit(EKeys::Gamepad_Special_Right)))) Back();
}

// Letters and digits typed into the number plate.
void ARVCar::TypeKeys(APlayerController* PC)
{
	static const FKey Keys[] = {EKeys::A, EKeys::B, EKeys::C, EKeys::D, EKeys::E, EKeys::F, EKeys::G, EKeys::H, EKeys::I, EKeys::J, EKeys::K, EKeys::L, EKeys::M,
		EKeys::N, EKeys::O, EKeys::P, EKeys::Q, EKeys::R, EKeys::S, EKeys::T, EKeys::U, EKeys::V, EKeys::W, EKeys::X, EKeys::Y, EKeys::Z,
		EKeys::Zero, EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five, EKeys::Six, EKeys::Seven, EKeys::Eight, EKeys::Nine, EKeys::SpaceBar, EKeys::Hyphen};
	static const TCHAR* Letters = TEXT("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -");
	const FString Before = Typed;
	for (int32 i = 0; i < UE_ARRAY_COUNT(Keys); ++i) if (PC->WasInputKeyJustPressed(Keys[i]) && Typed.Len() < 12) Typed.AppendChar(Letters[i]);
	if (Held(PC, EKeys::BackSpace)) Typed.LeftChopInline(1);
	if (Screen == ERVScreen::Lobby)
	{
		// A name: first letters large, the rest small.
		FString Neat;
		for (int32 i = 0; i < Typed.Len(); ++i) Neat.AppendChar(i && Typed[i - 1] != ' ' ? FChar::ToLower(Typed[i]) : FChar::ToUpper(Typed[i]));
		Typed = Neat;
		if (PC->WasInputKeyJustPressed(EKeys::Enter) || PC->WasInputKeyJustPressed(EKeys::Escape)) { bTyping = false; Profile.Name = Typed.TrimStartAndEnd(); Profile.Save(); }
		return;
	}
	if (Typed != Before && ActiveRow() == RVPart::Words) { Draft.Vinyl[VinylLayer].Words = Worn.Vinyl[VinylLayer].Words = CleanPlate(Typed); PlateDraws = 3; }
	else if (Typed != Before) { Draft.Plate = Worn.Plate = CleanPlate(Typed); PlateDraws = 3; }
	if (PC->WasInputKeyJustPressed(EKeys::Enter) || PC->WasInputKeyJustPressed(EKeys::Escape)) bTyping = false;
}

void ARVCar::MouseKeys(APlayerController* PC)
{
	// The pointer shows in menus and leaves the picture alone while driving.
	const bool bWant = Screen != ERVScreen::Driving;
	if (bWant != bCursor)
	{
		bCursor = bWant;
		PC->bShowMouseCursor = bWant;
		if (bWant) { FInputModeGameAndUI Mode; Mode.SetHideCursorDuringCapture(false); Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock); PC->SetInputMode(Mode); }
		else PC->SetInputMode(FInputModeGameOnly());
		MouseWas = FVector2D(-1, -1);
	}
	float X = 0, Y = 0;
	const FRVHit* Click = TestCredit < 0 ? nullptr : Hits.FindByPredicate([&](const FRVHit& H) { return H.Kind == ERVHit::Credit && H.Index == TestCredit; });
	if (Click) { X = float(Click->Area.GetCenter().X); Y = float(Click->Area.GetCenter().Y); TestCredit = -1; }
	else if (!bWant || !PC->GetMousePosition(X, Y)) { bSliding = false; return; }
	const FVector2D Now(X, Y), By = MouseWas.X < 0 ? FVector2D::ZeroVector : Now - MouseWas;
	const bool bMoved = !By.IsNearlyZero(), bFirst = MouseWas.X < 0;
	MouseWas = Now;
	const bool bDown = PC->IsInputKeyDown(EKeys::LeftMouseButton), bPress = Click || PC->WasInputKeyJustPressed(EKeys::LeftMouseButton);

	if (bSliding)
	{
		// The slider keeps hold of the pointer until the button is let go.
		const TArray<FRVMenuRow> Rows = MenuRows();
		if (bDown && Rows.IsValidIndex(SlideRow) && Rows[SlideRow].Id == ERVRow::Option)
		{
			const int32 Id = Rows[SlideRow].Index;
			const FRVOption& O = RVSettings::List()[Id];
			const double Part = FMath::Clamp((Now.X - SlideBox.Min.X) / FMath::Max(1.0, SlideBox.Max.X - SlideBox.Min.X), 0.0, 1.0);
			const int32 V = O.Min + FMath::RoundToInt(Part * (UpperLimit(Id) - O.Min) / O.Step) * O.Step;
			if (V != Option(Id)) SetOption(Id, V);
		}
		else if (bDown && Rows.IsValidIndex(SlideRow) && Rows[SlideRow].Id == ERVRow::Part && Rows[SlideRow].Part >= 0)
		{
			const FRVRowInfo& I = RVRow::Of(Rows[SlideRow].Index);
			SetPart(Rows[SlideRow].Index, I.Lo + FMath::RoundToInt32(FMath::Clamp((Now.X - SlideBox.Min.X) / FMath::Max(1.0, SlideBox.Max.X - SlideBox.Min.X), 0.0, 1.0) * (I.Hi - I.Lo)));
		}
		else { bSliding = false; if (Screen != ERVScreen::Garage) Profile.Save(); }
		return;
	}
	const FRVHit* Over = nullptr;
	for (const FRVHit& H : Hits) if (H.Area.IsInsideOrOn(Now)) Over = &H; // the last drawn is on top
	if (!Over)
	{
		if (bPress) bOrbiting = Screen == ERVScreen::Garage || Screen == ERVScreen::Wardrobe;
		if (bDown && bOrbiting) Orbit -= By.X * .35;
		return;
	}
	if (!bDown) bOrbiting = false;
	const FRVHit At = *Over; // choosing something can change the list
	if (At.Kind != ERVHit::Tab && At.Kind <= ERVHit::Tab && bMoved && !bFirst && !bTyping) PickRow(At.Index);
	const int32 Wheel = (PC->WasInputKeyJustPressed(EKeys::MouseScrollUp) ? 1 : 0) - (PC->WasInputKeyJustPressed(EKeys::MouseScrollDown) ? 1 : 0);
	if (Wheel && Screen == ERVScreen::Career) { const int32 Num = MenuRows().Num(); if (Num) PickRow(FMath::Clamp(MenuIndex - Wheel, 0, Num - 1)); return; }
	if (Wheel && At.Kind < ERVHit::Tab) { PickRow(At.Index); ChooseMenu(Wheel); return; }
	if (!bPress) return;
	if (Screen == ERVScreen::Finished && GetWorld()->GetRealTimeSeconds() - FinishedAt < 1.2) return;
	if (At.Kind < ERVHit::Tab) { if (bTyping && Screen == ERVScreen::Lobby) { Profile.Name = Typed.TrimStartAndEnd(); Profile.Save(); bTyping = false; } bTyping = bTyping && At.Index == RowNow(); PickRow(At.Index); }
	switch (At.Kind)
	{
	case ERVHit::Pin: NavTown=AtlasTown; NavSite=0; Navigate(RVCity::Snap(MapMid - (Now-MapCentre)/MapScale),TEXT("Map pin")); break;
	case ERVHit::ClearGPS: GPS={}; Screen=ERVScreen::Driving; break;
	case ERVHit::Travel: if (Screen==ERVScreen::Roads && bNetwork) ChooseMenu(2); else if(FRVTrack::Get().bRegion && AtlasTown!=0) { if(AtlasTown<0) { AtlasTown=MenuIndex; MenuIndex=0; } else { MenuIndex=AtlasTown; AtlasTown=-1; } } else Travel(MenuIndex); break;
	case ERVHit::Row: ChooseMenu(); break;
	case ERVHit::Less: ChooseMenu(-1); break;
	case ERVHit::More: ChooseMenu(1); break;
	case ERVHit::Slide: bSliding = true; SlideRow = At.Index; SlideBox = At.Area; break;
	case ERVHit::Tab: PickTab(At.Index); break;
	case ERVHit::Accept: if (Screen == ERVScreen::Garage) CloseGarage(true); else if (Screen == ERVScreen::Roads || Screen == ERVScreen::Roam || Screen == ERVScreen::Legends || Screen == ERVScreen::Career) ChooseMenu(); else if (Screen == ERVScreen::Wardrobe) CloseWardrobe(true); break;
	case ERVHit::Cancel: Back(); break;
	case ERVHit::Factory: if (Screen == ERVScreen::Wardrobe) { ShuffleLook(); break; } Draft = FRVBuild(); DressCar(Draft); break;
	case ERVHit::Whole: bWholeCar = !bWholeCar; break;
	case ERVHit::Credit:
	{
		const TCHAR* Page = RVCredits[FMath::Clamp(At.Index, 0, 2)].Link;
		if (FApp::IsUnattended()) { UE_LOG(LogTemp, Display, TEXT("Redline: would open %s"), Page); break; }
		FPlatformProcess::LaunchURL(Page, nullptr, nullptr);
		break;
	}
	}
}
