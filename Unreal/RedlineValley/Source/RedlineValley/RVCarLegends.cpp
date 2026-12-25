// The parts of ARVCar about the ghat board: twelve computer drivers, each raced on their home road.
#include "RVCar.h"
#include "RVHazards.h"
#include "RVLegends.h"
#include "RVRival.h"
#include "RVSettings.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "Camera/CameraComponent.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

using namespace RV;

FRVMoment ARVCar::Moment(const FRVCarState& P)
{
	FRVMoment M;
	M.X = P.X; M.Y = P.Y; M.Z = P.Z; M.A = P.A; M.V = P.V; M.Lat = P.Lat; M.Steer = P.SteerAmount; M.Pitch = P.Pitch; M.Roll = P.Roll; M.Slope = P.Slope; M.Rpm = P.Rpm;
	M.Gas = P.Gas; M.Brake = P.Brake; M.S = P.S; M.Slip = P.Slip; M.Boost = P.Boost; M.Gear = P.Gear; M.Skid = P.Skid; M.bHandbrake = P.bHandbrake;
	return M;
}

void ARVCar::NeedRival()
{
	if (!Rival) Rival = Other(0);
}

int32 ARVCar::Place() const { const int32 Last = RVLegends::List().Num() + 1; return Profile.Rank > 0 ? FMath::Min(Profile.Rank, Last) : Last; }

bool ARVCar::MayRace(int32 Legend) const { return Legend + 1 >= Place() - RVLegends::Reach; }

void ARVCar::OpenLegends()
{
	if (Screen != ERVScreen::Title && Screen != ERVScreen::Legends) ToTitle();
	Screen = ERVScreen::Legends;
	// Begin on the next one to beat.
	MenuIndex = FMath::Clamp(Place() - 2, 0, RVLegends::List().Num() - 1);
	ShownLegend = -1; LegendSince = Now();
}

// On the board the chosen rival's car stands on the road in place of the player's.
void ARVCar::ShowLegend(float Dt)
{
	const bool bOn = Screen == ERVScreen::Legends;
	if (bOn != bLegendShown)
	{
		bLegendShown = bOn;
		SetActorHiddenInGame(bOn);
		if (!bOn && Rival && !Racing()) Rival->SetActorHiddenInGame(true);
	}
	if (!bOn) return;
	const int32 Want = FMath::Clamp(MenuIndex, 0, RVLegends::List().Num() - 1);
	if (Want != LegendWas) { LegendWas = Want; LegendSince = Now(); }
	// Dressing a car takes a moment: only when the choice has rested.
	if (Want != ShownLegend && (Now() - LegendSince > .22 || ShownLegend < 0)) { NeedRival(); Rival->bStanding = false; Rival->Wear(RVLegends::Card(RVLegends::List()[Want])); ShownLegend = Want; WornCard[0] = -1; }
	if (Rival) { Rival->Show(Moment(P), Dt, World.Get(), ChaseCamera->GetComponentLocation()); PaintRivalPlates(); }
}

void ARVCar::PaintRivalPlates() { for (ARVRival* C : Cars) if (C && C->PlateDraws > 0) { --C->PlateDraws; PaintPlate(C->PlateView, C->Plate); if (C->Worn.Vinyls()) RVVinyl::Paint(this, C->VinylView, C->Worn, C->Looks().BodySize, PlateFont, PlateFace); } }

void ARVCar::RaceLegend(int32 I)
{
	if (!RVLegends::List().IsValidIndex(I)) return;
	if (!MayRace(I)) { Message(FString::Printf(TEXT("Climb first: from place %d you can challenge up to number %d"), Place(), FMath::Max(1, Place() - RVLegends::Reach))); return; }
	int32 G = 0; bool bDown = false;
	FRVTrack::Read(RVLegends::List()[I].Road, G, bDown);
	OpenRoad(G, bDown, [this, I] { StartLegend(I, true); });
}

