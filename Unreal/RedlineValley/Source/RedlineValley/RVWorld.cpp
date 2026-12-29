#include "RVWorld.h"
#include "RVTrack.h"
#include "RVMesh.h"
#include "RVTraffic.h"
#include "RVLoading.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "Kismet/GameplayStatics.h"
#include "GameFramework/Pawn.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialParameterCollection.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "HAL/IConsoleManager.h"
#include "Camera/PlayerCameraManager.h"
#include "Async/ParallelFor.h"

using namespace RV;

namespace
{
	FLinearColor Hex(uint32 H) { return FLinearColor(FColor((H >> 16) & 255, (H >> 8) & 255, H & 255)); }

	float Hash(int32 X, int32 Y)
	{
		uint32 H = uint32(X) * 374761393u + uint32(Y) * 668265263u;
		H = (H ^ (H >> 13)) * 1274126177u;
		return float(H ^ (H >> 16)) / 4294967295.f;
	}

	float ValueNoise(double X, double Y)
	{
		const int32 IX = FMath::FloorToInt(X), IY = FMath::FloorToInt(Y);
		float FX = float(X - IX), FY = float(Y - IY);
		FX = FX * FX * (3 - 2 * FX); FY = FY * FY * (3 - 2 * FY);
		return FMath::Lerp(FMath::Lerp(Hash(IX, IY), Hash(IX + 1, IY), FX), FMath::Lerp(Hash(IX, IY + 1), Hash(IX + 1, IY + 1), FX), FY);
	}

	// What the land material blends between: rock, forest floor and bare soil.
	struct FGround { float Rock, Forest, Soil; };
	FGround GroundKind(double X, double Z, double H, double RoadDist)
	{
		const float N1 = ValueNoise(X / 47.0, Z / 47.0), N2 = ValueNoise(X / 13.0 + 71, Z / 13.0 - 13);
		FGround G;
		G.Rock = ValueNoise(X / 90.0 + 5, Z / 90.0);
		G.Forest = FMath::Clamp(float(Smoothstep(9, 24, RoadDist)) * 1.1f - .55f * float(Smoothstep(.55, .8, N1 * .6 + N2 * .4)), 0.f, 1.f);
		// The plateau at the top of the ghat is open grassland.
		G.Forest *= 1 - .6f * float(Smoothstep(660, 720, H));
		G.Soil = .22f + .3f * N2;
		return G;
	}

	// How a kind of plant is drawn: hidden past Cull metres, with or without a shadow.
	struct FPlantKind { float Cull; bool bShadow; };
	FPlantKind KindOf(const FString& Name)
	{
		if (Name.Contains(TEXT("tree"))) return {1300, true};
		if (Name.StartsWith(TEXT("grass"))) return {85, false};
		if (Name.StartsWith(TEXT("mountainside")) || Name.StartsWith(TEXT("rock_face"))) return {900, true};
		if (Name.StartsWith(TEXT("rock")) || Name.StartsWith(TEXT("boulder"))) return {260, true};
		if (Name.StartsWith(TEXT("pachira"))) return {170, true};
		return {100, false};
	}
}

ARVWorld::ARVWorld()
{
	PrimaryActorTick.bCanEverTick = true;
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Root->SetMobility(EComponentMobility::Movable);
	RootComponent = Root;

	Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun"));
	Sun->SetupAttachment(Root);
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->Intensity = 10.f;
	Sun->bAtmosphereSunLight = true;
	Sun->AtmosphereSunLightIndex = 0;
	Sun->SetUsingAbsoluteRotation(true);
	// Three shadow maps out to 170 m: sharp under the car, cheap in the forest.
	Sun->DynamicShadowDistanceMovableLight = 17000.f;
	Sun->DynamicShadowCascades = 3;
	Sun->CascadeDistributionExponent = 2.6f;
	Sun->LightSourceAngle = .8f;
	// Grass and small plants are too many for the shadow maps; they shade the ground this way instead.
	Sun->ContactShadowLength = .035f;
	Sun->bEnableLightShaftBloom = true;
	Sun->BloomScale = .05f;
	Sun->BloomThreshold = 1.5f;

	Moon = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Moon"));
	Moon->SetupAttachment(Root);
	Moon->SetMobility(EComponentMobility::Movable);
	Moon->Intensity = .45f;
	Moon->LightColor = FColor(170, 195, 255);
	Moon->bAtmosphereSunLight = true;
	Moon->AtmosphereSunLightIndex = 1;
	Moon->SetUsingAbsoluteRotation(true);
	Moon->DynamicShadowDistanceMovableLight = 9000.f;
	Moon->DynamicShadowCascades = 2;
	Moon->SetVisibility(false);

	Atmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Atmosphere"));
	Atmosphere->SetupAttachment(Root);

	SkyLight = CreateDefaultSubobject<USkyLightComponent>(TEXT("SkyLight"));
	SkyLight->SetupAttachment(Root);
	SkyLight->SetMobility(EComponentMobility::Movable);
	SkyLight->SourceType = ESkyLightSourceType::SLS_CapturedScene;
	SkyLight->bRealTimeCapture = true;
	SkyLight->bLowerHemisphereIsBlack = true;
	SkyLight->LowerHemisphereColor = FLinearColor(.03f, .035f, .02f);

	Fog = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("Fog"));
	Fog->SetupAttachment(Root);
	Fog->SetMobility(EComponentMobility::Movable);
	Fog->FogDensity = .012f;
	Fog->FogHeightFalloff = .06f;
	Fog->StartDistance = 3000.f;
	Fog->FogMaxOpacity = .85f;

	CloudLayer = CreateDefaultSubobject<UVolumetricCloudComponent>(TEXT("HighCloud"));
	CloudLayer->SetupAttachment(Root);
	CloudLayer->SetVisibility(false);
	CloudLayer->SetViewSampleCountScale(.38f);
	CloudLayer->SetReflectionViewSampleCountScale(.15f);
	CloudLayer->SetShadowViewSampleCountScale(.24f);
	CloudLayer->SetTracingMaxDistance(32.f);
	SkyDome = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("SkyDome"));
	SkyDome->SetupAttachment(Root);
	SkyDome->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	SkyDome->SetCastShadow(false);

	for (int32 i = 0; i < 2; ++i)
	{
		UProceduralMeshComponent* M = CreateDefaultSubobject<UProceduralMeshComponent>(i ? TEXT("Splashes") : TEXT("Streaks"));
		M->SetupAttachment(Root);
		M->SetUsingAbsoluteLocation(true);
		M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		M->SetCastShadow(false);
		M->SetHiddenInSceneCapture(true);
		M->SetVisibility(false);
		(i ? Splashes : Streaks) = M;
	}

	Post = CreateDefaultSubobject<UPostProcessComponent>(TEXT("Post"));
	Post->SetupAttachment(Root);
	Post->bUnbound = true;
	FPostProcessSettings& S = Post->Settings;
	S.bOverride_VignetteIntensity = true; S.VignetteIntensity = .21f;
	S.bOverride_BloomIntensity = true; S.BloomIntensity = .36f;
	// The ACES filmic curve, held at its reference shape.
	S.bOverride_FilmSlope = true; S.FilmSlope = .88f;
	S.bOverride_FilmToe = true; S.FilmToe = .55f;
	S.bOverride_FilmShoulder = true; S.FilmShoulder = .26f;
	S.bOverride_FilmBlackClip = true; S.FilmBlackClip = 0;
	S.bOverride_FilmWhiteClip = true; S.FilmWhiteClip = .04f;
	S.bOverride_MotionBlurAmount = true; S.MotionBlurAmount = 0;
	S.bOverride_AmbientOcclusionIntensity = true; S.AmbientOcclusionIntensity = .7f;
	S.bOverride_AmbientOcclusionRadius = true; S.AmbientOcclusionRadius = 120.f;
	S.bOverride_ColorSaturation = true; S.ColorSaturation = FVector4(1.06, 1.06, 1.06, 1);
	S.bOverride_ColorContrast = true; S.ColorContrast = FVector4(1.05, 1.05, 1.05, 1);
	S.bOverride_AutoExposureSpeedUp = true; S.AutoExposureSpeedUp = 2.5f;
	S.bOverride_AutoExposureSpeedDown = true; S.AutoExposureSpeedDown = 1.6f;
}

void ARVWorld::BeginPlay()
{
	Super::BeginPlay();
	const double T0 = FPlatformTime::Seconds();

	RoadMat = RVMaterials::Get(TEXT("MI_RV_Asphalt"));
	LandMat = RVMaterials::Get(TEXT("M_RV_Land"));
	StoneMat = RVMaterials::Get(TEXT("M_RV_Stone"));
	ConcreteMat = RVMaterials::Get(TEXT("MI_Concrete"));
	PropMat = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, .55f);
	SteelMat = RVMaterials::Get(TEXT("M_RV_Steel"));

	Shared = LoadObject<UMaterialParameterCollection>(nullptr, TEXT("/Game/RV/Materials/MPC_RV.MPC_RV"));
	StreakMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Rain")), this);
	SplashMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Splash")), this);
	Squares(Streaks, 7200, 2200, StreakMat);
	Squares(Splashes, 1100, 1500, SplashMat);
	// The first shower arrives soon after the game starts.
	while (Passing < 4000 && Smoothstep(.5, .72, ValueNoise(Passing / 75 + 3.4, .5)) < .4) Passing += 5;
	Passing -= 45;
	FRVLoading::Reach(.42f, TEXT("Hanging up the sky"));
	BuildSky();
	float Done = .5f;
	const bool bBare = FCString::Stristr(FCommandLine::Get(), TEXT("-rvtrace=")) || FCString::Stristr(FCommandLine::Get(), TEXT("-rvroads=")) || FCString::Stristr(FCommandLine::Get(), TEXT("-rvradio=")) || FCString::Stristr(FCommandLine::Get(), TEXT("-rvtips")) || FCString::Stristr(FCommandLine::Get(), TEXT("-rvsound=")); // tests that need no scenery
	if (!bBare) for (const FStep& Step : BuildSteps()) { FRVLoading::Reach(Done, *Step.Text); Step.Do(); Done = FMath::Min(.95f, Done + .13f); }
	int32 Tod = TimeOfDay;
	if (FParse::Value(FCommandLine::Get(), TEXT("tod="), Tod)) TimeOfDay = Tod; // testing: -tod=0..4
	SetTimeOfDay(TimeOfDay, true);
	FRVLoading::Reach(1, TEXT("Ready"));
	BuildSeconds = FPlatformTime::Seconds() - T0;
	int32 Count = 0;
	for (const UHierarchicalInstancedStaticMeshComponent* H : Plants) Count += H->GetInstanceCount();
	UE_LOG(LogTemp, Display, TEXT("Redline: %s built in %.2f s, %d pieces, %d plants and rocks"), *FRVTrack::Get().Key(), BuildSeconds, Pieces.Num(), Count);
}

TArray<ARVWorld::FStep> ARVWorld::BuildSteps()
{
	TArray<FStep> Steps;
	if (!FRVTrack::Get().IsValid()) return Steps;
	Steps.Add({FString::Printf(TEXT("Laying %.0f km of road"), FRVTrack::Get().Length() / 1000), [this] { Clear(); MeasureTown(); IndexRoad(); FindPads(); FindFalls(); FindHazards(); BuildRoad(); }});
	if (FRVTrack::Get().Town > 0) Steps.Add({FRVTrack::Get().bRegion ? TEXT("Building eight towns") : TEXT("Building Sawantwadi"), [this] { ARVTraffic::Survey(this); BuildTown(); }});
	Steps.Add({TEXT("Raising the hills"), [this] { BuildTerrain(); }});
	Steps.Add({TEXT("Planting the forest"), [this] { BuildFalls(); CommitPlants(); BuildHazards(); }});
	Steps.Add({TEXT("Letting the traffic out"), [this] { SpawnTraffic(); }});
	return Steps;
}

