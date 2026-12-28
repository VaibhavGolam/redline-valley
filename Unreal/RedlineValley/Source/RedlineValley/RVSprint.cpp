#include "RVSprint.h"
#include "RVCar.h"
#include "RVContact.h"
#include "RVTraffic.h"
#include "RVLegends.h"
#include "RVTrack.h"
#include "RVRival.h"
#include "RVWorld.h"
#include "Camera/CameraComponent.h"
#include "Misc/FileHelper.h"

namespace RVSprint
{
	// Town numbers follow the continuous road, starting at Sawantwadi.
	static constexpr int32 Endpoints[][3]={{1,2,1},{6,5,-1},{0,7,-1},{2,3,1},{4,3,-1},{2,4,1},{6,7,1},{4,5,1},{0,1,1}};
	static constexpr double Towns[]={900,5145.725,17890.346,32718.107,47281.015,60258.043,74034.225,89583.030};
	static constexpr double Loop=105121.91;
	static double WrapS(double M) { return M<0 ? M+Loop : M>=Loop ? M-Loop : M; }
	const FDriver& Driver(int32 Id)
	{
		static const FDriver Drivers[]={
			{TEXT("Nila Naik"),TEXT("Late brakes"),9,31,7.4,4.5},
			{TEXT("Yash More"),TEXT("Quick launch"),10,32,6.5,6.1},
			{TEXT("Ria Patil"),TEXT("Rain specialist"),6,34,7.6,4.9},
			{TEXT("Dev Kadam"),TEXT("Hairpin ace"),3,33,9.1,5.2},
			{TEXT("Avi Jadhav"),TEXT("High speed"),1,42,6.8,5.4},
			{TEXT("Maya Kale"),TEXT("Smooth lines"),5,36,8.3,5.0},
			{TEXT("Om Parab"),TEXT("Power exits"),2,39,7.5,6.4},
			{TEXT("Tia Desai"),TEXT("All rounder"),0,40,8.9,6.0}
		};
		return Drivers[Id];
	}
	FCourse Course(int32 Road,bool Down)
	{
		const auto& E=Endpoints[Road];
		const int32 A=E[Down?1:0], B=E[Down?0:1], Sign=Down?-E[2]:E[2];
		const auto& G=FRVTrack::Ghats()[Road];
		return {A,B,Sign,Towns[A],WrapS(Sign*(Towns[B]-Towns[A])),Down?G.Foot:G.Top,FString(TEXT("sprint19."))+FRVTrack::KeyOf(Road,Down)};
	}
	double FCourse::At(double Travel) const { return WrapS(Start+Sign*Travel); }
	double FCourse::Progress(double S) const
	{
		const double D=WrapS(Sign*(S-Start));
		return D>Loop*.5?D-Loop:D;
	}
	const TArray<FVector>& Preview(int32 Road)
	{
		static TArray<FVector> Paths[9];
		if(Paths[Road].IsEmpty())
		{
			TArray<uint8> Data;
			if(!FFileHelper::LoadFileToArray(Data,*(FPaths::ProjectContentDir()/TEXT("Data/region_road.bin")))) return Paths[Road];
			const auto* V=reinterpret_cast<const float*>(Data.GetData());
			double S=0;
			TArray<TPair<double,FVector>> Samples;
			const auto Run=Course(Road,false);
			for(int32 I=0;I<Data.Num()/12;++I)
			{
				const float* P=V+I*3;
				if(I) S+=FMath::Sqrt(FMath::Square(double(P[0]-P[-3]))+FMath::Square(double(P[1]-P[-2])));
				const double D=Run.Progress(S);
				if(I%12==0 && D>=0 && D<=Run.Length) Samples.Emplace(D,FVector(P[0],P[1],P[2]));
			}
			Samples.Sort([](const auto& A,const auto& B){return A.Key<B.Key;});
			for(const auto& P:Samples) Paths[Road].Add(P.Value);
		}
		return Paths[Road];
	}
}