void ARVCar::StartLegend(int32 I, bool bIntro)
{
	const FRVLegend& L = RVLegends::List()[I];
	if (Link.Mode() != FRVLink::EMode::Off) Link.Close();
	NeedRival();
	if (ShownLegend != I || WornCard[0] != -1) { Rival->Wear(RVLegends::Card(L)); ShownLegend = I; WornCard[0] = -1; }
	HideOthers();
	Rival->Reach = 7000;
	Foe = I;
	MyTime = FriendTime = 0; FoeAcc = FoeStill = 0; bClimbed = false; PlaceBefore = Place();
	if (Tour.Num() == 0) StartS = 0;
	float At = 0;
	if (FParse::Value(FCommandLine::Get(), TEXT("at="), At)) StartS = At;
	StartDrive();
	// The rival starts on the other side of the road.
	// Their own special part is for show here: how quick they are is set by hand.
	FRVBuild Parts = RVLegends::Card(L).Build;
	Parts.Gift = 0;
	FoeP = RVDrive::Start(StartS, FRVFleet::Get().Find(L.Car), FRVTune(Parts));
	FoeP.X -= 4.3 * FMath::Cos(FoeP.A); FoeP.Z += 4.3 * FMath::Sin(FoeP.A);
	FoeBase = FoeP.Tune.Power;
	Bot = RVDrive::FBot();
	Bot.Skill = L.Skill; Bot.Flair = L.Flair; Bot.Lane = -1.7;
	Friend = Moment(FoeP); Friend.T = 1;
	IntroAt = bIntro ? Now() : 0;
	bIntroOn = bIntro;
	if (bIntro) bInside = false;
	GoAt = Now() + (bIntro ? RVIntro::Long + 3.6 : 5.2);
	WonGift = 0; Taunted = nullptr; TauntAt = -99; TauntNext = GoAt + 7; TailFor = FoePit = 0; TauntHits = 0; bLeading = false;
	for (double& W : TauntWas) W = -999;
	Field.SetNum(1);
	Field[0] = {100, L.Name, Friend, 0, Rival, false};
	SnapCamera();
}

void ARVCar::LeaveLegend()
{
	if (Foe < 0) return;
	Foe = -1; GoAt = 0; FriendTime = MyTime = 0;
	EndIntro();
	Field.Reset();
	HideOthers();
}