void ARVWorld::Clear()
{
	if (Pieces.Num() == 0) return;
	for (UStaticMeshComponent* C : Pieces) if (C) C->DestroyComponent();
	for (UHierarchicalInstancedStaticMeshComponent* C : Plants) if (C) C->DestroyComponent();
	if (Traffic) Traffic->Destroy();
	for (UTextRenderComponent* C : Letters) if (C) C->DestroyComponent();
	Letters.Reset();
	Pools.Reset(); Cones.Reset(); Streams.Reset();
	for (auto& H : HazardParts) H.Reset();
	Pieces.Reset(); Plants.Reset(); PlantReach.Reset(); Placed.Reset(); Pads.Reset(); Cells.Reset(); Plots.Reset(); PlotGrid.Reset();
	Traffic = nullptr;
	// The old hills are a few hundred MB: hand them back before the new ones are made.
	CollectGarbage(GARBAGE_COLLECTION_KEEPFLAGS, true);
}

void ARVWorld::SpawnTraffic()
{
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	Traffic = GetWorld()->SpawnActor<ARVTraffic>(ARVTraffic::StaticClass(), FTransform::Identity, Params);
	if (Traffic) Traffic->Build(this);
}

void ARVWorld::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	// Keep the valley haze and the sky centred on the driver as the road climbs 650 m.
	if (APawn* Pawn = UGameplayStatics::GetPlayerPawn(this, 0))
	{
		const FVector L = Pawn->GetActorLocation();
		Fog->SetWorldLocation(FVector(L.X, L.Y, L.Z - 9000));
		SkyDome->SetWorldLocation(L);
	}
	UpdateWeather(FMath::Min(DeltaSeconds, .1f));
}

void ARVWorld::Squares(UProceduralMeshComponent* Mesh, int32 Count, float Spread, UMaterialInterface* Mat, bool bWheels)
{
	TArray<FVector> V;
	TArray<FVector2D> Corner, A, B, Wheel;
	TArray<int32> T;
	FRandomStream R(7919);
	for (int32 i = 0; i < Count; ++i)
	{
		const FVector2D P(R.FRand(), R.FRand()), Q(R.FRand(), (i + .5) / Count), W(i % 2 ? 1 : -1, i % 3 == 0 ? 1 : 0);
		const FVector At(R.FRandRange(-Spread, Spread), R.FRandRange(-Spread, Spread), R.FRandRange(-Spread, Spread) * .4f);
		for (int32 k = 0; k < 4; ++k) { V.Add(At); Corner.Add(FVector2D(k == 1 || k == 2, k > 1)); A.Add(P); B.Add(Q); Wheel.Add(W); }
		const int32 F = i * 4;
		T.Append({F, F + 1, F + 2, F, F + 2, F + 3});
	}
	TArray<FVector> N;
	N.Init(FVector::UpVector, V.Num());
	Mesh->CreateMeshSection(0, V, T, N, Corner, A, B, Wheel, TArray<FColor>(), TArray<FProcMeshTangent>(), false);
	Mesh->SetMaterial(0, Mat);
}

FLinearColor ARVWorld::RainLight() const
{
	static const FLinearColor Lit[] = {FLinearColor(.42f, .42f, .46f, .3f), FLinearColor(.62f, .66f, .7f, .3f), FLinearColor(.64f, .68f, .72f, .3f), FLinearColor(.44f, .42f, .45f, .3f), FLinearColor(.02f, .024f, .032f, .22f)};
	return FMath::Lerp(Lit[HourWas], Lit[TimeOfDay], float(Mix)) * (1 + float(ShownFlash) * 1.5f);
}

bool ARVWorld::TakeThunder(float& Force)
{
	if (ThunderAt < 0 || RainClock < ThunderAt) return false;
	ThunderAt = -1;
	Force = float(ThunderForce);
	return true;
}

// Fog belongs to the turn of the day: it gathers from evening into night and from night into morning.
double ARVWorld::FogHour() const
{
	static const double Still[] = {.62, 0, 0, .36, .5};
	const double Turning = (TimeOfDay == 4 && HourWas == 3) || (TimeOfDay == 0 && HourWas == 4) ? FMath::Sin(Mix * UE_DOUBLE_PI) * .5 : 0;
	return FMath::Min(1.0, FMath::Lerp(Still[HourWas], Still[TimeOfDay], Smoothstep(0, 1, Mix)) + Turning);
}

// The rules of the weather, all in one place:
//   rain needs thick cloud, and waits until it has built up;
//   fog needs dry, still air: rain on the way clears it first, and it returns only when the rain has gone;
//   lightning needs heavy rain, and thunder follows it by the distance;
//   the road soaks in seconds and dries in minutes.
void ARVWorld::UpdateWeather(float Dt)
{
	RainClock += Dt;
	if (RainClock > 900) { RainClock -= 900; if (ThunderAt > 0) ThunderAt -= 900; NextFlash -= 900; StrikeAt -= 900; }
	Passing += Dt;

	// The day: each hour stays a while, then turns into the next.
	bool bChanged = false;
	if (Mix < 1) { Mix = FMath::Min(1.0, Mix + Dt / MixFor); bChanged = true; }
	else if (bPassing && !bIndoors)
	{
		static const double Stay[] = {70, 110, 110, 80, 110};
		HourFor += Dt;
		if (HourFor > Stay[TimeOfDay]) { HourWas = TimeOfDay; TimeOfDay = (TimeOfDay + 1) % 5; Mix = 0; MixFor = 55; HourFor = 0; }
	}

	double WantCloud = 0, WantRain = 0;
	switch (Weather)
	{
	case 1: WantCloud = .86; break;
	case 5: WantCloud = .68; break;
	case 6: WantCloud = 1; break;
	case 7: WantCloud = 1; WantRain = .86; break;
	case 2: WantCloud = .97; WantRain = .36; break;
	case 3: WantCloud = 1; WantRain = 1; break;
	case 4:
	{
		// Showers drift over: a few dry minutes, then a few wet ones.
		const double N = ValueNoise(Passing / 75 + 3.4, .5);
		WantCloud = .25 + .75 * Smoothstep(.3, .52, N); WantRain = Smoothstep(.5, .72, N);
		break;
	}
	}
	const double WantSnow = Weather == 6 ? 1. : 0.;
	if (bSnap) { Snow = WantSnow; Cover = WantSnow; }
	Snow += FMath::Clamp(WantSnow - Snow, -Dt / 6., Dt / 8.);
	Cover += FMath::Clamp(Snow - Cover, -Dt / 90., Dt / 35.);
	const double WantMist = Weather == 5 ? .94 : Weather == 6 ? .38 : WantRain > 0 || Rain > .004 ? 0 : FogHour();
	if (bSnap) { Cloud = WantCloud; Rain = WantRain; Wet = Snow > 0 ? .44 : Rain > 0 ? FMath::Min(1.0, .55 + .45 * Rain) : 0; Mist = WantMist; bSnap = false; }
	Cloud += FMath::Clamp(WantCloud - Cloud, -double(Dt) / 7, double(Dt) / 5);
	Mist += FMath::Clamp(WantMist - Mist, -double(Dt) / 5, double(Dt) / 16);
	Rain += FMath::Clamp(((Cloud > .6 && Mist < .04) || WantRain < Rain ? WantRain : 0) - Rain, -double(Dt) / 6, double(Dt) / 6);
	const double Soaked = FilmTarget >= 0 ? double(FilmTarget) : Snow > .1 ? .44 : Rain > .02 ? FMath::Min(1.0, .55 + .45 * Rain) : 0;
	Wet += FMath::Clamp(Soaked - Wet, -double(Dt) / 85, double(Dt) * .09 * (.3 + Rain));
	const double ShowWet = bIndoors ? 0 : Wet, ShowRain = bIndoors ? 0 : Rain;
	if (Shared)
	{
		UKismetMaterialLibrary::SetScalarParameterValue(this, Shared, TEXT("Wet"), float(ShowWet));
		UKismetMaterialLibrary::SetScalarParameterValue(this, Shared, TEXT("Snow"), bIndoors ? 0.f : float(Cover));
		UKismetMaterialLibrary::SetScalarParameterValue(this, Shared, TEXT("Rain"), float(ShowRain));
	}

	// Lightning: two to four quick strokes down the same path. Heavier rain brings it closer and more often.
	const double Storm = Smoothstep(.4, .95, Rain);
	if (Storm > .02 && Cloud > .8 && !bIndoors && RainClock > NextFlash)
	{
		const double Away = FMath::FRandRange(FMath::Lerp(2.2, .25, Storm), FMath::Lerp(5.5, 3.2, Storm)); // seconds the thunder takes
		StrikeAt = RainClock; StrikeSeed = FMath::FRandRange(0.0, 40.0);
		Bolt = 1.25 - Away * .17;
		for (int32 i = 1; i < 4; ++i) Strokes[i] = i == 1 || FMath::FRand() < .6f ? Strokes[i - 1] + FMath::FRandRange(.06f, .2f) : 9.f;
		ThunderAt = RainClock + Away; ThunderForce = FMath::Max(.2, 1.15 - Away * .2);
		NextFlash = RainClock + FMath::FRandRange(FMath::Lerp(20.0, 6.0, Storm), FMath::Lerp(40.0, 17.0, Storm));
		// Mostly where the driver can see it.
		double At = FMath::FRand();
		if (const APlayerCameraManager* Camera = UGameplayStatics::GetPlayerCameraManager(this, 0); Camera && FMath::FRand() < .75f) At = FMath::Frac(1 + (Camera->GetCameraRotation().Yaw + FMath::FRandRange(-38.f, 38.f)) / 360);
		if (SkyMat) { SkyMat->SetScalarParameterValue(TEXT("FlashAt"), float(At)); SkyMat->SetScalarParameterValue(TEXT("Seed"), float(StrikeSeed)); }
	}
	double Shown = 0;
	const double Since = RainClock - StrikeAt;
	if (Since < 2) for (int32 i = 0; i < 4; ++i) if (Since >= Strokes[i]) Shown = FMath::Max(Shown, (i ? .75 : 1) * FMath::Exp(-(Since - Strokes[i]) * 11));
	Shown = Shown > .02 ? Shown * Bolt : 0;
	// testing: -rvbolt holds a strike in front of the camera for a picture
	static const bool bHold = FParse::Param(FCommandLine::Get(), TEXT("rvbolt"));
	if (bHold && SkyMat && Rain > .3) { Shown = 1; if (APlayerCameraManager* View = UGameplayStatics::GetPlayerCameraManager(this, 0)) { SkyMat->SetScalarParameterValue(TEXT("FlashAt"), float(FMath::Frac(View->GetCameraRotation().Yaw / 360 + 1))); SkyMat->SetScalarParameterValue(TEXT("Seed"), 3.7f); } }
	if (bIndoors) return;
	if (bChanged || FMath::Abs(Cloud - ShownCloud) > .004 || FMath::Abs(Rain - ShownRain) > .01 || FMath::Abs(Mist - ShownMist) > .003 || Shown != ShownFlash) { ShownFlash = Shown; ApplyLight(); }
}

void ARVWorld::StartClock()
{
	Passing = 0; RainClock = 0; NextFlash = 6; ThunderAt = -1; StrikeAt = -9; HourFor = 0; bSnap = true;
}

