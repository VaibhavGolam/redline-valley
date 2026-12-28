#include "RVCity.h"
#include "RVTrack.h"
#include "RVDrive.h"

namespace RVCity
{
	struct FStop { double S; int32 Node; };
	struct FNetwork
	{
		int32 Serial = -1, Num = 0;
		TArray<TArray<FStop>> Roads;
		TArray<double> Places;
		void Build(const FRVTrack& T)
		{
			Serial = T.Serial;
			Num = 0;
			Roads.Reset(); Roads.SetNum(T.Streets().Num());
			for (const auto& C : T.Crossings())
			{
				FRVTrack::FHits Hits; T.Around(C.X, C.Z, Hits);
				for (const auto& H : Hits)
					if (FMath::Abs(H.Side) <= T.Half(H.S) + 1.25)
						Roads[H.Street].Add({H.S, Num});
				++Num;
			}
			// Both ends of the stitched loop share a junction at zero cost.
			if(T.bRegion) { Roads[0].Add({0.,Num}); Roads[0].Add({T.Length(),Num++}); }
			for (auto& R : Roads) R.Sort([](const FStop& A,const FStop& B){return A.S < B.S;});
			Places.Reset();
			for (const auto& P : T.Places()) Places.Add(Snap({P.X,P.Z}));
		}
	};

	static FNetwork& Network()
	{
		static FNetwork N;
		const auto& T = FRVTrack::Get();
		if (N.Serial != T.Serial) N.Build(T);
		return N;
	}

	double Snap(FVector2D Goal)
	{
		const auto& T = FRVTrack::Get();
		double M = -1, Best = 1e18;
		for (const auto& R : T.Streets())
		{
			const double Begin = R.Base == 0 && T.bDown ? T.Length()-T.Town : R.Base;
			const double End = R.Base == 0 && !T.bDown && !T.bRegion ? T.Town : R.Base+R.Long;
			for (double S = Begin; S < End+2; S += 2)
			{
				const double Q = FMath::Min(S,R.Access!=-2 ? End-4.2 : End), D = FVector2D::DistSquared(T.At(Q),Goal);
				if (D < Best) { M = Q; Best = D; }
			}
		}
		return M;
	}
	double Stop(int32 Place)
	{
		const auto& N = Network();
		return N.Places.IsValidIndex(Place) ? N.Places[Place] : -1;
	}

	bool Route(double From, double To, TArray<FLeg>& Out)
	{
		Out.Reset();
		const auto& T = FRVTrack::Get();
		if (T.Town <= 0 || From < 0 || To < 0) return false;
		const auto& N = Network();
		const int32 Start = N.Num, End = N.Num+1;
		struct FArc { int32 Target; double A,B; };
		struct FNode { TArray<FArc,TInlineAllocator<6>> Edges; double D=1e18; bool Done=false; int32 Prev=-1; FLeg Leg{}; };
		TArray<FNode> Nodes; Nodes.SetNum(End+1);
		for (int32 K = 0; K < N.Roads.Num(); ++K)
		{
			auto Stops = N.Roads[K];
			auto Insert = [&](double S,int32 Id)
			{
				if (T.Which(S) != K) return;
				int32 I=0;
				while (I<Stops.Num() && Stops[I].S<S) ++I;
				Stops.Insert(FStop{S,Id},I);
			};
			Insert(From,Start); Insert(To,End);
			for(int32 J=1;J<Stops.Num();++J)
			{
				const FStop A=Stops[J-1],B=Stops[J];
				Nodes[A.Node].Edges.Add({B.Node,A.S,B.S});
				Nodes[B.Node].Edges.Add({A.Node,B.S,A.S});
			}
		}
		Nodes[Start].D=0;
		for (;;)
		{
			int32 I=-1; double Best=1e18;
			for (int32 J=0;J<Nodes.Num();++J)
				if(!Nodes[J].Done && Nodes[J].D<Best) {Best=Nodes[J].D; I=J;}
			if(I<0) return false;
			if(I==End) break;
			Nodes[I].Done=true;
			for(const auto& E:Nodes[I].Edges)
			{
				FNode& B=Nodes[E.Target];
				const double D=Best+FMath::Abs(E.A-E.B);
				if(D<B.D) {B.D=D; B.Prev=I; B.Leg={E.A,E.B};}
			}
		}
		for(int32 I=End;I!=Start;I=Nodes[I].Prev)
		{
			const FLeg L=Nodes[I].Leg;
			if(Out.Num() && FMath::Abs(Out[0].From-L.To)<.01) Out[0].From=L.From;
			else Out.Insert(L,0);
		}
		return Out.Num()>0;
	}

	int32 NearestTown(double S)
	{
		const auto& T=FRVTrack::Get();
		if(T.District(S)>=0) return T.District(S)+1;
		if(T.InTown(S)) return 0;
		double Best=FMath::Min(S,T.Length()-S);
		int32 Index=0;
		for(int32 I=0;I<T.Hubs.Num();++I)
		{
			const double D=FMath::Abs(S-T.Hubs[I].Centre);
			if(D<Best){ Best=D; Index=I+1; }
		}
		return Index;
	}

