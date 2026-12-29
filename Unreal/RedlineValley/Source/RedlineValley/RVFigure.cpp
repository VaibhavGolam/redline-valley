#include "RVFigure.h"
#include "RVMesh.h"
#include "RVPack.h"
#include "ProceduralMeshComponent.h"
#include "Async/ParallelFor.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace RVPack;

const TArray<FString>& RVLook::Tabs()
{
	static const TArray<FString> Names = {TEXT("Outfit"), TEXT("Hair & gear"), TEXT("Face")};
	return Names;
}

const TArray<FRVLookRow>& RVLook::List()
{
	static const TArray<FRVLookRow> Rows = {
		{TEXT("gender"), 0, TEXT("Gender"), 0, {TEXT("Male"), TEXT("Female")}, {}},
		{TEXT("face"), 2, TEXT("Face"), 0, {TEXT("Classic"), TEXT("Sharp"), TEXT("Strong"), TEXT("Soft")}, {}},
		{TEXT("skin"), 2, TEXT("Skin tone"), 0, {TEXT("Caramel"), TEXT("Umber"), TEXT("Honey"), TEXT("Tan"), TEXT("Sand"), TEXT("Espresso"), TEXT("Peach")},
			{0xb97a5a, 0x6e4433, 0xcf9873, 0x96603f, 0xdcb397, 0x4b2c22, 0xd6a081}},
		{TEXT("eyes"), 2, TEXT("Eye colour"), 0, {TEXT("Chestnut"), TEXT("Amber"), TEXT("Hazel"), TEXT("Ocean"), TEXT("Brown")}, {0x603821, 0x9c6b27, 0x427362, 0x4e768d, 0x322022}},
		{TEXT("mood"), 2, TEXT("Expression"), 0, {TEXT("Relaxed"), TEXT("Grin"), TEXT("Focused")}, {}},
		{TEXT("beard"), 2, TEXT("Facial hair"), 0, {TEXT("Clean shave"), TEXT("Moustache"), TEXT("Boxed beard"), TEXT("Goatee"), TEXT("Full beard"), TEXT("Stubble")}, {}},
		{TEXT("hair"), 1, TEXT("Hairstyle"), 0, {TEXT("Side sweep"), TEXT("Curls"), TEXT("High bun"), TEXT("Buzz cut"), TEXT("Quiff"), TEXT("Long waves"), TEXT("Ponytail"),
			TEXT("Slick back"), TEXT("Afro"), TEXT("Dreadlocks"), TEXT("Bob"), TEXT("Mohawk"), TEXT("French crop"), TEXT("Straight long"), TEXT("Textured fade"), TEXT("Long plait"), TEXT("Two plaits"), TEXT("Man bun"), TEXT("Mullet"), TEXT("Pixie"), TEXT("Half up"), TEXT("Messy fringe")}, {}},
		{TEXT("hairTint"), 1, TEXT("Hair colour"), 0, {TEXT("Midnight"), TEXT("Walnut"), TEXT("Auburn"), TEXT("Blonde"), TEXT("Silver"), TEXT("Indigo"), TEXT("Plum"), TEXT("Racing red"), TEXT("Neon teal"), TEXT("Platinum")},
			{0x17130f, 0x3b2416, 0x6b321c, 0xa9804a, 0x8f9096, 0x1f2a4d, 0x5e2438, 0x9c1420, 0x128a80, 0xd9cfb8}},
		{TEXT("hat"), 1, TEXT("Headwear"), 0, {TEXT("None"), TEXT("Racing cap"), TEXT("Beanie"), TEXT("Racing helmet")}, {}},
		{TEXT("glasses"), 1, TEXT("Eyewear"), 0, {TEXT("None"), TEXT("Smoke"), TEXT("Clear rounds"), TEXT("Amber rounds"), TEXT("Sunset sport"), TEXT("Aviators")}, {}},
		{TEXT("top"), 0, TEXT("Top"), 1, {TEXT("Track jacket"), TEXT("Hoodie"), TEXT("Varsity"), TEXT("Leather biker"), TEXT("Racing suit")}, {}},
		{TEXT("jacket"), 0, TEXT("Top colour"), 0, {TEXT("Signal red"), TEXT("Rally blue"), TEXT("Racing green"), TEXT("Papaya"), TEXT("Racing yellow"), TEXT("Championship white"), TEXT("Pit black"), TEXT("Gulf blue"),
			TEXT("Hot pink"), TEXT("Lime"), TEXT("Midnight"), TEXT("Teal"), TEXT("Mulberry"), TEXT("Saffron"), TEXT("Graphite"), TEXT("Ivory")},
			{0xb01020, 0x1440a8, 0x0d4a2c, 0xe8641a, 0xe8b80c, 0xe6e6e2, 0x14161a, 0x6fb0d6, 0xd02a78, 0x86b81a, 0x182034, 0x24685c, 0x662d49, 0xc56a1a, 0x32363c, 0xd8ccb8}},
		{TEXT("accent"), 0, TEXT("Trim colour"), 0, {TEXT("Ivory"), TEXT("Scarlet"), TEXT("Gold"), TEXT("Aqua"), TEXT("Cobalt"), TEXT("Lime"), TEXT("Onyx"), TEXT("Papaya"), TEXT("Racing yellow")},
			{0xefe2c4, 0xd63a3a, 0xd99a28, 0x4ab8a6, 0x2674cc, 0xb9cf3f, 0x1c202d, 0xe8641a, 0xe8c40c}},
		{TEXT("trousers"), 0, TEXT("Trousers"), 0, {TEXT("Indigo jeans"), TEXT("Olive cargo"), TEXT("Black joggers"), TEXT("Sand chinos"), TEXT("Washed jeans"), TEXT("Burgundy"), TEXT("Racing suit")},
			{0x2c3b54, 0x4c5236, 0x191c29, 0x94805e, 0x62788f, 0x56323f}},
		{TEXT("shoes"), 0, TEXT("Footwear"), 0, {TEXT("White sneakers"), TEXT("Racing boots"), TEXT("Loafers"), TEXT("Red trainers"), TEXT("Hiking boots"), TEXT("Blue trainers"), TEXT("Pro racing shoes")},
			{0xe9e6db, 0x252632, 0x573826, 0xa81f2c, 0x94683c, 0x26437e}},
		{TEXT("gloves"), 0, TEXT("Hands"), 0, {TEXT("Bare hands"), TEXT("Black gloves"), TEXT("Red gloves"), TEXT("Tan gloves"), TEXT("White gloves"), TEXT("Blue gloves"), TEXT("Racing gloves")},
			{0, 0x1b202c, 0xa82128, 0x7a4a2c, 0xddd6c8, 0x315d94}},
	};
	return Rows;
}