// Every frame of a race against one of the board: the same car model as the player's, driven by RVDrive::Bot.
void ARVCar::UpdateLegend(float Dt)
{
	if (Foe < 0 || !Rival) return;
	const bool bStopped = Screen == ERVScreen::Paused || Screen == ERVScreen::Settings;
	if (bStopped) { GoAt += Dt; if (IntroAt > 0) IntroAt += Dt; return; }
	if (bIntroOn && !InIntro()) EndIntro();
	const FRVLegend& L = RVLegends::List()[Foe];
	if (Now() >= GoAt && !FoeP.bFinished)
	{
		const double Ahead = FoeP.S - P.S;
		// Close racing: a rival far behind digs deeper, one far in front enjoys the view a little.
		const double Help = FMath::Clamp(-Ahead / 220, -1.0, 1.0);
		FoeP.Tune.Power = FoeBase * L.Push * (1 + .16 * FMath::Max(0.0, Help));
		Bot.Skill = FMath::Clamp(L.Skill + (Help > 0 ? .08 : .2) * Help, .15, 1.04);
		// Round the player, on the side with more room; and across the player's path only with a gap.
		const bool bNear = Ahead < 0 && Ahead > -26 && MyTime <= 0;
		Bot.Room = 99;
		if (bNear)
		{
			Bot.Lane = P.Side > 0 ? -1.9 : 1.9;
			if (Ahead > -9 && FMath::Abs(P.Side - FoeP.Side) < 1.7) Bot.Room = FMath::Max(2.0, P.V + (Ahead + 5.5) * -.8);
		}
		else if (Ahead > 8 || Ahead < -26) Bot.Lane = Follow(Bot.Lane, 1.4, .5, Dt);
		const double Keep = Bot.Lane;
		RVHazards::Guide(FoeP.S, FoeP.V, Rival->Spec().Width, Bot.Lane, Bot.Room);
		FoeP.Wet = FMath::Max(World.IsValid() ? World->Wetness() : 0.0, RVHazards::Feel(FoeP, FoePit, Dt).Wet * .85);
		FoeAcc = FMath::Min(FoeAcc + Dt, .1);
		while (FoeAcc >= 1.0 / 120 && !FoeP.bFinished)
		{
			RVDrive::Step(FoeP, RVDrive::Bot(Bot, FoeP, 1.0 / 120), 1.0 / 120);
			FoeAcc -= 1.0 / 120;
		}
		Bot.Lane = Keep;
		UpdateTaunts(Dt);
		FoeP.Damage = FMath::Min(FoeP.Damage, .12);
		// Wedged somewhere: back on the road after a few seconds, as a marshal would do it.
		FoeStill = FMath::Abs(FoeP.V) < 1 && !FoeP.bFinished ? FoeStill + Dt : 0;
		if (FoeStill > 4) { const FRVTune T = FoeP.Tune; const double S = FoeP.S; FoeP = RVDrive::Start(S, FoeP.Car, T); FoeStill = 0; }
		if (FoeP.bFinished) { FriendTime = Now() - GoAt; if (MyTime <= 0) Message(FriendName() + TEXT(" has finished")); }
	}
	else if (FoeP.bFinished) { FoeP.V = FMath::Max(0.0, FoeP.V - 7 * Dt); FoeP.X += FMath::Sin(FoeP.A) * FoeP.V * Dt; FoeP.Z += FMath::Cos(FoeP.A) * FoeP.V * Dt; FoeP.Brake = 1; }
	else
	{
		// On the line, warming the engine in short bursts.
		const double Beat = FMath::Fmod(Now(), 2.3);
		FoeP.Gas = Follow(FoeP.Gas, (Beat < .32 || (Beat > .6 && Beat < 1.0)) && !Rival->bStanding ? 1 : 0, 12, Dt);
		FoeP.Rpm = Follow(FoeP.Rpm, 900 + 4300 * FoeP.Gas, 5, Dt);
	}
	Rival->bStanding = InIntro() && Now() - IntroAt < RVIntro::Both;
	const double Clock1 = Friend.T;
	Friend = Moment(FoeP);
	Friend.T = Clock1 + Dt; Friend.Finished = FriendTime;
	Field[0].At = Friend; Field[0].Time = FriendTime;
	Rival->bMyTurn = true;
	Rival->Guarded = Screen == ERVScreen::Driving && !InIntro() && ChaseCamera->IsActive() ? this : nullptr;
	Rival->Show(Friend, Dt, World.Get(), (ChaseCamera->IsActive() ? ChaseCamera : CockpitCamera)->GetComponentLocation());
	PaintRivalPlates();
}

// The player is over the line. Called once, by Finish.
void ARVCar::JudgeLegend()
{
	if (Foe < 0) return;
	const FRVLegend& L = RVLegends::List()[Foe];
	const bool bWon = FriendTime <= 0 || MyTime < FriendTime;
	UE_LOG(LogTemp, Display, TEXT("Redline: race against %s: %.2f s, rival %.2f s at %.0f m with %d knocks"), L.Name, MyTime, FriendTime, FoeP.S, FoeP.Impacts);
	if (!bWon || ((StartS > 0 || bAuto) && !FParse::Param(FCommandLine::Get(), TEXT("rvboard")))) return;
	if (!Profile.HasGift(Foe + 1)) WonGift = Foe + 1;
	const bool bFirst = !Profile.Beaten.Contains(L.Key);
	Profile.Beaten.FindOrAdd(L.Key)++;
	double& Record = Profile.RivalTimes.FindOrAdd(L.Key);
	if (Record <= 0 || MyTime < Record) Record = MyTime;
	if (Foe + 1 < Place()) { Profile.Rank = Foe + 1; bClimbed = true; }
	if (Pays())
	{
		++Profile.Career.Wins;
		Earn(RVCareer::LegendPay(Foe, bFirst), FString(L.Name) + TEXT(" beaten"));
		Gain(bFirst ? 200 + 40 * (RVLegends::List().Num() - 1 - Foe) : 80);
		Work(RVCareer::EGoal::Legend, 1);
	}
	Profile.Save();
}

// ---- the scene before the race: the car, its driver, then both cars on the line

void ARVCar::EndIntro()
{
	if (!bIntroOn) return;
	bIntroOn = false;
	IntroAt = 0;
	if (Rival) Rival->bStanding = false;
	ChaseCamera->PostProcessSettings.bOverride_DepthOfFieldFstop = ChaseCamera->PostProcessSettings.bOverride_DepthOfFieldFocalDistance = false;
	SetView(ViewMode);
	SnapCamera();
}

