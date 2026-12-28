#include "RVContact.h"
// The parts of ARVCar about racing a friend: the lobby, the start, and the other car on the road.
#include "RVCar.h"
#include "RVRival.h"
#include "RVLegends.h"
#include "RVSettings.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "RVTraffic.h"
#include "RVHazards.h"
#include "Camera/CameraComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "HAL/PlatformApplicationMisc.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"

using namespace RV;

void ARVCar::OpenLobby()
{
	if (Screen != ERVScreen::Title && Screen != ERVScreen::Roads && Screen != ERVScreen::Lobby) ToTitle();
	Screen = ERVScreen::Lobby;
	MenuIndex = 0;
	bReady = false;
}

void ARVCar::LeaveLobby()
{
	Link.Close();
	bReady = false; RaceSeen = 0; GoAt = 0; FriendTime = MyTime = 0;
	Field.Reset();
	HideOthers();
}

void ARVCar::HideOthers() { for (ARVRival* C : Cars) if (C) C->SetActorHiddenInGame(true); }

// The cars of the others, made when they are first needed.
ARVRival* ARVCar::Other(int32 Slot)
{
	FActorSpawnParameters A;
	A.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	while (Cars.Num() <= Slot) Cars.Add(GetWorld()->SpawnActor<ARVRival>(ARVRival::StaticClass(), FTransform::Identity, A));
	return Cars[Slot];
}

FString ARVCar::FriendName() const { return Foe >= 0 ? FString(RVLegends::List()[Foe].Name) : Field.Num() ? Field[0].Name : FString(TEXT("Friend")); }

// Who leads: those who are through by their time, then the rest by how far they have come.
TArray<FRVStanding> ARVCar::Standings() const
{
	TArray<FRVStanding> All;
	All.Add({Foe >= 0 || Profile.Name.IsEmpty() ? FString(TEXT("You")) : Profile.Name, P.S, MyTime, true, false});
	for (const FRVRacer& F : Field) All.Add({F.Name, F.At.S + (Foe >= 0 || (Link.IsHost() && F.Id>=FRVLink::Most) ? 0 : F.At.V * Link.Lag(F.Id)), F.Time, false, F.bGone});
	All.StableSort([](const FRVStanding& A, const FRVStanding& B)
	{
		if ((A.Time > 0) != (B.Time > 0)) return A.Time > 0;
		if (A.Time > 0) return A.Time < B.Time;
		if (A.bGone != B.bGone) return B.bGone;
		return A.S > B.S;
	});
	return All;
}

int32 ARVCar::Placed() const { return Standings().IndexOfByPredicate([](const FRVStanding& A) { return A.bMe; }) + 1; }

FString ARVCar::LobbyText() const
{
	const double Waited = Link.Waited(FPlatformTime::Seconds());
	if (Link.IsUp())
	{
		if(!bReady)
		{
			const TCHAR* Flow[]={TEXT("Off"),TEXT("Light"),TEXT("Normal"),TEXT("Busy")};
			return FString::Printf(TEXT("%d players   /   %d AI   /   Traffic %s. %s"),Link.Others().Num()+1,FMath::Min(Link.Requested,5-Link.Others().Num()),Flow[Link.Density],Link.IsHost()?TEXT("O changes AI count. Choose Ready to race."):TEXT("Choose Ready to race."));
		}
		FString Slow;
		for (const FRVLink::FMate& M : Link.Others()) if (!M.Card.bReady) Slow += (Slow.IsEmpty() ? TEXT("") : TEXT(", ")) + Link.NameOf(M.Id);
		return Slow.IsEmpty() ? FString(TEXT("Starting...")) : TEXT("Waiting for ") + Slow + TEXT(".");
	}
	if (!Link.Refused.IsEmpty() && Link.Mode() != FRVLink::EMode::Off) return Link.Refused;
	switch (Link.Mode())
	{
	case FRVLink::EMode::Host:
		if (!Link.KnowsInternet() && Waited < 5) return TEXT("Making your code...");
		return FString(TEXT("Send the code to your friends, by WhatsApp for example: one code for all of them, up to five. They choose \"Join with a code\". On the same Wi-Fi they can simply choose \"Find on this Wi-Fi\". If a friend's game shows a reply code, copy it and choose \"Paste reply code\" here."))
			+ (Link.KnowsInternet() ? TEXT("") : TEXT(" No internet was found, so this code works only on the same network."));
	case FRVLink::EMode::Join:
		return Waited < 7 ? FString(TEXT("Calling your friend's game...")) : FString(TEXT("No answer yet: a router is probably in the way. Send the host the reply code from here. They choose \"Paste reply code\", and both games open the way together. Keep this screen open."));
	case FRVLink::EMode::Nearby:
		return Waited < 6 ? FString(TEXT("Looking for a race on this network...")) : FString(TEXT("Nothing found yet. Your friend must choose \"Host a race\" on the same Wi-Fi or hotspot. If Windows asked about the network, choose Allow on both computers."));
	default: return TEXT("Two to six players, one road. One hosts, the others join. No account is needed: the games talk straight to each other.");
	}
}