int32 RVLook::Value(const TMap<FString, int32>& Look, int32 Id)
{
	const FRVLookRow& R = List()[Id];
	const int32* V = Look.Find(R.Key);
	return V && R.Names.IsValidIndex(*V) ? *V : R.Default;
}

FLinearColor RVLook::Swatch(int32 Id, int32 Value)
{
	const TArray<uint32>& C = List()[Id].Colours;
	const uint32 Hex = C.IsValidIndex(Value) ? C[Value] : 0xffffff;
	return FLinearColor(FColor(uint8(Hex >> 16), uint8(Hex >> 8), uint8(Hex)));
}

namespace
{
	enum : int32 { Hips, Chest, Head, ArmL, ForeL, HandL, ThighL, ShinL, FootL, ArmR, ForeR, HandR, ThighR, ShinR, FootR, GripL, GripR, NumBones };
	const TCHAR* BoneNames[] = {TEXT("hips"), TEXT("chest"), TEXT("head"), TEXT("armL"), TEXT("foreL"), TEXT("handL"), TEXT("thighL"), TEXT("shinL"), TEXT("footL"),
		TEXT("armR"), TEXT("foreR"), TEXT("handR"), TEXT("thighR"), TEXT("shinR"), TEXT("footR"), TEXT("gripL"), TEXT("gripR")};

	struct FPiece
	{
		FString Role, Part;
		FObj At; // where its shape is in the file
		FLinearColor Colour;
		float Metal = 0, Rough = .7f, Opacity = 1;
		int32 Grain = 0;
		TMap<int32, uint32> When;
	};
	struct FShape
	{
		TArray<FVector> V, N;
		TArray<int32> T;
	};
	enum : int32 { Strand = 8, FaceSkin, EyeBall, Lash };

	// Content/Data/Cars/people.rvc, made by Unreal/tools/driver. The shapes are unpacked when they are put on.
	struct FPeople
	{
		FFile F;
		TArray<FPiece> Pieces;
		FVector J[2][NumBones] = {}; // the joints at rest, metres: a man's, a woman's
		FVector Wrist[2], Sleeve[2]; // in a hand's own axes: the wrist, and which way the arm goes from there
		FVector Eye[2] = {};         // between the eyes
		FVector Mouth[2][4] = {};    // the left corner of the mouth, per face
		FString Error;

		static const FPeople& Get() { static const FPeople P; return P; }
		FPeople()
		{
			if (!F.Open(TEXT("people"), Error)) { UE_LOG(LogTemp, Error, TEXT("Redline: %s"), *Error); return; }
			for (int32 g = 0; g < 2; ++g)
			{
				const TCHAR* G = g ? TEXT("F") : TEXT("M");
				const FObj& Joints = F.Root->GetObjectField(TEXT("joints"))->GetObjectField(G);
				for (int32 i = 0; i < GripL; ++i) J[g][i] = Point(Joints->GetArrayField(BoneNames[i]));
				const FValues& Grip = F.Root->GetObjectField(TEXT("grips"))->GetArrayField(G);
				Wrist[g] = Point(Grip);
				Sleeve[g] = Grip.Num() > 5 ? FVector(Grip[3]->AsNumber(), Grip[4]->AsNumber(), Grip[5]->AsNumber()).GetSafeNormal() : FVector(0, 1, 0);
				for (const auto& E : F.Root->GetObjectField(TEXT("eyes"))->GetArrayField(G)) Eye[g] += Point(E->AsArray()) * .5;
				for (int32 k = 0; k < 4; ++k) Mouth[g][k] = Point(F.Root->GetObjectField(TEXT("marks"))->GetArrayField(FString::Printf(TEXT("%s%d"), G, k)));
			}
			static const TCHAR* Grains[] = {TEXT(""), TEXT("cloth"), TEXT("knit"), TEXT("denim"), TEXT("leather"), TEXT("skin"), TEXT("hair"), TEXT("scalp"), TEXT("strand"), TEXT("face"), TEXT("eye"), TEXT("lash")};
			for (const auto& SV : F.Root->GetArrayField(TEXT("pieces")))
			{
				const FObj& S = SV->AsObject();
				FPiece Q;
				Q.At = S;
				Q.Role = S->GetStringField(TEXT("role"));
				Q.Part = S->GetStringField(TEXT("part"));
				Q.Colour = Color3(S, TEXT("color"));
				Q.Metal = S->GetNumberField(TEXT("metal")); Q.Rough = S->GetNumberField(TEXT("rough")); Q.Opacity = S->GetNumberField(TEXT("opacity"));
				const FString Grain = S->GetStringField(TEXT("grain"));
				for (int32 g = 1; g < UE_ARRAY_COUNT(Grains); ++g) if (Grain == Grains[g]) Q.Grain = g;
				const FObj* Map;
				if (S->TryGetObjectField(TEXT("when"), Map)) for (const auto& W : (*Map)->Values)
				{
					uint32 Mask = 0;
					for (const auto& V : W.Value->AsArray()) Mask |= 1u << int32(V->AsNumber());
					const FString Key(W.Key);
					for (int32 i = 0; i < RVLook::Num; ++i) if (Key == RVLook::List()[i].Key) Q.When.Add(i, Mask);
				}
				Pieces.Add(MoveTemp(Q));
			}
		}
	};

