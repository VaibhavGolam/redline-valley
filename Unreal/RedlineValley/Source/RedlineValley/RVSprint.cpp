#include "RVSprint.h"
#include "RVCar.h"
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
	double Target=D.Top;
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
	LocalTown=Course.From; LocalDriver=Opponent;
	GPS.Set(Course.At(Course.Length),Course.Destination);
	GPS.Update(P,0);
}

void ARVCar::StopSprint()
{
	if(!Sprint.Active) return;
	Sprint.Active=false;
	FRVTrack::OpenStreets(true);
	GPS={}; Acc=0;
	if(Rival) Rival->SetActorHiddenInGame(true);
}

void ARVCar::SprintFinish()
{
	Sprint.Time=Sprint.Clock;
	Sprint.Won=Sprint.OpponentTime<=0 || Sprint.Time<Sprint.OpponentTime;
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
	if(Sprint.Active)
	{
		const auto& Way=Sprint.Route;
		Sprint.Clock+=Dt;
		Sprint.Advance(Dt,P.Wet);
		if(Sprint.OpponentTime>0) { if(Rival) Rival->SetActorHiddenInGame(true); return; }
		S=Way.At(Sprint.Distance); Sign=Way.Sign; V=Sprint.Speed;
		const double Gap=Sprint.Distance-Way.Progress(P.S);
		const double Wanted=FMath::Abs(Gap)<13 ? (Gap<0 && P.Side*Sign<0 ? 1.85:-1.85) : 1.65;
		Sprint.Lane=FMath::FInterpConstantTo(Sprint.Lane,Wanted,double(Dt),2.7);
		Side=Sign*Sprint.Lane;
	}
	else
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
	return Report+FString::Printf(TEXT("%d of 18 town sprints\n"),Good);
}
