#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RVCarModel.h"
#include "RVDrive.h"
#include "RVLink.h"
#include "RVRival.generated.h"

class UProceduralMeshComponent;
class USpotLightComponent;
class UTextureRenderTarget2D;
class ARVWorld;

// The friend's car: the outside of a car and its driver, put where the messages say.
UCLASS()
class REDLINEVALLEY_API ARVRival : public AActor
{
	GENERATED_BODY()

public:
	ARVRival();
	void Wear(const FRVCard& Card);
	void Show(const FRVMoment& M, float Dt, ARVWorld* World, const FVector& Eye);
	const FRVCarState& State() const { return P; }
	const FRVCarModel& Looks() const { return Model; }
	FTransform ShellAt() const { return Shell->GetComponentTransform(); }
	const FRVCarSpec& Spec() const { return FRVFleet::Get().Car(P.Car); }
	bool bStanding = false;  // the driver is out of the car, beside the front wheel
	FVector StandAt() const; // where, in the car's space: x left, y up, z forward, metres
	double Reach = 7000;     // the driver is bent no further away than this, cm
	bool bMyTurn = true;     // with many cars the drivers are bent one after another
	// A car between the camera and the player's own is not drawn, but it is still there.
	bool bInTheWay = false;
	const AActor* Guarded = nullptr; // whose view to keep free, or none
	bool IsAway() const { return IsHidden() && !bInTheWay; }
	FString Plate; // what is written on it
	int32 PlateDraws = 0;
	UPROPERTY() TObjectPtr<UTextureRenderTarget2D> PlateView;
	FRVBuild Worn;
	UPROPERTY() TObjectPtr<UTextureRenderTarget2D> VinylView; // only for a car with a design of its own

private:
	UPROPERTY() TObjectPtr<USceneComponent> Root;
	UPROPERTY() TObjectPtr<USceneComponent> Shell;
	UPROPERTY() TMap<FString, TObjectPtr<UProceduralMeshComponent>> Pieces;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> Wheels;
	UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> Beams;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SprayMat;
	UPROPERTY() TArray<TObjectPtr<UObject>> Kept;
	UPROPERTY() TArray<TObjectPtr<UObject>> PersonKept;
	FRVCarModel Model;
	FRVFigure Person;
	FRVDriver Hands;
	FRVCarState P;
	FString Loaded;
};
