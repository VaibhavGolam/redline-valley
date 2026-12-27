#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RVDrive.h"
#include "RVEffects.generated.h"

class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class ARVWorld;
struct FRVCarModel;

// Tyre smoke, dust, skid marks and exhaust flames for every car in a race.
UCLASS()
class REDLINEVALLEY_API ARVEffects : public AActor
{
	GENERATED_BODY()

public:
	ARVEffects();
	// One car, once a frame. Shell is where the body sits. Returns how loud a pop the exhaust makes now, 0 for none.
	float Run(int32 Slot, const FRVCarState& P, const FRVCarModel& Model, const FTransform& Ground, const FTransform& Shell, bool bHideFlames, float Dt);
	void Draw(ARVWorld* World, const FVector& Eye, float Dt);
	void Clear();
	void Mist(const FVector& At, float Dt); // spray at the foot of a waterfall
	void Splash(const FTransform& Ground, double Speed, float Dt); // through standing water
	void Kick(const FVector& At, int32 Num); // a puff of dust and grit
	// Lets the exhaust crackle by hand, in the garage and for pictures.
	void Crackle(int32 Slot, int32 Pops);

private:
	struct FPuff { FVector At, Way; float Age, Life, Size, Grow, Thick, Seed; FLinearColor Tint; };
	struct FFlame { int32 Slot, Tip; float Age, Life, Size, Seed; };
	struct FMark { FVector A, B; float Born, Dark, Along; bool bStart; };
	struct FCarFx
	{
		TArray<FVector> Tips;
		FTransform Shell;
		FVector Last[4];
		bool bDown[4] = {false, false, false, false};
		float Along[4] = {0, 0, 0, 0};
		double Owed = 0, Dust = 0, GasHigh = 0, Next = 0, Rest = 0;
		int32 Pops = 0, Gear = 1;
		float Force = 0;
		bool bArmed = false, bHide = false;
	};
	enum : int32 { MaxPuffs = 240, MaxMarks = 900 };
	FCarFx Cars[6];
	TArray<FPuff> Puffs;
	// Reused by all three quad streams. No transient allocations after warm-up.
	TArray<FVector> Vertices, Normals;
	TArray<FVector2D> TexCoords, ExtraCoords;
	TArray<FColor> Colours;
	TArray<int32> Indices;
	TArray<FFlame> Flames;
	TArray<FMark> Marks;
	int32 MarkAt = 0;
	bool bMarks = false;
	float Clock = 0, Glare = 0, Wetting = 0;
	FVector Anchor = FVector::ZeroVector, GlareAt = FVector::ZeroVector;
	FRandomStream Dice;
	void Puff(const FVector& At, const FVector& Way, float Life, float Size, float Grow, float Thick, const FLinearColor& Tint);

	UPROPERTY() TObjectPtr<USceneComponent> Root;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Smoke;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Skids;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Fire;
	UPROPERTY() TObjectPtr<UPointLightComponent> Flash;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SmokeMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SkidMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> FireMat;
};
