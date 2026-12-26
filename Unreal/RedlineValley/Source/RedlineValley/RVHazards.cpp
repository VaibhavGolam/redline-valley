// Hazards on the road: where they are, what they look like and what they do to a car.
#include "RVHazards.h"
#include "RVDrive.h"
#include "RVMesh.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace RV;

namespace
{
	TArray<FRVHazard> Hazards;
	int32 LiveSet = 0;

	float Dice(int32 X, int32 Y) { uint32 H = uint32(X) * 374761393u + uint32(Y) * 668265263u; H = (H ^ (H >> 13)) * 1274126177u; return float((H ^ (H >> 16)) & 0xffffff) / 16777215.f; }
	// Smooth noise, 0..1.
	double Lumps(double X, double Y)
	{
		const int32 I = FMath::FloorToInt(X), J = FMath::FloorToInt(Y);
		double U = X - I, V = Y - J;
		U = U * U * (3 - 2 * U); V = V * V * (3 - 2 * V);
		return FMath::Lerp(FMath::Lerp(double(Dice(I, J)), double(Dice(I + 1, J)), U), FMath::Lerp(double(Dice(I, J + 1)), double(Dice(I + 1, J + 1)), U), V);
	}
}

FString FRVHazard::Name() const
{
	static const TCHAR* Names[] = {TEXT("Landslide"), TEXT("Fallen tree"), TEXT("Water on the road"), TEXT("Potholes"), TEXT("Cows on the road")};
	return Names[FMath::Clamp(Kind, 0, 4)];
}

FString FRVHazard::Advice() const { return Kind == Stream ? TEXT("slippery") : Side > 0 ? TEXT("keep right") : TEXT("keep left"); }

TArray<FRVHazard>& RVHazards::All() { return Hazards; }
int32 RVHazards::Live() { return LiveSet; }
void RVHazards::SetLive(int32 Set) { LiveSet = Set; }

const FRVHazard* RVHazards::Next(double S, int32 Dir, double Reach, bool bBlocking)
{
	const FRVHazard* Best = nullptr;
	double Near = Reach;
	if (LiveSet) for (const FRVHazard& H : Hazards)
	{
		if (!IsLive(H) || (bBlocking && !H.Blocks())) continue;
		const double Q = (H.S - S) * Dir;
		if (Q > -H.Half - 2 && Q - H.Half < Near) { Near = Q - H.Half; Best = &H; }
	}
	return Best;
}

void RVHazards::Guide(double S, double V, double Half, double& Lane, double& Room)
{
	if (!LiveSet) return;
	for (const FRVHazard& H : Hazards)
	{
		const double Q = H.S - S - H.Half;
		if (!IsLive(H) || Q < -2 * H.Half - 3 || Q > 22 + V * 2.6) continue;
		const double Gap = FMath::Max(0.0, Q - 4);
		if (H.Kind == FRVHazard::Stream) { Room = FMath::Min(Room, FMath::Sqrt(17.0 * 17 + 11 * Gap)); continue; }
		const double Most = H.From - Half - .55;
		if (Lane * H.Side > Most) Lane = FMath::Max(Most, -2.3) * H.Side;
		if (H.Blocks()) Room = FMath::Min(Room, FMath::Sqrt(21.0 * 21 + 11 * Gap));
	}
}

RVHazards::FFeel RVHazards::Feel(FRVCarState& P, double& Rest, double Dt)
{
	FFeel Out;
	Rest = FMath::Max(0.0, Rest - Dt);
	if (!LiveSet) return Out;
	const FRVCarSpec& Car = RVDrive::Spec(P);
	const double Speed = FMath::Abs(P.V);
	for (const FRVHazard& H : Hazards)
	{
		const double Q = P.S - H.S;
		if (!IsLive(H) || FMath::Abs(Q) > H.Half + 4) continue;
		if (H.Kind == FRVHazard::Stream)
		{
			const double In = 1 - Smoothstep(H.Half - 1.5, H.Half + .5, FMath::Abs(Q));
			Out.Wet = FMath::Max(Out.Wet, In);
			Out.bSplash |= In > .3 && Speed > 3;
			Out.Drag = FMath::Max(Out.Drag, .32 * In);
		}
		else if (H.Kind == FRVHazard::Holes)
		{
			if (Rest > 0 || Speed < 2) continue;
			for (const FRVHazard::FHole& Pit : H.Pits)
				for (int32 w = 0; w < 4; ++w)
				{
					const double At = P.S + (w < 2 ? 1 : -1) * Car.Length * .66, U = P.Side + (w % 2 ? 1 : -1) * Car.Width * .82;
					if (FMath::Square(At - H.S - Pit.S) + FMath::Square(U - Pit.U) > FMath::Square(Pit.R * .8)) continue;
					Out.Bump = FMath::Max(Out.Bump, FMath::Clamp(.35 + Speed / 34, 0.0, 1.0) * FMath::Clamp(Pit.R / .6, .55, 1.2));
				}
			if (Out.Bump > 0) Rest = .16;
		}
		else if (H.Kind == FRVHazard::Slide)
		{
			// Loose soil at the foot of the heap holds the wheels.
			const double Round = 1 - FMath::Square(FMath::Clamp(Q / H.Half, -1.0, 1.0));
			if (P.Side * H.Side + Car.Width > H.From + .2 && Round > .15) Out.Drag = FMath::Max(Out.Drag, 1.5 * Round);
		}
	}
	if (Out.Bump > 0) { P.V *= 1 - .045 * Out.Bump; P.Pitch += .02 * Out.Bump; }
	if (Out.Drag > 0) P.V *= FMath::Exp(-Out.Drag * Dt * FMath::Min(1.0, Speed / 6));
	return Out;
}