// Distance-based pace driver. Look ahead through the braking zone and cap
// corner speed by lateral acceleration. No speed correction for player position.
void FRVSprint::Advance(double Dt,double Wet)
{
	if(OpponentTime>0 || Clock<0) return;
	const auto& Track=FRVTrack::Get();
	const auto& D=RVSprint::Driver(Driver);
	const double Grip=D.Grip*(1-Wet*(Driver==2?.09:.28));
	const double Decel=(Driver==0?9.:7.1)*(1-Wet*.19);
	double Target=FMath::Min(D.Top,Limit);
	for(double M=0;M<150;M+=8)
	{
		const double S=Route.At(Distance+M);
		const double Curve=FMath::Abs(RV::Wrap(Track.Angle(S+5)-Track.Angle(S-5)))/10.;
		Target=FMath::Min(Target,FMath::Sqrt(Grip/FMath::Max(Curve,.001)+2*Decel*M));
	}
	const double Grade=Route.Sign*Track.Grade(Route.At(Distance));
	const double Push=FMath::Max(.6,D.Accel*(1-Speed/(1.2*D.Top))-Grade*9.8);
	Speed=FMath::Clamp(Target,Speed-Decel*Dt,Speed+Push*Dt);
	Distance+=Speed*Dt;
	if(Distance>=Route.Length) { OpponentTime=Clock-(Distance-Route.Length)/FMath::Max(.1,Speed); Distance=Route.Length; }
}

void ARVCar::SprintOffer(int32& Road,bool& Down) const
{
	for(int32 I=0;I<9;++I)
	{
		if(I==5) continue;
		const auto C=RVSprint::Course(I,false);
		if((bReturnTrip?C.To:C.From)==LocalTown && C.Sign==1) { Road=I; Down=bReturnTrip; return; }
		if((bReturnTrip?C.From:C.To)==LocalTown && C.Sign==-1) { Road=I; Down=!bReturnTrip; return; }
	}
}

void ARVCar::StartSprint(int32 Road,bool Down,int32 Opponent)
{
	const auto Course=RVSprint::Course(Road,Down);
	Roam=PassDrive; StartS=Course.Start; bReverseSpawn=Course.Sign<0;
	StartDrive();
	Sprint=FRVSprint(); Sprint.Active=true; Sprint.Route=Course;
	Sprint.Road=Road; Sprint.Down=Down; Sprint.Driver=Opponent;
	FRVTrack::OpenStreets(false);
	NeedRival();
	WinningTime=0; FrontRunner=0; SprintPlace=1; Dressed=ShownLegend=-1;
	P.Side=Course.Sign*2.15;
	for(int32 I=0;I<Opponents;++I)
	{
		auto& R=Runner(I);
		if(I) { R=Sprint; R.Driver=(Opponent+3*I)%8; R.Distance=7.5; }
		R.Aim=R.Lane=I==1?2.15:-2.15;
		auto* BotCar=Other(I);
		const auto& D=RVSprint::Driver(R.Driver);
		auto Card=RVLegends::Card(RVLegends::List()[D.Car]);
		Card.Name=D.Name; Card.Build.Gift=0;
		Card.Build.Plate=FString::Printf(TEXT("MH 07 RV %02d"),R.Driver+1);
		BotCar->Wear(Card); BotCar->Guarded=nullptr; BotCar->bStanding=false; WornCard[I]=-1;
	}
	LocalTown=Course.From; LocalDriver=Opponent;
	GPS.Set(Course.At(Course.Length),Course.Destination);
	GPS.Update(P,0);
}

void ARVCar::StopSprint()
{
	if(!Sprint.Active) return;
	Sprint.Active=false; HideOthers();
	FRVTrack::OpenStreets(true);
	GPS={}; Acc=0;
	if(Rival) Rival->SetActorHiddenInGame(true);
}

