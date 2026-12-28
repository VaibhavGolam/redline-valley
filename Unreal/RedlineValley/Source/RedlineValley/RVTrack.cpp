#include "RVTrack.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Algo/Reverse.h"
#include "RVFleet.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

const TArray<FRVGhat>& FRVTrack::Ghats()
{
	// The same roads as the web game (Web/routes.mjs), from OpenStreetMap.
	static const TArray<FRVGhat> All = {
		{TEXT("amboli"), TEXT("Amboli Ghat"), TEXT("amboli"), TEXT("Amboli Road"), TEXT("Amboli Nagar"), TEXT("SH 180"), 10.08, 157, 656, TEXT("Where it all began: a long, even climb through the forest.")},
		{TEXT("kumbharli"), TEXT("Kumbharli Ghat"), TEXT("kumbharli"), TEXT("Pophali"), TEXT("Amba Heights"), TEXT("NH 166E"), 10.15, 216, 724, TEXT("Short and steep, with very tight hairpins.")},
		{TEXT("varandha"), TEXT("Varandha Ghat"), TEXT("varandha"), TEXT("Sawantwadi"), TEXT("Mulshi Hills"), TEXT("NH 965DD"), 10.1, 330, 795, TEXT("Late braking and linked hairpins near the ridge.")},
		{TEXT("karul"), TEXT("Karul Ghat"), TEXT("gaganbawada"), TEXT("Amboli Nagar"), TEXT("Gaganbawada"), TEXT("NH 166G"), 10.15, 153, 620, TEXT("Quick stretches along the cliff, then sudden hairpins.")},
		{TEXT("bhuibawada"), TEXT("Bhuibawada Ghat"), TEXT("gaganbawada"), TEXT("Bhuibawada"), TEXT("Gaganbawada"), TEXT("SH 114"), 10.14, 129, 620, TEXT("Karul's quieter neighbour: narrow bends one after another.")},
		{TEXT("gaganbawada"), TEXT("Gaganbawada Link"), TEXT("gaganbawada"), TEXT("Amboli Nagar"), TEXT("Bhuibawada"), TEXT("NH 166G and SH 114"), 20.29, 153, 620, TEXT("Up one ghat, over the top and down the other, without a stop."), TEXT("bhuibawada")},
		{TEXT("tamhini"), TEXT("Tamhini Ghat"), TEXT("tamhini"), TEXT("Pophali"), TEXT("Mulshi Hills"), TEXT("NH 753F"), 10.18, 81, 519, TEXT("A fast river road with a tight final climb.")},
		{TEXT("amba"), TEXT("Amba Ghat"), TEXT("amba"), TEXT("Bhuibawada"), TEXT("Amba Heights"), TEXT("NH 166"), 10.17, 215, 621, TEXT("Bend after bend in a steady rhythm. Made for drifting.")},
		{TEXT("sawantwadi"), TEXT("Sawantwadi City"), TEXT("sawantwadi"), TEXT("Sawantwadi"), TEXT("Amboli Road"), TEXT("NH 548H"), 3.8, 113, 87, TEXT("From Moti Talav through the market to the Amboli Road junction.")},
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
	if (G == TownGhat()) return bDown ? TEXT("To the lake") : TEXT("To the hills");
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
		if (FParse::Param(FCommandLine::Get(),TEXT("rvregion"))) Open(TownGhat(),false,true); else Open(G, bDown);
	}
	return Track;
}