// ---- places

void ARVWorld::FindHazards()
{
	Hazards.Reset();
	const FRVTrack& T = FRVTrack::Get();
	FRandomStream R(5150 + T.Ghat * 17 + (T.bDown ? 7 : 0));
	static const int32 Order[] = {FRVHazard::Holes, FRVHazard::Slide, FRVHazard::Cows, FRVHazard::Stream, FRVHazard::Holes, FRVHazard::Tree, FRVHazard::Cows, FRVHazard::Slide, FRVHazard::Stream, FRVHazard::Tree};
	int32 Count[3] = {0, 0, 5}, Set = 1;
	double Last = 0;
	for (double Want = 560; Want < T.Length() - 420; Want += 400 + 110 * R.FRand())
	{
		const int32 Kind = Order[Count[Set] % UE_ARRAY_COUNT(Order)];
		// Only from the hill side can something come down.
		const double High = Kind == FRVHazard::Slide ? 3.4 : Kind == FRVHazard::Stream ? 3.8 : Kind == FRVHazard::Tree ? 1.6 : -99;
		double Best = 1e9, At = 0;
		int32 On = 0;
		for (double S = FMath::Max(430.0, Want - 190); S < FMath::Min(T.Length() - 330, Want + 190); S += 10)
		{
			if (T.InTown(S) || S < Last + 210 || FMath::Abs(S - T.Spot()) < 120) continue;
			if (Pads.ContainsByPredicate([&](const FPad& P) { return FMath::Abs(P.S - S) < P.Long + 26; })) continue;
			// Seen in time: no hairpin before it.
			double Turn = 0;
			for (double Q = -72; Q <= 24; Q += 8) Turn = FMath::Max(Turn, FMath::Abs(T.Bend(S + Q)) * (Q < -40 ? .7 : 1));
			if (Turn > .42) continue;
			for (int32 Side = -1; Side <= 1; Side += 2)
			{
				const double Up = Rise(S, Side);
				if (Up < High || Up > 60) continue;
				if (High > 0)
				{
					const FVector2D C = T.At(S);
					const double A = T.Angle(S);
					if (Foreign(C.X + FMath::Cos(A) * 13 * Side, C.Y - FMath::Sin(A) * 13 * Side, S, 24)) continue;
				}
				const double Cost = Turn * 30 + FMath::Abs(S - Want) * .03 + R.FRand() * 5;
				if (Cost < Best) { Best = Cost; At = S; On = Side; }
			}
		}
		if (!On) continue;
		FRVHazard H;
		H.Kind = Kind; H.Set = Set; H.Side = On; H.S = At; H.Seed = uint32(At * 31) + 7;
		switch (Kind)
		{
		case FRVHazard::Slide: H.Half = 7.5; H.From = .95; break;
		case FRVHazard::Tree: H.Half = 4; H.From = .8; break;
		case FRVHazard::Stream: H.Half = 5.2; H.From = -5; break;
		case FRVHazard::Cows: H.Half = 4; H.From = .9; break;
		default:
			H.Half = 11; H.From = .45;
			for (int32 i = 0; i < 9; ++i)
			{
				// Mostly in one lane, where the wheels go; they never touch each other.
				FRVHazard::FHole Pit{R.FRandRange(-10.f, 10.f), On * (i < 7 ? R.FRandRange(1.1f, 4.0f) : -R.FRandRange(3.3f, 4.2f)), R.FRandRange(.32f, .74f)};
				if (!H.Pits.ContainsByPredicate([&](const FRVHazard::FHole& O) { return FMath::Square(O.S - Pit.S) + FMath::Square(O.U - Pit.U) < FMath::Square(O.R + Pit.R + .25); })) H.Pits.Add(Pit);
			}
		}
		Hazards.Add(H);
		Last = At;
		++Count[Set];
		Set = 3 - Set;
	}
	FString Line;
	for (const FRVHazard& H : Hazards) Line += FString::Printf(TEXT(" %s%d%s@%.0f"), *H.Name().Left(4), H.Set, H.Side > 0 ? TEXT("L") : TEXT("R"), H.S);
	UE_LOG(LogTemp, Display, TEXT("Redline: %d hazards:%s"), Hazards.Num(), *Line);
}

