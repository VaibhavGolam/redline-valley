#include "RVMesh.h"
#include "ProceduralMeshComponent.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Engine/StaticMesh.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"

namespace
{
	UMaterialInterface* LoadOr(const TCHAR* Path)
	{
		UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, Path);
		if (!M)
		{
			UE_LOG(LogTemp, Warning, TEXT("Redline: %s not found, using the default material. Run Tools/setup_content.py."), Path);
			M = UMaterial::GetDefaultMaterial(MD_Surface);
		}
		return M;
	}

	// Front faces in Unreal: (B - A) x (C - A) points away from the viewer.
	// Flip this if the first run shows terrain lit from below.
	constexpr bool bFlipWinding = false;
}

UMaterialInterface* RVMaterials::Get(const TCHAR* Name)
{
	static TMap<FString, TWeakObjectPtr<UMaterialInterface>> Cache;
	TWeakObjectPtr<UMaterialInterface>& Cached = Cache.FindOrAdd(Name);
	if (!Cached.IsValid()) Cached = LoadOr(*FString::Printf(TEXT("/Game/RV/Materials/%s.%s"), Name, Name));
	return Cached.Get();
}

UMaterialInterface* RVMaterials::Surface() { return Get(TEXT("M_RV_Surface")); }
UMaterialInterface* RVMaterials::Paint() { return Get(TEXT("M_RV_Paint")); }
UMaterialInterface* RVMaterials::Glass() { return Get(TEXT("M_RV_Glass")); }
UMaterialInterface* RVMaterials::Picture() { return Get(TEXT("M_RV_Picture")); }

UMaterialInstanceDynamic* RVMaterials::Make(UMaterialInterface* Parent, UObject* Outer, const FLinearColor& Tint, float Metallic, float Roughness, const FLinearColor& Emissive)
{
	UMaterialInstanceDynamic* M = UMaterialInstanceDynamic::Create(Parent, Outer);
	M->SetVectorParameterValue(TEXT("Tint"), Tint);
	M->SetScalarParameterValue(TEXT("Metallic"), Metallic);
	M->SetScalarParameterValue(TEXT("Roughness"), Roughness);
	M->SetVectorParameterValue(TEXT("Emissive"), Emissive);
	return M;
}

int32 FRVMeshBuilder::Add(const FVector& P, const FVector& Normal, const FLinearColor& Color)
{
	V.Add(P);
	N.Add(Normal);
	C.Add(Color.ToFColor(true));
	return V.Num() - 1;
}

int32 FRVMeshBuilder::AddRaw(const FVector& P, const FVector& Normal, float R, float G, float B, float A)
{
	auto Byte = [](float X) { return uint8(FMath::Clamp(FMath::RoundToInt(X * 255), 0, 255)); };
	V.Add(P);
	N.Add(Normal);
	C.Add(FColor(Byte(R), Byte(G), Byte(B), Byte(A)));
	return V.Num() - 1;
}

void FRVMeshBuilder::Tri(int32 A, int32 B, int32 Cc, const FVector& Facing)
{
	const FVector Cross = FVector::CrossProduct(V[B] - V[A], V[Cc] - V[A]);
	const bool bSwap = (FVector::DotProduct(Cross, Facing) > 0) != bFlipWinding;
	T.Add(A);
	T.Add(bSwap ? Cc : B);
	T.Add(bSwap ? B : Cc);
}