void FRVTrack::Open(int32 G, bool bWantDown, bool bLoop)
{
	FRVTrack& T = Mine();
	const int32 Next = T.Serial + 1;
	const bool bStreets = T.bOpen;
	T = FRVTrack();
	T.Serial = Next;
	T.bOpen = bStreets;
	T.Ghat = Ghats().IsValidIndex(G) ? G : 0;
	T.bRegion = bLoop;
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
		// Keep the mountain sections in original DEM coordinates. Apply the same
		// cuts before reversing either leg of the endurance route.
		int32 First = 0, End = Bytes.Num() / 12;
		if (FCString::Strcmp(Key, TEXT("amboli")) == 0) { First = 1250; End = 6351; }
		if (FCString::Strcmp(Key, TEXT("kumbharli")) == 0) { First = 900; End = 6001; }
		if (FCString::Strcmp(Key, TEXT("varandha")) == 0) { First = 2500; End = 7601; }
		if (FCString::Strcmp(Key, TEXT("karul")) == 0) { First = 575; End = 5675; }
		if (FCString::Strcmp(Key, TEXT("bhuibawada")) == 0) { First = 0; End = 5088; }
		if (FCString::Strcmp(Key, TEXT("tamhini")) == 0) { First = 0; End = 5101; }
		if (FCString::Strcmp(Key, TEXT("amba")) == 0) { First = 1700; End = 6801; }
		if (FCString::Strcmp(Key, TEXT("sawantwadi")) == 0) { First = 0; End = 1901; }
		if (End * 12 > Bytes.Num()) { OutError = TEXT("Incomplete road: ") + Name; return false; }
		for (int32 i = 3 * First; i < 3 * End; i += 3) To.Add(FVector3d(F[i], F[i + 1], F[i + 2]));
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

	if (Town > 0)
	{
		// By the lake: the straight stretch of the main road with the most water beside it.
		double Most = -1;
		for (double Q = 200; Q < Town - 200; Q += 10)
		{
			const double S = bDown ? L - Q : Q, A = Angle(S);
			const FVector2D C = At(S);
			double Wet = 0;
			for (const FVector2D& P : Lake) { const FVector2D D = P - C; const double Far = D.Size(); if (Far < 70 && FMath::Abs(D.X * FMath::Sin(A) + D.Y * FMath::Cos(A)) < 40) Wet += 1; }
			Wet -= FMath::Abs(Bend(S)) * 60 + FMath::Abs(Bend(S + 25)) * 30 + FMath::Abs(Bend(S - 25)) * 30;
			if (Wet > Most) { Most = Wet; Show = S; }
		}
		return;
	}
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
	FRVGhat Source = Info();
	if (bRegion) Source.Key = Source.Ground = TEXT("region");
	if (!ReadRoad(Source, Points, Error)) return;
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
	if (FFileHelper::LoadFileToArray(DemBytes, *(Dir / Source.Ground + TEXT("_dem.bin"))) && DemBytes.Num() > 20)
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
	All.Add({0, Path.Num(), 0, L, 4.9});
	if (FCString::Strcmp(Info().Key, TEXT("sawantwadi")) == 0) LoadTown();
	FindSpot();
	UE_LOG(LogTemp, Display, TEXT("Redline: %s, %.2f km from %d points, DEM %dx%d, title at %.0f m"), *Key(), L / 1000.0, Count, Cols, Rows, Show);
}