// ---- shapes

namespace
{
	// The triangle every Indian road uses for danger, seen from the front.
	void Triangle(FRVMeshBuilder& B, const FTransform& Xf, double Size, double Out, const FLinearColor& Colour)
	{
		const FVector Face = Xf.TransformVectorNoScale(FVector(1, 0, 0));
		const double Round = Size * .16;
		TArray<FVector> Ring;
		for (int32 c = 0; c < 3; ++c)
		{
			const double Mid = UE_HALF_PI + c * UE_TWO_PI / 3, R0 = Size - Round * 2;
			for (int32 k = 0; k <= 8; ++k)
			{
				const double A = Mid + (k / 8.0 - .5) * UE_TWO_PI / 3;
				Ring.Add(FVector(Out, FMath::Cos(Mid) * R0 + FMath::Cos(A) * Round, FMath::Sin(Mid) * R0 + FMath::Sin(A) * Round));
			}
		}
		const int32 Middle = B.Add(Xf.TransformPosition(FVector(Out, 0, 0)), Face, Colour);
		const int32 First = B.V.Num();
		for (const FVector& P : Ring) B.Add(Xf.TransformPosition(P), Face, Colour);
		for (int32 i = 0; i < Ring.Num(); ++i) B.Tri(Middle, First + i, First + (i + 1) % Ring.Num(), Face);
	}
	void Disc(FRVMeshBuilder& B, const FTransform& Xf, const FVector& Mid, double R0, const FLinearColor& Colour)
	{
		const FVector Face = Xf.TransformVectorNoScale(FVector(1, 0, 0));
		const int32 Middle = B.Add(Xf.TransformPosition(Mid), Face, Colour);
		for (int32 i = 0; i < 16; ++i) B.Add(Xf.TransformPosition(Mid + FVector(0, FMath::Cos(UE_TWO_PI * i / 16), FMath::Sin(UE_TWO_PI * i / 16)) * R0), Face, Colour);
		for (int32 i = 0; i < 16; ++i) B.Tri(Middle, Middle + 1 + i, Middle + 1 + (i + 1) % 16, Face);
	}
}