void FRVMeshBuilder::Box(const FTransform& Xf, const FVector& Size, const FLinearColor& Color)
{
	const FVector H = Size * .5;
	static const FVector Axes[3] = {FVector::XAxisVector, FVector::YAxisVector, FVector::ZAxisVector};
	for (int32 Axis = 0; Axis < 3; ++Axis)
	{
		for (int32 Dir = -1; Dir <= 1; Dir += 2)
		{
			const FVector Normal = Axes[Axis] * Dir;
			const FVector U = Axes[(Axis + 1) % 3], W = Axes[(Axis + 2) % 3];
			const FVector Center = Normal * H[Axis];
			const double HU = H[(Axis + 1) % 3], HW = H[(Axis + 2) % 3];
			const FVector WorldN = Xf.TransformVectorNoScale(Normal);
			int32 I[4];
			const FVector Corners[4] = {Center - U * HU - W * HW, Center + U * HU - W * HW, Center + U * HU + W * HW, Center - U * HU + W * HW};
			for (int32 k = 0; k < 4; ++k) I[k] = Add(Xf.TransformPosition(Corners[k]), WorldN, Color);
			Quad(I[0], I[1], I[2], I[3], WorldN);
		}
	}
}

void FRVMeshBuilder::Prism(const FVector& Base, float Radius, float Height, int32 Sides, const FLinearColor& Color, float TopScale)
{
	const FVector Up = FVector::UpVector;
	for (int32 i = 0; i < Sides; ++i)
	{
		const float A0 = 2 * PI * i / Sides, A1 = 2 * PI * (i + 1) / Sides;
		const FVector D0(FMath::Cos(A0), FMath::Sin(A0), 0), D1(FMath::Cos(A1), FMath::Sin(A1), 0);
		const FVector Nrm = (D0 + D1).GetSafeNormal();
		const int32 a = Add(Base + D0 * Radius, Nrm, Color);
		const int32 b = Add(Base + D1 * Radius, Nrm, Color);
		const int32 c = Add(Base + D1 * Radius * TopScale + Up * Height, Nrm, Color);
		const int32 d = Add(Base + D0 * Radius * TopScale + Up * Height, Nrm, Color);
		Quad(a, b, c, d, Nrm);
	}
}

void FRVMeshBuilder::Slab(const FTransform& Xf, float Thick, float Width, float Shoulder, float From, float To, const FLinearColor& Color)
{
	const float R = Width * .5f, Bevel = 2.2f, Hx = Thick * .5f;
	// Half the width at a height: straight sides, then a half circle.
	auto Reach = [&](float Z) { const float U = FMath::Clamp((Z - Shoulder) / R, 0.f, 1.f); return R * FMath::Sqrt(FMath::Max(0.f, 1 - U * U)); };
	TArray<float> Rows;
	Rows.Add(From);
	for (int32 i = 0; i <= 14; ++i) { const float Z = Shoulder + R * FMath::Sin(i / 14.f * PI * .5f); if (Z > From + .1f && Z < To - .1f) Rows.Add(Z); }
	Rows.Add(FMath::Min(To, Shoulder + R));
	const FVector Middle(0, 0, Shoulder);
	auto Out = [&](float Y, float Z) { return Z <= Shoulder ? FVector(0, Y < 0 ? -1 : 1, 0) : (FVector(0, Y, Z) - Middle).GetSafeNormal(); };
	auto Put = [&](const FVector& P, const FVector& Nrm) { return Add(Xf.TransformPosition(P), Xf.TransformVectorNoScale(Nrm), Color); };
	for (int32 i = 0; i + 1 < Rows.Num(); ++i)
	{
		const float Z0 = Rows[i], Z1 = Rows[i + 1];
		for (int32 Side = -1; Side <= 1; Side += 2)
		{
			const FVector N0 = Out(Side * FMath::Max(Reach(Z0), .01f), Z0), N1 = Out(Side * FMath::Max(Reach(Z1), .01f), Z1);
			const FVector E0(0, Side * Reach(Z0), Z0), E1(0, Side * Reach(Z1), Z1);
			// The narrow rim, then the bevel to each face.
			const FVector Hw(Hx - Bevel, 0, 0);
			QuadAuto(Put(E0 - Hw, N0), Put(E0 + Hw, N0), Put(E1 + Hw, N1), Put(E1 - Hw, N1));
			for (int32 Face = -1; Face <= 1; Face += 2)
			{
				const FVector F(Face, 0, 0);
				QuadAuto(Put(E0 + Hw * Face, N0), Put(E0 - N0 * Bevel + F * Hx, F), Put(E1 - N1 * Bevel + F * Hx, F), Put(E1 + Hw * Face, N1));
				const FVector I0 = E0 - N0 * Bevel, I1 = E1 - N1 * Bevel;
				QuadAuto(Put(FVector(0, 0, I0.Z) + F * Hx, F), Put(I0 + F * Hx, F), Put(I1 + F * Hx, F), Put(FVector(0, 0, I1.Z) + F * Hx, F));
			}
		}
	}
}

