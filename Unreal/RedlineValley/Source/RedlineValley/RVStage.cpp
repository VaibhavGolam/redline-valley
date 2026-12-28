#include "RVStage.h"
#include "RVTrack.h"
#include "Misc/FileHelper.h"
#include "Serialization/BufferArchive.h"
#include "Serialization/MemoryReader.h"
#include "HAL/FileManager.h"

namespace
{
	constexpr int32 MaxFrames = 72010; // one hour at 20 Hz
	bool SaveStageData(const FString& Path, const TArray<uint8>& Data)
	{
		const FString Temp=Path+TEXT(".new");
		return FFileHelper::SaveArrayToFile(Data,*Temp) && IFileManager::Get().Move(*Path,*Temp,true);
	}
}

void FRVStage::FFrame::Serialize(FArchive& Ar)
{
	Ar << M.T << M.S << M.X << M.Y << M.Z << M.A << M.V << M.Lat << M.Steer << M.Pitch << M.Roll << M.Slope
	   << M.Rpm << M.Gas << M.Brake << M.Slip << M.Boost << M.Gear << M.Skid << M.bHandbrake
	   << Spin << Rear << Yaw << Heave << Damage;
	for (float& V : Dent) Ar << V;
}

const TCHAR* FRVStage::Name(int32 I)
{
	return I==0 ? TEXT("SPEED TRAP") : I==1 ? TEXT("DRIFT ZONE") : TEXT("AVERAGE SPEED");
}

void FRVStage::Boards(bool bWrite)
{
	const FString Path=Base+TEXT(".times");
	auto Transfer=[&](FArchive& Ar){
		for(double& T : SectorBest) Ar << T;
		for(FGate& G : Gates) for(float& V : G.Top) Ar << V;
	};
	if(bWrite)
	{
		FBufferArchive Data;
		Transfer(Data);
		if(!SaveStageData(Path,Data)) bSaveError=true;
	}
	else if(IFileManager::Get().FileSize(*Path)==60)
	{
		TArray<uint8> Data;
		if(FFileHelper::LoadFileToArray(Data,*Path) && Data.Num()==60)
		{
			FMemoryReader Reader(Data);
			Transfer(Reader);
			for(double& T : SectorBest) if(!(T>=0 && T<=86400)) T=0;
			for(FGate& G : Gates) for(float& V : G.Top) if(!(V>=0 && V<1.e8f)) V=0;
		}
	}
}

void FRVStage::Begin(const FString& ProfilePath,const FRVCarState& P,bool bCanRank)
{
	*this=FRVStage();
	const FRVTrack& T=FRVTrack::Get();
	Length=T.Length();
	Furthest=Start=P.Main;
	bPractice=Start>0;
	bRanked=bCanRank && !bPractice && !ProfilePath.IsEmpty();
	Base=ProfilePath+TEXT(".pass16.")+T.Key();
	// Find a straight for the trap and a sequence of linked bends for the drift section.
	double Straight=1.e8, Turns=-1;
	for(double S=Length*.09; S<Length*.30; S+=15)
	{
		double Cost=0;
		for(int32 Q=-120;Q<=25;Q+=10) Cost+=FMath::Abs(T.Bend(S+Q));
		if(Cost<Straight){Straight=Cost;Gates[0].Begin=Gates[0].End=S;}
	}
	const double Zone=FMath::Min(450.,Length*.105);
	for(double S=Length*.38; S<Length*.55; S+=20)
	{
		double Sum=0;
		for(double Q=0;Q<Zone;Q+=12) Sum+=FMath::Abs(T.Bend(S+Q));
		if(Sum>Turns){Turns=Sum;Gates[1].Begin=S;Gates[1].End=S+Zone;}
	}
	Gates[2].Begin=.74*Length; Gates[2].End=Gates[2].Begin+FMath::Min(850.,Length*.17);
	while(Gate<3 && Start>=Gates[Gate].Begin) Gates[Gate++].bDone=true;
	Sector=FMath::Clamp(int32(Start*3/FMath::Max(1.,Length)),0,2);
	Step(P);
	if(ProfilePath.IsEmpty()) return;
	Boards(false);
	if(bPractice) return;
	const FString Path=Base+TEXT(".ghost");
	const int64 Size=IFileManager::Get().FileSize(*Path);
	TArray<uint8> Data;
	if(Size<12 || Size>10000000 || !FFileHelper::LoadFileToArray(Data,*Path)) return;
	FMemoryReader Reader(Data);
	int32 Magic=0,N=0;
	Reader << Magic << BestCar << N;
	if(Magic!=10101 || N<2 || N>MaxFrames || !FRVFleet::Get().Cars.IsValidIndex(BestCar)) return;
	Best.Reserve(N);
	double Last=-1;
	for(int32 I=0;I<N;++I)
	{
		FFrame F;
		F.Serialize(Reader);
		const FRVMoment& M=F.M;
		if(Reader.IsError() || !(M.Gear>=-1 && M.Gear<=6 && M.Skid>=-1 && M.Skid<=1 && FMath::Abs(M.Rpm)+FMath::Abs(M.Lat)+FMath::Abs(M.Slip)+FMath::Abs(M.Gas)+FMath::Abs(M.Brake)+FMath::Abs(M.Boost)<20000 && M.T>Last && M.T<=3602 && M.S>=0 && M.S<=Length+2 && FMath::Abs(M.X)+FMath::Abs(M.Z)+FMath::Abs(M.Y)<200000
			&& FMath::Abs(M.A)+FMath::Abs(M.V)+FMath::Abs(M.Slope)+FMath::Abs(M.Roll)+FMath::Abs(M.Steer)+FMath::Abs(M.Pitch)<5000))
		{Best.Reset();Progress.Reset();return;}
		Last=M.T;
		Best.Add(F);
		if(!Progress.Num() || M.S>Best[Progress.Last()].M.S) Progress.Add(I);
	}
	if(Best.Last().M.S<Length-1 || Best[0].M.S>1){Best.Reset();Progress.Reset();}
}