void ARVWorld::DrawRain(const FRainView& View, float Dt)
{
	const bool bOn = Rain + Snow > .01 && !bIndoors && !View.bHide;
	if (Streaks->IsVisible() != bOn) { Streaks->SetVisibility(bOn); Splashes->SetVisibility(bOn); }
	const FVector Moved = (View.Eye - EyeWas) / FMath::Max(.001f, Dt);
	EyeWas = View.Eye;
	if (!bOn) return;
	if (Moved.SizeSquared() < FMath::Square(9000.0)) Ride += (Moved - Ride) * FMath::Min(1.f, Dt * 12);
	for (UProceduralMeshComponent* M : {Streaks.Get(), Splashes.Get()}) M->SetWorldLocation(View.Eye);
	const FVector Box(4400, 4400, 1900), Car = View.Car - View.Eye, Road = View.Road - View.Eye;
	auto Mod = [](double A, double B) { A = FMath::Fmod(A, B); return A < 0 ? A + B : A; };
	const FLinearColor Lit = RainLight();
	const float Beam = Night() > .5 ? 16.f : Gloom() > .5 ? 1.2f : 0.f;
	StreakMat->SetScalarParameterValue(TEXT("Clock"), float(RainClock));
	StreakMat->SetScalarParameterValue(TEXT("Amount"), float(FMath::Min(1., Rain + Snow)) * RainPart);
	StreakMat->SetVectorParameterValue(TEXT("Eye"), FLinearColor(Mod(View.Eye.X, Box.X), Mod(View.Eye.Y, Box.Y), Mod(View.Eye.Z, Box.Z)));
	StreakMat->SetVectorParameterValue(TEXT("Ride"), FLinearColor(Ride));
	StreakMat->SetVectorParameterValue(TEXT("Wind"), FLinearColor(180 + 170 * Rain, 120 * FMath::Sin(RainClock * .21), Snow / FMath::Max(.001, Rain+Snow)));
	StreakMat->SetVectorParameterValue(TEXT("Lit"), FMath::Lerp(Lit, FLinearColor(.84f,.9f,1.f,.83f),float(Snow)));
	StreakMat->SetVectorParameterValue(TEXT("CarAt"), FLinearColor(Car.X, Car.Y, Car.Z, View.Half));
	StreakMat->SetVectorParameterValue(TEXT("CarWay"), FLinearColor(View.Forward.X, View.Forward.Y, View.Forward.Z, View.Wide));
	StreakMat->SetScalarParameterValue(TEXT("Roof"), View.Roof);
	StreakMat->SetScalarParameterValue(TEXT("Beam"), Beam);
	SplashMat->SetScalarParameterValue(TEXT("Clock"), float(RainClock));
	SplashMat->SetScalarParameterValue(TEXT("Amount"), float(FMath::Sqrt(Rain)) * RainPart);
	SplashMat->SetVectorParameterValue(TEXT("Lit"), Lit);
	SplashMat->SetVectorParameterValue(TEXT("RoadAt"), FLinearColor(Road));
	SplashMat->SetVectorParameterValue(TEXT("RoadWay"), FLinearColor(View.RoadWay));
}

FString ARVWorld::TimeName() const
{
	if (bPassing) return TEXT("Day passes");
	static const TCHAR* Names[] = {TEXT("Sunrise"), TEXT("Morning"), TEXT("Afternoon"), TEXT("Evening"), TEXT("Night")};
	return Names[FMath::Clamp(TimeOfDay, 0, 4)];
}

void ARVWorld::SetTimeOfDay(int32 Preset, bool bNow)
{
	const bool bWasPassing = bPassing;
	bPassing = Preset == 5;
	if (bPassing) { HourFor = 0; if (bNow) { HourWas = TimeOfDay = 3; Mix = 1; ApplyLight(); } return; }
	const int32 Next = (Preset % 5 + 5) % 5;
	if (bNow || GetWorld()->GetTimeSeconds() < 2) { HourWas = TimeOfDay = Next; Mix = 1; bSnap = true; ApplyLight(); return; }
	if (Next == TimeOfDay) { if (bWasPassing && Mix < 1) MixFor = 4; return; }
	// Turning the clock again half-way: go on from whichever hour is nearer.
	if (Mix > .5) HourWas = TimeOfDay;
	TimeOfDay = Next; Mix = 0; MixFor = 4;
}
void ARVWorld::SetAtmospherics(bool bEnabled)
{
	if (bEnabled) CloudLayer->SetMaterial(RVMaterials::Get(TEXT("MI_RV_Cloud")));
	CloudLayer->SetVisibility(bEnabled);
	ShownCloud = -1;
}

void ARVWorld::SetWeather(int32 Kind, bool bNow)
{
	Weather = FMath::Clamp(Kind, 0, 7);
	if (bNow || GetWorld()->GetTimeSeconds() < 2) bSnap = true;
}

void ARVWorld::SetPicture(float Brightness, float Blur)
{
	Post->Settings.bOverride_AutoExposureBias = true;
	Post->Settings.AutoExposureBias = Brightness;
	Post->Settings.MotionBlurAmount = Blur;
	Post->Settings.bOverride_MotionBlurMax = true;
	Post->Settings.MotionBlurMax = 3;
}

void ARVWorld::SetIndoors(bool bIn)
{
	bIndoors = bIn;
	ApplyLight();
	Fog->SetVisibility(!bIn);
	if (!bIn) return;
	Sun->SetVisibility(false);
	SkyLight->SetIntensity(.7f);
	Post->Settings.AutoExposureMinBrightness = Post->Settings.AutoExposureMaxBrightness = 1.9f;
}

void ARVWorld::ApplyLight()
{
	// Game x points west, z north; in Unreal that is +X west, +Y north.
	// Light rotation is the direction the light travels.
	// Across is where the sun stands in the photographed sky; Bounce is sunlight thrown back
	// up by the ground, which is what keeps real shade from going black. Fog is the colour of mist at that hour.
	struct FPreset { float Pitch, Yaw, Intensity; FLinearColor Colour; float Sky, Haze, Across; FLinearColor Tint, Bounce, Grey, Fog; float Shafts, Dimmest, Brightest; const TCHAR* Picture; };
	static const FPreset Presets[] = {
		{-11.f, 15.f, 8.f, FColor(236, 238, 255), 2.3f, .005f, .6377f, FLinearColor(.62f, .58f, .55f), FLinearColor(.24f, .22f, .17f), FLinearColor(.33f, .32f, .35f), FLinearColor(.37f, .35f, .36f), .16f, .4f, 3.6f, TEXT("sunrise")},   // sun in the east, light travelling west
		{-38.f, 42.f, 10.f, FColor(255, 246, 233), 1.25f, .0022f, .5947f, FLinearColor(.72f, .70f, .62f), FLinearColor(.30f, .30f, .18f), FLinearColor(.47f, .51f, .56f), FLinearColor(.45f, .48f, .52f), .05f, .4f, 3.6f, TEXT("morning")},
		{-46.f, 150.f, 10.f, FColor(255, 249, 240), 1.15f, .0018f, .6006f, FLinearColor(.64f, .68f, .76f), FLinearColor(.34f, .34f, .20f), FLinearColor(.5f, .54f, .59f), FLinearColor(.45f, .48f, .52f), .03f, .4f, 3.6f, TEXT("afternoon")},
		{-13.f, 172.f, 9.f, FColor(246, 238, 236), 2.3f, .0036f, .6006f, FLinearColor(.62f, .59f, .56f), FLinearColor(.26f, .23f, .17f), FLinearColor(.34f, .32f, .35f), FLinearColor(.27f, .245f, .27f), .16f, .4f, 3.6f, TEXT("evening")}, // evening sun low over the Konkan coast
		{14.f, 188.f, 0.f, FLinearColor::White, 2.2f, .003f, .5986f, FLinearColor(.02f, .025f, .036f), FLinearColor(.006f, .007f, .009f), FLinearColor(.009f, .011f, .016f), FLinearColor(.0062f, .0078f, .0115f), 0.f, -1.25f, -1.25f, TEXT("night")},           // night: sun below the horizon
	};
	const int32 From = bIndoors ? 1 : HourWas, To = bIndoors ? 1 : TimeOfDay;
	const float X = bIndoors ? 1.f : float(Smoothstep(0, 1, Mix));
	const FPreset &A = Presets[From], &B = Presets[To], &Near = X < .5f ? A : B;
	auto Of = [&](float FPreset::* M) { return FMath::Lerp(A.*M, B.*M, X); };
	auto Tone = [&](FLinearColor FPreset::* M) { return FMath::Lerp(A.*M, B.*M, X); };
	const float Dark = bIndoors ? 0.f : (To == 4 ? X : 0.f) + (From == 4 ? 1 - X : 0.f);
	// The sun swings round while it is under the horizon. The photographs keep their own sun, so they do not turn with it.
	const bool bThroughNight = From == 4 || To == 4;
	const FRotator SunTurn(Of(&FPreset::Pitch), bThroughNight ? Near.Yaw : Of(&FPreset::Yaw), 0);
	const float Up = float(Smoothstep(3, -9, SunTurn.Pitch));
	Sun->SetWorldRotation(SunTurn);
	Sun->SetLightColor(Tone(&FPreset::Colour) * FLinearColor(1, FMath::Lerp(.62f, 1.f, Up), FMath::Lerp(.38f, 1.f, Up)));
	Sun->SetVisibility(SunTurn.Pitch < 3);
	const float K = bIndoors ? 0.f : float(Cloud), R = bIndoors ? 0.f : float(Rain), Fl = bIndoors ? 0.f : float(ShownFlash), M = bIndoors ? 0.f : float(Mist);
	ShownCloud = Cloud; ShownRain = Rain; ShownMist = Mist;
	Moon->SetVisibility(Dark > .3f);
	Moon->SetWorldRotation(FRotator(-38.f, 250.f, 0));
	// Auto-exposure would brighten moonlight back to daylight; pin it so night stays dark
	// and the headlights do the work. By day it may only drift a little.
	Post->Settings.bOverride_AutoExposureMinBrightness = true;
	Post->Settings.bOverride_AutoExposureMaxBrightness = true;
	Post->Settings.AutoExposureMinBrightness = Of(&FPreset::Dimmest);
	Post->Settings.AutoExposureMaxBrightness = Of(&FPreset::Brightest);
	const FLinearColor Lit = Tone(&FPreset::Grey) * (1 - .3f * R);
	if (SkyMat)
	{
		static const TCHAR* Names[2][4] = {{TEXT("Sky"), TEXT("Across"), TEXT("Tint"), TEXT("Turn")}, {TEXT("SkyB"), TEXT("AcrossB"), TEXT("TintB"), TEXT("TurnB")}};
		for (int32 i = 0; i < 2; ++i)
		{
			const int32 Hour = i ? To : From;
			if (PictureShown[i] == Hour) continue;
			PictureShown[i] = Hour;
			const FPreset& P = Presets[Hour];
			const FString Path = FString::Printf(TEXT("/Game/RV/Textures/T_sky_%s.T_sky_%s"), P.Picture, P.Picture);
			if (UTexture2D* Picture = LoadObject<UTexture2D>(nullptr, *Path)) SkyMat->SetTextureParameterValue(Names[i][0], Picture);
			else UE_LOG(LogTemp, Warning, TEXT("Redline: %s not found"), *Path);
			SkyMat->SetScalarParameterValue(Names[i][1], P.Across);
			SkyMat->SetVectorParameterValue(Names[i][2], P.Tint);
			SkyMat->SetScalarParameterValue(Names[i][3], FMath::Frac((P.Yaw + 180) / 360));
		}
		SkyMat->SetScalarParameterValue(TEXT("Mix"), From == To ? 0.f : X);
		SkyMat->SetScalarParameterValue(TEXT("SunDisk"), 6.f * Up);
		SkyMat->SetScalarParameterValue(TEXT("Meet"), .55f * (1 - Dark));
		SkyMat->SetScalarParameterValue(TEXT("Cloud"), K);
		SkyMat->SetVectorParameterValue(TEXT("CloudLit"), Lit);
		SkyMat->SetScalarParameterValue(TEXT("Flash"), Fl * FMath::Lerp(1.4f, .4f, Dark));
		SkyMat->SetScalarParameterValue(TEXT("Bolt"), Fl > .05f ? Fl * FMath::Lerp(9.f, 2.4f, Dark) : 0.f);
	}
	// Clouds take the sun, and its light comes from the whole sky instead. Fog does the same more gently.
	Post->Settings.ColorSaturation=FVector4(1.08-.13*R,1.07-.09*R,1.045-.035*R,1);
	Post->Settings.ColorContrast=FVector4(1.065+.025*R,1.06+.025*R,1.055+.022*R,1);
	Post->Settings.bOverride_SceneColorTint=true;
	Post->Settings.SceneColorTint=FMath::Lerp(FLinearColor(1.035f,1.01f,.98f),FLinearColor(.78f,.89f,1.025f),R);
	Sun->SetIntensity(Of(&FPreset::Intensity) * Up * FMath::Lerp(1.085f, .105f, K) * (1 - .55f * M));
	const float Golden=(1.f-float(Smoothstep(5,24,-SunTurn.Pitch)))*Up*(1-K);
	Sun->SetBloomScale(Of(&FPreset::Shafts) * (1 - K) * (1+.24f*Golden));
	Moon->SetIntensity(.54f * float(Smoothstep(.3, 1, Dark)) * FMath::Lerp(1.f, .35f, K) + Fl * 1.6f);
	SkyLight->SetIntensity(FMath::Lerp(Of(&FPreset::Sky), FMath::Lerp(1.32f, 2.08f, Dark), K) * (1 + Fl * FMath::Lerp(1.5f, 2.6f, Dark)));
	SkyLight->SetLowerHemisphereColor(FMath::Lerp(Tone(&FPreset::Bounce), Lit * .22f, K));
	// The far haze stays thin in the rain. Real fog is a second layer that lies on the ground, only in dry air.
	const FLinearColor FogLit = Tone(&FPreset::Fog)*FLinearColor(1.f+.19f*Golden,1.f+.05f*Golden,1.f-.12f*Golden);
	Fog->SetFogDensity(FMath::Lerp(Of(&FPreset::Haze), .0045f + .0075f * R, K)*(1+.12f*Golden));
	Fog->SecondFogData.FogDensity = .165f * M;
	Fog->SecondFogData.FogHeightFalloff = .42f;
	Fog->SecondFogData.FogHeightOffset = 9000.f;
	Fog->SetFogInscatteringColor(FMath::Lerp(FMath::Lerp(FLinearColor(0, 0, 0), Lit * .8f, K), FogLit, FMath::Min(1.f, M * 3)) * (1 + Fl * 2));
	Fog->SetStartDistance(FMath::Lerp(FMath::Lerp(3000.f, 2000.f, K), 250.f, FMath::Min(1.f, M * 3)));
	Fog->SetFogMaxOpacity(FMath::Lerp(.85f, .985f, FMath::Min(1.f, M * 2)));
	// The edge of light the sky draws round paint, skin and cloth.
	if (Shared) UKismetMaterialLibrary::SetVectorParameterValue(this, Shared, TEXT("Rim"), bIndoors ? FLinearColor(.10f, .11f, .12f) : FMath::Lerp(Tone(&FPreset::Fog), Lit, K) * FMath::Lerp(.75f, 1.2f, Dark));
	const bool bShafts = bBeams && (M > .05f || (R > .62f && CloudLayer->IsVisible()));
	if (Fog->bEnableVolumetricFog != bShafts)
	{
		if (IConsoleVariable* V = IConsoleManager::Get().FindConsoleVariable(TEXT("r.VolumetricFog"))) V->Set(bShafts ? 1 : 0, ECVF_SetByCode);
		Fog->SetVolumetricFog(bShafts);
		Fog->SetVolumetricFogDistance(7000.f);
		Fog->SetVolumetricFogScatteringDistribution(.45f);
	}
	if (bShafts) Fog->SetVolumetricFogEmissive(FogLit * .0009f * M);
}
void ARVWorld::BuildSky()
{
	FRVMeshBuilder Dome;
	constexpr int32 Rings = 24, Around = 48;
	constexpr double Radius = 3.0e6; // 30 km
	for (int32 r = 0; r <= Rings; ++r)
		for (int32 a = 0; a <= Around; ++a)
		{
			const double E = FMath::Lerp(-.35, UE_DOUBLE_PI / 2, double(r) / Rings), A = 2 * UE_DOUBLE_PI * a / Around;
			const FVector D(FMath::Cos(E) * FMath::Cos(A), FMath::Cos(E) * FMath::Sin(A), FMath::Sin(E));
			Dome.Add(D * Radius, -D, FLinearColor::White);
		}
	for (int32 r = 0; r < Rings; ++r)
		for (int32 a = 0; a < Around; ++a)
		{
			const int32 i = r * (Around + 1) + a;
			Dome.QuadAuto(i, i + 1, i + Around + 2, i + Around + 1);
		}
	SkyMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Sky")), this);
	Dome.Commit(SkyDome, 0, SkyMat);
}