	double Bell(double V, double C, double S) { return FMath::Exp(-FMath::Square((V - C) / S)); }

	// The turn that takes the direction U0, with S0 to its side, to U1 with S1.
	FQuat Frame(const FVector& U, const FVector& Side)
	{
		const FVector A = (Side - U * (Side | U)).GetSafeNormal();
		return FQuat(FMatrix(U, A, U ^ A, FVector::ZeroVector));
	}
	FQuat Aim(const FVector& U0, const FVector& S0, const FVector& U1, const FVector& S1) { return Frame(U1, S1) * Frame(U0, S0).Inverse(); }
	FQuat AboutX(double A) { return FQuat(FVector(1, 0, 0), A); }
	FQuat AboutY(double A) { return FQuat(FVector(0, 1, 0), A); }

	// Grip coordinates in cm: u runs towards the thumb, v towards the cuff.
	// Sculpt over the fitted hand so all seven wardrobe choices still use the same rig.
	double Relief(double U, double V, bool Gloved)
	{
		double H = 0;
		for (int32 Finger = 0; Finger < 4; ++Finger)
		{
			const double X = 3.04 - 2.04 * Finger, Y = 1.58 + .22 * FMath::Square(Finger - 1.);
			const double DX = U - FMath::Lerp(X, .57 * X + .55, FMath::Clamp((V - Y) / 7., 0., 1.));
			H += Bell(DX, 0, .78) * Bell(V, Y, 1.18) * (Gloved ? .39 : .32);
			H += Bell(DX, 0, .45) * Bell(V, 4., 2.5) * (Gloved ? .065 : .105);
			if (Finger < 3) H -= .16 * Bell(U, X - 1., .34) * Bell(V, .28, 2.1);
		}
		return H;
	}

	void FinishGrip(FVector& V, FVector& N, FLinearColor& Tint, double Side, bool Gloved)
	{
		const double U = V.Y * Side, Z = V.Z;
		const double Back = FMath::SmoothStep(2.5, 4., V.X) * FMath::SmoothStep(-1., .2, N.X);
		// Tuck the hidden end of the forearm inside the sleeve on bent wrists.
		if (!Gloved && Z > 11.)
		{
			const double Taper = 1 - .45 * FMath::SmoothStep(11., 15., Z);
			V.X = 2.9 + (V.X - 2.9) * Taper;
			V.Y = Side * (.6 + (U - .6) * Taper);
		}
		const double Height = Relief(U, Z, Gloved);
		const double Du = (Relief(U+.08, Z, Gloved) - Relief(U-.08, Z, Gloved)) / .16;
		const double Dz = (Relief(U, Z+.08, Gloved) - Relief(U, Z-.08, Gloved)) / .16;
		V.X += Back * Height;
		N = (N - FVector(0, Side * Du, Dz) * Back * N.X).GetSafeNormal();
		// Ambient contact with the rim, cuff and web between index and thumb.
		const double Rim = FMath::SmoothStep(1.6, 3.3, FMath::Sqrt(V.X * V.X + Z * Z));
		const double Web = Bell(U, 4., .85) * Bell(Z, 3., 2.4);
		const double Shade = (.36 + .64 * Rim) * (1 - .6 * Web) * (1 - .48 * FMath::SmoothStep(7., 11., Z));
		const double Ridge = FMath::Clamp(1 + Back * (Height * 1.45 - .68 * FMath::Abs(Du)), .32, 1.38);
		if (Gloved)
		{
			// Dark leather side panels, padded knuckle strip and piped edges.
			const double Edge = FMath::Abs(U - .06 * Z) + .12 * Z;
			const double Seam = FMath::Max(Bell(Edge, 3.47, .22), Bell(Z, 3.65 + .08 * U * U, .22));
			const double Panel = FMath::SmoothStep(3.45, 3.9, Edge) * FMath::SmoothStep(.4, 2., Z);
			Tint = FMath::Lerp(Tint, FLinearColor(.016f,.019f,.025f), float(Panel * .92));
			Tint *= float(Shade * Ridge * (.58 - .44 * Seam * Back));
		}
		else
		{
			const float Warm = float(Bell(Z, 1.4, 1.7) * Back);
			Tint *= FLinearColor(.36f, .31f - .07f * Warm, .28f - .055f * Warm);
			Tint *= float(Shade * Ridge * (.62 + .38 * FMath::SmoothStep(-.5, 2., Z)));
		}
		Tint.A = 1;
	}

	// Smooth edge midpoints only once at dress time. Shared indices keep knuckles continuous.
	void RefineGrip(FShape& G, TArray<float>& AO)
	{
		TMap<uint64,int32> Edges;
		auto Mid = [&](int32 A, int32 B)
		{
			const uint64 Key = (uint64(FMath::Min(A,B)) << 32) | uint64(FMath::Max(A,B));
			if (const int32* Found = Edges.Find(Key)) return *Found;
			const FVector D = G.V[B] - G.V[A], NA = G.N[A], NB = G.N[B];
			const FVector P = (G.V[A] + G.V[B]) * .5 + (NB * (D | NB) - NA * (D | NA)) * .125;
			const int32 Id = G.V.Add(P);
			G.N.Add((NA + NB).GetSafeNormal());
			AO.Add((AO[A] + AO[B]) * .5f);
			Edges.Add(Key, Id);
			return Id;
		};
		const TArray<int32> Old = MoveTemp(G.T);
		G.T.Reserve(Old.Num() * 4);
		for (int32 I=0; I<Old.Num(); I+=3)
		{
			const int32 A=Old[I], B=Old[I+1], C=Old[I+2], AB=Mid(A,B), BC=Mid(B,C), CA=Mid(C,A);
			G.T.Append({A,AB,CA, AB,B,BC, CA,BC,C, AB,BC,CA});
		}
	}