void ARVWorld::BuildHazards()
{
	const FRVTrack& T = FRVTrack::Get();
	for (int32 i = 0; i < 3; ++i) { HazardParts[i].Reset(); }
	Cones.Reset(); Streams.Reset();
	UStaticMesh* ConeShape = nullptr;
	{
		FRVMeshBuilder B;
		const FLinearColor Orange(.86f, .16f, .02f), White(.78f, .78f, .76f), Foot(.03f, .03f, .032f);
		B.Box(FTransform(FVector(0, 0, 1.6)), FVector(38, 38, 3.2), Foot);
		auto Ring = [&](double Z0, double Z1, const FLinearColor& Col) { auto R0 = [](double Z) { return FMath::Lerp(13.5, 2.6, (Z - 3) / 69); }; B.Prism(FVector(0, 0, Z0), float(R0(Z0)), float(Z1 - Z0), 28, Col, float(R0(Z1) / R0(Z0))); };
		Ring(3, 26, Orange); Ring(26, 38, White); Ring(38, 49, Orange); Ring(49, 57, White); Ring(57, 72, Orange);
		B.Prism(FVector(0, 0, 71.9), 2.6f, .3f, 28, Orange, .05f);
		ConeShape = FRVMeshBuilder::Bake(this, {{&B, PropMat.Get()}});
	}
	for (int32 Set = 1; Set <= 2; ++Set)
	{
		const int32 FirstPiece = Pieces.Num(), FirstPlant = Plants.Num();
		for (const FRVHazard& H : Hazards)
		{
			if (H.Set != Set) continue;
			FRandomStream R(int32(H.Seed));
			// A point beside the middle of the hazard: metres along, metres out on its side, metres up from the road.
			auto At = [&](double Along, double Out, double Up)
			{
				const FVector2D C = T.At(H.S + Along);
				const double A = T.Angle(H.S + Along), U = Out * H.Side;
				return ToUE(C.X + FMath::Cos(A) * U, T.Height(H.S + Along) + Up, C.Y - FMath::Sin(A) * U);
			};
			auto Crown = [](double Out) { return .035 * FMath::Max(0.0, 1 - FMath::Abs(Out) / 4.9); };
			// The height of whatever lies there without the hazard, over the road's own.
			auto Bed = [&](double Along, double Out) { return Out <= 4.88 ? Crown(Out) : Bank(H.S + Along, H.Side, Out) - T.Height(H.S + Along); };
			const FVector Origin = At(0, 0, 0);

			if (H.Kind == FRVHazard::Slide)
			{
				constexpr int32 Rows = 49, Cols = 40;
				auto Over = [&](double Along, double Out)
				{
					const double K = Along / H.Half, Edge = Lumps(Along * .55 + H.S, 3.1) * 1.1 - .4;
					const double Toe = H.From + 4.4 * K * K + Edge * .8;
					const double In = FMath::Clamp((Out - Toe) / 4.2, 0.0, 1.0);
					double Thick = 1.75 * FMath::Pow(In, .8) * FMath::Sqrt(FMath::Max(0.0, 1 - K * K * .92));
					// Up the bank it thins to the bare scar it left.
					Thick = FMath::Lerp(Thick, .3 * (1 - FMath::Square(K * 1.25)), Smoothstep(6.2, 11, Out));
					const double Rough = (Lumps(Along * 1.3 + 9, Out * 1.3 + H.S) - .5) * .55 + (Lumps(Along * 3.7, Out * 3.7 + H.S) - .5) * .24 + (Lumps(Along * 8, Out * 8 + H.S) - .5) * .09;
					return Thick + Rough * FMath::Min(1.0, Thick * 1.4) - (Out < Toe ? .16 : .02);
				};
				auto Top = [&](double Along, double Out) { return Bed(Along, Out) + Over(Along, Out); };
				FRVMeshBuilder Heap;
				auto Where = [&](int32 i, int32 k) { return FVector2D(FMath::Lerp(-H.Half * 1.12, H.Half * 1.12, double(i) / (Rows - 1)), .2 + 14.6 * FMath::Pow(double(k) / (Cols - 1), 1.25)); };
				for (int32 i = 0; i < Rows; ++i) for (int32 k = 0; k < Cols; ++k)
				{
					const FVector2D Q = Where(i, k);
					const FVector Dx = At(Q.X + .15, Q.Y, Top(Q.X + .15, Q.Y)) - At(Q.X - .15, Q.Y, Top(Q.X - .15, Q.Y)), Dy = At(Q.X, Q.Y + .15, Top(Q.X, Q.Y + .15)) - At(Q.X, Q.Y - .15, Top(Q.X, Q.Y - .15));
					FVector Nrm = FVector::CrossProduct(Dx, Dy).GetSafeNormal();
					if (Nrm.Z < 0) Nrm = -Nrm;
					Heap.AddRaw(At(Q.X, Q.Y, Top(Q.X, Q.Y)) - Origin, Nrm, float(.12 * Lumps(Q.X * 2, Q.Y * 2)), 0, 1, 1);
				}
				for (int32 i = 0; i + 1 < Rows; ++i) for (int32 k = 0; k + 1 < Cols; ++k) Heap.QuadAuto(i * Cols + k, (i + 1) * Cols + k, (i + 1) * Cols + k + 1, i * Cols + k + 1);
				NewPiece(Origin, true, {{&Heap, LandMat}});
				for (int32 i = 0; i < 26; ++i)
				{
					const double K = R.FRandRange(-.85f, .85f), Along = K * H.Half, Out = FMath::Lerp(H.From + .9 + 4 * K * K, 9.0, double(R.FRand()));
					const bool bBig = i % 5 == 0;
					const float Size = bBig ? R.FRandRange(.5f, .85f) : .16f + .4f * FMath::Square(R.FRand());
					Plant(bBig ? TEXT("boulder_01_0") : *FString::Printf(TEXT("rock_moss_set_02_%d"), R.RandHelper(7)), At(Along, Out, Top(Along, Out) - (bBig ? .3 : .1) * Size), R.FRand() * 360, Size, FVector(R.FRandRange(-.5f, .5f), R.FRandRange(-.5f, .5f), 1).GetSafeNormal());
				}
				// Stones that rolled on across the tarmac.
				for (int32 i = 0; i < 22; ++i)
				{
					const double Along = R.FRandRange(-1.f, 1.f) * H.Half, Out = H.From + 4.2 * FMath::Square(Along / H.Half) - R.FRandRange(-.4f, 1.5f);
					const float Size = .035f + .08f * FMath::Square(R.FRand());
					Plant(*FString::Printf(TEXT("rock_moss_set_02_%d"), R.RandHelper(7)), At(Along, Out, Crown(Out) - .02 * Size), R.FRand() * 360, Size);
				}
			}
			else if (H.Kind == FRVHazard::Tree)
			{
				static const TCHAR* Kinds[] = {TEXT("tree_small_02_0"), TEXT("island_tree_02_0"), TEXT("island_tree_01_0")};
				const FString Name = Kinds[H.Seed % 3];
				const UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/RV/Meshes/SM_%s.SM_%s"), *Name, *Name));
				const FBox Box = Mesh ? Mesh->GetBoundingBox() : FBox(FVector(-200, -200, 0), FVector(200, 200, 600));
				const double Tall = Box.Max.Z / 100, Crowned = FMath::Max(Box.GetSize().X, Box.GetSize().Y) / 200;
				// The root stays on the bank, the crown lies across the lane.
				const double Foot = 8.8, Size = FMath::Clamp((Foot - H.From) / Tall, .3, 2.7);
				const FVector Root0 = At(1.2, Foot, Bed(1.2, Foot) - .1), Tip = At(-1.4, H.From, FMath::Min(1.35, Crowned * Size * .36));
				const FQuat Lie = FQuat::FindBetweenNormals(FVector::UpVector, (Tip - Root0).GetSafeNormal());
				Placed.FindOrAdd(Name).Add(FTransform(Lie * FQuat(FVector::UpVector, R.FRand() * 6.28), Root0, FVector(Size)));
				UE_LOG(LogTemp, Display, TEXT("Redline: tree %s is %.1f m tall, %.1f wide, drawn %.2f"), *Name, Tall, Crowned * 2, Size);
				// Torn-off twigs and leaves around it.
				for (int32 i = 0; i < 9; ++i)
				{
					const double Out = R.FRandRange(.4f, 4.4f), Along = R.FRandRange(-3.4f, 3.4f);
					Plant(i % 2 ? TEXT("shrub_04_0") : TEXT("shrub_01_1"), At(Along, Out, .05), R.FRand() * 360, R.FRandRange(.16f, .34f), FVector(R.FRandRange(-1.f, 1.f), R.FRandRange(-1.f, 1.f), .25).GetSafeNormal());
				}
				for (int32 i = 0; i < 8; ++i) Plant(*FString::Printf(TEXT("rock_moss_set_02_%d"), i % 7), At(1.2 + R.FRandRange(-.8f, .8f), Foot + R.FRandRange(-.9f, .5f), Bed(1.2, Foot) - .15), R.FRand() * 360, R.FRandRange(.2f, .5f));
			}
			else if (H.Kind == FRVHazard::Stream)
			{
				// It leaps from a ledge in the bank, hits the edge of the road and runs across.
				const double Ledge = 10.6, Lip = FMath::Clamp(Bed(0, Ledge) + .35, 2.8, 6.5), Land = 5.75;
				FRVMeshBuilder Sheet, Flow;
				constexpr int32 Down = 14, Wide = 10;
				for (int32 Layer = 0; Layer < 2; ++Layer)
				{
					const int32 First = Sheet.V.Num();
					const double Half = Layer ? 1.0 : 1.9, Off = Layer ? -.3 : 0;
					for (int32 d = 0; d <= Down; ++d) for (int32 w = 0; w <= Wide; ++w)
					{
						const double K = double(d) / Down, X = double(w) / Wide * 2 - 1;
						Sheet.AddRaw(At(X * Half * (1 + .35 * K) + .2 * FMath::Sin(K * 6 + Layer * 2 + H.S), FMath::Lerp(Ledge, Land, FMath::Pow(K, .6)) + Off - .2 * (1 - X * X), FMath::Lerp(Lip, -.05, FMath::Pow(K, 1.6))) - Origin, FVector::UpVector, 1, 1, 1, 1);
						Sheet.UV.Add(FVector2D(double(w) / Wide * 1.4 + Layer * 3.7, K * Lip / 3));
						Sheet.Shine.Add(FVector2D(K, Layer));
					}
					for (int32 d = 0; d < Down; ++d) for (int32 w = 0; w < Wide; ++w)
					{
						const int32 i = First + d * (Wide + 1) + w;
						Sheet.Quad(i, i + 1, i + Wide + 2, i + Wide + 1, At(0, 0, 0) - At(0, 5, 0));
					}
				}
				constexpr int32 Long = 26, Across = 30;
				for (int32 a = 0; a <= Across; ++a) for (int32 l = 0; l <= Long; ++l)
				{
					const double Out = FMath::Lerp(6.1, -5.3, double(a) / Across), X = double(l) / Long * 2 - 1;
					const double Spread = H.Half * (.55 + .4 * double(a) / Across) + .7 * (Lumps(Out * .7, H.S + (X > 0 ? 9 : 0)) - .5);
					const double Along = X * Spread;
					const double Edge = (1 - Smoothstep(.35, 1, FMath::Abs(X))) * (1 - Smoothstep(4.2, 5.25, -Out));
					Flow.AddRaw(At(Along, Out, (FMath::Abs(Out) > 4.88 ? -.05 * (FMath::Abs(Out) - 4.88) : Crown(Out)) + .022) - Origin, FVector::UpVector, float(Edge), float(1 - double(a) / Across), 0, 1);
					Flow.UV.Add(FVector2D(Along, 6.1 - Out));
				}
				for (int32 a = 0; a < Across; ++a) for (int32 l = 0; l < Long; ++l)
				{
					const int32 i = a * (Long + 1) + l;
					Flow.QuadAuto(i, i + 1, i + Long + 2, i + Long + 1);
				}
				UMaterialInstanceDynamic* Foam = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Falls")), this);
				UMaterialInstanceDynamic* Film = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Flow")), this);
				const FVector Way = (At(0, -1, 0) - At(0, 1, 0)).GetSafeNormal2D();
				Film->SetVectorParameterValue(TEXT("Way"), FLinearColor(Way.X, Way.Y, 0, 0));
				NewPiece(Origin, false, {{&Sheet, Foam}});
				Pieces.Last()->SetCullDistance(42000);
				NewPiece(Origin, false, {{&Flow, Film}});
				Pieces.Last()->SetCullDistance(26000);
				Streams.Add({At(0, Land, 0), H.S, Set, Foam, Film});
				const FVector Face = Way;
				const float Yaw = FMath::RadiansToDegrees(FMath::Atan2(Face.Y, Face.X)) + 90;
				for (const double Along : {-4.6, -1.1, 2.6, 5.6}) Plant(TEXT("rock_face_02_0"), At(Along, Ledge - .7 + R.FRand() * .6, Lip - 4.9 - R.FRand() * .5), Yaw + R.FRandRange(-14.f, 14.f), .85f + R.FRand() * .3f);
				for (int32 i = 0; i < 24; ++i)
				{
					const double Along = R.FRandRange(-4.6f, 4.6f), Out = R.FRandRange(5.7f, 8.4f);
					const float Size = R.FRandRange(.25f, .8f);
					Plant(i % 4 ? *FString::Printf(TEXT("rock_moss_set_02_%d"), R.RandHelper(7)) : TEXT("boulder_01_0"), At(Along, Out, Bed(Along, Out) - .16 * Size), R.FRand() * 360, i % 4 ? Size : Size * .7f);
				}
				for (int32 i = 0; i < 12; ++i)
				{
					const double Along = (i % 2 ? 1 : -1) * R.FRandRange(2.2f, 5.5f), Out = R.FRandRange(6.6f, 9.5f);
					Plant(i % 3 ? TEXT("fern_02_0") : TEXT("pachira_aquatica_01_0"), At(Along, Out, Bed(Along, Out) - .05), R.FRand() * 360, R.FRandRange(.8f, 1.4f));
				}
				for (int32 i = 0; i < 16; ++i)
				{
					const double Along = R.FRandRange(-1.f, 1.f) * H.Half * .8, Out = R.FRandRange(-4.5f, 5.f);
					Plant(*FString::Printf(TEXT("rock_moss_set_02_%d"), R.RandHelper(7)), At(Along, Out, Crown(Out)), R.FRand() * 360, .03f + .05f * R.FRand());
				}
			}
			else if (H.Kind == FRVHazard::Holes)
			{
				// Square patches laid along the world's axes, so the material can work out which way each side slopes.
				FRVMeshBuilder Pits;
				const FVector2D C = T.At(H.S);
				for (const FRVHazard::FHole& Pit : H.Pits)
				{
					const FVector2D PC = T.At(H.S + Pit.S);
					const double A = T.Angle(H.S + Pit.S), Mx = PC.X + FMath::Cos(A) * Pit.U, Mz = PC.Y - FMath::Sin(A) * Pit.U, Wide = Pit.R * 1.75;
					constexpr int32 Grid = 5;
					const int32 First = Pits.V.Num();
					for (int32 i = 0; i <= Grid; ++i) for (int32 k = 0; k <= Grid; ++k)
					{
						const double X = (double(i) / Grid * 2 - 1), Z = (double(k) / Grid * 2 - 1), Dx = X * Wide, Dz = Z * Wide;
						const double Along = Dx * FMath::Sin(A) + Dz * FMath::Cos(A), U = Pit.U + Dx * FMath::Cos(A) - Dz * FMath::Sin(A);
						Pits.AddRaw(ToUE(Mx + Dx, T.Height(H.S + Pit.S + Along) + Crown(U) + .012, Mz + Dz) - Origin, FVector::UpVector, R.GetFraction() * 0 + float(FMath::Frac(Pit.S * 3.7 + 40)), float(FMath::Min(1.0, Pit.R)), 0, 1);
						Pits.UV.Add(FVector2D(X, Z));
					}
					for (int32 i = 0; i < Grid; ++i) for (int32 k = 0; k < Grid; ++k) { const int32 j = First + i * (Grid + 1) + k; Pits.QuadAuto(j, j + 1, j + Grid + 2, j + Grid + 1); }
					// Crumbs of tarmac around each.
					for (int32 i = 0; i < 6; ++i)
					{
						const double Q = R.FRand() * 6.28, K = Pit.R * R.FRandRange(.8f, 1.7f), U = Pit.U + FMath::Cos(Q) * K;
						Plant(*FString::Printf(TEXT("rock_moss_set_02_%d"), R.RandHelper(7)), At(Pit.S + FMath::Sin(Q) * K, U * H.Side, Crown(U)), R.FRand() * 360, .015f + .03f * R.FRand());
					}
				}
				NewPiece(Origin, false, {{&Pits, RVMaterials::Get(TEXT("M_RV_Hole"))}});
				Pieces.Last()->SetCullDistance(24000);
			}

			// A warning before what cannot be driven over, and cones that lead around it.
			if (H.Kind == FRVHazard::Slide || H.Kind == FRVHazard::Tree)
			{
				double Before = -58;
				while (Before > -95 && PadAt(H.S + Before, 1)) Before -= 5;
				const FVector2D C = T.At(H.S + Before);
				const double A = T.Angle(H.S + Before);
				const FVector Foot = ToUE(C.X + FMath::Cos(A) * 5.85, T.Height(H.S + Before) - .3, C.Y - FMath::Sin(A) * 5.85);
				const FTransform Board(FRotator(0, YawDeg(A) + 180 - 6, 0), FVector(0, 0, 245));
				FRVMeshBuilder Sign, Pole;
				Pole.Prism(FVector::ZeroVector, 3.6f, 285, 16, FLinearColor(.34f, .35f, .35f), 1);
				const FLinearColor Red(.62f, .02f, .02f), White(.82f, .82f, .8f), Black(.012f, .012f, .014f);
				Triangle(Sign, Board, 60, 4.6, Red);
				Triangle(Sign, FTransform(FRotator(0, 180, 0)) * Board, 60, -4.0, FLinearColor(.3f, .31f, .31f));
				Triangle(Sign, Board, 45, 4.9, White);
				const FVector Front = Board.TransformVectorNoScale(FVector(1, 0, 0));
				const int32 a = Sign.Add(Board.TransformPosition(FVector(5.2, -4.4, 20)), Front, Black), b = Sign.Add(Board.TransformPosition(FVector(5.2, 4.4, 20)), Front, Black);
				const int32 c = Sign.Add(Board.TransformPosition(FVector(5.2, 2.4, -7)), Front, Black), d = Sign.Add(Board.TransformPosition(FVector(5.2, -2.4, -7)), Front, Black);
				Sign.Quad(a, b, c, d, Front);
				Disc(Sign, Board, FVector(5.2, 0, -14), 4, Black);
				NewPiece(Foot, true, {{&Sign, PropMat.Get()}, {&Pole, SteelMat.Get()}});
				Pieces.Last()->SetCullDistance(30000);
				for (int32 i = 0; i < 6; ++i)
				{
					const double K = i / 5.0, Along = -H.Half - FMath::Lerp(9.0, 1.0, K), Out = FMath::Lerp(4.3, H.From + .35, K);
					UStaticMeshComponent* M = NewObject<UStaticMeshComponent>(this);
					M->SetupAttachment(Root);
					M->SetMobility(EComponentMobility::Movable);
					M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
					M->SetStaticMesh(ConeShape);
					M->SetCullDistance(20000);
					M->RegisterComponent();
					AddInstanceComponent(M);
					Pieces.Add(M);
					FCone Cone;
					Cone.Body = M; Cone.Set = Set;
					Cone.Home = FTransform(FRotator(0, R.FRand() * 90, 0), At(Along, Out, Crown(Out)));
					M->SetWorldTransform(Cone.Home);
					Cones.Add(Cone);
				}
			}
		}
		CommitPlants();
		for (int32 i = FirstPiece; i < Pieces.Num(); ++i) HazardParts[Set].Add(Pieces[i].Get());
		for (int32 i = FirstPlant; i < Plants.Num(); ++i) HazardParts[Set].Add(Plants[i].Get());
	}
	SetHazards(LiveSet);
}