void ARVCar::IntroView()
{
	const double T = Now() - IntroAt;
	const FTransform On = Rival->GetActorTransform();
	const FRVCarSpec& C = Rival->Spec();
	const FVector Who = Rival->StandAt();
	auto At = [&](double X, double Y, double Z) { return On.TransformPosition(FRVCarModel::ToUE(X, Y, Z)); };
	auto Ease = [](double K) { K = FMath::Clamp(K, 0.0, 1.0); return K * K * (3 - 2 * K); };
	FVector Eye, Aim;
	double Fov = 30, Focus = 0;
	if (T < RVIntro::Driver)
	{
		// Low, across the nose of their car.
		const double K = Ease(T / RVIntro::Driver);
		Eye = At(FMath::Lerp(3.4, .9, K), FMath::Lerp(.42, .75, K) + C.Lift * .5, C.Length + FMath::Lerp(2.6, 4.6, K));
		Aim = At(FMath::Lerp(.3, -.55, K), .72 + C.Lift * .5, C.Length * .45);
		Fov = 34;
	}
	else if (T < RVIntro::Both)
	{
		// Face to face.
		const double K = (T - RVIntro::Driver) / (RVIntro::Both - RVIntro::Driver), D = FMath::Lerp(2.5, 2.05, K), A = FMath::Lerp(.5, .4, K);
		Eye = At(Who.X + D * FMath::Sin(A), 1.5, Who.Z + D * FMath::Cos(A));
		Aim = At(Who.X + .34, 1.38, Who.Z);
		Fov = 27; Focus = D * 100;
	}
	else
	{
		// Both on the line; the player's car stands 4.3 m to the rival's left.
		const double K = Ease((T - RVIntro::Both) / (RVIntro::Long - RVIntro::Both));
		Eye = At(2.15 + FMath::Lerp(-1.1, .5, K), FMath::Lerp(.55, 1.15, K), C.Length + FMath::Lerp(5.6, 7.6, K));
		Aim = At(2.15, .8, 0);
		Fov = 36;
	}
	ChaseCamera->SetWorldLocationAndRotation(Eye, (Aim - Eye).Rotation());
	ChaseCamera->SetFieldOfView((float)WideFov(Fov));
	FPostProcessSettings& Q = ChaseCamera->PostProcessSettings;
	Q.bOverride_DepthOfFieldFstop = Q.bOverride_DepthOfFieldFocalDistance = Focus > 0;
	Q.DepthOfFieldFstop = 2.2f; Q.DepthOfFieldFocalDistance = float(Focus);
}

// ---- words on the way up

void ARVCar::Taunt(int32 Kind)
{
	if (Foe < 0 || Now() < TauntNext || Now() - TauntWas[Kind] < 55) return;
	Taunted = RVLegends::List()[Foe].Lines[Kind];
	TauntAt = TauntWas[Kind] = Now();
	TauntNext = Now() + 11;
	Synth.Knock(.6f);
}

void ARVCar::UpdateTaunts(float Dt)
{
	if (MyTime > 0 || FriendTime > 0) return;
	const double Gap = P.S - FoeP.S, Long = FRVTrack::Get().Length(), Done = FMath::Max(P.S, FoeP.S);
	if (P.Impacts != TauntHits) { TauntHits = P.Impacts; if (P.ImpactForce > .4) Taunt(RVTaunt::Crash); }
	if (bLeading && Gap < -7) { bLeading = false; Taunt(RVTaunt::PassYou); }
	else if (!bLeading && Gap > 7) { bLeading = true; Taunt(RVTaunt::YouPass); }
	TailFor = Gap < 0 && Gap > -15 ? TailFor + Dt : 0;
	if (TailFor > 4) Taunt(RVTaunt::Close);
	if (Gap < -160) Taunt(RVTaunt::Lead);
	if (Done > Long - 1000) Taunt(RVTaunt::Last);
	else if (Done > Long * .5 && Done < Long * .5 + 400 && StartS < Long * .4) Taunt(RVTaunt::Half);
}