	struct FSheet
	{
		TArray<FVector> V, N;
		TArray<int32> T;
		TArray<FVector2D> UV0, UV1, UV2, UV3;
		TArray<FColor> C;
	};
}

FQuat FRVFigure::Clasp(double Side, const FVector& Thumb, const FVector& Fingers, const FVector& Palm)
{
	// Squared up first: Unreal answers "no turn" to axes that are not exactly unit length.
	const FVector X = (Thumb * -Side).GetSafeNormal(), Y = (-Fingers - X * (X | -Fingers)).GetSafeNormal();
	return FQuat(FMatrix(X, Y, X ^ Y, FVector::ZeroVector));
}

FQuat FRVFigure::OnWheel(int32 Hand)
{
	const double S = Hand == 0 ? 1 : -1, C = FMath::Cos(.83), K = FMath::Sin(.83);
	return Clasp(S, FVector(0, 1, 0), FVector(S * K, 0, C), FVector(-S * C, 0, K));
}

void FRVFigure::Collect(TArray<TObjectPtr<UObject>>& Out) const { for (UObject* O : Finishes) Out.Add(O); }

double FRVFigure::HipHeight() const { return FPeople::Get().J[Kind][Hips].Y; }

void FRVFigure::Wear(const TMap<FString, int32>& Look, UObject* Outer, UProceduralMeshComponent* Body, UProceduralMeshComponent* InHead, bool bCloseUp)
{
	const FPeople& P = FPeople::Get();
	if (P.Pieces.Num() == 0 || !Body) return;
	BodyMesh = Body; HeadMesh = InHead;
	Finishes.Reset();
	int32 On[RVLook::Num];
	for (int32 i = 0; i < RVLook::Num; ++i) On[i] = RVLook::Value(Look, i);
	Kind = On[RVLook::Gender];
	if (Kind == 1) On[RVLook::Beard] = 0;
	auto Tone = [&](int32 Id) { return RVLook::Swatch(Id, On[Id]); };
	const FLinearColor Skin = Tone(RVLook::Skin), Hair = Tone(RVLook::HairTint), Coat = Tone(RVLook::Jacket), Trim = Tone(RVLook::Accent);
	const FVector Neckline = ToUE(P.J[Kind][Head]);

	enum { AtBody, AtFist, AtPalm, AtNeck, AtHead, AtLens, AtVisor, AtFace, AtEye, AtStrand, AtLash, NumSheets };
	FSheet Sheets[NumSheets];
	FSkinned* Owners[] = {&Core, &Fist, &Palm, &Neck};
	for (FSkinned* S : Owners) *S = FSkinned();
	FLinearColor LensColour(.02f, .02f, .02f), VisorColour = LensColour;
	float LensOpacity = .8f, VisorOpacity = .8f;

	// The expression, in millimetres from between the eyes; x to the left, z forward.
	const int32 Mood = On[RVLook::Mood];
	const FVector Corner = (P.Mouth[Kind][On[RVLook::Face]] - P.Eye[Kind]) * 1000;
	auto Warp = [&](FVector M)
	{
		if (Mood == 0 || M.Z < -45) return M;
		const double U = FMath::Abs(M.X), S = M.X < 0 ? -1 : 1, Mouth = Bell(U, Corner.X, 12) * Bell(M.Y, Corner.Y, 11), Cheek = Bell(U, Corner.X + 10, 15) * Bell(M.Y, Corner.Y + 28, 13), Brow = Bell(U, 22, 20) * Bell(M.Y, 17, 11), Lid = Bell(U, FMath::Abs(P.J[Kind][Head].X) + 32, 14) * Bell(M.Y, -9, 5);
		if (Mood == 1) { M.Y += 4.6 * Mouth + 2.4 * Cheek + 1.1 * Lid; M.X += S * 3.4 * Mouth; M.Z += 2.6 * Cheek - 2.2 * Mouth; }
		else { M.Y -= 3.2 * Brow + 1.2 * Mouth; M.X -= S * 1.8 * Brow; M.Z += .8 * Brow; }
		return M;
	};
	auto Local = [&](const FVector& V) { return FVector(-V.Y * .01, V.Z * .01, V.X * .01) * 1000 - P.Eye[Kind] * 1000; };
	auto Back = [&](const FVector& M) { return ToUE((M + P.Eye[Kind] * 1000) * .001); };

	FShape G;
	for (const FPiece& Q : P.Pieces)
	{
		bool bOn = true;
		for (const auto& W : Q.When) bOn &= (W.Value >> On[W.Key] & 1) != 0;
		if (!bOn) continue;
		const bool bHeadPart = Q.Part == TEXT("head");
		const int32 At = Q.Role == TEXT("visor") ? AtVisor : Q.Opacity < .99f ? AtLens : Q.Grain == Strand ? AtStrand : Q.Grain == EyeBall ? AtEye : Q.Grain == Lash ? AtLash : Q.Grain == FaceSkin ? (bHeadPart ? AtFace : AtNeck)
			: bHeadPart ? AtHead : Q.Part == TEXT("grip") ? AtFist : Q.Part == TEXT("open") ? AtPalm : AtBody;
		if (At > AtNeck && !HeadMesh) continue;
		// Under a helmet there is no room for glasses.
		if (Q.When.Contains(RVLook::Glasses) && On[RVLook::Hat] == 3) continue;
		if (At == AtLens) { LensColour = Q.Colour; LensOpacity = Q.Opacity; }
		if (At == AtVisor) { VisorColour = Q.Colour; VisorOpacity = Q.Opacity; }
		P.F.Shape(Q.At, G.V, G.N);
		FSheet& S = Sheets[At];
		const int32 Base = S.V.Num(); int32 Count = G.V.Num();

		if (Q.Grain == Strand)
		{
			// Each lock is a line of points; the ribbon grows round it here.
			const TArrayView<const uint8> Half = P.F.Get<uint8>(Q.At, TEXT("half")), Locks = P.F.Get<uint8>(Q.At, TEXT("locks"));
			const bool bFace = Q.When.Contains(RVLook::Face);
			int32 i = 0;
			for (int32 l = 0; l + 3 < Locks.Num(); l += 4)
			{
				const int32 Num = Locks[l];
				if (i + Num > Count || i + Num > Half.Num()) break;
				const float Shade = Locks[l + 1] / 180.f, Rise = Locks[l + 2] / 200.f, Id = Locks[l + 3] * 4.f;
				for (int32 k = 0; k < Num; ++k)
				{
					const FVector D = G.V[i + FMath::Min(k + 1, Num - 1)] - G.V[i + FMath::Max(k - 1, 0)], Up = G.N[i + k], Across = (D ^ Up).GetSafeNormal() * (Half[i + k] / 250.0);
					const float T = Num > 1 ? float(k) / (Num - 1) : 0;
					const FColor C = (Hair * (Shade * (.45f + .55f * FMath::SmoothStep(0.f, .45f, T)))).ToFColor(true);
					FVector Mid = G.V[i + k];
					if (bFace && Mood) Mid = Back(Warp(Local(Mid)));
					for (int32 e = -1; e < 2; ++e)
					{
						S.V.Add(Mid + Across * e + (e ? FVector::ZeroVector : Up * Across.Size() * Rise) - Neckline);
						S.N.Add((Up * .85 + Across.GetSafeNormal() * e * .5).GetSafeNormal());
						S.C.Add(C); S.UV0.Add(FVector2D::ZeroVector); S.UV1.Add(FVector2D::ZeroVector); S.UV2.Add(FVector2D::ZeroVector); S.UV3.Add(FVector2D(Id + e, T));
					}
					if (k)
					{
						const int32 A = S.V.Num() - 3;
						for (const int32 q : {0, 1}) S.T.Append({A + q, A + q + 1, A + q - 2, A + q, A + q - 2, A + q - 3});
					}
				}
				i += Num;
			}
			continue;
		}

		FLinearColor C = Q.Colour;
		float Rough = Q.Rough;
		int32 Grain = Q.Grain;
		if (Rough > .695f && Rough < .705f) Rough = Grain == 4 ? .48f : Grain == 2 ? .9f : Grain == 3 ? .86f : .82f;
		auto Dye = [&](const FLinearColor& K) { C = C * K; C.A = 1; };
		if (Q.Role == TEXT("skin")) Dye(Skin);
		else if (Q.Role == TEXT("coat") || Q.Role == TEXT("cap") || Q.Role == TEXT("beanie")) Dye(Coat);
		else if (Q.Role == TEXT("arm")) Dye(On[RVLook::Top] == 2 ? Trim : Coat);
		else if (Q.Role == TEXT("stripe")) Dye(Trim);
		else if (Q.Role == TEXT("denim")) { Dye(Tone(RVLook::Trousers)); if (Grain == 3 && On[RVLook::Trousers] != 0 && On[RVLook::Trousers] != 4) Grain = 1; }
		else if (Q.Role == TEXT("shoe")) Dye(Tone(RVLook::Shoes));
		else if (Q.Role == TEXT("glove")) Dye(Tone(RVLook::Gloves));
		else if (Q.Role == TEXT("iris")) Dye(Tone(RVLook::Eyes));

		G.T.Reset();
		P.F.Corners(Q.At, G.T);
		const TArrayView<const uint8> Light = P.F.Get<uint8>(Q.At, TEXT("shade")), Masks = P.F.Get<uint8>(Q.At, TEXT("masks"));
		const TArrayView<const int16> UV = P.F.Get<int16>(Q.At, TEXT("uv"));
		const bool bLight = Light.Num() == Count * 3, bUV = At != AtFist && UV.Num() == Count * 2, bMask = At != AtFist && Masks.Num() == Count * 6, bMoves = Mood && (At == AtFace || At == AtLash);
		const TArrayView<const uint8> Bone = P.F.Get<uint8>(Q.At, TEXT("bone"));
		TArray<float> AO;
		if (At == AtFist)
		{
			for (int32 i=0; i<Count; ++i) AO.Add(bLight ? Light[3*i] / 200.f : 1.f);
			if (bCloseUp) RefineGrip(G, AO);
			Count = G.V.Num();
			Rough = FMath::Max(.64f, Rough);
		}
		const int32 Beard = On[RVLook::Beard] == 5 ? 4 : On[RVLook::Beard];
		const float Bristle = On[RVLook::Beard] == 5 ? .5f : .62f, Crop = On[RVLook::Hair] == 11 || On[RVLook::Hair] == 14 || On[RVLook::Hair] == 3 ? .8f : 1.f;
		for (const int32 I : G.T) S.T.Add(Base + I);
		for (int32 i = 0; i < Count; ++i)
		{
			FVector V = G.V[i], N = G.N[i];
			if (bMoves)
			{
				// Move the point, and turn its normal with the skin around it.
				const FVector M = Local(V), To = Warp(M);
				if (!To.Equals(M, .02))
				{
					const FVector U = FMath::Abs(N.Z) < .8 ? FVector(0, 0, 1) : FVector(1, 0, 0), A = (U ^ N).GetSafeNormal(), B = N ^ A, New = Back(To);
					const FVector A1 = Back(Warp(Local(V + A * .1))) - New, B1 = Back(Warp(Local(V + B * .1))) - New;
					N = (A1 ^ B1).GetSafeNormal(); V = New;
				}
			}
			FLinearColor CGrip = C;
			if (At == AtFist)
			{
				FinishGrip(V, N, CGrip, Bone[0] == GripL ? 1. : -1., On[RVLook::Gloves] != 0);
				G.V[i] = V; G.N[i] = N;
			}
			// Stiff parts hang from their joint; the rest is bent from the resting shape.
			S.V.Add(At > AtNeck ? V - Neckline : V);
			S.N.Add(N);
			FLinearColor K = CGrip;
			if (At == AtFist) K *= AO[i];
			else if (bLight) K = K * FLinearColor(Light[i * 3] / 200.f, Light[i * 3 + 1] / 200.f, Light[i * 3 + 2] / 200.f);
			FColor Out = K.ToFColor(true);
			// On the face, alpha says how much hair grows there.
			Out.A = bMask ? uint8(255 * FMath::Clamp(FMath::Max3(Masks[i * 6] / 255.f * Crop, Beard ? Masks[i * 6 + Beard] / 255.f * Bristle : 0.f, Masks[i * 6 + 5] / 255.f * .55f), 0.f, 1.f)) : At == AtNeck ? 0 : 255;
			S.C.Add(Out);
			S.UV0.Add(FVector2D(V.Y * .01, V.Z * .01 - .9));
			S.UV1.Add(FVector2D(Q.Metal, FMath::Max(.08f, Rough)));
			S.UV2.Add(FVector2D(V.X * .01, Grain));
			// Pictures start at the top; the eye's own uv is measured from its middle.
			S.UV3.Add(!bUV ? FVector2D::ZeroVector : FVector2D(UV[i * 2] / 8192.0, At == AtEye ? UV[i * 2 + 1] / 8192.0 : 1 - UV[i * 2 + 1] / 8192.0));
		}
		if (At > AtNeck) continue;
		const TArrayView<const uint8> Weight = P.F.Get<uint8>(Q.At, TEXT("weight"));
		FSkinned& W = *Owners[At];
		for (int32 i = 0; i < Count; ++i)
		{
			// Draw the sleeve back from the wrist and darken the ribbed cuff.
			if (At == AtBody && (Bone[2*i] == ForeL || Bone[2*i] == ForeR || Bone[2*i] == HandL || Bone[2*i] == HandR))
			{
				const int32 Hand = Bone[2*i] <= HandL ? HandL : HandR;
				const FVector Origin = ToUE(P.J[Kind][Hand]);
				const FVector Axis = (ToUE(P.J[Kind][Hand-1]) - Origin).GetSafeNormal();
				const double Dist = (G.V[i] - Origin) | Axis;
				const double Pull = 1 - FMath::SmoothStep(3., 15., Dist);
				const double Shift = On[RVLook::Top] == 1 ? 3.6 : 2.3;
				G.V[i] += Axis * (Pull * Shift);
				S.V[Base+i] = G.V[i];
				FLinearColor ClothColour = FLinearColor::FromSRGBColor(S.C[Base+i]);
				ClothColour *= float(.72 - .39 * (1 - FMath::SmoothStep(4.7,5.5,Dist)));
				ClothColour.A = 1;
				S.C[Base+i] = ClothColour.ToFColor(true);
			}
			W.V.Add(FVector3f(G.V[i])); W.N.Add(FVector3f(G.N[i]));
			if (At == AtFist) { W.Bone.Add(Bone[0]); W.Bone.Add(Bone[0]); W.Weight.Add(0); continue; }
			W.Bone.Add(Bone[i * 2]); W.Bone.Add(Bone[i * 2 + 1]);
			W.Weight.Add(Weight[i] / 255.f);
		}
	}
	UMaterialInterface* Cloth = RVMaterials::Get(TEXT("M_RV_Figure"));
	auto Put = [&](UProceduralMeshComponent* Mesh, int32 Section, FSheet& S, UMaterialInstanceDynamic* Mat)
	{
		if (S.V.Num() == 0) return;
		Mesh->CreateMeshSection(Section, S.V, S.T, S.N, S.UV0, S.UV1, S.UV2, S.UV3, S.C, TArray<FProcMeshTangent>(), false);
		Mesh->SetMaterial(Section, Mat);
		Finishes.Add(Mat);
	};
	auto Make = [&](UMaterialInterface* M, const FLinearColor& Tint, float Rough) { return RVMaterials::Make(M, Outer, Tint, 0, Rough, FLinearColor::Black); };
	auto Skinned = [&]()
	{
		UMaterialInstanceDynamic* M = Make(RVMaterials::Get(TEXT("M_RV_Face")), FLinearColor::White, 0);
		M->SetVectorParameterValue(TEXT("Hair"), Hair);
		M->SetScalarParameterValue(TEXT("Lips"), Kind ? .8f : 0.f);
		M->SetScalarParameterValue(TEXT("Liner"), Kind ? .85f : .3f);
		return M;
	};
	auto Clear = [&](const FLinearColor& Tint, float Opacity) { UMaterialInstanceDynamic* M = Make(RVMaterials::Glass(), Tint, .05f); M->SetScalarParameterValue(TEXT("Opacity"), Opacity); return M; };
	BodyMesh->ClearAllMeshSections();
	for (int32 i = 0; i < 4; ++i) { Owners[i]->Section = i; Put(BodyMesh, i, Sheets[i], i == AtNeck ? Skinned() : Make(Cloth, FLinearColor::White, 0)); }
	if (HeadMesh)
	{
		HeadMesh->ClearAllMeshSections();
		Put(HeadMesh, 0, Sheets[AtHead], Make(Cloth, FLinearColor::White, 0));
		Put(HeadMesh, 1, Sheets[AtFace], Skinned());
		Put(HeadMesh, 2, Sheets[AtEye], Make(RVMaterials::Get(TEXT("M_RV_Eye")), FLinearColor::White, 0));
		Put(HeadMesh, 3, Sheets[AtStrand], Make(RVMaterials::Get(TEXT("M_RV_Strand")), FLinearColor::White, 0));
		UMaterialInstanceDynamic* Lashes = Make(RVMaterials::Get(TEXT("M_RV_Lash")), FLinearColor::White, 0);
		Lashes->SetScalarParameterValue(TEXT("Long"), Kind);
		Put(HeadMesh, 4, Sheets[AtLash], Lashes);
		Put(HeadMesh, 5, Sheets[AtLens], Clear(LensColour, LensOpacity));
		Put(HeadMesh, 6, Sheets[AtVisor], Clear(VisorColour, VisorOpacity));
	}
	Pose(Now, true);
}