const FRVTrack::FSeg& FRVTrack::Segment(double S) const
{
	int32 Lo = 0, Hi = Path.Num();
	if (All.Num()) { const FStreet& R = All[Which(S)]; Lo = R.First; Hi = R.First + R.Num; }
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
	if (Town > 0 && (!bRegion || (X > -1900 && Z > -1600)))
	{
		// Smooth between the points, as export-town.mjs reads it: open ground shows every crease.
		const double GU = FMath::Clamp((X - X0) / Step, 1.0, Cols - 2.001), GV = FMath::Clamp((Z - Z0) / Step, 1.0, Rows - 2.001);
		const int32 GI = FMath::FloorToInt(GU), GJ = FMath::FloorToInt(GV);
		auto Weigh = [](double Q, double* W) { const double M = 1 - Q; W[0] = M * M * M / 6; W[1] = (3 * Q * Q * Q - 6 * Q * Q + 4) / 6; W[2] = (-3 * Q * Q * Q + 3 * Q * Q + 3 * Q + 1) / 6; W[3] = Q * Q * Q / 6; };
		double A[4], B[4], Sum = 0;
		Weigh(GU - GI, A); Weigh(GV - GJ, B);
		for (int32 j = 0; j < 4; ++j)
		{
			const float* Row = &Dem[(GJ + j - 1) * Cols + GI - 1];
			Sum += B[j] * (A[0] * Row[0] + A[1] * Row[1] + A[2] * Row[2] + A[3] * Row[3]);
		}
		return Sum;
	}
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

// ---- the town

void FRVTrack::LoadTown()
{
	FString Text;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / (bRegion ? TEXT("Data/region_town.json") : TEXT("Data/sawantwadi_town.json"))))) { UE_LOG(LogTemp, Error, TEXT("Missing Content/Data/sawantwadi_town.json")); return; }
	TSharedPtr<FJsonObject> O;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), O) || !O.IsValid()) { UE_LOG(LogTemp, Error, TEXT("Could not read sawantwadi_town.json")); return; }
	auto Numbers = [&](const TSharedPtr<FJsonObject>& From, const TCHAR* Name) { TArray<double> Out; for (const auto& V : From->GetArrayField(Name)) Out.Add(V->AsNumber()); return Out; };
	if (bRegion)
	{
		for (const auto& V : O->GetArrayField(TEXT("regions")))
		{
			const auto& H = V->AsObject();
			Hubs.Add({H->GetStringField(TEXT("name")), H->GetNumberField(TEXT("center")), H->GetNumberField(TEXT("pitch")), H->GetNumberField(TEXT("width")), int32(H->GetNumberField(TEXT("first")))});
		}
		for (const auto& V : O->GetArrayField(TEXT("pass")))
		{
			const auto& R = V->AsObject();
			Legs.Add({int32(R->GetNumberField(TEXT("k"))), R->GetNumberField(TEXT("start")), R->GetNumberField(TEXT("end")), R->GetBoolField(TEXT("down"))});
		}
	}
	Town = O->GetNumberField(TEXT("town"));
	Level = O->GetNumberField(TEXT("level"));
	const TArray<double> Mid = Numbers(O, TEXT("middle"));
	Middle = FVector2D(Mid[0], Mid[1]);
	const TArray<double> Rim = Numbers(O, TEXT("lake")), Run = Numbers(O, TEXT("river"));
	for (int32 i = 0; i + 1 < Rim.Num(); i += 2) Lake.Add(FVector2D(Rim[i], Rim[i + 1]));
	for (int32 i = 0; i + 2 < Run.Num(); i += 3) River.Add(FVector(Run[i], Run[i + 1], Run[i + 2]));
	for (const auto& E : O->GetArrayField(TEXT("streets")))
	{
		const TSharedPtr<FJsonObject> R = E->AsObject();
		const TArray<double> Line = Numbers(R, TEXT("line"));
		FStreet Q;
		if(R->HasField(TEXT("district"))) Q.Access=int32(R->GetNumberField(TEXT("district")));
		Q.First = Path.Num(); Q.Base = Apart * All.Num(); Q.Half = R->GetNumberField(TEXT("half"));
		const auto& Shut = R->GetArrayField(TEXT("shut"));
		Q.Shut[0] = Shut[0]->AsBool(); Q.Shut[1] = Shut[1]->AsBool();
		const int32 From = Points.Num();
		for (int32 i = 0; i + 2 < Line.Num(); i += 3) Points.Add(FVector3d(Line[i], Line[i + 1], Line[i + 2]));
		for (int32 i = From; i + 1 < Points.Num(); ++i)
		{
			const FVector3d &P = Points[i], &N = Points[i + 1];
			const double D = FMath::Sqrt(FMath::Square(N.X - P.X) + FMath::Square(N.Y - P.Y));
			if (D < .001) continue;
			Path.Add({P.X, P.Y, FMath::Atan2(N.X - P.X, N.Y - P.Y), Q.Base + Q.Long, D, i});
			Q.Long += D;
		}
		Q.Num = Path.Num() - Q.First;
		if (Q.Num > 0) All.Add(Q);
	}
	for (int32 k = 0; k < All.Num(); ++k)
	{
		const FStreet& R = All[k];
		for (double S = 0; S <= R.Long; S += 4)
		{
			if (k == 0 && Out(S) > Town + 200 && District(S) < 0 && (!bRegion || S<L-350)) continue;
			const FVector2D C = At(R.Base + S);
			const int32 I = FMath::FloorToInt(C.X / 40), J = FMath::FloorToInt(C.Y / 40);
			for (int32 A = I - 1; A <= I + 1; ++A) for (int32 B = J - 1; B <= J + 1; ++B) Grid.FindOrAdd(int64(A) * 1000003 + B).Emplace(k, R.Base + S);
		}
	}
	// Where two streets meet, the corners between them are open.
	for (int32 k = 1; k < All.Num(); ++k) for (int32 End = 0; End < 2; ++End)
	{
		const FVector2D C = At(All[k].Base + (End ? All[k].Long : 0));
		FHits Near;
		Around(C.X, C.Y, Near);
		for (const FHit& H : Near)
			if (H.Street != k && FMath::Abs(H.Side) < All[H.Street].Half + 1 && !Crosses.ContainsByPredicate([&](const FCross& Q) { return FMath::Square(Q.X - C.X) + FMath::Square(Q.Z - C.Y) < 9; })) { Crosses.Add({C.X, C.Y, All[H.Street].Half + All[k].Half * .62 + 1.6}); break; }
	}
	// Streets that run across one another.
	for (int32 k = 1; k < All.Num(); ++k) for (double S = 8; S < All[k].Long - 8; S += 2)
	{
		const FVector2D C = At(All[k].Base + S);
		FHits Near;
		Around(C.X, C.Y, Near);
		for (const FHit& H : Near)
			if (H.Street < k && FMath::Abs(H.Side) < 1.2 && !Crosses.ContainsByPredicate([&](const FCross& Q) { return FMath::Square(Q.X - C.X) + FMath::Square(Q.Z - C.Y) < 100; })) Crosses.Add({C.X, C.Y, All[H.Street].Half + All[k].Half * .62 + 1.6});
	}
	UE_LOG(LogTemp, Display, TEXT("Redline: Sawantwadi, %d streets, %d crossings, %.0f m of the main road"), All.Num() - 1, Crosses.Num(), Town);
}