void ARVCar::LobbyRow(const FRVMenuRow& Row, int32 Step)
{
	FString Clip;
	switch (Row.Id)
	{
	case ERVRow::Friends: OpenLobby(); break;
	case ERVRow::Host: if (!Link.Host()) Message(TEXT("The network could not be opened")); MenuIndex = 0; break;
	case ERVRow::Nearby: if (!Link.Nearby()) Message(TEXT("The network could not be opened")); MenuIndex = 0; break;
	case ERVRow::Join:
		FPlatformApplicationMisc::ClipboardPaste(Clip);
		if (Link.Join(Clip)) { Message(TEXT("Code pasted")); MenuIndex = 0; } else Message(TEXT("Copy your friend's code first, then choose this"));
		break;
	case ERVRow::Paste:
		FPlatformApplicationMisc::ClipboardPaste(Clip);
		Message(Link.AddReply(Clip) ? TEXT("Reply code pasted, connecting") : TEXT("Copy your friend's reply code first, then choose this"));
		break;
	case ERVRow::Code: FPlatformApplicationMisc::ClipboardCopy(*Link.Code()); Message(TEXT("Code copied. Paste it in a message to your friend")); break;
	case ERVRow::Ready: bReady = !bReady; break;
	case ERVRow::Leave: LeaveLobby(); if (Screen != ERVScreen::Lobby) ToTitle(); MenuIndex = 0; break;
	case ERVRow::Name: if (!Step) { bTyping = true; Typed = Profile.Name; } break;
	default: break;
	}
}