void ARVWorld::SetHazards(int32 Set)
{
	LiveSet = Set;
	for (int32 i = 1; i <= 2; ++i) for (const TWeakObjectPtr<UPrimitiveComponent>& P : HazardParts[i]) if (P.IsValid()) P->SetVisibility(i == Set);
	for (FCone& C : Cones) { C.bFlying = C.bDown = false; if (C.Body.IsValid()) C.Body->SetWorldTransform(C.Home); }
}

const ARVWorld::FStream* ARVWorld::NearStream(const FVector& Eye, double& Far) const
{
	const FStream* Best = nullptr;
	Far = 1e9;
	for (const FStream& S : Streams) if (const double D = FVector::Dist(S.Hit, Eye) / 100; S.Set == LiveSet && D < Far) { Far = D; Best = &S; }
	return Best;
}

// Cones the car runs into fly off and lie where they come down.
int32 ARVWorld::RunHazards(const FVector& Car, const FVector& Moving, double Yaw, double Wide, double Long, float Dt)
{
	const FLinearColor Lit = RainLight();
	for (const FStream& S : Streams) if (S.Set == LiveSet && S.Foam)
	{
		S.Foam->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R, Lit.G, Lit.B, 1));
		S.Film->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R, Lit.G, Lit.B, 1));
	}
	int32 Struck = 0;
	const FRotationMatrix Turn(FRotator(0, Yaw, 0));
	const FVector Forward = Turn.GetUnitAxis(EAxis::X), Right = Turn.GetUnitAxis(EAxis::Y);
	for (FCone& C : Cones)
	{
		if (C.Set != LiveSet || !C.Body.IsValid()) continue;
		const FVector At = C.Body->GetComponentLocation(), To = At - Car;
		if (To.SizeSquared() < 640000 && Moving.SizeSquared() > 6400 && !C.bFlying && FMath::Abs(FVector::DotProduct(To, Forward)) < Long * 100 + 14 && FMath::Abs(FVector::DotProduct(To, Right)) < Wide * 100 + 14)
		{
			C.bFlying = true; C.bDown = false;
			C.Floor = C.Home.GetLocation().Z;
			const double Speed = Moving.Size();
			C.Way = Moving * FMath::FRandRange(.75, 1.05) + Right * FMath::Sign(FVector::DotProduct(To, Right)) * Speed * FMath::FRandRange(.1, .35) + FVector(0, 0, FMath::Min(420.0, 90 + Speed * .16));
			C.Axis = FVector::CrossProduct(FVector::UpVector, Moving).GetSafeNormal() + FMath::VRand() * .5;
			C.Spin = FMath::Min(14.0, 3 + Speed * .006);
			++Struck;
		}
		if (!C.bFlying) continue;
		C.Way.Z -= 981 * Dt;
		FVector Next = At + C.Way * Dt;
		FQuat Q = FQuat(C.Axis.GetSafeNormal(), C.Spin * Dt) * C.Body->GetComponentQuat();
		if (Next.Z < C.Floor + 13)
		{
			// It bounces a little, rolls and comes to rest on its side.
			Next.Z = C.Floor + 13;
			C.Way = FVector(C.Way.X * .72, C.Way.Y * .72, C.Way.Z < -90 ? -C.Way.Z * .32 : 0);
			C.Spin *= .66;
			if (C.Way.SizeSquared() < 900)
			{
				C.bFlying = false; C.bDown = true;
				const FVector Lie = FVector::VectorPlaneProject(Q.GetAxisZ(), FVector::UpVector).GetSafeNormal();
				if (!Lie.IsNearlyZero()) Q = FQuat::FindBetweenNormals(Q.GetAxisZ(), (Lie - FVector(0, 0, .12)).GetSafeNormal()) * Q;
			}
		}
		C.Body->SetWorldLocationAndRotation(Next, Q);
	}
	return Struck;
}