bool FRVTrack::Project(int32 k, double X, double Z, double Near, double& OutS, double& OutSide) const
{
	const FStreet& R = All[k];
	double S = Near;
	for (int32 i = 0; i < 4; ++i)
	{
		const FVector2D C = At(FMath::Clamp(S, R.Base, R.Base + R.Long));
		const double A = Angle(FMath::Clamp(S, R.Base, R.Base + R.Long));
		S = FMath::Clamp(S, R.Base, R.Base + R.Long) + RV::ClampAbs((X - C.X) * FMath::Sin(A) + (Z - C.Y) * FMath::Cos(A), 6);
	}
	OutS = S;
	const double In = FMath::Clamp(S, R.Base, R.Base + R.Long), A = Angle(In);
	const FVector2D C = At(In);
	OutSide = (X - C.X) * FMath::Cos(A) - (Z - C.Y) * FMath::Sin(A);
	return S >= R.Base - .5 && S <= R.Base + R.Long + .5;
}

void FRVTrack::Around(double X, double Z, FHits& Result) const
{
	Result.Reset();
	const TArray<TPair<int32, double>>* List = Grid.Find(int64(FMath::FloorToInt(X / 40)) * 1000003 + FMath::FloorToInt(Z / 40));
	if (!List) return;
	// The points of one street follow one another, so the nearest of each is found in one pass.
	int32 k = -1; double Best = 1e18, S = 0;
	auto Close = [&]()
	{
		if (k < 0 || Best > 28 * 28) return;
		FHit H{k, 0, 0, false};
		if (Project(k, X, Z, S, H.S, H.Side)) Result.Add(H);
		else
		{
			// Beyond an end: how far off it is counts as well.
			const double In = FMath::Clamp(H.S, All[k].Base, All[k].Base + All[k].Long);
			H.Side = (H.Side < 0 ? -1 : 1) * FVector2D::Distance(At(In), FVector2D(X, Z)); // Project steps at most 6 m past an end
			H.S = In; H.bPast = true;
			Result.Add(H); // also right on the end, or its height would drop out at once
		}
	};
	for (const TPair<int32, double>& E : *List)
	{
		if (E.Key != k) { Close(); k = E.Key; Best = 1e18; }
		const FVector2D C = At(E.Value);
		const double D = FMath::Square(C.X - X) + FMath::Square(C.Y - Z);
		if (D < Best) { Best = D; S = E.Value; }
	}
	Close();
}

