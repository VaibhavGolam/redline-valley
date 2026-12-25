#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "RVGameMode.generated.h"

UCLASS()
class REDLINEVALLEY_API ARVGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ARVGameMode();
	virtual void StartPlay() override;
};