void ARVWorld::Plant(const TCHAR* Mesh, const FVector& At, float Yaw, float Scale, const FVector& Up)
{
	const FQuat Lean = FQuat::FindBetweenNormals(FVector::UpVector, Up);
	Placed.FindOrAdd(Mesh).Add(FTransform(Lean * FQuat(FVector::UpVector, FMath::DegreesToRadians(Yaw)), At, FVector(Scale)));
}

void ARVWorld::CommitPlants()
{
	for (auto& Pair : Placed)
	{
		const FString Path = FString::Printf(TEXT("/Game/RV/Meshes/SM_%s.SM_%s"), *Pair.Key, *Pair.Key);
		UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, *Path);
		if (!Mesh) { UE_LOG(LogTemp, Warning, TEXT("Redline: %s not found"), *Path); continue; }
		const FPlantKind Kind = KindOf(Pair.Key);
		UHierarchicalInstancedStaticMeshComponent* H = NewObject<UHierarchicalInstancedStaticMeshComponent>(this);
		H->SetupAttachment(Root);
		H->SetMobility(EComponentMobility::Movable);
		H->SetStaticMesh(Mesh);
		H->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		H->SetCastShadow(Kind.bShadow);
		H->SetCullDistances(int32(Kind.Cull * 80), int32(Kind.Cull * 100));
		PlantReach.Add(Kind.Cull);
		H->SetReceivesDecals(false);
		H->bAutoRebuildTreeOnInstanceChanges = false;
		H->WorldPositionOffsetDisableDistance = 9000;
		H->RegisterComponent();
		AddInstanceComponent(H);
		H->AddInstances(Pair.Value, false, true, false);
		H->BuildTreeIfOutdated(true, true);
		Plants.Add(H);
	}
	Placed.Empty();
}

void ARVWorld::SetDetail(float Scale, float ShadowMetres, int32 Cascades)
{
	for (int32 i = 0; i < Plants.Num(); ++i)
	{
		// Trees must still cover the hills, so they shrink less than the undergrowth.
		const float Far = PlantReach[i] * (PlantReach[i] > 800 ? FMath::Lerp(1.f, Scale, .4f) : Scale);
		Plants[i]->SetCullDistances(int32(Far * 80), int32(Far * 100));
	}
	Sun->SetDynamicShadowDistanceMovableLight(ShadowMetres * 100);
	Sun->SetDynamicShadowCascades(Cascades);
}

void ARVWorld::IndexRoad()
{
	const FRVTrack& T = FRVTrack::Get();
	for (double S = -100; S <= T.Length() + 100; S += 4)
	{
		const FVector2D C = T.At(S);
		const FRoadPt Pt{C.X, C.Y, T.Height(S), S};
		const int32 I = FMath::FloorToInt(C.X / 40), J = FMath::FloorToInt(C.Y / 40);
		for (int32 A = I - 1; A <= I + 1; ++A)
			for (int32 B = J - 1; B <= J + 1; ++B)
				Cells.FindOrAdd(CellKey(A, B)).Add(Pt);
	}
	for (int32 k = 1; k < T.Streets().Num(); ++k) for (double S = T.Streets()[k].Base; S <= T.Streets()[k].Base + T.Streets()[k].Long; S += 4)
	{
		const FVector2D C = T.At(S);
		const int32 I = FMath::FloorToInt(C.X / 40), J = FMath::FloorToInt(C.Y / 40);
		for (int32 A = I - 1; A <= I + 1; ++A) for (int32 B = J - 1; B <= J + 1; ++B) Cells.FindOrAdd(CellKey(A, B)).Add({C.X, C.Y, T.Height(S), S});
	}
}

bool ARVWorld::Nearest(double X, double Z, double& OutDist, double& OutY) const
{
	const TArray<FRoadPt>* List = Cells.Find(CellKey(FMath::FloorToInt(X / 40), FMath::FloorToInt(Z / 40)));
	if (!List) return false;
	double Best = 40 * 40;
	bool bFound = false;
	for (const FRoadPt& Q : *List)
	{
		const double D = FMath::Square(Q.X - X) + FMath::Square(Q.Z - Z);
		if (D < Best) { Best = D; OutY = Q.Y; bFound = true; }
	}
	OutDist = FMath::Sqrt(Best);
	return bFound;
}

// Ground may never rise above a road it borders, including the other arm of a hairpin.
double ARVWorld::Cone(double X, double Z) const
{
	const TArray<FRoadPt>* List = Cells.Find(CellKey(FMath::FloorToInt(X / 40), FMath::FloorToInt(Z / 40)));
	double Limit = 1e9;
	if (!List) return Limit;
	for (const FRoadPt& Q : *List)
	{
		const double R = FMath::Sqrt(FMath::Square(Q.X - X) + FMath::Square(Q.Z - Z));
		if (R < 40) Limit = FMath::Min(Limit, Q.Y - .3 + FMath::Max(0.0, R - 6) * 1.2 + FMath::Max(0.0, R - 14) * 1.8);
	}
	return Limit;
}

bool ARVWorld::Foreign(double X, double Z, double S, double U) const
{
	const TArray<FRoadPt>* List = Cells.Find(CellKey(FMath::FloorToInt(X / 40), FMath::FloorToInt(Z / 40)));
	if (!List) return false;
	for (const FRoadPt& Q : *List)
		if (FMath::Abs(Q.S - S) > 45 && FMath::Square(Q.X - X) + FMath::Square(Q.Z - Z) < FMath::Square(U)) return true;
	return false;
}

// Cross-section of the hillside next to the road: cut banks above, embankments below,
// blending back into the real terrain 40 m out.
double ARVWorld::Band(double Terrain, double RoadY, double U) const
{
	const double Fill = RoadY - .35 - FMath::Max(0.0, U - 7) * .9;
	const double Cut = RoadY - .35 + FMath::Max(0.0, U - 7) * 1.25;
	const double Clamped = FMath::Clamp(Terrain, Fill, Cut);
	return FMath::Lerp(Clamped, Terrain, Smoothstep(22, 40, U));
}

// Looks around each wanted spot for the side and the metre that need the least digging.
void ARVWorld::FindPads()
{
	const FRVTrack& T = FRVTrack::Get();
	struct FWant { double S; int32 Kind; };
	// Placed by hand along Amboli's 15 km; the other roads get them at the same intervals.
	TArray<FWant> Wants = {FWant{620, 0}, FWant{1900, 2}, FWant{3350, 1}, FWant{4460, 2}, FWant{5600, 0}, FWant{6900, 1}, FWant{8190, 0}, FWant{9630, 2}, FWant{11000, 1}, FWant{12500, 0}, FWant{13500, 2}, FWant{14200, 1}};
	for (double S = 15400, Kind = 0; S < T.Length() - 600; S += 1250, Kind = Kind + 1) Wants.Add({S, int32(Kind) % 3});
	Wants.RemoveAll([&](const FWant& W) { return T.InTown(W.S) || W.S > T.Length() - 500 || (T.Town > 0 && T.Out(W.S) < T.Town + 400); });
	for (const FWant& Want : Wants)
	{
		const double Long = Want.Kind == 1 ? 20 : 16;
		double Best = 1e9;
		FPad Pick{};
		for (double S = FMath::Max(120.0, Want.S - 260); S < FMath::Min(T.Length() - 60, Want.S + 260); S += 10)
		{
			if (FMath::Abs(S - T.Spot()) < 70) continue;
			for (int32 Side = -1; Side <= 1; Side += 2)
			{
				double Turn = 0;
				for (double Q = -20; Q <= 20; Q += 10) Turn = FMath::Max(Turn, FMath::Abs(Wrap(T.Angle(S + Q) - T.Angle(S))));
				const FVector2D C = T.At(S);
				const double A = T.Angle(S), X = C.X + FMath::Cos(A) * 12 * Side, Z = C.Y - FMath::Sin(A) * 12 * Side;
				if (Foreign(X, Z, S, 24)) continue;
				const double Cost = FMath::Abs(Rise(S, Side) - (Want.Kind == 2 ? -6.5 : -1)) + Turn * 45 + FMath::Abs(S - Want.S) * .004;
				if (Cost < Best) { Best = Cost; Pick = {S, C.X, C.Y, A, T.Height(S), T.Grade(S), Side, Want.Kind, Long, 13.6}; }
			}
		}
		if (Best < 25) { Pads.Add(Pick); UE_LOG(LogTemp, Display, TEXT("Redline: lay-by %d at %.0f m, side %d, cost %.1f"), Pick.Kind, Pick.S, Pick.Side, Best); }
	}
}

