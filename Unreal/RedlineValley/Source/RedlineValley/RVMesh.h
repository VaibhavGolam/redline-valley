#pragma once

#include "CoreMinimal.h"

class UProceduralMeshComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UObject;
class UStaticMesh;

// Materials made by Tools/setup_content.py. Surface and Paint have a VertexColor (sRGB) * Tint
// base colour, plus Metallic, Roughness and Emissive parameters.
namespace RVMaterials
{
	UMaterialInterface* Surface();
	UMaterialInterface* Paint();
	UMaterialInterface* Glass();
	UMaterialInterface* Picture();
	UMaterialInterface* Get(const TCHAR* Name); // any other material in /Game/RV/Materials
	UMaterialInstanceDynamic* Make(UMaterialInterface* Parent, UObject* Outer, const FLinearColor& Tint,
		float Metallic = 0.f, float Roughness = .6f, const FLinearColor& Emissive = FLinearColor::Black);
}

// Collects triangles for one procedural mesh section. Positions in centimetres,
// relative to the owning component.
struct FRVMeshBuilder
{
	TArray<FVector> V;
	TArray<FVector> N;
	TArray<FColor> C;
	TArray<int32> T;
	TArray<FVector2D> UV; // optional, one per vertex
	TArray<FVector2D> Shine; // optional, metal and roughness per vertex, for baked meshes

	bool IsEmpty() const { return T.Num() == 0; }
	int32 Add(const FVector& P, const FVector& Normal, const FLinearColor& Color);
	// Stores four plain 0..1 values for the ground materials instead of a colour.
	int32 AddRaw(const FVector& P, const FVector& Normal, float R, float G, float B, float A);
	// Adds a triangle whose front face points along Facing.
	void Tri(int32 A, int32 B, int32 Cc, const FVector& Facing);
	void Quad(int32 A, int32 B, int32 Cc, int32 D, const FVector& Facing) { Tri(A, B, Cc, Facing); Tri(A, Cc, D, Facing); }
	// Quad facing the average of its stored vertex normals.
	void QuadAuto(int32 A, int32 B, int32 Cc, int32 D) { Quad(A, B, Cc, D, N[A] + N[B] + N[Cc] + N[D]); }

	// Flat-shaded oriented box. Size is the full extent in cm, in the box's local axes.
	void Box(const FTransform& Xf, const FVector& Size, const FLinearColor& Color);
	// Low-poly vertical prism (tree trunks, posts).
	void Prism(const FVector& Base, float Radius, float Height, int32 Sides, const FLinearColor& Color, float TopScale = 1.f);
	// A round-headed slab, like an Indian kilometre stone: X is its thickness, Y its width, the foot at the
	// origin. Only the part between From and To (heights in cm) is made, so the head can have another colour.
	void Slab(const FTransform& Xf, float Thick, float Width, float Shoulder, float From, float To, const FLinearColor& Color);
	// A worn, round-topped edge stone standing on the origin. Its foot has another colour.
	void EdgeStone(const FTransform& Xf, const FVector& Half, const FLinearColor& Color, const FLinearColor& Foot);
	// Low-poly blob (tree crowns, shrubs, boulders): an icosphere with per-vertex wobble.
	void Blob(const FVector& Center, const FVector& Radius, const FLinearColor& Color, uint32 Seed, float Wobble = .18f);

	// Joins several finished parts into one static mesh, one material each. For everything that never
	// changes shape: it draws faster than a procedural mesh and is seen by the sun's shadow maps.
	static UStaticMesh* Bake(UObject* Outer, const TArray<TPair<FRVMeshBuilder*, UMaterialInterface*>>& Parts, int32 Full = 0, float AwaySize = 0); // from the part Full on: the plain shape, shown when it is smaller than AwaySize of the screen

	void Commit(UProceduralMeshComponent* Mesh, int32 Section, UMaterialInterface* Material, bool bCollision = false);
};