void FRVMeshBuilder::EdgeStone(const FTransform& Xf, const FVector& Half, const FLinearColor& Color, const FLinearColor& Foot)
{
	constexpr int32 Sides = 12;
	static const FVector2D Rings[] = {{1, -.25}, {.99, .3}, {.99, .3}, {.95, .7}, {.87, .86}, {.66, .96}, {.36, 1.0}, {0, 1.01}}; // reach, height
	const int32 Num = UE_ARRAY_COUNT(Rings), First = V.Num();
	for (int32 r = 0; r < Num; ++r)
	{
		const FVector2D Rise = Rings[FMath::Min(r + 1, Num - 1)] - Rings[FMath::Max(r - 1, 0)];
		for (int32 i = 0; i < Sides; ++i)
		{
			const double A = 2 * PI * i / Sides, Cx = FMath::Cos(A), Sy = FMath::Sin(A);
			// Between a circle and a box, so that it reads as a cut stone.
			const double Q = 1 / FMath::Pow(FMath::Pow(FMath::Abs(Cx), 3.2) + FMath::Pow(FMath::Abs(Sy), 3.2), 1 / 3.2);
			const FVector P(Cx * Q * Half.X * Rings[r].X, Sy * Q * Half.Y * Rings[r].X, Rings[r].Y * Half.Z * 2);
			const FVector Nrm = r >= Num - 1 ? FVector::UpVector : FVector(Cx * Rise.Y * Half.Z * 2, Sy * Rise.Y * Half.Z * 2, -Rise.X * Half.X).GetSafeNormal();
			Add(Xf.TransformPosition(P), Xf.TransformVectorNoScale(Nrm), r < 2 ? Foot : Color);
		}
	}
	for (int32 r = 0; r + 1 < Num; ++r)
		for (int32 i = 0; i < Sides && r != 1; ++i)
		{
			const int32 a = First + r * Sides + i, b = First + r * Sides + (i + 1) % Sides;
			QuadAuto(a, b, b + Sides, a + Sides);
		}
}