const ARVWorld::FPad* ARVWorld::PadAt(double S, int32 Side) const
{
	return Pads.FindByPredicate([&](const FPad& P) { return (!Side || P.Side == Side) && FMath::Abs(P.S - S) < P.Long + 1; });
}

double ARVWorld::Level(double X, double Z, double H, bool* bOn) const
{
	if (bOn) *bOn = false;
	for (const FPad& P : Pads)
	{
		const double Dx = X - P.X, Dz = Z - P.Z;
		if (Dx * Dx + Dz * Dz > 35 * 35) continue;
		const double Along = Dx * FMath::Sin(P.A) + Dz * FMath::Cos(P.A), Out = (Dx * FMath::Cos(P.A) - Dz * FMath::Sin(P.A)) * P.Side;
		const double Part = (1 - Smoothstep(P.Long, P.Long + 5, FMath::Abs(Along))) * Smoothstep(4, 6, Out) * (1 - Smoothstep(P.Deep, P.Deep + 4, Out));
		if (Part <= 0) continue;
		if (bOn) *bOn = Part > .35;
		return FMath::Lerp(H, P.Y + P.Slope * Along - .35, Part);
	}
	return H;
}

double ARVWorld::GroundAt(double X, double Z, double Sink) const
{
	const double Share = TownShare(X, Z);
	if (Share >= 1 || LakeBox.IsInside(FVector2D(X, Z)) || (RiverBox.bIsValid && RiverBox.IsInside(FVector2D(X, Z)) && FRVTrack::Get().Middle.X - X < 900)) return TownGround(X, Z, Sink > 0);
	const double T = FRVTrack::Get().Terrain(X, Z);
	double R, Y;
	if (!Nearest(X, Z, R, Y)) return T;
	// The road band covers this ground; sink it a little so the two never fight.
	const double H = Level(X, Z, Band(T, Y, R)) - Sink * (1 - Smoothstep(30, 40, R)) * (1 - Share);
	return FMath::Lerp(FMath::Min(H, Cone(X, Z)), Share > 0 ? TownGround(X, Z, Sink > 0) : 0, Share);
}

// The same points and straight lines between them as BuildRoad makes.
double ARVWorld::Bank(double S, int32 Side, double U) const
{
	const FRVTrack& T = FRVTrack::Get();
	static const double Lat[] = {4.88, 6.0, 7.0, 8.5, 10.5, 13, 16.5, 21, 26, 32, 40};
	constexpr int32 NL = UE_ARRAY_COUNT(Lat);
	const double S0 = 2 * FMath::FloorToDouble(S / 2);
	double Two[2];
	for (int32 n = 0; n < 2; ++n)
	{
		const double At = S0 + 2 * n, Y = T.Height(At), A = T.Angle(At), Curv = FMath::Abs(T.Bend(At)) / 24.0;
		const FVector2D C = T.At(At);
		const double Reach = Side * T.Bend(At) > 0 && Curv > 1e-4 ? FMath::Clamp(.8 / Curv / 40.0, .25, 1.0) : 1.0;
		auto Out = [&](int32 k) { return k < 3 ? Lat[k] : FMath::Max(Lat[2] + (k - 2) * .6, Lat[k] * Reach); };
		auto High = [&](int32 k)
		{
			if (k < 3) return Y - (k == 0 ? .02 : k == 1 ? .09 : .35);
			const double W = Out(k), X = C.X + FMath::Cos(A) * W * Side, Z = C.Y - FMath::Sin(A) * W * Side;
			const double Rough = ((ValueNoise(X / 3.1, Z / 3.1) - .5) * 1.1 + (ValueNoise(X / 9.0, Z / 9.0) - .5) * 1.8) * (T.Town > 0 ? .12 + .88 * Smoothstep(75, 150, Y) : 1);
			return FMath::Min(Level(X, Z, Band(T.Terrain(X, Z), Y, W) + Rough * Smoothstep(7, 13, W) * (1 - Smoothstep(26, 40, W))), Cone(X, Z));
		};
		int32 k = 0;
		while (k + 2 < NL && Out(k + 1) < U) ++k;
		Two[n] = FMath::Lerp(High(k), High(k + 1), FMath::Clamp((U - Out(k)) / (Out(k + 1) - Out(k)), 0.0, 1.0));
	}
	return FMath::Lerp(Two[0], Two[1], (S - S0) / 2);
}

double ARVWorld::Rise(double S, int32 Side) const
{
	const FRVTrack& T = FRVTrack::Get();
	const double Mid = (FMath::FloorToDouble(S / 40) + .5) * 40;
	double Sum = 0;
	for (int32 i = -1; i <= 1; ++i)
	{
		const double Q = Mid + i * 16;
		const FVector2D C = T.At(Q);
		const double A = T.Angle(Q);
		Sum += T.Terrain(C.X + FMath::Cos(A) * 17 * Side, C.Y - FMath::Sin(A) * 17 * Side) - T.Height(Q);
	}
	return Sum / 3;
}

