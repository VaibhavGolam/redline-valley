#include "RVWorld.h"
#include "RVTrack.h"
#include "RVMesh.h"
#include "Async/ParallelFor.h"
#include "Components/StaticMeshComponent.h"

using namespace RV;

// Sawantwadi's ground, streets, lake and river. The buildings and people are in RVTownLife.cpp.

namespace
{
	FLinearColor Hex(uint32 H) { return FLinearColor(FColor((H >> 16) & 255, (H >> 8) & 255, H & 255)); }

	// Metres from the lake's edge: more than zero on the water.
	double InLake(const TArray<FVector2D>& Rim, double X, double Z)
	{
		double Best = 1e18; bool bIn = false;
		for (int32 i = 0, j = Rim.Num() - 1; i < Rim.Num(); j = i++)
		{
			const FVector2D A = Rim[j], B = Rim[i], D = B - A, Q = FVector2D(X, Z) - A;
			const double T = FMath::Clamp((Q | D) / FMath::Max(1e-9, D.SizeSquared()), 0.0, 1.0);
			Best = FMath::Min(Best, (Q - D * T).SizeSquared());
			if ((B.Y > Z) != (A.Y > Z) && X < (A.X - B.X) * (Z - B.Y) / (A.Y - B.Y) + B.X) bIn = !bIn;
		}
		return FMath::Sqrt(Best) * (bIn ? 1 : -1);
	}
	double ToRiver(const TArray<FVector>& Line, double X, double Z, double& Y)
	{
		double Best = 1e18;
		for (int32 i = 0; i + 1 < Line.Num(); ++i)
		{
			const FVector2D A(Line[i].X, Line[i].Y), D(Line[i + 1].X - A.X, Line[i + 1].Y - A.Y), Q = FVector2D(X, Z) - A;
			const double T = FMath::Clamp((Q | D) / FMath::Max(1e-9, D.SizeSquared()), 0.0, 1.0), Far = (Q - D * T).SizeSquared();
			if (Far < Best) { Best = Far; Y = FMath::Lerp(Line[i].Z, Line[i + 1].Z, T); }
		}
		return FMath::Sqrt(Best);
	}
}

// 1 in the town, 0 on the open road and the ghat, passing smoothly from one to the other.
double ARVWorld::TownShare(double X, double Z) const
{
	const FRVTrack& T = FRVTrack::Get();
	if (T.Town <= 0) return 0;
	FRVTrack::FHits Near;
	T.Around(X, Z, Near);
	double Share = 0;
	for (const FRVTrack::FHit& H : Near) Share = FMath::Max(Share, (H.Street || T.District(H.S)>=0 || (T.bRegion && H.S>T.Length()-300)) ? 1.0 : 1 - Smoothstep(T.Town - 70, T.Town, T.Out(H.S)));
	return Share;
}

bool ARVWorld::OnWater(double X, double Z, double Margin) const
{
	const FRVTrack& T = FRVTrack::Get();
	if (T.Town <= 0) return false;
	if (LakeBox.IsInside(FVector2D(X, Z)) && InLake(T.Lake, X, Z) > -Margin) return true;
	double Y;
	return RiverBox.IsInside(FVector2D(X, Z)) && ToRiver(T.River, X, Z, Y) < 4 + Margin;
}

// One gentle surface through the heights of all streets around, going over into the open country.
// bLow: under the tarmac and the water it lies lower, so the two never fight.
double ARVWorld::TownGround(double X, double Z, bool bLow) const
{
	const FRVTrack& T = FRVTrack::Get();
	double H = T.Terrain(X, Z), Close = 1e9;
	FRVTrack::FHits Near;
	T.Around(X, Z, Near);
	double Sum = 0, Weight = 0;
	for (const FRVTrack::FHit& Q : Near)
	{
		const double D = FMath::Max(0.0, FMath::Abs(Q.Side) - T.Half(Q.S)), W = 1 / FMath::Cube(D + 1.5);
		Sum += W * T.Height(Q.S); Weight += W; Close = FMath::Min(Close, FMath::Abs(Q.Side) - T.Half(Q.S));
	}
	if (Weight > 0) H = FMath::Lerp(Close < 1.5 ? T.Surface(X, Z, Sum / Weight) : Sum / Weight, H, Smoothstep(6, 46, Close)) - .06;
	// Level under the buildings, easing out into the ground around them.
	if (double Floor = 0, D = Built(X, Z, &Floor); D < 7) H = FMath::Lerp(H, Floor - .03, (1 - Smoothstep(.3, 7, D)) * Smoothstep(1.2, 3.2, Close));
	if (LakeBox.IsInside(FVector2D(X, Z)))
	{
		const double In = InLake(T.Lake, X, Z);
		H = FMath::Max(H, T.Level + .85 * Smoothstep(-24, -8, In));
		if (bLow) H = FMath::Lerp(H, T.Level - 1.1 - FMath::Clamp(In * .12, 0.0, 1.6), Smoothstep(-2.7, -.2, In));
	}
	if (RiverBox.IsInside(FVector2D(X, Z)))
	{
		double Y = 0;
		const double Far = ToRiver(T.River, X, Z, Y), Bed = Y - .9 + FMath::Max(0.0, Far - 3) * .62;
		if (Bed < H) H = FMath::Lerp(Bed, H, Smoothstep(9, 17, Far));
	}
	if (bLow) H -= .55 * (1 - Smoothstep(1.3, 3.3, Close));
	return H;
}