void FRVMeshBuilder::Blob(const FVector& Center, const FVector& Radius, const FLinearColor& Color, uint32 Seed, float Wobble)
{
	// Icosahedron subdivided once: 42 vertices, 80 faces.
	static TArray<FVector> Verts;
	static TArray<FIntVector> Faces;
	if (Verts.Num() == 0)
	{
		const double G = (1 + FMath::Sqrt(5.0)) / 2;
		TArray<FVector> Base = {{-1, G, 0}, {1, G, 0}, {-1, -G, 0}, {1, -G, 0}, {0, -1, G}, {0, 1, G}, {0, -1, -G}, {0, 1, -G}, {G, 0, -1}, {G, 0, 1}, {-G, 0, -1}, {-G, 0, 1}};
		TArray<FIntVector> BaseF = {{0, 11, 5}, {0, 5, 1}, {0, 1, 7}, {0, 7, 10}, {0, 10, 11}, {1, 5, 9}, {5, 11, 4}, {11, 10, 2}, {10, 7, 6}, {7, 1, 8},
			{3, 9, 4}, {3, 4, 2}, {3, 2, 6}, {3, 6, 8}, {3, 8, 9}, {4, 9, 5}, {2, 4, 11}, {6, 2, 10}, {8, 6, 7}, {9, 8, 1}};
		for (FVector& P : Base) P.Normalize();
		Verts = Base;
		TMap<uint64, int32> Mid;
		auto Middle = [&](int32 A, int32 B)
		{
			const uint64 Key = (uint64)FMath::Min(A, B) << 32 | (uint32)FMath::Max(A, B);
			if (int32* Found = Mid.Find(Key)) return *Found;
			const int32 I = Verts.Add(((Verts[A] + Verts[B]) * .5).GetSafeNormal());
			Mid.Add(Key, I);
			return I;
		};
		for (const FIntVector& F : BaseF)
		{
			const int32 A = Middle(F.X, F.Y), B = Middle(F.Y, F.Z), Cc = Middle(F.Z, F.X);
			Faces.Add({F.X, A, Cc}); Faces.Add({F.Y, B, A}); Faces.Add({F.Z, Cc, B}); Faces.Add({A, B, Cc});
		}
	}
	FRandomStream R(Seed);
	TArray<FVector> P;
	P.SetNum(Verts.Num());
	for (int32 i = 0; i < Verts.Num(); ++i)
	{
		P[i] = Center + Verts[i] * Radius * (1 + Wobble * (R.FRand() * 2 - 1));
	}
	// Flat shading reads well at a distance and keeps the crowns crisp.
	for (const FIntVector& F : Faces)
	{
		const FVector Mid = (P[F.X] + P[F.Y] + P[F.Z]) / 3;
		const FVector Out = (Mid - Center).GetSafeNormal();
		FVector Nrm = FVector::CrossProduct(P[F.Y] - P[F.X], P[F.Z] - P[F.X]).GetSafeNormal();
		if (FVector::DotProduct(Nrm, Out) < 0) Nrm = -Nrm;
		const float Shade = .82f + .18f * FMath::Clamp(float(Nrm.Z), 0.f, 1.f);
		const FLinearColor Col(Color.R * Shade, Color.G * Shade, Color.B * Shade, 1);
		const int32 a = Add(P[F.X], Nrm, Col), b = Add(P[F.Y], Nrm, Col), c = Add(P[F.Z], Nrm, Col);
		Tri(a, b, c, Nrm);
	}
}