void ARVCar::SprintFinish()
{
	Sprint.Time=Sprint.Clock;
	SprintPlace=1;
	for(int32 I=0;I<Opponents;++I) if(Runner(I).OpponentTime>0 && Runner(I).OpponentTime<=Sprint.Time) ++SprintPlace;
	Sprint.Won=SprintPlace==1;
	double Best=Profile.Best(Sprint.Route.Key);
	Sprint.Record=Best<=0 || Sprint.Time<Best;
	if(Sprint.Record && !Tour.Num() && !bAuto) { Profile.SetBest(Sprint.Route.Key,Sprint.Time); Profile.Save(); }
	StopSprint();
	Sprint.Result=8;
}

void ARVCar::SprintTick(float Dt)
{
	const auto& T=FRVTrack::Get();
	if(!Roaming() || !T.bRegion || Screen!=ERVScreen::Driving || Covered()) return;
	double S=0,V=0,Side=0;
	int32 Sign=1;
	if(Sprint.Active) { PackTick(Dt); return; }
	{
		Sprint.Result=FMath::Max(0.,Sprint.Result-Dt);
		const int32 Town=T.InTown(P.S)?T.District(P.S)+1:-1;
		if(LocalTown!=Town) { LocalTown=Town; LocalDriver=Town; bReturnTrip=false; }
		if(Town<0 || Sprint.Result>0) { if(Rival) Rival->SetActorHiddenInGame(true); return; }
		int32 Road=0; bool Down=false; SprintOffer(Road,Down);
		const auto Run=RVSprint::Course(Road,Down);
		S=Run.Start+36; Sign=Run.Sign; Side=3.7;
		if(FVector2D::Distance(T.At(S),{P.X,P.Z})>280.) { if(Rival) Rival->SetActorHiddenInGame(true); return; }
	}
	NeedRival();
	if(Dressed!=LocalDriver)
	{
		const auto& D=RVSprint::Driver(LocalDriver);
		auto Card=RVLegends::Card(RVLegends::List()[D.Car]);
		Card.Name=D.Name; Card.Build.Gift=0;
		Card.Build.Plate=FString::Printf(TEXT("MH 07 RV %02d"),LocalDriver+1);
		Rival->Wear(Card); Dressed=LocalDriver; ShownLegend=-1; WornCard[0]=-1;
	}
	const auto C=T.At(S);
	const double A=T.Angle(S);
	FRVMoment M{};
	M.T=1; M.S=S; M.X=C.X+Side*FMath::Cos(A); M.Z=C.Y-Side*FMath::Sin(A);
	M.Y=T.Height(S); M.Slope=Sign*FMath::Atan(T.Grade(S)); M.A=A+(Sign<0?UE_DOUBLE_PI:0);
	M.V=V; M.Gear=FMath::Clamp(int32(V/8)+1,1,5); M.Rpm=950+V*500/M.Gear;
	M.Steer=FMath::Clamp(RV::Wrap(T.Angle(S+Sign*6)-A)*2.,-1.,1.);
	M.Brake=V>15 && FMath::Abs(M.Steer)>.4 ? .7 : 0; M.Gas=M.Brake>0?0:.7;
	Rival->Guarded=this; Rival->bStanding=false;
	Rival->Show(M,Dt,World.Get(),(ChaseCamera->IsActive()?ChaseCamera:CockpitCamera)->GetComponentLocation());
	PaintRivalPlates();
}