void ARVWorld::MeasureTown()
{
	const FRVTrack& T = FRVTrack::Get();
	LakeBox = RiverBox = FBox2D(ForceInit);
	for (const FVector2D& P : T.Lake) LakeBox += P;
	for (const FVector& P : T.River) RiverBox += FVector2D(P.X, P.Y);
	if (LakeBox.bIsValid) LakeBox = LakeBox.ExpandBy(26);
	if (RiverBox.bIsValid) RiverBox = RiverBox.ExpandBy(18);
}

void ARVWorld::BuildTown()
{
	const FRVTrack& T = FRVTrack::Get();
	if (T.Town <= 0) return;
	const TArray<FRVTrack::FStreet>& Streets = T.Streets();
	LakeMat = RVMaterials::Get(TEXT("M_RV_Lake"));

	// Is a point beside street k on the tarmac of another one, or on an open crossing?
	auto Paved = [&](int32 k, double X, double Z, double More)
	{
		FRVTrack::FHits Near;
		T.Around(X, Z, Near);
		for (const FRVTrack::FHit& H : Near) if (H.Street != k && !H.bPast && FMath::Abs(H.Side) < T.Half(H.S) + More) return true;
		for (const FRVTrack::FCross& Q : T.Crossings()) if (FMath::Square(Q.X - X) + FMath::Square(Q.Z - Z) < FMath::Square(Q.R + More - .4)) return true;
		return false;
	};
	auto Over = [&](double X, double Z) { double Y = 0; return RiverBox.IsInside(FVector2D(X, Z)) && ToRiver(T.River, X, Z, Y) < 8.5; };

	// Reuse the street renderer on urban intervals of the main road.
	for (int32 Batch = -T.Hubs.Num() - int32(T.bRegion); Batch < Streets.Num(); ++Batch)
	{
		const int32 k = FMath::Max(0,Batch);
		const FRVTrack::FStreet& R = Streets[k];
		double From = 0, To = R.Long;
		if (Batch < 0)
		{
			if (-Batch > T.Hubs.Num()) { From = T.Town + 160*FMath::FloorToDouble((T.Length()-T.Town-150)/160); To = T.Length(); }
			else
			{
				const double Centre = T.Hubs[-Batch-1].Centre;
				From = T.Town + 160*FMath::FloorToDouble((Centre-360-T.Town)/160);
				To = T.Town + 160*FMath::CeilToDouble((Centre+360-T.Town)/160);
			}
		}
		else if (k == 0) { From = T.bDown ? T.Length() - T.Town : T.bRegion ? 0 : -44; To = T.bDown ? T.Length() + 44 : T.Town; }
		else { From = R.Shut[0] ? -26 : 0; To = R.Long + (R.Shut[1] && R.Access==-2 ? 26 : 0); }
		const int32 Chunks = FMath::Max(1, FMath::RoundToInt32((To - From) / 120));
		for (int32 c = 0; c < Chunks; ++c)
		{
			const double S0 = R.Base + FMath::Lerp(From, To, double(c) / Chunks), S1 = R.Base + FMath::Lerp(From, To, double(c + 1) / Chunks);
			const int32 N = FMath::Max(2, FMath::CeilToInt32((S1 - S0) / 2));
			const double Gap = (S1 - S0) / N, Half = R.Half, MidS = (S0 + S1) / 2, Phase = 9 * FMath::FloorToDouble(MidS / 9);
			const FVector2D MidC = T.At(MidS);
			const FVector Origin = ToUE(MidC.X, T.Height(MidS), MidC.Y);
			FRVMeshBuilder Road, Ground, Concrete, Props;
			struct FRow { FVector2D C; double A, S, Y; bool bOver; };
			TArray<FRow> Rows;
			for (int32 n = 0; n <= N; ++n) { const double S = S0 + n * Gap; const FVector2D C = T.At(S); Rows.Add({C, T.Angle(S), S, T.Height(S), Over(C.X, C.Y)}); }
			auto Spot = [&](const FRow& Q, double U) { return FVector2D(Q.C.X + FMath::Cos(Q.A) * U, Q.C.Y - FMath::Sin(Q.A) * U); };
			auto Put = [&](const FVector2D& Q, double Y) { return ToUE(Q.X, Y, Q.Y) - Origin; };

			static const double Across[] = {1, .54, 0, -.54, -1};
			for (const FRow& Q : Rows)
			{
				const float Solid = float(Smoothstep(.2, .26, FMath::Max3(FMath::Abs(T.Bend(Q.S)), FMath::Abs(T.Bend(Q.S + 14)), FMath::Abs(T.Bend(Q.S - 14)))));
				for (const double Part : Across)
				{
					const double U = Part * Half;
					const FVector2D X = Spot(Q, U), Dx = Spot(Q, U + .8), Fx = X + FVector2D(FMath::Sin(Q.A), FMath::Cos(Q.A)) * .8;
					const double Y = T.Surface(X.X, X.Y, Q.Y);
					FVector Up = FVector::CrossProduct(ToUE(Fx.X - X.X, T.Surface(Fx.X, Fx.Y, Y) - Y, Fx.Y - X.Y), ToUE(Dx.X - X.X, T.Surface(Dx.X, Dx.Y, Y) - Y, Dx.Y - X.Y)).GetSafeNormal();
					if (Up.Z < 0) Up = -Up;
					// No lines and no dust where another street opens into this one.
					const bool bMouth = FMath::Abs(Part) > .5 && Paved(k, X.X, X.Y, .5);
					Road.AddRaw(Put(X, Y + .035 * (1 - FMath::Abs(Part)) - (k>=51 ? 1+(k-51)%14 : k)*.0015), Up, Solid, 0, k || bMouth ? 1 : 0, 1);
					Road.UV.Add(FVector2D(Part * (bMouth ? 3.3 : 4.9), Q.S - Phase));
				}
			}
			for (int32 n = 0; n < N; ++n) for (int32 j = 0; j < 4; ++j) Road.QuadAuto(n * 5 + j, n * 5 + j + 1, (n + 1) * 5 + j + 1, (n + 1) * 5 + j);

			for (int32 Side = -1; Side <= 1; Side += 2)
			{
				// Beaten earth beside the tarmac, a covered drain, and the ground behind it.
				static const double Lat[] = {-.12, .35, .85, 1.5, 1.52, 3.6};
				constexpr int32 NL = UE_ARRAY_COUNT(Lat);
				TArray<FVector> Pos; TArray<bool> Cut; TArray<double> Low;
				for (const FRow& Q : Rows) for (int32 j = 0; j < NL; ++j)
				{
					const FVector2D X = Spot(Q, Side * (Half + Lat[j]));
					const double Road0 = T.Surface(X.X, X.Y, Q.Y), Free = TownGround(X.X, X.Y, false);
					const bool bCut = j > 0 && Paved(k, X.X, X.Y, j > 3 ? .1 : .15);
					double Y = j == 0 ? Road0 - .012 - (k>=51 ? 1+(k-51)%14 : k)*.0015 : j < 4 ? Road0 - .03 - .03 * j : Free + (j == 5 ? .02 : .03);
					if (Q.bOver && j > 3) Y = Road0 - .1;
					if (bCut) Y = FMath::Min(Y, Road0 - .3);
					Pos.Add(Put(X, Y)); Cut.Add(bCut); Low.Add(Road0);
				}
				TArray<int32> Idx;
				for (int32 n = 0; n <= N; ++n) for (int32 j = 0; j < NL; ++j)
				{
					const FVector &A0 = Pos[FMath::Max(0, n - 1) * NL + j], &A1 = Pos[FMath::Min(N, n + 1) * NL + j], &L0 = Pos[n * NL + FMath::Max(0, j - 1)], &L1 = Pos[n * NL + FMath::Min(NL - 1, j + 1)];
					FVector Nrm = FVector::CrossProduct(A1 - A0, L1 - L0).GetSafeNormal();
					if (Nrm.Z < 0) Nrm = -Nrm;
					Idx.Add(Ground.AddRaw(Pos[n * NL + j], Nrm, 0, 0, j < 3 ? .62f : j < 5 ? .48f : .36f, 1));
				}
				for (int32 n = 0; n < N; ++n) for (int32 j = 0; j + 1 < NL; ++j)
				{
					if (Cut[n * NL + j + 1] && Cut[(n + 1) * NL + j + 1]) continue;
					if (Rows[n].bOver && Rows[n + 1].bOver && j > 3) continue;
					Ground.QuadAuto(Idx[n * NL + j], Idx[(n + 1) * NL + j], Idx[(n + 1) * NL + j + 1], Idx[n * NL + j + 1]);
				}
				// The drain's slabs, or the wall of the bridge.
				for (int32 n = 0; n < N; ++n)
				{
					if (Cut[n * NL + 2] || Cut[(n + 1) * NL + 2] || Cut[n * NL + 3] || Cut[(n + 1) * NL + 3]) continue;
					const bool bBridge = Rows[n].bOver && Rows[n + 1].bOver;
					const double In = Half + .85, Deep = bBridge ? .32 : .62, Up = bBridge ? .95 : .13, Down = bBridge ? -1.5 : -.35;
					const double Y0 = Low[n * NL + 2], Y1 = Low[(n + 1) * NL + 2];
					auto At = [&](int32 e, double U, double H) { const FVector2D X = Spot(Rows[n + e], Side * U); return Put(X, (e ? Y1 : Y0) + H); };
					const float Old = .56f + .22f * FMath::Frac(FMath::Sin(float(n * 7 + k * 13 + Side)) * 43.7f);
					const FLinearColor Col = bBridge ? FLinearColor(.86f, .85f, .8f) : FLinearColor(Old, Old * .985f, Old * .97f);
					auto Face = [&](double U0, double H0, double U1, double H1, const FVector& Way)
					{
						const FVector A = At(0, U0, H0), B = At(1, U0, H0), C = At(1, U1, H1), D = At(0, U1, H1);
						FVector Nrm = FVector::CrossProduct(B - A, D - A).GetSafeNormal();
						if (FVector::DotProduct(Nrm, Way) < 0) Nrm = -Nrm;
						const int32 a = Concrete.Add(A, Nrm, Col), b = Concrete.Add(B, Nrm, Col), d = Concrete.Add(C, Nrm, Col), e = Concrete.Add(D, Nrm, Col);
						Concrete.Quad(a, b, d, e, Nrm);
					};
					const FVector Away = At(0, In + 1, 0) - At(0, In, 0);
					Face(In, Down, In, Up, -Away); Face(In, Up, In + Deep, Up, FVector::UpVector); Face(In + Deep, Up, In + Deep, Down, Away);
				}
			}

			// Small road details live in the existing 120 m batches. Follow the
			// crown and grade rather than projecting a flat decal across a hill.
			if(FVector2D::Distance(MidC,{-180,805})<1150)
			{
				auto Mark=[&](double S,double U,double L,double Width,uint32 Tint,double Raise)
				{
					const int32 Begin=Props.V.Num();
					for(double D:{-1.,1.}) for(double Side:{-1.,1.})
					{
						const double A=T.Angle(S+D*L*.5), Off=U+Side*Width*.5;
						const auto C=T.At(S+D*L*.5)+FVector2D(FMath::Cos(A),-FMath::Sin(A))*Off;
						const double H=T.Surface(C.X,C.Y,T.Height(S+D*L*.5))+.035*(1-FMath::Abs(Off)/Half)-(k>=51 ? 1+(k-51)%14 : k)*.0015;
						Props.Add(Put(C,H+Raise),FVector::UpVector,Hex(Tint));
					}
					Props.Quad(Begin,Begin+1,Begin+3,Begin+2,FVector::UpVector);
				};
				for(int32 J=5;J<N-4;J+=16)
				{
					const auto& Q=Rows[J];
					if(Q.bOver || Paved(k,Q.C.X,Q.C.Y,4)) continue;
					const double Side=(J/16+c)%2 ? 1 : -1;
					if((J/16+c+k)%3==0)
					{
						const double U=Side*Half*.52;
						Mark(Q.S,U,1.65,.95,0x414342,.014);
						Mark(Q.S+.1,U+.21,1.12,.73,0x464645,.017);
						const auto X=Spot(Q,U);
						const FVector Centre=Put(X,T.Surface(X.X,X.Y,Q.Y)+.043-(k>=51 ? 1+(k-51)%14 : k)*.0015);
						Props.Prism(Centre-FVector(0,0,4),34,4,14,Hex(0x242524));
						Props.Prism(Centre,29,1,14,Hex(0x50514b));
					}
					const double Edge=Side*(Half-.28);
					Mark(Q.S,Edge,.91,.38,0x252628,.017);
					for(int32 I=-3;I<=3;++I) Mark(Q.S+I*.11,Edge,.035,.35,0x797b75,.022);
				}
				if(!k)
				{
					TArray<double,TInlineAllocator<20>> Strips={570.,999.,1285.,1752.,2110.};
					for (const auto& H:T.Hubs) for(double Side:{-1.,1.}) Strips.Add(H.Centre+Side*H.Pitch*.5);
					for(double Z:Strips)
					{
						const double S=T.Out(Z);
						if(S<S0 || S>=S1) continue;
						for(int32 I=-5;I<=5;++I) Mark(S,I*.8,2.65,.41,0xdcd5be,.022);
						for(int32 Side:{-1,1}) Mark(S-Side*3.2,Side*Half*.5,.24,Half-.55,0xe7e1cf,.02);
					}
				}
			}

			// A closed end: striped boards across the road.
			for (int32 End = 0; End < 2; ++End)
			{
				const bool bMain = !T.bRegion && k == 0 && (T.bDown ? c == Chunks - 1 && End : c == 0 && !End);
				if(R.Access!=-2) continue;
				if (!bMain && !(R.Shut[End] && k && c == (End ? Chunks - 1 : 0))) continue;
				const double S = R.Base + (End ? R.Long + .4 : -.4), A = T.Angle(S), Y = T.Height(S);
				const FVector2D C = T.At(S);
				const FRotator Rot(0, YawDeg(A), 0);
				for (double U = -Half + .9; U < Half; U += 2.1)
				{
					const FVector Foot = ToUE(C.X + FMath::Cos(A) * U, Y, C.Y - FMath::Sin(A) * U) - Origin;
					for (int32 h = 0; h < 2; ++h) for (int32 b = 0; b < 6; ++b)
						Props.Box(FTransform(Rot, Foot + FVector(0, 0, 52 + h * 40) + Rot.RotateVector(FVector(0, (b - 2.5) * 31, 0))), FVector(4, 31, 22), (b + h) % 2 ? Hex(0xe8e4da) : Hex(0xc4281f));
					for (int32 s = -1; s <= 1; s += 2) for (int32 f = -1; f <= 1; f += 2) Props.Box(FTransform(FRotator(f * 14, Rot.Yaw, 0), Foot + Rot.RotateVector(FVector(-f * 13, s * 78, 52))), FVector(5, 6, 112), Hex(0x3a3d40));
				}
			}
			NewPiece(Origin, false, {{&Road, RoadMat}});
			NewPiece(Origin, false, {{&Ground, LandMat}});
			NewPiece(Origin, true, {{&Concrete, ConcreteMat}, {&Props, PropMat}});
		}
	}

	// Open crossings: the corners between the streets are tarmac too, with a kerb round the outside.
	for (int32 q = 0; q < T.Crossings().Num(); ++q)
	{
		const FRVTrack::FCross& Q = T.Crossings()[q];
		const FVector Origin = ToUE(Q.X, T.Surface(Q.X, Q.Z, 0), Q.Z);
		FRVMeshBuilder Road, Concrete;
		constexpr int32 Around = 40, Rings = 6;
		auto Point = [&](double R, int32 a) { const double W = a * UE_DOUBLE_PI * 2 / Around; return FVector2D(Q.X + FMath::Sin(W) * R, Q.Z + FMath::Cos(W) * R); };
		const double Mid = T.Surface(Q.X, Q.Z, 0);
		for (int32 r = 0; r <= Rings; ++r) for (int32 a = 0; a <= Around; ++a)
		{
			const FVector2D X = Point((Q.R + .5) * r / Rings, a);
			const double Y = T.Surface(X.X, X.Y, Mid), Yx = T.Surface(X.X + .8, X.Y, Y), Yz = T.Surface(X.X, X.Y + .8, Y);
			Road.AddRaw(ToUE(X.X, Y - .02 - .085, X.Y) + FVector(0, 0, 8.5 * (r < Rings)) - Origin, FVector((Y - Yx) / .8, (Y - Yz) / .8, 1).GetSafeNormal(), 0, 0, 1, 1);
			Road.UV.Add(FVector2D(5.0 * r / Rings, a * .4));
		}
		for (int32 r = 0; r < Rings; ++r) for (int32 a = 0; a < Around; ++a) { const int32 W = Around + 1; Road.QuadAuto(r * W + a, r * W + a + 1, (r + 1) * W + a + 1, (r + 1) * W + a); }
		for (int32 a = 0; a < Around; ++a)
		{
			const FVector2D A = Point(Q.R + .1, a), B = Point(Q.R + .1, a + 1), A2 = Point(Q.R + .7, a), B2 = Point(Q.R + .7, a + 1), M = Point(Q.R + .4, a);
			auto Busy = [&](const FVector2D& X) { FRVTrack::FHits Near; T.Around(X.X, X.Y, Near); for (const FRVTrack::FHit& H : Near) if (!H.bPast && FMath::Abs(H.Side) < T.Half(H.S) + .8) return true; for (int32 o = 0; o < T.Crossings().Num(); ++o) if (o != q && FMath::Square(T.Crossings()[o].X - X.X) + FMath::Square(T.Crossings()[o].Z - X.Y) < FMath::Square(T.Crossings()[o].R)) return true; return false; };
			if (Busy(A) || Busy(B) || Busy(M) || Over(M.X, M.Y)) continue;
			const FLinearColor Col(.68f, .67f, .65f);
			auto P = [&](const FVector2D& X, double H) { return ToUE(X.X, T.Surface(X.X, X.Y, Mid) + H, X.Y) - Origin; };
			auto Face = [&](const FVector& V0, const FVector& V1, const FVector& V2, const FVector& V3, const FVector& Way) { FVector Nrm = FVector::CrossProduct(V1 - V0, V3 - V0).GetSafeNormal(); if ((Nrm | Way) < 0) Nrm = -Nrm; const int32 i0 = Concrete.Add(V0, Nrm, Col), i1 = Concrete.Add(V1, Nrm, Col), i2 = Concrete.Add(V2, Nrm, Col), i3 = Concrete.Add(V3, Nrm, Col); Concrete.Quad(i0, i1, i2, i3, Nrm); };
			const FVector Away = P(A2, 0) - P(A, 0);
			Face(P(A, -.3), P(B, -.3), P(B, .13), P(A, .13), -Away); Face(P(A, .13), P(B, .13), P(B2, .13), P(A2, .13), FVector::UpVector); Face(P(A2, .13), P(B2, .13), P(B2, -.5), P(A2, -.5), Away);
		}
		NewPiece(Origin, false, {{&Road, RoadMat}});
		NewPiece(Origin, false, {{&Concrete, ConcreteMat}});
	}

	// One batched skyline piece per town. Local +Y faces the high street.
	for(int32 I=0;I<T.Hubs.Num();++I)
	{
		const auto& H=T.Hubs[I];
		const double S=H.Centre+H.Pitch*.5, A=T.Angle(S);
		const auto Pos=T.At(S)-FVector2D(-FMath::Cos(A),FMath::Sin(A))*23.;
		const FVector Origin=ToUE(Pos.X,TownGround(Pos.X,Pos.Y,false),Pos.Y);
		const FQuat Heading=FVector(FMath::Sin(A),FMath::Cos(A),0).Rotation().Quaternion();
		FRVMeshBuilder Site;
		const uint32 Ivory=0xffebbc,Iron=0x253b46,Tile=0xb94729,Ochre=0xf3a429,Sea=0x167e88;
		auto Part=[&](double X,double Y,double Z,double W,double D,double Tall,uint32 Tint,double Tilt=0.)
		{
			Site.Box(FTransform(Heading*FRotator(Tilt,0,0).Quaternion(),Heading.RotateVector(FVector(X,Y,Z)*100.)),FVector(W,D,Tall)*100.,Hex(Tint));
		};
		Part(0,0,-.25,30,22,1,0x807366);
		if(I==0) // Motor court and striped route pylon
		{
			for(int J=-1;J<=1;++J) { Part(J*9,0,3,.6,.6,6,Iron); Part(J*9,1,1.1,1.2,1,2,Sea); Part(J*9,1.52,1.5,.85,.05,.5,Ivory); }
			Part(0,0,6,26,10,.65,Sea); Part(0,0,6.48,26,10,.31,Ochre);
			Part(-13,7,6,1,1,12,Iron); for(int J=0;J<3;++J) Part(-13,7,10+1.4*J,4,1.3,1.2,J==2?Ochre:Sea);
		}
		if(I==1) // Hilltop timber gallery
		{
			for(int X:{-1,1}) for(int Y:{-1,1}) Part(X*3,Y*3,8,.55,.55,16,0x663923);
			for(int J=1;J<=3;++J) { Part(0,0,4*J,9,9,.45,Tile); for(int K:{-1,1}) Part(0,K*3,4*J-2,7.3,.21,.27,Ivory,K*30); }
			Part(0,0,14,7,7,3.4,Sea);
			for(int J=0;J<10;++J) Part(0,0,16+J*.32,11-J,11-J,.35,Tile);
		}
		if(I==2) // Stepped shrine towers
		{
			Part(0,0,2.2,21,10,4.4,Ochre);
			for(int J=-1;J<=1;++J)
			{
				Part(J*7,5.1,2,2.4,.3,4,Iron);
				const double Step=J==0?.86:.48;
				for(int K=0;K<13;++K) Part(J*7,0,4.5+K*Step,7-K*.49,7-K*.49,Step,K%3==0?Ivory:Tile);
				Part(J*7,0,5+13*Step,.16,.16,3,Iron); Part(J*7+1,0,6+13*Step,2,.12,.9,Ochre);
			}
		}
		if(I==3) // Intercity coach bays
		{
			for(int J=-2;J<=2;++J)
			{
				Part(J*6,0,3,.36,.5,6,Iron); Part(J*6,0,6.3,5.8,17,.45,J%2?Tile:Ivory);
				Part(J*6,7,5.4,3,.2,1.1,Sea); Part(J*6,-4,1,4,1,1,Ochre);
			}
		}
		if(I==4) // Clock market
		{
			Part(0,0,9,5,5,18,Tile);
			for(int J=0;J<5;++J) Part(0,0,4*J,6,6,.55,Ivory);
			for(int K:{-1,1}) {
				Part(0,K*2.6,13.8,3.8,.2,3.8,Ivory);
				for(int J=0;J<12;++J) Part(1.57*FMath::Cos(J*UE_DOUBLE_PI/6),K*2.75,13.8+1.57*FMath::Sin(J*UE_DOUBLE_PI/6),.18,.1,.18,Iron);
				Part(.5,K*2.8,14.1,1.4,.12,.14,Iron,30); Part(-.3,K*2.8,14.2,1,.12,.18,Iron,-53);
			}
			for(int J=0;J<8;++J) Part(0,0,18+J*.48,7-J*.84,7-J*.84,.5,Sea);
		}
		if(I==5) // Generating hall, cooling fins and twin stacks
		{
			Part(0,0,4,24,12,8,0x455964);
			for(int J=-5;J<=5;++J) {Part(J*2,6.15,4,1.55,.3,5,Sea);Part(J*2,6.35,5.9,1.6,.15,.21,Ivory);}
			for(int X:{-6,6}) for(int J=0;J<10;++J) Part(X,-2,9+J*1.8,2.2,2.2,1.8,J%2?Ivory:Tile);
		}
		if(I==6) // Three sculptural wind wheels
		{
			for(int K=-1;K<=1;++K)
			{
				const double HeightM=K==0?21:13;
				Part(K*10,0,HeightM*.5,.65,.65,HeightM,Ivory);
				for(int J=0;J<3;++J)
				{
					const double B=120*J+K*22+15, R=B*UE_DOUBLE_PI/180;
					for(int L=0;L<2;++L) Part(K*10+(1.6+L*3)*FMath::Cos(R),1,HeightM+(1.6+L*3)*FMath::Sin(R),3.1,.28,L?.44:.86,L?Sea:Ivory,B);
				}
			}
		}
		NewPiece(Origin,true,{{&Site,PropMat}});
	}
	BuildLake();
}