double FRVStage::TimeAt(double S) const
{
	if(Progress.Num()<2) return 0;
	int32 Lo=0, Hi=Progress.Num()-1;
	while(Hi-Lo>1){int32 Mid=(Lo+Hi)/2; if(Best[Progress[Mid]].M.S<S) Lo=Mid; else Hi=Mid;}
	const auto& A=Best[Progress[Lo]].M; const auto& B=Best[Progress[Hi]].M;
	return FMath::Lerp(A.T,B.T,FMath::Clamp((S-A.S)/(B.S-A.S),0.,1.));
}

FRVStage::FFrame FRVStage::Sample(const TArray<FFrame>& Frames,double Time)
{
	if(Frames.Num()<2 || Time<=Frames[0].M.T) return Frames.IsEmpty()? FFrame():Frames[0];
	int32 Lo=0, Hi=Frames.Num()-1;
	while(Hi-Lo>1){int32 Mid=(Lo+Hi)/2; if(Frames[Mid].M.T<Time) Lo=Mid; else Hi=Mid;}
	FFrame F=Frames[Lo]; const FFrame& B=Frames[Hi];
	const float Alpha=float(FMath::Clamp((Time-F.M.T)/FMath::Max(1.e-6,B.M.T-F.M.T),0.,1.));
	F.M.A+=float(Alpha*RV::Wrap(B.M.A-F.M.A));
#define RV_BLEND(Field) F.Field += (B.Field-F.Field)*Alpha
	RV_BLEND(M.X); RV_BLEND(M.Y); RV_BLEND(M.Z); RV_BLEND(M.T); RV_BLEND(M.S); RV_BLEND(M.V); RV_BLEND(M.Lat);
	RV_BLEND(M.Pitch); RV_BLEND(M.Roll); RV_BLEND(M.Slope); RV_BLEND(M.Steer); RV_BLEND(M.Rpm); RV_BLEND(M.Gas);
	RV_BLEND(M.Brake); RV_BLEND(M.Boost); RV_BLEND(M.Slip); RV_BLEND(Spin); RV_BLEND(Rear); RV_BLEND(Heave); RV_BLEND(Yaw);
#undef RV_BLEND
	return F;
}