// Every frame, on every screen: friends stay connected in the menus too.
void ARVCar::UpdateLink(float Dt)
{
	const double Now = FPlatformTime::Seconds();
	if (Link.Mode() == FRVLink::EMode::Off && !Link.Lost()) return;
	FRVCard Mine;
	Mine.Name = Profile.Name; Mine.Car = Spec().Id; Mine.Build = Profile.BuildOf(Spec().Id); Mine.Look = Profile.Look; Mine.bReady = bReady;
	Mine.Road = FRVTrack::Get().Ghat * 2 + (FRVTrack::Get().bDown ? 1 : 0);
	// The door is open in the menus, and shut from the countdown until the host is back in the lobby.
	if(Link.IsHost()) Link.Density=TestTraffic>=0 ? FMath::Clamp(TestTraffic,0,3) : Option(RVOpt::Traffic);
	Link.Tick(Now, Mine, !Racing() && Link.RaceAt < Now);
	for (FString News; Link.News(News);) Message(News);
	if (Link.Lost() || Link.Mode() == FRVLink::EMode::Off)
	{
		Message(TEXT("The host has left"));
		HideOthers();
		bReady = false; GoAt = 0; RaceSeen = 0;
		if (Screen == ERVScreen::Lobby) MenuIndex = 0;
		return;
	}
	if (!Link.IsUp())
	{
		if (Racing() && Foe < 0) for (FRVRacer& F : Field) { F.bGone |= F.Time <= 0; if (F.Car) F.Car->SetActorHiddenInGame(true); }
		return;
	}
	// Dressing a car takes a moment: one each frame, and never while driving.
	auto Slot = [this](int32 Id) { return Id < Link.Me() ? Id : Id - 1; };
	const bool bBusy = Racing() && Screen == ERVScreen::Driving;
	for (const FRVLink::FMate& M : Link.Others())
	{
		const int32 At = Slot(M.Id);
		if (bBusy || M.CardNo == 0 || At < 0 || At > 4 || WornCard[At] == M.CardNo) continue;
		WornCard[At] = M.CardNo;
		if (At == 0) { NeedRival(); ShownLegend = -1; }
		Other(At)->Wear(M.Card);
		Other(At)->bStanding = false;
		break;
	}
	PaintRivalPlates();

	// The host picks the road; the others' games build the same one before anybody can start.
	const FRVLink::FMate* Boss = Link.IsHost() ? nullptr : Link.Find(0);
	if (Boss && Boss->CardNo && Boss->Card.Road != Mine.Road && !Covered() && !Racing() && FRVTrack::Ghats().IsValidIndex(Boss->Card.Road / 2))
	{
		bReady = false;
		if (Screen == ERVScreen::Garage) CloseGarage(false);
		if (Screen == ERVScreen::Wardrobe) CloseWardrobe(false);
		OpenRoad(Boss->Card.Road / 2, Boss->Card.Road % 2 != 0, [this] { ToTitle(); OpenLobby(); });
		return;
	}
	if (Link.IsHost() && bReady && Link.RaceAt < Now && Screen == ERVScreen::Lobby)
	{
		bool bAll = true;
		for (const FRVLink::FMate& M : Link.Others()) bAll &= M.Card.bReady && M.Card.Road == Mine.Road;
		if (bAll) Link.Go(Now, 6, Option(RVOpt::Time), Option(RVOpt::Weather), Option(RVOpt::Hazards) ? 1 + Link.Race % 2 : 0);
	}
	if (Link.Race != RaceSeen && Link.RaceAt > 0)
	{
		RaceSeen = Link.Race;
		StartRace();
	}
	if (!Racing()) { if (Screen != ERVScreen::Legends && !Sprint.Active) HideOthers(); return; }
	if (Foe >= 0) return;

	FRVMoment M = Moment(P);
	M.Finished = MyTime;
	Link.Send(Now, M);
	const FVector Eye = (ChaseCamera->IsActive() ? ChaseCamera : CockpitCamera)->GetComponentLocation();
	for (FRVRacer& F : Field)
	{
		const bool Computer=F.Id>=FRVLink::Most;
		if(Computer && Link.IsHost()) continue;
		const FRVLink::FMate* Who = Computer?&Link.Rivals[F.Id-FRVLink::Most]:Link.Find(F.Id);
		// Nothing for a while: they have gone, or are back in the lobby.
		// What was heard in an earlier race does not count.
		const bool bQuiet = !Who || (Who->StateAt > RaceFrom ? Now - Who->StateAt > 3 : Now - GoAt > 6);
		if (bQuiet)
		{
			if (!F.bGone && F.Time <= 0) { F.bGone = true; Message(F.Name + TEXT(" has left the race")); }
			if (F.Car) F.Car->SetActorHiddenInGame(true);
			continue;
		}
		F.bGone = false;
		if (!F.Car || !Link.Sample(Now, F.Id, F.At)) continue;
		F.Car->Reach = Field.Num() > 2 ? 3500 : 7000;
		// With many cars the drivers take turns.
		F.Car->bMyTurn = Field.Num() < 3 || int32(GFrameCounter % Field.Num()) == int32(&F - Field.GetData());
		F.Car->Guarded = Screen == ERVScreen::Driving && ChaseCamera->IsActive() ? this : nullptr;
		F.Car->Show(F.At, Dt, World.Get(), Eye);
		if (F.At.Finished > 0 && F.Time <= 0) { F.Time = F.At.Finished; if (MyTime <= 0) Message(F.Name + TEXT(" has finished")); }
	}
	if(Link.IsHost() && Link.RaceAI) DriveRivals(Now,Dt);
}

// Rows of two, eight metres apart, the last row on the line itself.
FVector2D ARVCar::GridSpot(int32 Slot, int32 Num) const
{
	const int32 Rows = (FMath::Max(1, Num) + 1) / 2;
	Slot = FMath::Max(0, Slot);
	return FVector2D((Rows - 1 - Slot / 2) * 8.0, Slot % 2 ? -2.15 : 2.15);
}

