#include "RVTrack.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Algo/Reverse.h"
#include "RVFleet.h"

const TArray<FRVGhat>& FRVTrack::Ghats()
{
	// The same roads as the web game (Web/routes.mjs), from OpenStreetMap.
	static const TArray<FRVGhat> All = {
		{TEXT("amboli"), TEXT("Amboli Ghat"), TEXT("amboli"), TEXT("Sawantwadi side"), TEXT("Amboli"), TEXT("SH 180"), 15.01, 69, 724, TEXT("Where it all began: a long, even climb through the forest.")},
		{TEXT("kumbharli"), TEXT("Kumbharli Ghat"), TEXT("kumbharli"), TEXT("Pophali"), TEXT("Koynanagar"), TEXT("NH 166E"), 11.94, 125, 724, TEXT("Short and steep, with very tight hairpins.")},
		{TEXT("varandha"), TEXT("Varandha Ghat"), TEXT("varandha"), TEXT("Mahad"), TEXT("Bhor"), TEXT("NH 965DD"), 15.05, 51, 795, TEXT("The biggest climb, and the most hairpins of all.")},
		{TEXT("karul"), TEXT("Karul Ghat"), TEXT("gaganbawada"), TEXT("Vaibhavwadi"), TEXT("Gaganbawada"), TEXT("NH 166G"), 11.29, 138, 620, TEXT("Quick stretches along the cliff, then sudden hairpins.")},
		{TEXT("bhuibawada"), TEXT("Bhuibawada Ghat"), TEXT("gaganbawada"), TEXT("Bhuibawada"), TEXT("Gaganbawada"), TEXT("SH 114"), 10.14, 129, 620, TEXT("Karul's quieter neighbour: narrow bends one after another.")},
		{TEXT("gaganbawada"), TEXT("Gaganbawada Link"), TEXT("gaganbawada"), TEXT("Karul"), TEXT("Bhuibawada"), TEXT("NH 166G and SH 114"), 21.43, 129, 620, TEXT("Up one ghat, over the top and down the other, without a stop."), TEXT("bhuibawada")},
		{TEXT("tamhini"), TEXT("Tamhini Ghat"), TEXT("tamhini"), TEXT("Nizampur"), TEXT("Mulshi"), TEXT("NH 753F"), 16.78, 81, 601, TEXT("The longest single ghat, and by far the fastest.")},
		{TEXT("amba"), TEXT("Amba Ghat"), TEXT("amba"), TEXT("Sakharpa"), TEXT("Amba"), TEXT("NH 166"), 13.56, 96, 621, TEXT("Bend after bend in a steady rhythm. Made for drifting.")},
	};
	return All;
}

int32 FRVTrack::Find(const FString& Key) { return Ghats().IndexOfByPredicate([&](const FRVGhat& G) { return Key == G.Key; }); }

bool FRVTrack::Read(const FString& Key, int32& OutGhat, bool& bOutDown)
{
	FString Name = Key, Way;
	Key.Split(TEXT("."), &Name, &Way);
	const int32 G = Find(Name);
	if (G < 0) return false;
	OutGhat = G; bOutDown = Way == TEXT("down");
	return true;
}

FString FRVTrack::WayOf(int32 G, bool bDown)
{
	const FRVGhat& R = Ghats()[G];
	if (R.Second) return bDown ? FString(TEXT("Bhuibawada to Karul")) : FString(TEXT("Karul to Bhuibawada"));
	return bDown ? TEXT("Top to bottom") : TEXT("Bottom to top");
}

FRVTrack& FRVTrack::Mine()
{
	static FRVTrack Track;
	return Track;
}

const FRVTrack& FRVTrack::Get()
{
	FRVTrack& Track = Mine();
	if (!Track.Serial)
	{
		// The first road: the one driven last, or -ghat=amba.down for testing.
		FString Want;
		if (!FParse::Value(FCommandLine::Get(), TEXT("ghat="), Want)) { FRVProfile Last; Last.Load(); Want = Last.Ghat; }
		int32 G = 0; bool bDown = false;
		Read(Want, G, bDown);
		Open(G, bDown);
	}
	return Track;
}

void FRVTrack::Open(int32 G, bool bWantDown)
{
	FRVTrack& T = Mine();
	const int32 Next = T.Serial + 1;
	T = FRVTrack();
	T.Serial = Next;
	T.Ghat = Ghats().IsValidIndex(G) ? G : 0;
	T.bDown = bWantDown;
	T.Load();
}

bool FRVTrack::ReadRoad(const FRVGhat& G, TArray<FVector3d>& Out, FString& OutError)
{
	auto One = [&](const TCHAR* Key, TArray<FVector3d>& To)
	{
		TArray<uint8> Bytes;
		const FString Name = FString(TEXT("Data")) / Key + TEXT("_road.bin");
		if (!FFileHelper::LoadFileToArray(Bytes, *(FPaths::ProjectContentDir() / Name)) || Bytes.Num() < 24) { OutError = TEXT("Missing Content/") + Name; UE_LOG(LogTemp, Error, TEXT("%s"), *OutError); return false; }
		const float* F = reinterpret_cast<const float*>(Bytes.GetData());
		for (int32 i = 0; i + 2 < Bytes.Num() / 4; i += 3) To.Add(FVector3d(F[i], F[i + 1], F[i + 2]));
		return true;
	};
	if (!One(G.Second ? TEXT("karul") : G.Key, Out)) return false;
	if (!G.Second) return true;
	TArray<FVector3d> Rest;
	if (!One(G.Second, Rest)) return false;
	// Both roads end in the village at the top; the point they share is kept once.
	for (int32 i = Rest.Num() - 2; i >= 0; --i) Out.Add(Rest[i]);
	return true;
}