void FRVStage::Pose(const FFrame& F, FRVCarState& P)
{
	const FRVMoment& M=F.M;
	P.X=M.X;P.Y=M.Y;P.Z=M.Z;P.S=M.S;P.V=M.V;P.A=M.A;P.Time=M.T;P.Lat=M.Lat;P.SteerAmount=M.Steer;
	P.Roll=M.Roll;P.Pitch=M.Pitch;P.Slope=M.Slope;P.Gas=M.Gas;P.Brake=M.Brake;P.Skid=M.Skid;P.Slip=M.Slip;
	P.Boost=M.Boost;P.Gear=M.Gear;P.bHandbrake=M.bHandbrake;P.Rpm=M.Rpm;P.Spin=F.Spin;P.RearSpin=F.Rear;
	P.Yaw=F.Yaw;P.Heave=F.Heave;P.Damage=F.Damage;
	for(int32 I=0;I<4;++I) P.Dents[I]=F.Dent[I];
}

void FRVStage::Step(const FRVCarState& P)
{
	if(Length<1) return;
	Record=P.Car;
	if((P.Time>=NextSample || P.bFinished) && (!Tape.Num() || P.Time>Tape.Last().M.T))
	{
		if(Tape.Num()>=MaxFrames) bFull=true;
		else
		{
			FFrame& F=Tape.AddDefaulted_GetRef();
			FRVMoment& M=F.M;
			M.T=P.Time;M.X=P.X;M.Y=P.Y;M.Z=P.Z;M.S=P.S;M.A=P.A;M.V=P.V;M.Lat=P.Lat;M.Steer=P.SteerAmount;
			M.Pitch=P.Pitch;M.Roll=P.Roll;M.Slope=P.Slope;M.Gas=P.Gas;M.Brake=P.Brake;M.Rpm=P.Rpm;M.Gear=P.Gear;
			M.Skid=P.Skid;M.Slip=P.Slip;M.Boost=P.Boost;M.bHandbrake=P.bHandbrake;
			F.Spin=P.Spin;F.Rear=P.RearSpin;F.Yaw=P.Yaw;F.Heave=P.Heave;F.Damage=P.Damage;
			for(int32 I=0;I<4;++I) F.Dent[I]=P.Dents[I];
			NextSample+=.05;
		}
	}
	const double Dt=FMath::Clamp(P.Time-LastTime,0.,.05);
	LastTime=P.Time;
	const bool bHit=Impacts!=P.Impacts; Impacts=P.Impacts;
	if(!Best.IsEmpty()) Delta=P.Time-TimeAt(P.Main);
	if(Sector<3 && P.Main>=Length*(Sector+1)/3.-.001)
	{
		const double Lap=P.Time-LastSplit;
		Split[Sector]=Lap; LastSplit=P.Time;
		const double Old=SectorBest[Sector];
		Banner=FString::Printf(TEXT("S%d    %.2fs"),Sector+1,Lap);
		if(Old>0 && !bPractice) Banner+=FString::Printf(TEXT("     %+.2fs"),Lap-Old);
		BannerEnd=P.Time+4;
		if(bRanked && (Old<=0 || Lap<Old)) SectorBest[Sector]=Lap;
		Sector++;
	}
	if(Gate>=3) return;
	if(P.Main<Gates[Gate].Begin)
	{
		Gates[Gate].Grace=0;
		Gates[Gate].Chain=1;
		return;
	}
	FGate& G=Gates[Gate];
	if(G.Entered<0) G.Entered=P.Time;
	if(Gate==0) G.Value=FMath::Max(0.,P.V*3.6);
	if(Gate==2) G.Value=(P.Main-G.Begin)*3.6/FMath::Max(.01,P.Time-G.Entered);
	if(Gate==1)
	{
		G.Grace-=Dt;
		if(bHit || P.Wall){G.Chain=1;G.Grace=0;}
		else if(P.Skid && P.Slip>.135 && P.V>6 && P.Main>Furthest)
		{
			G.Grace=1.25;
			G.Chain=FMath::Min(5.,G.Chain+Dt*.55);
			G.Value+=FMath::Min(P.Main-Furthest,Dt*65)*P.Slip*18*G.Chain;
		}
		else if(G.Grace<=0) G.Chain=1;
	}
	Furthest=FMath::Max(Furthest,P.Main);
	if(P.Main<G.End) return;
	G.bDone=true;
	bool bPB=G.Value>G.Top[0] && bRanked;
	if(bRanked && G.Value>0)
	{
		float V=float(G.Value);
		for(float& Score:G.Top) if(V>Score) Swap(V,Score);
		Boards(true);
	}
	Banner=FString::Printf(TEXT("%s   %.0f %s%s"),Name(Gate),G.Value,Gate==1?TEXT("pts"):TEXT("km/h"),bPB?TEXT("   PB"):TEXT(""));
	BannerEnd=P.Time+4;
	Gate++;
}