void ARVWorld::BuildLake()
{
	const FRVTrack& T = FRVTrack::Get();
	const int32 N = T.Lake.Num();
	if (N < 8) return;
	double Turns = 0;
	for (int32 i = 0; i < N; ++i) { const FVector2D &A = T.Lake[i], &B = T.Lake[(i + 1) % N]; Turns += A.X * B.Y - B.X * A.Y; }
	const double Way = Turns > 0 ? 1 : -1;
	// The bank: how high it stands, smoothed along the shore, and which way is out.
	TArray<double> High; TArray<FVector2D> Out;
	for (int32 i = 0; i < N; ++i)
	{
		const FVector2D D = (T.Lake[(i + 1) % N] - T.Lake[(i + N - 1) % N]).GetSafeNormal();
		Out.Add(FVector2D(D.Y, -D.X) * Way);
		const FVector2D Back = T.Lake[i] + Out[i] * 3.2;
		High.Add(TownGround(Back.X, Back.Y, false) + .1);
	}
	for (int32 r = 0; r < 14; ++r) { const TArray<double> Was = High; for (int32 i = 0; i < N; ++i) High[i] = (Was[(i + N - 1) % N] + 2 * Was[i] + Was[(i + 1) % N]) / 4; }

	for (int32 From = 0; From < N; From += 40)
	{
		const FVector Origin = ToUE(T.Lake[From].X, T.Level, T.Lake[From].Y);
		FRVMeshBuilder Stone, Concrete, Paving;
		for (int32 i = From; i < FMath::Min(N, From + 40); ++i)
		{
			const int32 j = (i + 1) % N;
			// Metres out from the water's edge, and height above the promenade or (bLow) the water.
			auto P = [&](int32 e, double U, double H, bool bLow) { const FVector2D X = T.Lake[e] + Out[e] * U; return ToUE(X.X, (bLow ? T.Level : High[e]) + H, X.Y) - Origin; };
			auto Face = [&](FRVMeshBuilder& B, double U0, double H0, bool L0, double U1, double H1, bool L1, const FVector& Look, const FLinearColor& Col)
			{
				const FVector V0 = P(i, U0, H0, L0), V1 = P(j, U0, H0, L0), V2 = P(j, U1, H1, L1), V3 = P(i, U1, H1, L1);
				FVector Nrm = FVector::CrossProduct(V1 - V0, V3 - V0).GetSafeNormal();
				if ((Nrm | Look) < 0) Nrm = -Nrm;
				const int32 a = B.Add(V0, Nrm, Col), b = B.Add(V1, Nrm, Col), c = B.Add(V2, Nrm, Col), d = B.Add(V3, Nrm, Col);
				B.Quad(a, b, c, d, Nrm);
			};
			const FVector Away = P(i, 1, 0, false) - P(i, 0, 0, false), Up = FVector::UpVector;
			const FLinearColor Lime(.9f, .88f, .82f), Pave(.72f, .66f, .6f);
			Face(Stone, -.25, -1.2, true, 0, 0, false, -Away, FLinearColor::White);
			Face(Stone, 0, 0, false, 0, .42, false, -Away, FLinearColor::White);
			Face(Concrete, -.05, .42, false, -.05, .52, false, -Away, Lime);
			Face(Concrete, -.05, .52, false, .45, .52, false, Up, Lime);
			Face(Concrete, .45, .52, false, .45, 0, false, Away, Lime);
			Face(Paving, .45, 0, false, 2.7, 0, false, Up, Pave);
			Face(Concrete, 2.7, .02, false, 2.7, -.5, false, Away, Lime);
		}
		NewPiece(Origin, true, {{&Stone, StoneMat}, {&Concrete, ConcreteMat}, {&Paving, ConcreteMat}});
	}

	// The water: the outline cut into triangles, ear by ear.
	{
		FRVMeshBuilder Water;
		const FVector Origin = ToUE(LakeBox.GetCenter().X, T.Level, LakeBox.GetCenter().Y);
		TArray<int32> Left;
		for (int32 i = 0; i < N; ++i) { Water.AddRaw(ToUE(T.Lake[i].X, T.Level, T.Lake[i].Y) - Origin, FVector::UpVector, 1, 1, 1, 1); Left.Add(i); }
		auto Cross = [&](int32 a, int32 b, int32 c) { const FVector2D &A = T.Lake[a], &B = T.Lake[b], &C = T.Lake[c]; return ((B.X - A.X) * (C.Y - A.Y) - (B.Y - A.Y) * (C.X - A.X)) * Way; };
		for (int32 Tries = 0; Left.Num() > 3 && Tries < N * 4; ++Tries)
		{
			int32 Pick = -1; double Best = -1;
			for (int32 i = 0; i < Left.Num(); ++i)
			{
				const int32 a = Left[(i + Left.Num() - 1) % Left.Num()], b = Left[i], c = Left[(i + 1) % Left.Num()];
				const double Area = Cross(a, b, c);
				if (Area <= 1e-9) continue;
				const double Fat = Area / FMath::Max(1e-6, (T.Lake[a] - T.Lake[c]).SizeSquared());
				if (Fat <= Best) continue;
				bool bClean = true;
				for (const int32 q : Left) if (q != a && q != b && q != c && Cross(a, b, q) >= 0 && Cross(b, c, q) >= 0 && Cross(c, a, q) >= 0) { bClean = false; break; }
				if (bClean) { Best = Fat; Pick = i; }
			}
			if (Pick < 0) break;
			Water.Tri(Left[(Pick + Left.Num() - 1) % Left.Num()], Left[Pick], Left[(Pick + 1) % Left.Num()], FVector::UpVector);
			Left.RemoveAt(Pick);
		}
		if (Left.Num() == 3) Water.Tri(Left[0], Left[1], Left[2], FVector::UpVector);
		NewPiece(Origin, false, {{&Water, LakeMat}});
	}
	if (T.River.Num() > 2)
	{
		FRVMeshBuilder Water;
		const FVector Origin = ToUE(T.River[0].X, T.River[0].Z, T.River[0].Y);
		for (int32 i = 0; i < T.River.Num(); ++i)
		{
			const FVector &A = T.River[FMath::Max(0, i - 1)], &B = T.River[FMath::Min(T.River.Num() - 1, i + 1)], &P = T.River[i];
			const FVector2D D = FVector2D(B.X - A.X, B.Y - A.Y).GetSafeNormal();
			for (int32 s = -1; s <= 1; s += 2) Water.AddRaw(ToUE(P.X + D.Y * 5 * s, P.Z, P.Y - D.X * 5 * s) - Origin, FVector::UpVector, 1, 1, 1, 1);
			if (i) Water.Quad(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2, FVector::UpVector);
		}
		NewPiece(Origin, false, {{&Water, LakeMat}});
	}
}