void FRVFigure::Pose(const FRVPose& W, bool bForce)
{
	if (!BodyMesh) return;
	// A still driver costs nothing.
	auto Near = [](const FVector& A, const FVector& B) { return A.Equals(B, .0004); };
	bool bSame = !bForce && W.bHands == Now.bHands && W.bFeet == Now.bFeet && Near(W.Hip, Now.Hip) && FMath::Abs(W.Lean - Now.Lean) + FMath::Abs(W.Curl - Now.Curl) + FMath::Abs(W.Breath - Now.Breath) < .0006;
	const bool bHeadStill = bSame && FMath::Abs(W.Yaw - Now.Yaw) + FMath::Abs(W.Nod - Now.Nod) < .002;
	for (int32 i = 0; i < 2 && bSame; ++i)
		bSame = Near(W.Hand[i].At, Now.Hand[i].At) && W.Hand[i].Turn.AngularDistance(Now.Hand[i].Turn) < .004 && FMath::Abs(W.Hand[i].Open - Now.Hand[i].Open) < .01 && Near(W.Foot[i], Now.Foot[i]) && FMath::Abs(W.FootPitch[i] - Now.FootPitch[i]) < .004;
	if (bSame && bHeadStill) return;
	const bool bSwap = bForce || W.bHands != Now.bHands;
	Now = W;

	const FPeople& P = FPeople::Get();
	const FVector* J = P.J[Kind];
	FVector* At = BonesAt;
	FQuat* Q = BonesTurn;
	auto Limb = [&](int32 A, int32 B, int32 C, const FVector& From, const FVector& To, const FVector& Pole, const FVector& Rest)
	{
		const double L1 = FVector::Dist(J[A], J[B]), L2 = FVector::Dist(J[B], J[C]);
		FVector D = To - From;
		const double L = FMath::Clamp(D.Size(), .05, (L1 + L2) * .997);
		D.Normalize();
		const FVector Side = (Pole - D * (Pole | D)).GetSafeNormal();
		const double K = (L1 * L1 + L * L - L2 * L2) / (2 * L), H = FMath::Sqrt(FMath::Max(0.0, L1 * L1 - K * K));
		const FVector E = From + D * K + Side * H, End = From + D * L;
		At[A] = From; Q[A] = Aim((J[B] - J[A]).GetSafeNormal(), Rest, (E - From).GetSafeNormal(), Side);
		At[B] = E; Q[B] = Aim((J[C] - J[B]).GetSafeNormal(), Rest, (End - E).GetSafeNormal(), Side);
		return End;
	};
	At[Hips] = W.Hip; Q[Hips] = AboutX(-W.Lean);
	At[Chest] = Q[Hips].RotateVector(J[Chest] - J[Hips]) + At[Hips];
	Q[Chest] = AboutX(-W.Lean + W.Curl - W.Breath);
	At[Head] = Q[Chest].RotateVector(J[Head] - J[Chest]) + At[Chest];
	Q[Head] = AboutY(W.Yaw) * AboutX(W.Nod);
	for (int32 i = 0; i < 2; ++i)
	{
		const double S = i ? -1 : 1;
		const int32 A = i ? ArmR : ArmL, T = i ? ThighR : ThighL, G = i ? GripR : GripL;
		const FVector Shoulder = Q[Chest].RotateVector(J[A] - J[Chest]) + At[Chest], Reach = (J[A + 2] - J[A]).GetSafeNormal();
		// Which way the elbow points at rest.
		const FVector Out = J[A + 1] - J[A], Back = (Out - Reach * (Out | Reach)).GetSafeNormal();
		if (W.bHands)
		{
			const FRVHold& H = W.Hand[i];
			At[G] = H.At; Q[G] = H.Turn;
			const FVector Wrist = H.Turn.RotateVector(P.Wrist[Kind] * FVector(S, 1, 1)) + H.At;
			At[A + 2] = Limb(A, A + 1, A + 2, Shoulder, Wrist, FVector(S * W.Elbow, -1, -.25), Back);
			Q[A + 2] = Q[A + 1];
			// The hand goes where the arm can reach.
			At[G] += At[A + 2] - Wrist;
			Cuff[i] = FQuat::FindBetweenNormals(H.Turn.RotateVector(P.Sleeve[Kind] * FVector(S, 1, 1)), (At[A + 1] - At[A + 2]).GetSafeNormal()) * H.Turn;		}
		else
		{
			// At rest the arms hang beside the body.
			auto To = [](const FVector& From, const FVector& Want) { return FQuat::FindBetweenNormals(From.GetSafeNormal(), Want.GetSafeNormal()); };
			const FVector Upper = Q[Chest].RotateVector(J[A + 1] - J[A]);
			At[A] = Shoulder + Q[Chest].RotateVector(FVector(-S * .016, -.012, 0)); Q[A] = To(Upper, FVector(S * .2, -1, -.05)) * Q[Chest];
			At[A + 1] = Q[A].RotateVector(J[A + 1] - J[A]) + At[A];
			Q[A + 1] = To(Q[A].RotateVector(J[A + 2] - J[A + 1]), FVector(S * .05, -1, .24)) * Q[A];
			At[A + 2] = Q[A + 1].RotateVector(J[A + 2] - J[A + 1]) + At[A + 1]; Q[A + 2] = Q[A + 1];
			At[G] = At[A + 2]; Q[G] = Q[A + 2];
		}
		const FVector Top = Q[Hips].RotateVector(J[T] - J[Hips]) + At[Hips];
		if (W.bFeet)
		{
			At[T + 2] = Limb(T, T + 1, T + 2, Top, W.Foot[i] + FVector(0, J[T + 2].Y - .0897, 0), FVector(S * W.Knee, 1, .55), FVector(0, 0, 1));
			Q[T + 2] = AboutY(-S * .18) * AboutX(W.FootPitch[i]);
		}
		else for (int32 k = 0; k < 3; ++k) { At[T + k] = J[T + k] - J[Hips] + At[Hips]; Q[T + k] = FQuat::Identity; }
	}
	if (HeadMesh) HeadMesh->SetRelativeTransform(FTransform(ToUE(Q[Head]), ToUE(At[Head])));
	// The neck follows every turn of the head.
	Bend(Neck, nullptr);
	if (bSame) return;
	const double Open[] = {W.Hand[0].Open, W.Hand[1].Open};
	Bend(Core, nullptr);
	if (W.bHands) Bend(Fist, Open); else Bend(Palm, nullptr);
	if (bSwap) { BodyMesh->SetMeshSectionVisible(Fist.Section, W.bHands); BodyMesh->SetMeshSectionVisible(Palm.Section, !W.bHands); }
}