void ARVWorld::NewPiece(const FVector& Origin, bool bShadow, const TArray<TPair<FRVMeshBuilder*, UMaterialInterface*>>& Parts)
{
	UStaticMesh* Shape = FRVMeshBuilder::Bake(this, Parts);
	if (!Shape) return;
	UStaticMeshComponent* M = NewObject<UStaticMeshComponent>(this);
	M->SetupAttachment(Root);
	M->SetMobility(EComponentMobility::Movable); // like the root; the pieces never move
	M->SetRelativeLocation(Origin);
	M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	M->SetStaticMesh(Shape);
	M->SetCastShadow(bShadow);
	M->RegisterComponent();
	AddInstanceComponent(M);
	Pieces.Add(M);
}
void ARVWorld::BuildRoad()
{
	const FRVTrack& T = FRVTrack::Get();
	const double L = T.Length();
	static const double Lat[] = {4.88, 6.0, 7.0, 8.5, 10.5, 13, 16.5, 21, 26, 32, 40};
	constexpr int32 NL = UE_ARRAY_COUNT(Lat);
	constexpr int32 Samples = 81;

	TArray<double> Starts;
	for (double Start = T.Town > 0 && !T.bDown ? T.Town : -100; Start < (T.Town > 0 && T.bDown ? L - T.Town - 160 : L + 100); Start += 160) Starts.Add(Start);
	if (T.Town > 0 && T.bDown) Starts.Add(L - T.Town - 160);
	for (const double Start : Starts)
	{
		const double MidS = Start + 80;
		if (T.bRegion && (Start+160 > L-150 || T.Hubs.ContainsByPredicate([&](const auto& H){return FMath::Abs(MidS-H.Centre)<440.;}))) continue;
		const FVector2D MidC = T.At(MidS);
		const FVector Origin = ToUE(MidC.X, T.Height(MidS), MidC.Y);
		auto P = [&](double X, double Y, double Z) { return ToUE(X, Y, Z) - Origin; };

		FRVMeshBuilder Road, Ground, Marks, Props, Steel, Stone, Concrete;
		FRandomStream Rng(int32(Start * 7 + 11));

		// Road surface. The material paints the lines from the uv: metres across, metres along.
		const double Phase = 9 * FMath::FloorToDouble(MidS / 9);
		static const double Across[] = {4.9, 2.6, 0, -2.6, -4.9};
		for (int32 n = 0; n < Samples; ++n)
		{
			const double S = Start + 2 * n;
			const FVector2D C = T.At(S);
			const double Y = T.Height(S), A = T.Angle(S);
			const double CA = FMath::Cos(A), SA = FMath::Sin(A);
			const FVector Along = ToUE(FMath::Sin(A), T.Grade(S), FMath::Cos(A)).GetSafeNormal();
			const FVector Left = ToUE(CA, 0, -SA).GetSafeNormal();
			FVector Up = FVector::CrossProduct(Along, Left);
			if (Up.Z < 0) Up = -Up;
			Up.Normalize();
			// No overtaking near a bend: a double line instead of dashes.
			const float Solid = float(Smoothstep(.2, .26, FMath::Max3(FMath::Abs(T.Bend(S)), FMath::Abs(T.Bend(S + 14)), FMath::Abs(T.Bend(S - 14)))));
			for (double U : Across)
			{
				// A slight crown sheds the rain.
				Road.AddRaw(P(C.X + CA * U, Y + .035 * (1 - FMath::Abs(U) / 4.9), C.Y - SA * U), Up, Solid, 0, 0, 1);
				Road.UV.Add(FVector2D(U, S - Phase));
			}
		}
		for (int32 n = 0; n + 1 < Samples; ++n)
			for (int32 k = 0; k < 4; ++k) Road.QuadAuto(n * 5 + k, n * 5 + k + 1, (n + 1) * 5 + k + 1, (n + 1) * 5 + k);

		// Hillside band on both sides.
		for (int32 Side = -1; Side <= 1; Side += 2)
		{
			TArray<FVector> Pos; Pos.SetNum(Samples * NL);
			TArray<double> Hs; Hs.SetNum(Samples * NL);
			TArray<FVector2D> XZ; XZ.SetNum(Samples * NL);
			TArray<bool> Other; Other.SetNumZeroed(Samples * NL);
			for (int32 n = 0; n < Samples; ++n)
			{
				const double S = Start + 2 * n;
				const FVector2D C = T.At(S);
				const double Y = T.Height(S), A = T.Angle(S);
				// Keep the inside of tight hairpins from folding over itself.
				const double Curv = FMath::Abs(T.Bend(S)) / 24.0;
				const bool bInner = Side * T.Bend(S) > 0;
				const double Reach = bInner && Curv > 1e-4 ? FMath::Clamp(.8 / Curv / 40.0, .25, 1.0) : 1.0;
				for (int32 k = 0; k < NL; ++k)
				{
					const double U = k < 3 ? Lat[k] : FMath::Max(Lat[2] + (k - 2) * .6, Lat[k] * Reach);
					const double X = C.X + FMath::Cos(A) * U * Side, Z = C.Y - FMath::Sin(A) * U * Side;
					double H;
					if (k == 0) H = Y - .02;
					else if (k == 1) H = Y - .09;
					else if (k == 2) H = Y - .35;
					else
					{
						// Uneven ground: a cut bank is never a smooth ramp.
						const double Rough = ((ValueNoise(X / 3.1, Z / 3.1) - .5) * 1.1 + (ValueNoise(X / 9.0, Z / 9.0) - .5) * 1.8) * (T.Town > 0 ? .12 + .88 * Smoothstep(75, 150, Y) : 1);
						H = FMath::Min(Level(X, Z, Band(T.Terrain(X, Z), Y, U) + Rough * Smoothstep(7, 13, U) * (1 - Smoothstep(26, 40, U))), Cone(X, Z));
					}
					Pos[n * NL + k] = P(X, H, Z);
					Hs[n * NL + k] = H;
					XZ[n * NL + k] = FVector2D(X, Z);
					Other[n * NL + k] = k > 3 && Foreign(X, Z, S, U);
				}
			}
			TArray<int32> Idx; Idx.SetNum(Samples * NL);
			TArray<double> Slopes; Slopes.SetNum(Samples * NL);
			for (int32 n = 0; n < Samples; ++n)
				for (int32 k = 0; k < NL; ++k)
				{
					const FVector& A0 = Pos[FMath::Max(0, n - 1) * NL + k];
					const FVector& A1 = Pos[FMath::Min(Samples - 1, n + 1) * NL + k];
					const FVector& L0 = Pos[n * NL + FMath::Max(0, k - 1)];
					const FVector& L1 = Pos[n * NL + FMath::Min(NL - 1, k + 1)];
					FVector Nrm = FVector::CrossProduct(A1 - A0, L1 - L0).GetSafeNormal();
					if (Nrm.Z < 0) Nrm = -Nrm;
					const double Run = FVector::Dist2D(L0, L1) / 100.0;
					Slopes[n * NL + k] = Run > .01 ? FMath::Abs(Hs[n * NL + FMath::Min(NL - 1, k + 1)] - Hs[n * NL + FMath::Max(0, k - 1)]) / Run : 0;
					const FVector2D& Q = XZ[n * NL + k];
					FGround G = GroundKind(Q.X, Q.Y, Hs[n * NL + k], Lat[k]);
					if (k < 3) { G.Soil = k == 0 ? .66f : k == 1 ? .48f : .36f; G.Forest = 0; G.Rock = 0; }
					Idx[n * NL + k] = Ground.AddRaw(Pos[n * NL + k], Nrm, G.Rock, G.Forest, G.Soil, 1);
				}
			for (int32 n = 0; n + 1 < Samples; ++n)
				for (int32 k = 0; k + 1 < NL; ++k)
				{
					// Past the middle between two arms the other arm's own bank takes over.
					if ((Other[n * NL + k] && Other[(n + 1) * NL + k]) || (Other[n * NL + k + 1] && Other[(n + 1) * NL + k + 1] && Lat[k + 1] > 20)) continue;
					Ground.QuadAuto(Idx[n * NL + k], Idx[(n + 1) * NL + k], Idx[(n + 1) * NL + k + 1], Idx[n * NL + k + 1]);
				}

			// Undergrowth, planted on the same triangles that were just built.
			auto Spot = [&](double MinU, double MaxU, FVector& At, double& Slope, FVector2D& Ground2, FVector& Up)
			{
				const int32 n = Rng.RandHelper(Samples - 1);
				const double U = FMath::Lerp(MinU, MaxU, double(Rng.FRand())), F = Rng.FRand();
				int32 k = 1;
				while (k + 2 < NL && Lat[k + 1] < U) ++k;
				const double G = FMath::Clamp((U - Lat[k]) / (Lat[k + 1] - Lat[k]), 0.0, 1.0);
				const int32 a = n * NL + k, b = (n + 1) * NL + k;
				At = Origin + (G <= 1 - F ? Pos[a] + (Pos[b] - Pos[a]) * F + (Pos[a + 1] - Pos[a]) * G
					: Pos[b + 1] + (Pos[a + 1] - Pos[b + 1]) * (1 - F) + (Pos[b] - Pos[b + 1]) * (1 - G));
				Slope = FMath::Lerp(Slopes[a], Slopes[a + 1], G);
				Ground2 = FMath::Lerp(XZ[a], XZ[a + 1], G);
				Up = FVector::CrossProduct(Pos[b] - Pos[a], Pos[a + 1] - Pos[a]).GetSafeNormal();
				if (Up.Z < 0) Up = -Up;
			};
			FVector At, Up; double Slope; FVector2D Q;
			auto Clear = [&]() { double D, Y; bool bPad; Level(Q.X, Q.Y, 0, &bPad); return !bPad && (!Nearest(Q.X, Q.Y, D, Y) || D > 5.35); };
			static const TCHAR* GrassNames[] = {TEXT("grass_0"), TEXT("grass_1"), TEXT("grass_2")};
			for (int32 i = 0; i < (T.bRegion ? 340 : 1300); ++i)
			{
				Spot(5.45, i % 3 ? 10.5 : 19, At, Slope, Q, Up);
				if (Slope > 1.35 || !Clear() || ValueNoise(Q.X / 7.0, Q.Y / 7.0) < .2f) continue;
				// Short at the edge of the road, taller up the bank.
				double Off = 8, RoadY; Nearest(Q.X, Q.Y, Off, RoadY);
				const float Tall = float(Smoothstep(5.4, 8.0, Off));
				Plant(GrassNames[Rng.RandHelper(3)], At - Up * 5, Rng.FRand() * 360, FMath::Lerp(.3f, .42f, Tall) + Rng.FRand() * .45f, Up);
			}
			struct FMix { const TCHAR* A; const TCHAR* B; int32 Count; double U0, U1, MaxSlope; float S0, S1; };
			static const FMix Blend[] = {
				{TEXT("fern_02_0"), TEXT("fern_02_1"), 60, 6.3, 19, 1.7, .8f, 1.7f},
				{TEXT("nettle_plant_0"), TEXT("nettle_plant_1"), 80, 6.0, 17, 1.5, .45f, .95f},
				{TEXT("shrub_01_0"), TEXT("shrub_01_1"), 80, 6.6, 21, 1.5, .5f, 1.15f},
				{TEXT("shrub_04_0"), TEXT("shrub_04_1"), 50, 6.4, 20, 1.6, .45f, .95f},
				{TEXT("pachira_aquatica_01_0"), TEXT("pachira_aquatica_01_1"), 34, 7.6, 25, 1.5, .6f, 1.3f},
			};
			for (const FMix& M : Blend)
				for (int32 i = 0; i < (T.bRegion ? M.Count/2 : M.Count); ++i)
				{
					Spot(M.U0, M.U1, At, Slope, Q, Up);
					// Nothing tall between the title screen's camera and the car.
					if (Slope > M.MaxSlope || !Clear() || FVector2D::Distance(Q, T.At(T.Spot())) < 17) continue;
					// Lean a little with the slope and sink in, so no stem hangs in the air downhill.
					const float Size = FMath::Lerp(M.S0, M.S1, Rng.FRand());
					Plant(Rng.FRand() < .5f ? M.A : M.B, At - FVector(0, 0, 4 + 34 * Slope * Size), Rng.FRand() * 360, Size, (Up + FVector(0, 0, .8)).GetSafeNormal());
				}

			// Loose rocks under the cuttings and basalt faces set into the steep banks.
			for (int32 i = 0; i < 26; ++i)
			{
				Spot(6.6, 15, At, Slope, Q, Up);
				if (Slope < .55 && i % 5) continue;
				if (!Clear()) continue;
				const FString Name = i % 4 ? FString::Printf(TEXT("rock_moss_set_02_%d"), Rng.RandHelper(7)) : FString(TEXT("boulder_01_0"));
				const float Size = .45f + FMath::Square(Rng.FRand()) * 1.1f;
				Plant(*Name, At - Up * (i % 4 ? 14 : 45) * Size, Rng.FRand() * 360, Size, Up);
			}
			for (int32 n = 4; n + 4 < Samples; n += 5)
			{
				const double S = Start + 2 * n;
				const FVector2D C = T.At(S);
				const double A = T.Angle(S), Y = T.Height(S), U = 13.5 + Rng.FRand() * 3;
				const FVector2D W(C.X + FMath::Cos(A) * U * Side, C.Y - FMath::Sin(A) * U * Side);
				const double H = GroundAt(W.X, W.Y, 0);
				if (H < Y + 5 || PadAt(S - 12, Side) || PadAt(S + 12, Side) || Side * T.Bend(S) > .25 || ValueNoise(W.X / 60.0, W.Y / 60.0) < .4f) continue;
				// The scanned faces look towards -Y; turn them to the road and sink their backs in.
				const FVector Face = (ToUE(C.X, 0, C.Y) - ToUE(W.X, 0, W.Y)).GetSafeNormal2D();
				const float Yaw = FMath::RadiansToDegrees(FMath::Atan2(Face.Y, Face.X)) + 90 + (Rng.FRand() - .5f) * 30;
				if (Rng.FRand() < .55f) Plant(TEXT("mountainside_0"), ToUE(W.X, FMath::Min(H, Y + 7.5) - 7.4, W.Y), Yaw, .7f + Rng.FRand() * .25f);
				else Plant(TEXT("rock_face_02_0"), ToUE(W.X, FMath::Min(H, Y + 6.5) - 5.2, W.Y), Yaw, 1.1f + Rng.FRand() * .5f);
			}

			// Roadside: a stone wall under the hill, a steel barrier above the drop,
			// reflectors, chevron boards on the outside of sharp bends and kilometre stones.
			for (int32 n = 0; n + 1 < Samples; ++n)
			{
				const double S = Start + 2 * n;
				if (S < 0 || S > L) continue;
				const FVector2D C = T.At(S), C2 = T.At(S + 2);
				const double Y = T.Height(S), Y2 = T.Height(S + 2), A = T.Angle(S), A2 = T.Angle(S + 2);
				const double Pitch = FMath::RadiansToDegrees(FMath::Atan(T.Grade(S)));
				const FRotator Rot(Pitch, YawDeg(A), 0);
				auto At0 = [&](double U, double H) { return P(C.X + FMath::Cos(A) * U * Side, Y + H, C.Y - FMath::Sin(A) * U * Side); };
				auto At1 = [&](double U, double H) { return P(C2.X + FMath::Cos(A2) * U * Side, Y2 + H, C2.Y - FMath::Sin(A2) * U * Side); };
				// Sweeps a profile (metres out, metres up) along this 2 m of road.
				auto Sweep = [&](FRVMeshBuilder& B, TArrayView<const FVector2D> Profile, const FVector2D& Inside, const FLinearColor& Col)
				{
					for (int32 j = 0; j + 1 < Profile.Num(); ++j)
					{
						const FVector2D &U0 = Profile[j], &U1 = Profile[j + 1];
						const FVector V0 = At0(U0.X, U0.Y), V1 = At1(U0.X, U0.Y), V2 = At1(U1.X, U1.Y), V3 = At0(U1.X, U1.Y);
						const FVector2D Mid = (U0 + U1) * .5 - Inside;
						FVector Nrm = FVector::CrossProduct(V1 - V0, V3 - V0).GetSafeNormal();
						if (FVector::DotProduct(Nrm, At0(Mid.X + Inside.X, Mid.Y + Inside.Y) - At0(Inside.X, Inside.Y)) < 0) Nrm = -Nrm;
						const int32 a = B.Add(V0, Nrm, Col), b = B.Add(V1, Nrm, Col), c = B.Add(V2, Nrm, Col), d = B.Add(V3, Nrm, Col);
						B.Quad(a, b, c, d, Nrm);
					}
				};

				const bool bHill = Rise(S, Side) > 1.4;
				if (PadAt(S, Side))
				{
					// Open to the lay-by: only whitewashed stones between it and the road.
					const float Old = .8f + .2f * Hash(n, int32(Start));
					Props.EdgeStone(FTransform(FRotator(0, Rot.Yaw + 9 * (Hash(n, int32(Start) + 7) - .5f), 0), At0(5.28, -.04)), FVector(17, 12, 22), (n % 2 ? Hex(0xd8d2c4) : Hex(0xb98a1c)) * Old, Hex(0x23272a));
				}
				else if (bHill)
				{
					static const FVector2D Wall[] = {{5.02, -.3}, {5.05, .55}, {5.45, .55}, {5.52, -.6}};
					static const FVector2D Cap[] = {{4.99, .54}, {4.99, .64}, {5.5, .64}, {5.5, .54}};
					Sweep(Stone, Wall, FVector2D(5.25, .2), FLinearColor::White);
					Sweep(Concrete, Cap, FVector2D(5.25, .5), FLinearColor(.8f, .8f, .8f));
				}
				else if (T.Town > 0 && Y < 120 && Rise(S, Side) > -2.6)
				{
					// Level country: painted stones along the edge, no rail.
					if (n % 3 == 0) { const float Old = .8f + .2f * Hash(n, int32(Start)); Props.EdgeStone(FTransform(FRotator(0, Rot.Yaw + 9 * (Hash(n, int32(Start) + 7) - .5f), 0), At0(5.28, -.04)), FVector(17, 12, 22), (n % 2 ? Hex(0xd8d2c4) : Hex(0x2a2a2a)) * Old, Hex(0x23272a)); }
				}
				else
				{
					// W-beam rail on posts. New sections shine a little, old ones are dull.
					static const FVector2D Beam[] = {{5.10, .47}, {5.045, .50}, {5.045, .55}, {5.10, .60}, {5.10, .64}, {5.045, .69}, {5.045, .74}, {5.10, .77}};
					const float Age = ValueNoise(S / 26.0, Side * 3.3);
					Sweep(Steel, Beam, FVector2D(5.3, .62), FLinearColor(.50f, .52f, .53f) * (.62f + .4f * Age));
					if (n % 2 == 0) Steel.Box(FTransform(Rot, At0(5.17, .3)), FVector(11, 13, 108), FLinearColor(.33f, .34f, .34f));
					if (n % 4 == 0) Props.Box(FTransform(Rot, At0(5.035, .62)), FVector(9, 2, 9), Side > 0 ? Hex(0xf2ece0) : Hex(0xe0231c));
				}
				if (n % 5 == 0 && Side * T.Bend(S) < -.32 && !PadAt(S, Side))
				{
					Steel.Box(FTransform(Rot, At0(5.62, 1.0)), FVector(7, 7, 230), FLinearColor(.35f, .36f, .36f));
					const FVector Front = Rot.RotateVector(FVector(-7, 0, 0)); // the board hangs on the driver's side of its post
					Props.Box(FTransform(Rot, At0(5.60, 1.85) + Front), FVector(3, 76, 90), Hex(0xd79a06));
					for (int32 t = -1; t <= 1; t += 2)
						Props.Box(FTransform(FRotator(Rot.Pitch, Rot.Yaw, t * Side * 44.7), At0(5.60, 1.85 + t * .15) + Front * 1.35), FVector(3, 50, 13), Hex(0x10161a));
				}
				if (Side > 0 && FMath::FloorToInt(S / 1000) != FMath::FloorToInt((S + 2) / 1000) && S > 100)
				{
					// White with a yellow head, and the distance still to go painted on the side the driver sees.
					const FRotator Level(0, Rot.Yaw, 0);
					const FTransform Foot(Level, At0(6.0, 0));
					Props.Slab(Foot, 22, 56, 98, -40, 98, Hex(0xd9d5c9));
					Props.Slab(Foot, 22, 56, 98, 98, 130, Hex(0xd9a514));
					const int32 Left = FMath::RoundToInt((L - FMath::FloorToDouble((S + 2) / 1000) * 1000) / 1000);
					FString Place = T.Info().Name, Rest;
					Place.Split(TEXT(" "), &Place, &Rest);
					if (T.Town > 0) Place = T.bDown ? T.Info().Foot : T.Info().Top; // between two places: the one ahead
					auto Write = [&](const FString& Words, float Up, float Size)
					{
						UTextRenderComponent* W = NewObject<UTextRenderComponent>(this);
						W->SetupAttachment(Root);
						W->SetMobility(EComponentMobility::Movable);
						W->SetRelativeLocationAndRotation(Origin + Foot.TransformPosition(FVector(-11.4, 0, Up)), FRotator(0, Level.Yaw + 180, 0));
						W->SetText(FText::FromString(Words));
						W->SetTextRenderColor(FColor(18, 20, 22));
						W->SetHorizontalAlignment(EHTA_Center);
						W->SetVerticalAlignment(EVRTA_TextCenter);
						W->SetWorldSize(Size);
						W->SetCastShadow(false);
						W->SetCollisionEnabled(ECollisionEnabled::NoCollision);
						W->SetCullDistance(9000);
						W->RegisterComponent();
						AddInstanceComponent(W);
						Letters.Add(W);
					};
					Write(Place, 106, Place.Len() > 9 ? 9 : 11);
					Write(FString::Printf(TEXT("%d km"), Left), 86, 17);
				}
			}
		}

		// Finish gantry at the top of the ghat.
		if (!T.bRegion && Start <= L && Start + 160 > L)
		{
			const FVector2D C = T.At(L);
			const double A = T.Angle(L), Y = T.Height(L);
			const FRotator Rot(FMath::RadiansToDegrees(FMath::Atan(T.Grade(L))), YawDeg(A), 0);
			for (int32 Row = 0; Row < 3; ++Row)
				for (int32 j = 0; j < 20; ++j)
				{
					const double U = (j - 9.5) * .48, V = (Row - 1) * .48;
					const FVector2D Q = C + FVector2D(FMath::Sin(A), FMath::Cos(A)) * V;
					Marks.Box(FTransform(Rot, P(Q.X + FMath::Cos(A) * U, T.Height(L + V) + .05, Q.Y - FMath::Sin(A) * U)), FVector(48, 48, 2), (Row + j) % 2 ? Hex(0x151821) : Hex(0xfff8e7));
				}
			for (int32 Side = -1; Side <= 1; Side += 2)
				Steel.Box(FTransform(Rot, P(C.X + FMath::Cos(A) * 6.2 * Side, Y + 3, C.Y - FMath::Sin(A) * 6.2 * Side)), FVector(30, 30, 600), FLinearColor(.3f, .31f, .32f));
			Props.Box(FTransform(Rot, P(C.X, Y + 5.4, C.Y)), FVector(35, 1300, 130), Hex(0xc81f30));
			UTextRenderComponent* Sign = NewObject<UTextRenderComponent>(this);
			Sign->SetupAttachment(GetRootComponent());
			Sign->SetMobility(EComponentMobility::Movable);
			Sign->SetRelativeLocationAndRotation(Origin + P(C.X,Y+5.4,C.Y) + Rot.RotateVector(FVector(-20,0,0)), FRotator(0,Rot.Yaw+180,0));
			Sign->SetText(FText::FromString(FString(T.bDown ? T.Info().Foot : T.Info().Top).ToUpper()));
			Sign->SetHorizontalAlignment(EHTA_Center);
			Sign->SetVerticalAlignment(EVRTA_TextCenter);
			Sign->SetWorldSize(72);
			Sign->SetCastShadow(false);
			Sign->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			Sign->SetCullDistance(18000);
			Sign->RegisterComponent();
			AddInstanceComponent(Sign);
			Letters.Add(Sign);
		}

		// Market streets at pass gates. Batch the shopfronts into the road
		// section so there are no new actors or per-frame updates.
		for (double S = Start + 8; !T.bRegion && S < Start + 160; S += 16)
		{
			if (S < 10 || S > L-10 || (T.Town > 0 && T.Out(S) < T.Town+200)) continue;
			const bool Summit = T.Info().Second && FMath::Abs(S - L*.5) < 130;
			if (!Summit && FMath::Min(S,L-S) > 245) continue;
			const FString City = Summit ? TEXT("Gaganbawada") : ((S < L*.5) != T.bDown ? T.Info().Foot : T.Info().Top);
			const auto Centre = T.At(S);
			const double A = T.Angle(S), Y = T.Height(S);
			for (int32 Side : {-1,1})
			{
				const double X = Centre.X + Side*13*FMath::Cos(A), Z = Centre.Y - Side*13*FMath::Sin(A);
				double Gap = 0, Elev = 0;
				if (!Nearest(X,Z,Gap,Elev) || Gap < 12 || PadAt(S, Side) || Rise(S,Side) > 4) continue;
				FRandomStream Village(int32(GetTypeHash(City) ^ uint32(S*3+Side)));
				const int32 Floors = Village.RandRange(1,3);
				const double H = Floors*3.1;
				const FRotator Face(0,YawDeg(A),0);
				auto Block = [&](double Along, double AcrossRoad, double Up, double W, double D, double Tall, uint32 Color)
				{
					const FVector Pos = P(X,Y,Z) + Face.RotateVector(FVector(Along, -Side*AcrossRoad, Up)*100.);
					Props.Box(FTransform(Face, Pos), FVector(W,D,Tall)*100., Hex(Color));
				};
				static constexpr uint32 Paints[] = {0xe5b879,0x84b8ac,0xe1cda5,0xcb825c,0x87a7c2};
				const uint32 Tint = Paints[Village.RandRange(0,4)];
				Block(0,0,-5,10,7.8,11,0x67534b);
				Block(0,0,H*.5+.4,9.6,7,H,Tint);
				Block(0,0,H+.53,10.2,7.6,.28,0x923f29);
				Block(0,-4,2.95,10,1.7,.2,Side>0 ? 0xc53526 : 0x157170);
				Block(0,-4,.28,10,2,.36,0xb89b80);
				for (int32 Floor = 0; Floor < Floors; ++Floor)
				{
					for (int32 Bay = -1; Bay <= 1; ++Bay)
					{
						Block(Bay*3,-3.54,1.63+Floor*3.1,Floor ? 1.5 : 2.56,.14,Floor ? 1.5 : 2.32,0x233238);
						Block(Bay*3,-3.65,1.63+Floor*3.1,.09,.15,1.55,0xbca079);
					}
					if (Floor) Block(0,-3.74,.82+Floor*3.1,9.7,.65,.16,0xffebc3);
				}
			}
		}
		NewPiece(Origin, false, {{&Road, RoadMat}, {&Marks, PropMat}});
		NewPiece(Origin, false, {{&Ground, LandMat}}); // its edges would draw dark seams on the hillside; the terrain below shades instead
		NewPiece(Origin, true, {{&Props, PropMat}, {&Steel, SteelMat}, {&Stone, StoneMat}, {&Concrete, ConcreteMat}});
	}
}