const TArray<FVector>& FRVTrack::Shape(int32 G)
{
	static TMap<int32, TArray<FVector>> Known;
	if (const TArray<FVector>* Have = Known.Find(G)) return *Have;
	TArray<FVector3d> All;
	FString Problem;
	TArray<FVector>& Out = Known.Add(G);
	if (ReadRoad(Ghats()[G], All, Problem)) for (int32 i = 0; i < All.Num(); i += 15) Out.Add(All[i]);
	if (All.Num()) Out.Add(All.Last());
	return Out;
}

// A spot for the title screen like the one on Amboli: a straight piece of road, with the valley behind the car.
void FRVTrack::FindSpot()
{
	if (Ghat == 0 && !bDown) { Show = 2695; return; }
	double Best = 1e18;
	for (double S = 500; S < L - 500; S += 20)
	{
		double Turn = 0;
		for (double Q = -70; Q <= 20; Q += 10) Turn = FMath::Max(Turn, FMath::Abs(Bend(S + Q)));
		const FVector2D C = At(S);
		const double A = Angle(S), H = Height(S);
		auto Rise = [&](double U) { return Terrain(C.X + FMath::Cos(A) * U, C.Y - FMath::Sin(A) * U) - H; };
		const double Cost = Turn * 40 + FMath::Clamp((Rise(-60) + 18) / 4, 0.0, 9.0) + FMath::Clamp((Rise(-300) + 60) / 12, 0.0, 9.0) + FMath::Clamp((Rise(25) - 9) / 2, 0.0, 6.0) + FMath::Clamp((-4 - Rise(25)) / 2, 0.0, 6.0);
		if (Cost < Best) { Best = Cost; Show = S; }
	}
}

void FRVTrack::Load()
{
	const FString Dir = FPaths::ProjectContentDir() / TEXT("Data");
	if (!ReadRoad(Info(), Points, Error)) return;
	const int32 Count = Points.Num();
	if (bDown) Algo::Reverse(Points);

	// Same as track.mjs for the ghat: the last point closes nothing.
	L = 0;
	for (int32 i = 0; i < Count - 1; ++i)
	{
		const FVector3d& P = Points[i];
		const FVector3d& Q = Points[i + 1];
		const double D = FMath::Sqrt(FMath::Square(Q.X - P.X) + FMath::Square(Q.Y - P.Y));
		if (D > 0.001)
		{
			Path.Add({P.X, P.Y, FMath::Atan2(Q.X - P.X, Q.Y - P.Y), L, D, i});
			L += D;
		}
	}

	TArray<uint8> DemBytes;
	if (FFileHelper::LoadFileToArray(DemBytes, *(Dir / Info().Ground + TEXT("_dem.bin"))) && DemBytes.Num() > 20)
	{
		const int32* H = reinterpret_cast<const int32*>(DemBytes.GetData());
		const float* HF = reinterpret_cast<const float*>(DemBytes.GetData());
		Cols = H[0]; Rows = H[1]; X0 = HF[2]; Z0 = HF[3]; Step = HF[4];
		const int32 N = Cols * Rows;
		if (DemBytes.Num() >= 20 + N * 4)
		{
			Dem.SetNumUninitialized(N);
			FMemory::Memcpy(Dem.GetData(), DemBytes.GetData() + 20, N * 4);
		}
	}
	if (Dem.Num() == 0) UE_LOG(LogTemp, Error, TEXT("Missing Content/Data/%s_dem.bin"), Info().Ground);
	FindSpot();
	UE_LOG(LogTemp, Display, TEXT("Redline: %s, %.2f km from %d points, DEM %dx%d, title at %.0f m"), *Key(), L / 1000.0, Count, Cols, Rows, Show);
}

const FRVTrack::FSeg& FRVTrack::Segment(double S) const
{
	int32 Lo = 0, Hi = Path.Num();
	while (Lo + 1 < Hi)
	{
		const int32 Mid = (Lo + Hi) >> 1;
		if (Path[Mid].S <= S) Lo = Mid; else Hi = Mid;
	}
	return Path[Lo];
}

FVector2D FRVTrack::At(double S) const
{
	const FSeg& P = Segment(S);
	return FVector2D(P.X + FMath::Sin(P.A) * (S - P.S), P.Z + FMath::Cos(P.A) * (S - P.S));
}

double FRVTrack::Height(double S) const
{
	const FSeg& P = Segment(S);
	const double A = Points[P.I].Z, B = Points[P.I + 1].Z;
	return A + (B - A) * (S - P.S) / P.D;
}

double FRVTrack::Angle(double S) const
{
	const FVector2D A = At(S - 3), B = At(S + 3);
	return FMath::Atan2(B.X - A.X, B.Y - A.Y);
}

double FRVTrack::Terrain(double X, double Z) const
{
	if (Dem.Num() == 0) return 0;
	const double U = FMath::Clamp((X - X0) / Step, 0.0, Cols - 1.001);
	const double V = FMath::Clamp((Z - Z0) / Step, 0.0, Rows - 1.001);
	const int32 I = FMath::FloorToInt(U), J = FMath::FloorToInt(V);
	const double FU = U - I, FV = V - J;
	const float* R0 = &Dem[J * Cols + I];
	const float* R1 = R0 + Cols;
	return FMath::Lerp(FMath::Lerp(R0[0], R0[1], FU), FMath::Lerp(R1[0], R1[1], FU), FV);
}

void FRVTrack::DemBounds(double& OutX0, double& OutZ0, double& OutX1, double& OutZ1) const
{
	OutX0 = X0; OutZ0 = Z0; OutX1 = X0 + (Cols - 1) * Step; OutZ1 = Z0 + (Rows - 1) * Step;
}