FString RVSprint::Verify()
{
	const auto& T=FRVTrack::Get();
	int32 Good=0;
	const bool WasOpen=T.StreetsOpen();
	FRVTrack::OpenStreets(false);
	FString Report;
	for(int32 I=0;I<9;++I) for(bool Down:{false,true})
	{
		FRVSprint Run;
		Run.Route=Course(I,Down); Run.Driver=Run.Route.From;
		const auto& C=Run.Route;
		bool OK=T.InTown(C.Start) && T.InTown(C.At(C.Length)) && T.District(C.Start)+1==C.From && T.District(C.At(C.Length))+1==C.To;
		for(double D=0;D<C.Length;D+=5) OK &= FMath::Abs(C.Progress(C.At(D))-D)<.01;
		for(int32 N=0;N<18000 && !Run.OpponentTime;++N) { Run.Clock+=.1; Run.Advance(.1,Down?.9:0); }
		OK &= Run.OpponentTime>0 && Run.Distance==C.Length;
		// Approach the line under the same fixed-step physics as the live car.
		for(const double Line : { C.Length, I==2 ? (Down?T.Length()-C.Start:C.Start) : C.Length*.5 })
		{
			auto Test=RVDrive::Start(C.At(Line-5),0);
			if(C.Sign<0) { Test.A=RV::Wrap(Test.A+UE_DOUBLE_PI); Test.Slope=-Test.Slope; }
			Test.V=12;
			for(int32 N=0;N<88;++N) RVDrive::Step(Test,FRVInput(),1./120.);
			OK &= C.Progress(Test.S)>Line && C.Progress(Test.S)<Line+8 && !Test.bFinished;
		}
		if(OK) ++Good;
		Report+=FString::Printf(TEXT("%s %.1f m opponent %.2f %s\n"),*C.Key,C.Length,Run.OpponentTime,OK?TEXT("OK"):TEXT("FAIL"));
	}
	FRVTrack::OpenStreets(WasOpen);
	using namespace RVContact;
	FHit Hit;
	const FBody Box(0,0,0,1,2);
	const bool Miss=!Overlap(Box,FBody(2.7,3.6,-.785398,1,2),Hit);
	FRVCarState TestCar;
	TestCar.V=24;
	const bool Touching=Overlap(Box,FBody(0,3.7,0,1,2),Hit);
	const double Closing=Resolve(TestCar,Box,FVector2D(0,10),Hit,.5);
	RVDrive::Crash(TestCar,1,1,1);
	const double Tap=TestCar.Damage;
	RVDrive::Crash(TestCar,Closing,1,1);
	Report+=Miss && Touching && Tap==0 && TestCar.Damage>0 && TestCar.V>14 && TestCar.V<17 ? TEXT("contact OK\n"):TEXT("contact FAIL\n");
	return Report+FString::Printf(TEXT("%d of 18 town sprints\n"),Good);
}

