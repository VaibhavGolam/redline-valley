#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RVStudio.generated.h"

class UProceduralMeshComponent;
class URectLightComponent;

// The garage: a closed workshop high above the valley, lit from its own ceiling.
UCLASS()
class REDLINEVALLEY_API ARVStudio : public AActor
{
	GENERATED_BODY()

public:
	ARVStudio();
	virtual void BeginPlay() override;
	void Open(bool bOpen);

	UProceduralMeshComponent* Floor() const { return Room[4]; }
	UPROPERTY() TObjectPtr<class UMaterialInstanceDynamic> FloorMat;
	static FVector Spot() { return FVector(0, 0, 400000); }

private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<USceneComponent> Root;
	UPROPERTY(VisibleAnywhere) TArray<TObjectPtr<UProceduralMeshComponent>> Room;
	UPROPERTY(VisibleAnywhere) TArray<TObjectPtr<URectLightComponent>> Lamps;
};