void ARVCar::StartRace()
{
	Foe = -1; IntroAt = 0;
	CoverDo = nullptr; CoverFrom = -1;
	MyTime = FriendTime = 0;
	bReady = false; bTyping = false;
	if (Screen == ERVScreen::Garage) CloseGarage(false);
	if (Screen == ERVScreen::Wardrobe) CloseWardrobe(false);
	GoAt = Link.RaceAt;
	RaceFrom = Now();
	Field.Reset();
	for (const int32 Id : Link.Grid)
	{
		if (Id == Link.Me()) continue;
		FRVRacer& F = Field.AddDefaulted_GetRef();
		F.Id = Id; F.Name = Link.NameOf(Id); F.Car = Other(Id < Link.Me() ? Id : Id - 1);
		F.Car->bStanding = false;
	}
	// All drive under the host's sky. The others' own settings are left as they were.
	if (World.IsValid()) { World->SetTimeOfDay(Link.RaceTime, true); World->SetWeather(Link.RaceSky, true); World->StartClock(); }
	StartS = 0;
	float At = 0;
	if (FParse::Value(FCommandLine::Get(), TEXT("at="), At)) StartS = At;
	const double Line = StartS;
	const int32 Total=Link.Grid.Num()+Link.RaceAI;
	MySpot = GridSpot(Link.Grid.Find(Link.Me())+Link.RaceAI,Total);
	for(int32 I=0;I<Link.RaceAI;++I)
	{
		const auto Spot=GridSpot(I,Total);
		const auto& L=RVLegends::List()[(Link.Race+I*5+FRVTrack::Get().Ghat)%12];
		auto Card=RVLegends::Card(L); Card.Build.Gift=0;
		auto& Racer=Field.AddDefaulted_GetRef();
		Racer.Id=FRVLink::Most+I; Racer.Name=FString(L.Name)+TEXT(" [AI]");
		int32 Slot=4;
		while(Slot>=0 && Cars.IsValidIndex(Slot) && Field.ContainsByPredicate([&](const FRVRacer& Q){return Q.Car && Q.Car==Cars[Slot];})) --Slot;
		if(Slot==0){ShownLegend=-1; Dressed=-1;}
		Racer.Car=Other(Slot); WornCard[Slot]=-1;
		Racer.Car->Wear(Card); Racer.Car->bStanding=false; Racer.Car->Guarded=nullptr;
		auto& Machine=OnlineAI[I]; Machine=FGridAI{};
		auto& Vehicle=Machine.State;
		Vehicle=RVDrive::Start(Line+Spot.X,FRVFleet::Get().Find(L.Car),FRVTune(Card.Build));
		Vehicle.X+=(Spot.Y-2.15)*FMath::Cos(Vehicle.A); Vehicle.Z-=(Spot.Y-2.15)*FMath::Sin(Vehicle.A);
		Vehicle.Side=Spot.Y;
		Machine.Mind.Skill=I?.85:.66; Machine.Mind.Flair=I?.8:.32; Machine.Mind.Lane=Spot.Y;
		Racer.At=Moment(Vehicle); Racer.At.T=1;
	}
	StartS += MySpot.X;
	StartDrive();
	StartS = Line;
	PlaceHazards(Link.RaceHazards, true);
	P.X -= (2.15 - MySpot.Y) * FMath::Cos(P.A); P.Z += (2.15 - MySpot.Y) * FMath::Sin(P.A);
	SnapCamera();
}

// Cars cannot pass through each other. Each only gives way by half: a friend's game moves the friend's own car.
void ARVCar::MeetFriend(double Dt)
{
	if (!Racing() || Now() < GoAt) return;
	double Hardest = 0;
	const FRVMoment Mine = Moment(P);
	for (const FRVRacer& F : Field)
	{
		if (!F.Car || F.bGone || F.Time > 0 || F.At.T <= 0 || F.Car->IsAway()) continue;
		double Closing = 0, Theirs = 0;
		Touch(P, Spec(), F.At, F.Car->Spec(), Dt, Closing);
		if (Foe >= 0) Touch(FoeP, F.Car->Spec(), Mine, Spec(), Dt, Theirs);
		Hardest = FMath::Max(Hardest, Closing);
	}
	if (Hardest > 1.2 && Now() - TouchedAt > .35)
	{
		TouchedAt = Now();
		const double Force = FMath::Min(1.0, Hardest / 10);
		Shake = FMath::Max(Shake, Force * .8);
		Synth.Hit(float(.3 + .6 * Force));
	}
}