// Racing line decisions are in signed metres along the route. Contact is
// resolved in world space, including the player's actual drift angle.
void ARVCar::PackTick(float Dt)
{
	using namespace RVContact;
	const auto& T=FRVTrack::Get();
	const auto& Way=Sprint.Route;
	const int32 Dir=Way.Sign;
	const double Done=Way.Progress(P.S), Across=Dir*P.Side;
	TArray<ARVTraffic::FMovingBody> Civilians;
	if(Traffic()) Traffic()->Nearby(Civilians);
	auto RunnerBody=[&](int32 I)
	{
		const auto& B=Runner(I);
		const double S=Way.At(B.Distance), A=T.Angle(S)+(Dir<0?UE_DOUBLE_PI:0);
		const auto C=T.At(S);
		const auto& Model=Cars[I]->Spec();
		return FBody(C.X+B.Lane*FMath::Cos(A),C.Y-B.Lane*FMath::Sin(A),A,Model.Width,Model.Length);
	};
	Sprint.Clock+=Dt;
	const double ActiveDt=FMath::Clamp(Sprint.Clock,0.,double(Dt));
	const int32 Steps=FMath::Max(1,FMath::CeilToInt(ActiveDt*60));
	const double StepTime=ActiveDt/Steps;
	for(int32 I=0;I<Opponents;++I)
	{
		auto& B=Runner(I);
		if(B.OpponentTime>0 || ActiveDt<=0) continue;
		auto CarBody=RunnerBody(I);
		B.Hold-=ActiveDt; B.Defend-=ActiveDt;
		const double Home=B.Lane>0?1.92:-1.92;
		bool Clear=true,Pass=false;
		B.Limit=100;
		auto Observe=[&](double D,double Lane,double V,double Width,double Long)
		{
			const double Gap=D-Long-CarBody.L;
			const double Gain=B.Speed-V;
			if(FMath::Abs(Lane+Home)<Width+CarBody.W+.42 && D>-(8+FMath::Max(0.,-Gain)) && Gap<12+FMath::Max(0.,Gain)*1.9) Clear=false;
			if(D<=0 || FMath::Abs(Lane-B.Lane)>Width+CarBody.W+.25) return;
			if(Gap<9+FMath::Max(0.,Gain)*1.7 && (Gain>-.3 || V<4)) Pass=true;
			if(Gap<5+FMath::Max(0.,Gain)*1.25) B.Limit=FMath::Min(B.Limit,FMath::Max(0.,V+(Gap-3)*.62));
		};
		const double PlayerSpeed=(CarBody.Forward|FVector2D(FMath::Sin(P.A),FMath::Cos(P.A)))*P.V;
		Observe(Done-B.Distance,Across,PlayerSpeed,Spec().Width,Spec().Length);
		for(int32 J=0;J<Opponents;++J) if(J!=I && !Runner(J).OpponentTime)
			Observe(Runner(J).Distance-B.Distance,Runner(J).Lane,Runner(J).Speed,Cars[J]->Spec().Width,Cars[J]->Spec().Length);
		for(const auto& F:Civilians)
		{
			const auto Delta=FVector2D(F.X,F.Z)-CarBody.Centre;
			if(Delta.SizeSquared()>180*180) continue;
			const FVector2D Front(FMath::Sin(F.A),FMath::Cos(F.A));
			Observe(Delta|CarBody.Forward,B.Lane+(Delta|CarBody.Left),F.V*(Front|CarBody.Forward),F.W,F.L);
		}
		if(Clear && B.Hold<=0)
		{
			const double Lead=B.Distance-Done;
			if(B.Defend<=0 && Lead>9 && Lead<24 && PlayerSpeed>B.Speed+.5 && Lead>(PlayerSpeed-B.Speed)*1.35+5 && Across*Home<0)
			{ B.Aim=FMath::Clamp(Across,-2.7,2.7); B.Hold=1.8; B.Defend=5+B.Driver*.42; }
			else if(Pass) { B.Aim=-Home; B.Hold=1.55; }
			else if(Home<0 && (Lead<0 || Lead>25)) { B.Aim=1.92; B.Hold=1.4; }
		}
	}
	for(int32 N=0;N<Steps && ActiveDt>0;++N)
	{
		for(int32 I=0;I<Opponents;++I)
		{
			auto& B=Runner(I);
			if(B.OpponentTime>0) continue;
			B.Rate=FMath::FInterpConstantTo(B.Rate,FMath::Clamp((B.Aim-B.Lane)*3.,-3.6,3.6),StepTime,10.);
			B.Lane+=B.Rate*StepTime;
			if(I) B.Clock=Sprint.Clock;
			B.Advance(StepTime,P.Wet);
			if(B.OpponentTime>0) B.OpponentTime-=(Steps-N-1)*StepTime;
		}
		auto Push=[&](int32 I,const FBody& CarBody,FVector2D Normal,double Depth,double Impulse)
		{
			auto& B=Runner(I);
			const double Along=Normal|CarBody.Forward, Sideways=Normal|CarBody.Left;
			B.Distance+=Along*Depth;
			B.Lane=FMath::Clamp(B.Lane+Sideways*Depth,-3.48,3.48);
			B.Speed=FMath::Clamp(B.Speed+Along*Impulse,0.,52.);
			B.Rate=FMath::Clamp(B.Rate+Sideways*Impulse,-4.,4.);
			if(FMath::Abs(Sideways)>.55) { B.Aim=Sideways>0?2.45:-2.45; B.Hold=.68; }
		};
		for(int32 I=0;I<Opponents;++I)
		{
			auto& B=Runner(I);
			if(B.OpponentTime>0) continue;
			auto A=RunnerBody(I);
			FHit Hit;
			if(FMath::Abs(Done-B.Distance)<10)
			{
				const FBody Self(P.X,P.Z,P.A,Spec().Width,Spec().Length);
				if(Overlap(Self,A,Hit))
				{
					const double Closing=Resolve(P,Self,A.Forward*B.Speed+A.Left*B.Rate,Hit,.5);
					Push(I,A,-Hit.Normal,FMath::Min(.55,Hit.Depth)*.5,Closing*.5);
					if(Closing>2.2 && P.Cooldown<=0) RVDrive::Crash(P,Closing,-(Hit.Normal|Self.Left),(A.Centre-Self.Centre)|Self.Forward);
					A=RunnerBody(I);
				}
			}
			auto Bump=[&](const FBody& OtherBody,FVector2D Velocity,int32 J)
			{
				if(!Overlap(A,OtherBody,Hit)) return;
				const double Share=J<0?1.:.5;
				const double Force=FMath::Max(0.,(Velocity-A.Forward*B.Speed-A.Left*B.Rate)|Hit.Normal)*Share;
				Push(I,A,Hit.Normal,Hit.Depth*Share,Force);
				if(J>=0) Push(J,OtherBody,-Hit.Normal,Hit.Depth*Share,Force);
				A=RunnerBody(I);
			};
			for(int32 J=0;J<I;++J) if(!Runner(J).OpponentTime)
			{
				const auto Q=RunnerBody(J);
				Bump(Q,Q.Forward*Runner(J).Speed+Q.Left*Runner(J).Rate,J);
			}
			for(const auto& F:Civilians) if(FMath::Abs(F.X-A.Centre.X)<12 && FMath::Abs(F.Z-A.Centre.Y)<12)
			{
				const FBody Q(F.X,F.Z,F.A,F.W,F.L);
				Bump(Q,Q.Forward*F.V,-1);
			}
		}
	}
	SprintPlace=1; FrontRunner=0;
	for(int32 I=0;I<Opponents;++I)
	{
		const auto& B=Runner(I);
		if(B.Distance>Done || B.OpponentTime>0) ++SprintPlace;
		if(B.OpponentTime>0 && (!WinningTime || B.OpponentTime<WinningTime)) { WinningTime=B.OpponentTime; FrontRunner=I; }
		if((WinningTime && B.OpponentTime==WinningTime) || (!WinningTime && B.Distance>Runner(FrontRunner).Distance)) FrontRunner=I;
		if(B.OpponentTime || FMath::Abs(B.Distance-Done)>650) { Cars[I]->SetActorHiddenInGame(true); continue; }
		const auto A=RunnerBody(I);
		FRVMoment M{};
		M.T=1; M.S=Way.At(B.Distance); M.X=A.Centre.X; M.Z=A.Centre.Y;
		M.Y=T.Height(M.S); M.Slope=Dir*FMath::Atan(T.Grade(M.S)); M.A=FMath::Atan2(A.Forward.X,A.Forward.Y);
		M.V=B.Speed; M.Gear=FMath::Clamp(int32(M.V/8)+1,1,5); M.Rpm=950+M.V*500/M.Gear;
		M.Steer=FMath::Clamp(RV::Wrap(T.Angle(M.S+Dir*6)-T.Angle(M.S))*2.+B.Rate*.08,-1.,1.);
		M.Brake=B.Limit<M.V || (M.V>15 && FMath::Abs(M.Steer)>.4) ? .7 : 0; M.Gas=M.Brake>0?0:.7;
		Cars[I]->Show(M,Dt,World.Get(),(ChaseCamera->IsActive()?ChaseCamera:CockpitCamera)->GetComponentLocation());
	}
	PaintRivalPlates();
}