void ARVWorld::BuildTerrain()
{
	const FRVTrack& T = FRVTrack::Get();
	double BX0, BZ0, BX1, BZ1;
	T.DemBounds(BX0, BZ0, BX1, BZ1);
	constexpr double Tile = 320;

	// Coarse road samples for distance checks.
	TArray<FVector2D> Coarse;
	for (double S = -100; S <= T.Length() + 100; S += 20) Coarse.Add(T.At(S));
	for (int32 k = 1; k < T.Streets().Num(); ++k) for (double S = 0; S <= T.Streets()[k].Long; S += 20) Coarse.Add(T.At(T.Streets()[k].Base + S));
	auto RoadDistance = [&](double X, double Z)
	{
		double Best = 1e18;
		for (const FVector2D& C : Coarse) Best = FMath::Min(Best, FMath::Square(C.X - X) + FMath::Square(C.Y - Z));
		return FMath::Sqrt(Best);
	};

	// Fine corridor tiles within ~600 m of the road.
	const int32 TilesX = FMath::FloorToInt((BX1 - BX0) / Tile), TilesZ = FMath::FloorToInt((BZ1 - BZ0) / Tile);
	TSet<int64> Corridor;
	for (int32 i = 0; i < TilesX; ++i)
		for (int32 j = 0; j < TilesZ; ++j)
			if (RoadDistance(BX0 + (i + .5) * Tile, BZ0 + (j + .5) * Tile) < (T.bRegion ? 365 : 600) + Tile * .71) Corridor.Add(CellKey(i, j));

	for (const int64 Key : Corridor)
	{
		const int32 i = int32(Key / 1000003), j = int32(Key % 1000003);
		const double OX = BX0 + i * Tile, OZ = BZ0 + j * Tile;
		const FVector Origin = ToUE(OX + Tile / 2, 0, OZ + Tile / 2);
		// Finer between the houses, where the ground is seen from close by.
		const bool bTown = T.Town > 0 && [&] { for (double A = 0; A <= Tile; A += 40) for (double B = 0; B <= Tile; B += 40) if (TownShare(OX + A, OZ + B) > 0) return true; return false; }();
		const int32 NC = T.bRegion ? (bTown ? 80 : 32) : bTown ? 128 : 64;
		const double Cell = Tile / NC;
		const int32 W = NC + 3;
		TArray<double> H; H.SetNum(W * W);
		ParallelFor(W, [&](int32 b)
		{
			for (int32 a = 0; a < W; ++a) H[b * W + a] = GroundAt(OX + (a - 1) * Cell, OZ + (b - 1) * Cell);
		});
		auto HAt = [&](int32 a, int32 b) { return H[(b + 1) * W + (a + 1)]; };
		const double D00 = RoadDistance(OX, OZ), D10 = RoadDistance(OX + Tile, OZ), D01 = RoadDistance(OX, OZ + Tile), D11 = RoadDistance(OX + Tile, OZ + Tile);
		auto Away = [&](double X, double Z) { const double U = (X - OX) / Tile, V = (Z - OZ) / Tile; return FMath::Lerp(FMath::Lerp(D00, D10, U), FMath::Lerp(D01, D11, U), V); };

		FRVMeshBuilder Land;
		TArray<int32> Idx; Idx.SetNum((NC + 1) * (NC + 1));
		for (int32 b = 0; b <= NC; ++b)
			for (int32 a = 0; a <= NC; ++a)
			{
				const double X = OX + a * Cell, Z = OZ + b * Cell, Y = HAt(a, b);
				const double GX = (HAt(a + 1, b) - HAt(a - 1, b)) / (2 * Cell), GZ = (HAt(a, b + 1) - HAt(a, b - 1)) / (2 * Cell);
				const FVector Nrm = FVector(-GX, -GZ, 1).GetSafeNormal(); // game (x, z) -> Unreal (X, Y)
				double RD = 100, RY;
				if (!Nearest(X, Z, RD, RY)) RD = 100;
				FGround G = GroundKind(X, Z, Y, RD);
				if (T.Town > 0)
				{
					// The low country: red earth in the town, fields and groves outside it.
					const float Flat = 1 - float(Smoothstep(75, 170, Y));
					const float Lived = bTown ? 1 - float(Smoothstep(25, 60, RD)) : 0;
					G.Forest *= 1 - .75f * Flat;
					G.Rock *= 1 - Flat;
					G.Soil += .04f * Lived - .05f;
				}
				Idx[b * (NC + 1) + a] = Land.AddRaw(ToUE(X, Y, Z) - Origin, Nrm, G.Rock, G.Forest, G.Soil, 1 - float(Smoothstep(260, 520, Away(X, Z))));
			}
		for (int32 b = 0; b < NC; ++b)
			for (int32 a = 0; a < NC; ++a)
				Land.QuadAuto(Idx[b * (NC + 1) + a], Idx[b * (NC + 1) + a + 1], Idx[(b + 1) * (NC + 1) + a + 1], Idx[(b + 1) * (NC + 1) + a]);
		// Skirts hide hairline cracks against the coarse far terrain.
		auto Skirt = [&](int32 a0, int32 b0, int32 da, int32 db, const FVector& Out)
		{
			for (int32 k = 0; k < NC; ++k)
			{
				const int32 a = a0 + da * k, b = b0 + db * k;
				const FVector P0 = Land.V[Idx[b * (NC + 1) + a]], P1 = Land.V[Idx[(b + db) * (NC + 1) + a + da]];
				const FVector Nrm = (Out + FVector(0, 0, 2)).GetSafeNormal();
				const int32 i0 = Land.AddRaw(P0, Nrm, 0, 1, 0, 0), i1 = Land.AddRaw(P1, Nrm, 0, 1, 0, 0);
				const int32 i2 = Land.AddRaw(P1 - FVector(0, 0, 1500), Nrm, 0, 1, 0, 0), i3 = Land.AddRaw(P0 - FVector(0, 0, 1500), Nrm, 0, 1, 0, 0);
				Land.Quad(i0, i1, i2, i3, Out);
			}
		};
		Skirt(0, 0, 1, 0, FVector(0, -1, 0));
		Skirt(0, NC, 1, 0, FVector(0, 1, 0));
		Skirt(0, 0, 0, 1, FVector(-1, 0, 0));
		Skirt(NC, 0, 0, 1, FVector(1, 0, 0));

		// Forest: dense by the road, thinner further out, open on the plateau.
		FRandomStream Rng(int32(Key % 2147483647));
		const double Near = FMath::Min(FMath::Min(D00, D10), FMath::Min(D01, D11));
		const double Gap = T.bRegion ? (Near < 230 ? 12. : 22.) : Near < 230 ? 8.5 : 13;
		for (double Z = OZ + Gap / 2; Z < OZ + Tile; Z += Gap)
			for (double X = OX + Gap / 2; X < OX + Tile; X += Gap)
			{
				const double TX = X + (Rng.FRand() - .5) * Gap, TZ = Z + (Rng.FRand() - .5) * Gap;
				const float Pick = Rng.FRand(), Size = Rng.FRand(), Yaw = Rng.FRand() * 360;
				if (Rng.FRand() < .2f + .5f * float(Smoothstep(.5, .75, ValueNoise(TX / 60, TZ / 60)))) continue;
				double RD = 100, RY;
				if (Nearest(TX, TZ, RD, RY) && RD < 9.5) continue;
				if (T.Town > 0)
				{
					if (OnWater(TX, TZ, 4)) continue;
					// Fields between the groves in the low country, a tree here and there among the houses.
					const double Open = 1 - Smoothstep(80, 170, HAt(FMath::Clamp(int32((TX - OX) / Cell), 0, NC), FMath::Clamp(int32((TZ - OZ) / Cell), 0, NC)));
					if (Rng.FRand() < Open * (bTown && RD < 60 ? .8 : .25 + .72 * Smoothstep(.4, .6, ValueNoise(TX / 130 + 9, TZ / 130)))) continue;
					if (Built(TX, TZ) < 2.5) continue;
				}
				if (bool bPad = false; RD < 30) { Level(TX, TZ, 0, &bPad); if (bPad) continue; }
				const double Gone = Away(TX, TZ);
				if (Gone > 560) continue;
				const int32 a = FMath::Clamp(int32((TX - OX) / Cell), 0, NC), b = FMath::Clamp(int32((TZ - OZ) / Cell), 0, NC);
				const double GX = (HAt(a + 1, b) - HAt(a - 1, b)) / (2 * Cell), GZ = (HAt(a, b + 1) - HAt(a, b - 1)) / (2 * Cell);
				if (GX * GX + GZ * GZ > 1.7) continue;
				const double G = GroundAt(TX, TZ, 0);
				if (G > 670 && Rng.FRand() < .55f) continue;
				const FVector At = ToUE(TX, G - .35, TZ);
				// Smaller trees at the roadside, so branches frame the road without blocking it.
				const bool bClose = RD < 17;
				if (!bClose && Pick < .2f) Plant(TEXT("jacaranda_tree_0"), At, Yaw, .55f + Size * .4f);
				else if (Pick < .5f) Plant(TEXT("tree_small_02_0"), At, Yaw, bClose ? 1.3f + Size * .6f : 2.0f + Size * 1.3f);
				else if (Pick < .8f) Plant(TEXT("island_tree_01_0"), At, Yaw, bClose ? .9f + Size * .5f : 1.7f + Size * 1.1f);
				else Plant(TEXT("island_tree_02_0"), At, Yaw, bClose ? 1.0f + Size * .6f : 2.1f + Size * 1.2f);
			}

		// Undergrowth between the first rows of trees, beyond what BuildRoad plants.
		FRandomStream Low(int32(Key % 2147483647) + 5);
		for (double Z = OZ + 1.5; Near < 90 + Tile && Z < OZ + Tile; Z += 3)
			for (double X = OX + 1.5; X < OX + Tile; X += 3)
			{
				const double TX = X + (Low.FRand() - .5) * 3, TZ = Z + (Low.FRand() - .5) * 3;
				const float Pick = Low.FRand(), Size = Low.FRand(), Yaw = Low.FRand() * 360;
				double RD, RY;
				if (!Nearest(TX, TZ, RD, RY) || RD < (bTown ? 11 : 21) || RD > 39 || ValueNoise(TX / 9, TZ / 9) < (bTown ? .62f : .3f)) continue;
				if (T.Town > 0 && (OnWater(TX, TZ, 3) || Built(TX, TZ) < .5)) continue;
				const int32 a = FMath::Clamp(int32((TX - OX) / Cell), 0, NC), b = FMath::Clamp(int32((TZ - OZ) / Cell), 0, NC);
				const double GX = (HAt(a + 1, b) - HAt(a - 1, b)) / (2 * Cell), GZ = (HAt(a, b + 1) - HAt(a, b - 1)) / (2 * Cell), Steep = FMath::Sqrt(GX * GX + GZ * GZ);
				if (Steep > 1.4) continue;
				const TCHAR* Kind = Pick < .3f ? TEXT("fern_02_0") : Pick < .55f ? TEXT("shrub_01_0") : Pick < .8f ? TEXT("nettle_plant_1") : TEXT("shrub_04_1");
				Plant(Kind, ToUE(TX, GroundAt(TX, TZ, 0) - .05 - .25 * Steep, TZ), Yaw, .7f + Size * .7f, FVector(-GX * .5, -GZ * .5, 1).GetSafeNormal());
			}

		NewPiece(Origin, Near < 300, {{&Land, LandMat}});
	}

	// Coarse hills everywhere else, 40 m grid, in blocks of 1.6 km.
	constexpr double FarCell = 40;
	constexpr int32 Block = 40;
	const int32 CX = FMath::FloorToInt((BX1 - BX0) / FarCell), CZ = FMath::FloorToInt((BZ1 - BZ0) / FarCell);
	const int32 PerTile = int32(Tile / FarCell);
	for (int32 bj = 0; bj < CZ; bj += Block)
		for (int32 bi = 0; bi < CX; bi += Block)
		{
			const int32 NI = FMath::Min(Block, CX - bi), NJ = FMath::Min(Block, CZ - bj);
			const double OX = BX0 + bi * FarCell, OZ = BZ0 + bj * FarCell;
			const FVector Origin = ToUE(OX + NI * FarCell / 2, 0, OZ + NJ * FarCell / 2);
			FRVMeshBuilder Far;
			TArray<int32> Idx; Idx.Init(-1, (NI + 1) * (NJ + 1));
			auto Vertex = [&](int32 a, int32 b)
			{
				int32& I = Idx[b * (NI + 1) + a];
				if (I >= 0) return I;
				const double X = OX + a * FarCell, Z = OZ + b * FarCell, Y = T.Terrain(X, Z);
				const double GX = (T.Terrain(X + FarCell, Z) - T.Terrain(X - FarCell, Z)) / (2 * FarCell);
				const double GZ = (T.Terrain(X, Z + FarCell) - T.Terrain(X, Z - FarCell)) / (2 * FarCell);
				const FGround G = GroundKind(X, Z, Y, 500);
				I = Far.AddRaw(ToUE(X, Y, Z) - Origin, FVector(-GX, -GZ, 1).GetSafeNormal(), G.Rock, G.Forest, G.Soil, 0);
				return I;
			};
			for (int32 b = 0; b < NJ; ++b)
				for (int32 a = 0; a < NI; ++a)
				{
					const int32 GI = bi + a, GJ = bj + b;
					if (Corridor.Contains(CellKey(GI / PerTile, GJ / PerTile))) continue;
					Far.QuadAuto(Vertex(a, b), Vertex(a + 1, b), Vertex(a + 1, b + 1), Vertex(a, b + 1));
				}
			if (!Far.IsEmpty()) NewPiece(Origin, false, {{&Far, LandMat}});
		}
}