double FRVTrack::Surface(double X, double Z, double Other) const
{
	FHits Near;
	Around(X, Z, Near);
	double Sum = 0, Weight = 0;
	for (const FHit& H : Near)
	{
		const double W = (H.Street ? 1 : 4) * FMath::Square(1 - RV::Smoothstep(1, All[H.Street].Half + 5, FMath::Abs(H.Side)));
		Sum += W * Height(H.S); Weight += W;
	}
	return Weight > 1e-6 ? Sum / Weight : Other;
}

// Where the landmarks of town.rvc stand.
const TArray<FRVPlace>& FRVTrack::Places()
{
	static const TArray<FRVPlace> List = {
		{TEXT("Moti Talav"), TEXT("The lake in the middle of the town, with the main road along its shore."), -205, 640},
		{TEXT("Palace and Lester Gate"), TEXT("The royal palace of Sawantwadi stands behind its old gate."), -418.15, 704.07},
		{TEXT("ST bus stand"), TEXT("Red buses, rickshaws and busy shops all round."), -211.96, 1099.11},
		{TEXT("Chitar Ali"), TEXT("The lane of the wooden toy makers."), -38.81, 803.73},
		{TEXT("Market"), TEXT("Ubha Bazaar: narrow streets, stalls and Marathi signs."), -27.31, 852.73},
		{TEXT("Atmeshwar temple"), TEXT("A quiet corner on the west side of the town."), 357.8, 1180.6},
		{TEXT("Petrol pump"), TEXT("At the north end, where the lanes turn into open country."), 190.4, 1555.6},
		{TEXT("College"), TEXT("On the main road, with the lake across from it."), -199.74, 491.88},
		{TEXT("Shiv Udyan garden"), TEXT("The town garden under its palms."), -236.02, 189.74},
		{TEXT("Old jail"), TEXT("The district jail and the lanes behind it."), -355.13, 13.8},
		{TEXT("Gymkhana ground"), TEXT("The sports ground on the way out of the town."), -566.22, 1315.24},
		{TEXT("Road to Amboli"), TEXT("The last houses. Go straight on for the ghat, or turn round for the town."), -960, 1375}};
	return List;
}

int32 FRVTrack::TownGhat() { static const int32 G = Find(TEXT("sawantwadi")); return G; }

const TArray<TArray<FVector2D>>& FRVTrack::Plan()
{
	static TArray<TArray<FVector2D>> Lines;
	if (Lines.Num()) return Lines;
	FString Text;
	TSharedPtr<FJsonObject> O;
	TArray<FVector2D>& Road = Lines.AddDefaulted_GetRef();
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Data/sawantwadi_town.json"))) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), O) || !O.IsValid()) return Lines;
	double Far = 0;
	const TArray<FVector>& Whole = Shape(TownGhat());
	for (int32 i = 0; i < Whole.Num() && Far < O->GetNumberField(TEXT("town")); ++i) { Road.Add(FVector2D(Whole[i].X, Whole[i].Y)); if (i) Far += FVector2D::Distance(Road[i], Road[i - 1]); }
	auto Read = [&](const TArray<TSharedPtr<FJsonValue>>& From, int32 Each, int32 Skip)
	{
		TArray<FVector2D>& Out = Lines.AddDefaulted_GetRef();
		const int32 Num = From.Num() / Each;
		for (int32 i = 0; i < Num; ++i) if (i % Skip == 0 || i == Num - 1) Out.Add(FVector2D(From[i * Each]->AsNumber(), From[i * Each + 1]->AsNumber()));
	};
	for (const auto& E : O->GetArrayField(TEXT("streets"))) Read(E->AsObject()->GetArrayField(TEXT("line")), 3, 6);
	Read(O->GetArrayField(TEXT("lake")), 2, 1);
	if (Lines.Last().Num()) { const FVector2D First = Lines.Last()[0]; Lines.Last().Add(First); }
	return Lines;
}