	TArray<FTarget> Destinations(int32 Town)
	{
		const auto& T=FRVTrack::Get();
		TArray<FTarget> List;
		if(!Town)
		{
			List.Add({Stop(0),TEXT("Sawantwadi")});
			for(int32 I=0;I<T.Places().Num();++I) List.Add({Stop(I),T.Places()[I].Name});
		}
		else
		{
			const auto& H=T.Hubs[Town-1];
			static const TCHAR* Sites[]={TEXT("Highway service"),TEXT("Hill lookout"),TEXT("Temple square"),TEXT("Bus depot"),TEXT("Clock tower"),TEXT("Power station"),TEXT("Wind garden")};
			List.Add({H.Centre,H.Name});
			double Site=H.Centre+H.Pitch*.5;
			for(const auto& St:T.Streets()) if(St.Access==Town-1) Site=St.Base+St.Long-4.2;
			List.Add({Site,Sites[Town-1]});
			const auto& B=T.Streets()[H.First+11];
			List.Add({B.Base+B.Long*.5,H.Name+TEXT(" bypass")});
			const auto& R=T.Streets()[H.First+8];
			List.Add({R.Base+R.Long*.34,H.Name+TEXT(" lane")});
		}
		for(int32 K:{Town,(Town+T.Legs.Num()-1)%T.Legs.Num()})
		{
			const auto& R=T.Legs[K];
			if(R.Index!=T.TownGhat()) List.Add({(R.Start+R.End)*.5,T.Ghats()[R.Index].Name});
		}
		return List;
	}

	FString Check()
	{
		const auto& T=FRVTrack::Get();
		FString Log; int32 Good=0;
		TArray<FLeg> Path;
		for(int32 I=0; I<T.Places().Num(); ++I)
		{
			double S; bool Back;
			if(!T.Beside(I,S,Back)) continue;
			for(int32 J=0; J<T.Places().Num(); ++J)
			{
				bool Ok=Route(S,Stop(J),Path);
				for(int32 K=1;K<Path.Num();++K)
					Ok &= FVector2D::Distance(T.At(Path[K-1].To),T.At(Path[K].From))<10;
				if(Ok) ++Good;
				else Log+=FString::Printf(TEXT("Failed %d -> %d\n"),I,J);
			}
		}
		int32 Streets=0;
		for (const auto& R:T.Streets()) Streets+=Route(R.Base+R.Long*.5,Stop(0),Path);
		if(T.bRegion)
		{
			TArray<FTarget> Goals;
			for(int32 I=0;I<=T.Hubs.Num();++I) Goals.Append(Destinations(I));
			int32 Valid=0;
			for(const auto& A:Goals) for(const auto& B:Goals)
			{
				bool Ok=Route(A.S,B.S,Path);
				for(int32 K=1;K<Path.Num();++K) Ok &= FVector2D::Distance(T.At(Path[K-1].To),T.At(Path[K].From))<10;
				if(Ok) ++Valid; else Log+=A.Name+TEXT(" -> ")+B.Name+TEXT(" failed\n");
			}
			Route(T.Length()-100,100,Path);
			double D=0; for(const auto& L:Path) D+=FMath::Abs(L.To-L.From);
			Log+=FString::Printf(TEXT("%d of %d regional routes, seam %.1f m\n"),Valid,Goals.Num()*Goals.Num(),D);
		}
		return Log+FString::Printf(TEXT("%d of %d place routes, %d of %d streets connected\n"),Good,T.Places().Num()*T.Places().Num(),Streets,T.Streets().Num());
	}
}

void FRVNavigator::Set(double S,const FString& Label)
{
	*this=FRVNavigator();
	Goal=S; Name=Label;
}
void FRVNavigator::Update(const FRVCarState& Car,float Dt)
{
	if(!Active() || (Refresh-=Dt)>0) return;
	Refresh=.32;
	const auto& T=FRVTrack::Get();
	TArray<RVCity::FLeg> Path;
	Line.Reset();
	if(!RVCity::Route(Car.S,Goal,Path)) {Turn=TEXT("No connection"); Left=Next=Seconds=0;return;}
	double Prev=Car.A;
	int32 Call=0;
	Left=Seconds=0; Next=-1;
	for(const auto& L:Path)
	{
		const double D=FMath::Abs(L.To-L.From), Sign=L.To>L.From ? 1 : -1;
		if (D<.25) continue;
		const double Back=Sign<0 ? UE_PI : 0;
		const double A=RV::Wrap(T.Angle(L.From+Sign*FMath::Min(6.,D*.5))+Back-Prev);
		if(Next<0 && FMath::Abs(A)>(Left<.1 ? 2.24 : .49))
		{
			Next=Left;
			Call=FMath::Abs(A)>2.24 ? 3 : A>0 ? 1 : 2;
		}
		Prev=T.Angle(L.To-Sign*FMath::Min(5.,D*.5))+Back;
		// Bound minimap work even when returning from the top of the ghat.
		for(double M=0;M<D;M+=M+Left>500 ? 28 : 6) Line.Add(T.At(L.From+Sign*M));
		Line.Add(T.At(L.To));
		Left+=D; Seconds+=D/(FRVTrack::IsStreet(L.From) ? 6.2 : 10.)+1.5;
	}
	if (Next<0) Next=Left;
	if(Left<(T.Streets()[T.Which(Goal)].Access!=-2 ? 5. : 14.)) Call=4;
	static const TCHAR* Labels[]={TEXT("Continue"),TEXT("Turn left"),TEXT("Turn right"),TEXT("Turn around"),TEXT("Arrived")};
	Turn=Labels[Call];
	// One instruction per approach. A second consecutive left also needs a cue.
	if(Call!=0 && Next<52)
	{
		if(LastCue<0 || LastCue!=Call || Next>LastDistance+15) Cue=Call;
		LastCue=Call;
	}
	else LastCue=-1;
	LastDistance=Next;
}