void ARVCar::Touch(FRVCarState& Me, const FRVCarSpec& A, const FRVMoment& Them, const FRVCarSpec& B, double Dt, double& Closing) const
{
	using namespace RVContact;
	const FBody Self(Me.X,Me.Z,Me.A,A.Width,A.Length), Other(Them.X,Them.Z,Them.A,B.Width,B.Length);
	FHit Hit;
	if(FMath::Abs(Me.Y-Them.Y)>1.65 || !Overlap(Self,Other,Hit)) return;
	Closing=Resolve(Me,Self,Other.Forward*Them.V+Other.Left*Them.Lat,Hit,.5);
	if(Closing>2.3 && Me.Cooldown<=0)
		RVDrive::Crash(Me,Closing,-(Hit.Normal|Self.Left),(Other.Centre-Self.Centre)|Self.Forward);
}

// The host owns physics and the finish clock for every computer driver.
// Peers only draw and collide with the timestamped poses.
void ARVCar::DriveRivals(double Seconds,float Dt)
{
	TArray<FRVMoment> AIFrames;
	const auto Eye=(ChaseCamera->IsActive()?ChaseCamera:CockpitCamera)->GetComponentLocation();
	for(auto& F:Field)
	{
		if(F.Id<FRVLink::Most) continue;
		auto& AI=OnlineAI[F.Id-FRVLink::Most];
		auto& Q=AI.State;
		auto& Mind=AI.Mind;
		if(Seconds>=GoAt && !Q.bFinished)
		{
			Mind.Room=99;
			Mind.Lane=RV::Follow(Mind.Lane,1.72,.42,Dt);
			auto Avoid=[&](const FRVMoment& Pose,const FRVCarSpec& Size)
			{
				const double Gap=Pose.S-Q.S;
				if(Gap>30 || Gap<-10) return;
				const auto Centre=FRVTrack::Get().At(Pose.S);
				const double A=FRVTrack::Get().Angle(Pose.S);
				const double Side=(Pose.X-Centre.X)*FMath::Cos(A)-(Pose.Z-Centre.Y)*FMath::Sin(A);
				if(Gap>0 && Gap<24 && Pose.V<Q.V+2)
				{
					Mind.Lane=Side>0?-1.98:1.98;
					if(FMath::Abs(Q.Side-Side)<1.85) Mind.Room=FMath::Min(Mind.Room,FMath::Max(2.,Pose.V+.6*(Gap-5.)));
				}
				double Closing=0;
				Touch(Q,F.Car->Spec(),Pose,Size,Dt,Closing);
			};
			if(!MyTime) Avoid(Moment(P),Spec());
			for(const auto& R:Field) if(R.Id!=F.Id && !R.bGone && !R.Time && R.At.T>0) Avoid(R.At,R.Car->Spec());
			if(Traffic()) Traffic()->RaceGuide(Q,Mind,Link.RoadTime(Seconds),Link.Race,Link.RaceTraffic);
			RVHazards::Guide(Q.S,Q.V,F.Car->Spec().Width,Mind.Lane,Mind.Room);
			Q.Wet=FMath::Max(World.IsValid()?World->Wetness():0.,RVHazards::Feel(Q,AI.Pit,Dt).Wet*.85);
			AI.Acc=FMath::Min(.1,AI.Acc+Dt);
			while(AI.Acc>=1./120 && !Q.bFinished)
			{
				RVDrive::Step(Q,RVDrive::Bot(Mind,Q,1./120),1./120);
				AI.Acc-=1./120;
			}
			AI.Still=FMath::Abs(Q.V)<1 ? AI.Still+Dt:0;
			if(Q.bFinished){ F.Time=Seconds-GoAt; if(!MyTime) Message(F.Name+TEXT(" has finished")); }
			else if(AI.Still>4) { Q=RVDrive::Start(FMath::Max(0.,Q.S-6),Q.Car,Q.Tune); AI.Still=0; }
		}
		F.At=Moment(Q); F.At.T=Seconds; F.At.Finished=float(F.Time);
		F.Car->Show(F.At,Dt,World.Get(),Eye);
		AIFrames.Add(F.At);
	}
	Link.BroadcastAI(Seconds,AIFrames);
}
