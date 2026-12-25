#include "RVGameMode.h"
#include "RVCar.h"
#include "RVHUD.h"
#include "RVWorld.h"
#include "EngineUtils.h"

ARVGameMode::ARVGameMode()
{
	DefaultPawnClass = ARVCar::StaticClass();
	HUDClass = ARVHUD::StaticClass();
}

void ARVGameMode::StartPlay()
{
	// The whole ghat is generated from data, so the map can stay empty.
	if (!TActorIterator<ARVWorld>(GetWorld()))
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		GetWorld()->SpawnActor<ARVWorld>(ARVWorld::StaticClass(), FTransform::Identity, Params);
	}
	Super::StartPlay();
}