bool FRVTrack::Beside(int32 Place, double& OutS, bool& bBack) const
{
	if (Town <= 0 || !Places().IsValidIndex(Place)) return false;
	const FVector2D Goal(Places()[Place].X, Places()[Place].Z);
	int32 On = 0; double Best = 1e18, S = 0;
	for (int32 k = 0; k < All.Num(); ++k) for (double Q = 0; Q <= All[k].Long; Q += 2)
	{
		if(All[k].Access!=-2) break; // spawn on the approach rather than against the forecourt stop
		const double Where = All[k].Base + Q;
		if (k == 0 && Out(Where) > Town) continue;
		if (const double D = FVector2D::DistSquared(At(Where), Goal); D < Best) { Best = D; On = k; S = Where; }
	}
	// Towards the open end; with both open, where there is more road ahead. On the main road, towards the ghat.
	const FStreet& R = All[On];
	const double Before = S - R.Base, After = R.Base + R.Long - S;
	bBack = On == 0 ? bDown : R.Shut[0] != R.Shut[1] ? R.Shut[1] : Before > After;
	const double Edge = FMath::Min(12.0, R.Long / 2);
	// The further off it stands, the earlier the start, so that it is in the picture.
	const double Early = FMath::Clamp(FMath::Sqrt(Best) * 1.5, 26.0, 75.0);
	OutS = FMath::Clamp(S + (bBack ? Early : -Early), R.Base + Edge, R.Base + R.Long - Edge);
	return true;
}

bool FRVTrack::MainAt(double X, double Z, double& OutS, double& OutSide) const
{
	FHits Near;
	Around(X, Z, Near);
	for (const FHit& H : Near) if (H.Street == 0) { OutS = H.S; OutSide = H.Side; return true; }
	return false;
}
// The one continuous Free Roam centreline is always stored clockwise.
// Reverse spawns face back along that same road.
int32 FRVTrack::District(double S) const
{
	if (!bRegion) return -1;
	if(IsStreet(S) && All[Which(S)].Access!=-2) return All[Which(S)].Access;
	for (int32 I=0; I<Hubs.Num(); ++I)
	{
		const FHub& H=Hubs[I];
		if (IsStreet(S) ? (Which(S)>=H.First && Which(S)<H.First+14) : FMath::Abs(S-H.Centre)<505.) return I;
	}
	return -1;
}

double FRVTrack::Spawn(int32 Index, bool Down, bool& Reverse) const
{
	if (Index==5) { Index=Down ? 4 : 3; Down=false; }
	for (const auto& R : Legs) if (Index==R.Index)
	{
		Reverse = Down!=R.Down;
		return Reverse ? R.End-6 : R.Start+6;
	}
	Reverse=false;
	return 6;
}

FString FRVTrack::RegionLabel(double S,double Heading) const
{
	const int32 D=District(S);
	if (D>=0) return Hubs[D].Name;
	if (InTown(S)) return TEXT("Sawantwadi");
	const bool Back=FMath::Cos(Heading-Angle(S))<0;
	for (const auto& R:Legs) if (S>=R.Start && S<=R.End)
	{
		const auto& Road=Ghats()[R.Index];
		return FString(Road.Name)+TEXT("   /   ")+(Back!=R.Down ? Road.Foot : Road.Top);
	}
	const FHub* Next=nullptr;
	double Dist=Back ? S : L-S;
	for (const auto& H:Hubs)
	{
		const double Gap=(H.Centre-S)*(Back ? -1 : 1);
		if (Gap>0 && Gap<Dist) { Dist=Gap; Next=&H; }
	}
	return FString::Printf(TEXT("%s   %.1f km"),Next ? *Next->Name : TEXT("Sawantwadi"),Dist/1000);
}