void FRVFigure::Bend(FSkinned& S, const double* Open)
{
	const int32 Count = S.V.Num();
	if (Count == 0 || S.Section < 0) return;
	struct FJoint { FMatrix44f M; };
	FJoint Joint[NumBones];
	const FPeople& Folk = FPeople::Get();
	const FVector* J = Folk.J[Kind];
	for (int32 b = 0; b < NumBones; ++b)
		Joint[b].M = FMatrix44f(FTransform(-ToUE(J[b])).ToMatrixNoScale() * FTransform(ToUE(BonesTurn[b]), ToUE(BonesAt[b])).ToMatrixNoScale());
	// A fist ends in a wrist that bends to meet the sleeve.
	FMatrix44f Wrists[2];
	if (Open) for (int32 i = 0; i < 2; ++i)
	{
		const FVector Rest = Folk.Wrist[Kind] * FVector(i ? -1 : 1, 1, 1);
		Wrists[i] = FMatrix44f(FTransform(-ToUE(Rest)).ToMatrixNoScale() * FTransform(ToUE(Cuff[i]), ToUE(BonesAt[i ? HandR : HandL])).ToMatrixNoScale());
	}
	static TArray<FVector> V, N;	V.SetNumUninitialized(Count);
	N.SetNumUninitialized(Count);
	constexpr int32 Batch = 2048;
	ParallelFor((Count + Batch - 1) / Batch, [&](int32 Part)
	{
		for (int32 i = Part * Batch, End = FMath::Min(Count, i + Batch); i < End; ++i)
		{
			const int32 A = FMath::Min<int32>(S.Bone[i * 2], NumBones - 1), B = FMath::Min<int32>(S.Bone[i * 2 + 1], NumBones - 1);
			FVector3f P = S.V[i], D = S.N[i];
			if (Open)
			{
				// Straighten the curled fingers: unroll what is wrapped round the bar, from the knuckles on.
				// The thumb is on the other side of the bar and stays.
				const float O = float(Open[A == GripR]) * (1 - FMath::SmoothStep(3.9f, 4.8f, A == GripR ? -P.Y : P.Y));
				if (O > .01f)
				{
					constexpr float Cy = 0, Cz = 0, R0 = 2.4f; // cm, in the hand's own axes (x forward, z up)
					const float Dy = P.Z - Cy, Dz = P.X - Cz;
					float Phi = FMath::Atan2(-Dy, Dz);
					const bool bTip = Dy >= 0 && Dz < -1.f && P.Z < 2.7f;
					if (Phi < 0 && bTip) Phi += UE_TWO_PI;
					if (Phi > 0 && (Dy < 0 || bTip))
					{
						const float K = 1 - .8f * O, Rho = R0 / K, Out = FMath::Sqrt(Dy * Dy + Dz * Dz) - R0, To = Phi * K, Turn = Phi - To;
						P.X = Cz + R0 - Rho + (Rho + Out) * FMath::Cos(To);
						P.Z = Cy - (Rho + Out) * FMath::Sin(To);
						const float C = FMath::Cos(Turn), Sn = FMath::Sin(Turn), X = D.X, Z = D.Z;
						D.X = X * C - Z * Sn; D.Z = X * Sn + Z * C;
					}
				}
			}
			const float W = S.Weight[i];
			FVector3f Pa = Joint[A].M.TransformPosition(P), Na = Joint[A].M.TransformVector(D);
			if (W > .003f)
			{
				Pa = FMath::Lerp(Pa, FVector3f(Joint[B].M.TransformPosition(P)), W);
				Na = FMath::Lerp(Na, FVector3f(Joint[B].M.TransformVector(D)), W);
			}
			if (Open)
			{
				const float K = FMath::SmoothStep(6.f, 11.8f, S.V[i].Z);
				if (K > 0)
				{
					const FMatrix44f& M = Wrists[A == GripR];
					Pa = FMath::Lerp(Pa, FVector3f(M.TransformPosition(P)), K);
					Na = FMath::Lerp(Na, FVector3f(M.TransformVector(D)), K);
				}
			}
			V[i] = FVector(Pa);			N[i] = FVector(Na.GetSafeNormal());
		}
	});
	BodyMesh->UpdateMeshSection(S.Section, V, N, TArray<FVector2D>(), TArray<FColor>(), TArray<FProcMeshTangent>());
}