UStaticMesh* FRVMeshBuilder::Bake(UObject* Outer, const TArray<TPair<FRVMeshBuilder*, UMaterialInterface*>>& All, int32 Full, float AwaySize)
{
	UStaticMesh* Mesh = NewObject<UStaticMesh>(Outer);
	auto Write = [Mesh](FMeshDescription& Shape, const TArrayView<const TPair<FRVMeshBuilder*, UMaterialInterface*>> Parts, bool bAgain)
	{
	FStaticMeshAttributes Attributes(Shape);
	Attributes.Register();
	TVertexAttributesRef<FVector3f> At = Attributes.GetVertexPositions();
	TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals(), Tangents = Attributes.GetVertexInstanceTangents();
	TVertexInstanceAttributesRef<float> Signs = Attributes.GetVertexInstanceBinormalSigns();
	TVertexInstanceAttributesRef<FVector4f> Colours = Attributes.GetVertexInstanceColors();
	TVertexInstanceAttributesRef<FVector2f> UVs = Attributes.GetVertexInstanceUVs();
	bool bShine = false;
	for (const auto& P : Parts) bShine |= P.Key->Shine.Num() > 0;
	if (bShine) UVs.SetNumChannels(2);
	TPolygonGroupAttributesRef<FName> Slots = Attributes.GetPolygonGroupMaterialSlotNames();
	int32 Points = 0, Faces = 0;
	for (const auto& P : Parts) { Points += P.Key->V.Num(); Faces += P.Key->T.Num() / 3; }
	if (!Faces) return false;
	Shape.ReserveNewVertices(Points); Shape.ReserveNewVertexInstances(Points); Shape.ReserveNewTriangles(Faces);

	for (const auto& P : Parts)
	{
		const FRVMeshBuilder& B = *P.Key;
		if (B.IsEmpty()) continue;
		const int32 Same = Mesh->GetStaticMaterials().IndexOfByPredicate([&](const FStaticMaterial& M) { return M.MaterialInterface == P.Value; });
		const bool bNew = Same < 0 || !bAgain;
		const FName Slot = bNew ? FName(TEXT("Part"), Mesh->GetStaticMaterials().Num() + 1) : Mesh->GetStaticMaterials()[Same].MaterialSlotName;
		if (bNew)
		{
			FStaticMaterial Coat(P.Value, Slot);
			Coat.UVChannelData = FMeshUVChannelInfo(1000.f); // for texture streaming; the packaged game does not work it out
#if WITH_EDITORONLY_DATA
			Coat.ImportedMaterialSlotName = Slot;
#endif
			Mesh->GetStaticMaterials().Add(Coat);
		}
		const FPolygonGroupID Group = Shape.CreatePolygonGroup();
		Slots[Group] = Slot;
		TArray<FVertexInstanceID> Corner;
		Corner.Reserve(B.V.Num());
		for (int32 i = 0; i < B.V.Num(); ++i)
		{
			const FVertexID Vertex = Shape.CreateVertex();
			At[Vertex] = FVector3f(B.V[i]);
			const FVertexInstanceID I = Shape.CreateVertexInstance(Vertex);
			Normals[I] = FVector3f(B.N[i]);
			// The materials work in world space; any direction across the normal will do.
			Tangents[I] = FVector3f(FVector::CrossProduct(B.N[i], FMath::Abs(B.N[i].X) < .9 ? FVector::XAxisVector : FVector::YAxisVector).GetSafeNormal());
			Signs[I] = 1;
			Colours[I] = FVector4f(FLinearColor(B.C[i]));
			UVs.Set(I, 0, B.UV.IsValidIndex(i) ? FVector2f(B.UV[i]) : FVector2f::ZeroVector);
			if (bShine) UVs.Set(I, 1, B.Shine.IsValidIndex(i) ? FVector2f(B.Shine[i]) : FVector2f::ZeroVector);
			Corner.Add(I);
		}
		for (int32 i = 0; i + 2 < B.T.Num(); i += 3)
		{
			const FVertexInstanceID Three[3] = {Corner[B.T[i]], Corner[B.T[i + 1]], Corner[B.T[i + 2]]};
			if (B.T[i] == B.T[i + 1] || B.T[i] == B.T[i + 2] || B.T[i + 1] == B.T[i + 2]) continue;
			Shape.CreateTriangle(Group, Three);
		}
	}
	return true;
	};
	const TArrayView<const TPair<FRVMeshBuilder*, UMaterialInterface*>> Parts = All;
	FMeshDescription Shape, Plain;
	if (!Write(Shape, Full ? Parts.Left(Full) : Parts, false)) return nullptr;
	const bool bTwo = Full && Full < All.Num() && Write(Plain, Parts.RightChop(Full), true);
	UStaticMesh::FBuildMeshDescriptionsParams How;
	How.bFastBuild = true;
	How.bMarkPackageDirty = How.bCommitMeshDescription = false;
	UStaticMesh::FBuildMeshDescriptionsLODParams Fine;
	Fine.bUseHighPrecisionTangentBasis = Fine.bUseFullPrecisionUVs = true;
	How.PerLODOverrides.Add(Fine);
	if (bTwo) How.PerLODOverrides.Add(Fine);
	TArray<const FMeshDescription*> Levels = {&Shape};
	if (bTwo) Levels.Add(&Plain);
	Mesh->BuildFromMeshDescriptions(Levels, How);
	if (FStaticMeshRenderData* Data = bTwo ? Mesh->GetRenderData() : nullptr) { Data->ScreenSize[0].Default = 4; Data->ScreenSize[1].Default = AwaySize; }
	return Mesh;
}

void FRVMeshBuilder::Commit(UProceduralMeshComponent* Mesh, int32 Section, UMaterialInterface* Material, bool bCollision)
{
	if (IsEmpty()) return;
	Mesh->CreateMeshSection(Section, V, T, N, UV, C, TArray<FProcMeshTangent>(), bCollision);
	Mesh->SetMaterial(Section, Material);
}
