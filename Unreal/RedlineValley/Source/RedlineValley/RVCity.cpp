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
			const double End = R.Base == 0 && !T.bDown ? T.Town : R.Base+R.Long;
			for (double S = Begin; S < End+2; S += 2)
			{
				const double Q = FMath::Min(S,End), D = FVector2D::DistSquared(T.At(Q),Goal);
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
	if(Left<14) Call=4;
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