void FRVStage::Complete()
{
	if(!bRanked || Tape.Num()<2 || Tape.Last().M.S<Length-1) return;
	Boards(true);
	if(bFull || (!Best.IsEmpty() && Best.Last().M.T<=Tape.Last().M.T)) return;
	int32 Magic=10101, Car=int32(Record), Count=Tape.Num();
	FBufferArchive Data;
	Data << Magic << Car << Count;
	for(FFrame& F:Tape) F.Serialize(Data);
	bNewGhost=SaveStageData(Base+TEXT(".ghost"),Data);
	if(!bNewGhost) bSaveError=true;
}

FString FRVStage::Check(const FString& Path)
{
	FString Report;
	auto Verify=[&](bool Good,const TCHAR* Label){Report+=FString(Good?TEXT("PASS  "):TEXT("FAIL  "))+Label+TEXT("\n");};
	const FRVTrack& T=FRVTrack::Get();
	FRVCarState P=RVDrive::Start(0,0);
	FRVStage A;
	A.Begin(Path,P,true);
	// Synthetic constant-speed reference checks timestamps independently of the bot.
	const int32 Steps=FMath::CeilToInt(T.Length());
	for(int32 I=1;I<=Steps;++I)
	{
		P.S=P.Main=FMath::Min(T.Length(),double(I));P.Time=P.S/20.;P.V=20;
		const auto At=T.At(P.S); P.X=At.X;P.Y=T.Height(P.S);P.Z=At.Y;P.A=T.Angle(P.S);
		P.Skid=1;P.Slip=.4;P.bFinished=I==Steps; A.Step(P);
	}
	A.Complete();
	Verify(A.Sector==3 && FMath::Abs(A.Split[0]+A.Split[1]+A.Split[2]-P.Time)<.01,TEXT("Three sector times sum to elapsed time"));
	Verify(A.Gate==3 && A.Gates[1].Value>0 && A.Gates[1].Chain>1 && FMath::Abs(A.Gates[2].Value-72)<1,TEXT("Trap, drift multiplier and speed average"));
	FRVStage B;
	B.Begin(Path,RVDrive::Start(0,0),true);
	Verify(B.Best.Num()>0 && !A.bSaveError && FMath::Abs(B.TimeAt(90)-4.5)<.02 && B.Gates[1].Top[0]>0,TEXT("Ghost and challenge leaderboard round trip"));
	FRVCarState Film=P;
	Pose(Sample(A.Tape,12.125),Film);
	Verify(FMath::Abs(Film.S-242.5)<.02 && P.bFinished && Film.V==20,TEXT("Interpolated replay pose"));
	B.Begin(Path,RVDrive::Start(500,0),true);
	Verify(B.bPractice && !B.bRanked && B.Best.IsEmpty(),TEXT("Practice isolation"));
	auto Stop=[](bool Assisted){
		FRVCarState S=RVDrive::Start(120,0); S.V=20; S.bABS=Assisted; S.Wet=.85;
		FRVInput K; K.Brake=1; for(int32 I=0;I<100;++I) RVDrive::Step(S,K,1./120);
		return S;
	};
	FRVCarState Hot=Stop(true);
	Verify(Hot.V<Stop(false).V && Hot.DiscC>35,TEXT("Wet braking with ABS and brake heating"));
	FRVCarState Dry=RVDrive::Start(0,0), Rain=Dry;
	Dry.Compound=0; Rain.Compound=3; Dry.Wet=Rain.Wet=1;
	FRVInput K; K.Throttle=1;
	for(int32 I=0;I<120;++I){ RVDrive::Step(Dry,K,1./120); RVDrive::Step(Rain,K,1./120); }
	Verify(Rain.GripScale>Dry.GripScale && Dry.Wear>0,TEXT("Wet compound and tyre wear"));
	Hot.DiscC=730; RVDrive::Step(Hot,K,1./120);
	Verify(Hot.Fade>.85,TEXT("Hot disc fade"));
	return Report;
}
