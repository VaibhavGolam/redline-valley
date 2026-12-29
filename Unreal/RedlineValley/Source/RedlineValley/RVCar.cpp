#include "RVCar.h"
#include "RVLegends.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "RVStudio.h"
#include "ProceduralMeshComponent.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/SpotLightComponent.h"
#include "HAL/IConsoleManager.h"
#include "RHI.h"
#include "RHIStats.h"
#include "RVMesh.h"
#include "NiagaraFunctionLibrary.h"
#include "NiagaraSystem.h"
#include "RVHazards.h"
#include "Components/PointLightComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Sound/SoundWaveProcedural.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "GameFramework/PlayerController.h"
#include "Engine/GameViewportClient.h"
#include "Engine/Engine.h"
#include "EngineUtils.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "UnrealClient.h"
#include <cmath>
#include "RVSettings.h"
#include "RVPack.h"
#include "RVRival.h"
#include "RVLoading.h"
#include "RVTraffic.h"

using namespace RV;

namespace
{
	constexpr float SampleRate = 48000.f;

	double HorizontalFov(double VerticalDeg)
	{
		FVector2D Size(16, 9);
		if (GEngine && GEngine->GameViewport) GEngine->GameViewport->GetViewportSize(Size);
		const double Aspect = Size.Y > 0 ? Size.X / Size.Y : 16.0 / 9.0;
		return FMath::RadiansToDegrees(2 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(VerticalDeg) / 2) * Aspect));
	}
}

double ARVCar::WideFov(double VerticalDeg) { return HorizontalFov(VerticalDeg); }

ARVCar::ARVCar()
{
	PrimaryActorTick.bCanEverTick = true;

	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent = Root;
	Shell = CreateDefaultSubobject<USceneComponent>(TEXT("Shell"));
	Shell->SetupAttachment(Root);
	Body = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Body"));
	Body->SetupAttachment(Shell);
	Shade = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Shade"));
	Shade->SetupAttachment(Root);
	Shade->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Shade->SetCastShadow(false);
	Cabin = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Cabin"));
	Cabin->SetupAttachment(Shell);
	auto Part = [this](const TCHAR* Name, USceneComponent* Parent)
	{
		UProceduralMeshComponent* M = CreateDefaultSubobject<UProceduralMeshComponent>(Name);
		M->SetupAttachment(Parent);
		M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		return M;
	};
	DoorMirrors = Part(TEXT("DoorMirrors"), Shell);
	DoorMirrors->bCastContactShadow = false;
	Seats = Part(TEXT("Seats"), Cabin);
	Seats->SetCastShadow(false);
	Cabin->SetCastShadow(false); // let daylight into the cockpit
	Rim = Part(TEXT("Rim"), Cabin);
	Gauges = Part(TEXT("Gauges"), Cabin);
	NeedleSpeed = Part(TEXT("NeedleSpeed"), Cabin);
	NeedleRpm = Part(TEXT("NeedleRpm"), Cabin);
	Driver = Part(TEXT("Driver"), Shell);
	DriverHead = Part(TEXT("DriverHead"), Driver);
	for (UProceduralMeshComponent* M : {Rim.Get(), Gauges.Get(), NeedleSpeed.Get(), NeedleRpm.Get(), Driver.Get(), DriverHead.Get()}) M->SetCastShadow(false);
	// Parts that move by themselves. Those from "well" on are only seen in the garage.
	for (const TCHAR* Name : {TEXT("lid"), TEXT("rimOut"), TEXT("well"), TEXT("stand")}) Moving.Add(Name, Part(Name, Shell));
	Moving[TEXT("stand")]->SetupAttachment(Root);
	Moving.Add(TEXT("lining"), Part(TEXT("lining"), Moving[TEXT("lid")]));
	for (const TCHAR* Name : {TEXT("stick"), TEXT("handbrake"), TEXT("pedal0"), TEXT("pedal1"), TEXT("pedal2"), TEXT("mascot"), TEXT("boost")}) Moving.Add(Name, Part(Name, Cabin));
	for (const TCHAR* Name : {TEXT("motor"), TEXT("blower"), TEXT("rotor"), TEXT("rotor2")}) Moving.Add(Name, Part(Name, Moving[TEXT("well")]));
	Moving.Add(TEXT("gearbox"), Part(TEXT("gearbox"), Moving[TEXT("stand")]));
	for (const TCHAR* Name : {TEXT("strut"), TEXT("strut2")}) Moving.Add(Name, Part(Name, Root));
	for (const TCHAR* Name : {TEXT("rimOut"), TEXT("stick"), TEXT("handbrake"), TEXT("pedal0"), TEXT("pedal1"), TEXT("pedal2"), TEXT("mascot"), TEXT("boost")}) Moving[Name]->SetCastShadow(false);
	Spray = Part(TEXT("Spray"), Root);
	Screenwash = Part(TEXT("Screenwash"), Cabin);
	for (int32 i = 0; i < 2; ++i) Wipers.Add(Part(i ? TEXT("Wiper1") : TEXT("Wiper0"), Screenwash));
	for (UProceduralMeshComponent* M : {Spray.Get(), Screenwash.Get(), Wipers[0].Get(), Wipers[1].Get()}) { M->SetCastShadow(false); M->SetHiddenInSceneCapture(true); }
	for (int32 i = 0; i < 8; ++i)
	{
		UProceduralMeshComponent* W = CreateDefaultSubobject<UProceduralMeshComponent>(*FString::Printf(TEXT("Wheel%d"), i));
		W->SetupAttachment(Root);
		Wheels.Add(W);
		if (i < 4)
		{
			auto* Disc = CreateDefaultSubobject<UProceduralMeshComponent>(*FString::Printf(TEXT("HeatRing%d"),i));
			Disc->SetupAttachment(W);
			Disc->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			Disc->SetCastShadow(false);
			Disc->SetVisibility(false);
			HotDiscs.Add(Disc);
		}
	}
	for (UProceduralMeshComponent* M : {Body.Get(), Cabin.Get()}) M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	for (UProceduralMeshComponent* M : Wheels) { M->SetCollisionEnabled(ECollisionEnabled::NoCollision); M->bCastContactShadow = false; }
	Body->bCastContactShadow = false;

	// The sun's shadow maps skip procedural meshes, so the car has a shadow map to itself: one for all its parts.
	Body->bCastInsetShadow = DoorMirrors->bCastInsetShadow = Moving[TEXT("lid")]->bCastInsetShadow = true;
	Moving[TEXT("lid")]->bCastContactShadow = false;
	for (UProceduralMeshComponent* M : Wheels) M->bCastInsetShadow = true;

	ChaseCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("ChaseCamera"));
	ChaseCamera->SetupAttachment(Root);
	ChaseCamera->SetUsingAbsoluteLocation(true);
	ChaseCamera->SetUsingAbsoluteRotation(true);
	ChaseCamera->bConstrainAspectRatio = false;
	CockpitCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("CockpitCamera"));
	CockpitCamera->SetupAttachment(Shell);
	CockpitCamera->SetAutoActivate(false);

	for (int32 i = 0; i < 2; ++i)
	{
		USpotLightComponent* L = CreateDefaultSubobject<USpotLightComponent>(i ? TEXT("HeadRight") : TEXT("HeadLeft"));
		L->SetupAttachment(Shell);
		L->SetIntensityUnits(ELightUnits::Lumens);
		L->Intensity = 2800.f;
		L->AttenuationRadius = 9000.f;
		L->InnerConeAngle = 9.f;
		L->OuterConeAngle = 34.f;
		L->LightColor = FColor(255, 241, 214);
		L->VolumetricScatteringIntensity = .12f; // a soft beam in the fog, not a white wall
		L->SetVisibility(false);
		(i ? HeadRight : HeadLeft) = L;
	}

	// Daylight that would bounce around the cabin; reaches nothing outside it.
	CabinLight = CreateDefaultSubobject<UPointLightComponent>(TEXT("CabinLight"));
	CabinLight->SetupAttachment(Shell);
	CabinLight->SetRelativeLocation(FRVCarModel::ToUE(-.1, 1.42, .05));
	CabinLight->SetIntensityUnits(ELightUnits::Candelas);
	CabinLight->AttenuationRadius = 150.f;
	CabinLight->SourceRadius = 25.f;
	CabinLight->SpecularScale = .15f;
	CabinLight->SetCastShadows(false);
	CabinLight->SetVisibility(false);

	for (int32 i = 0; i < 2; ++i)
	{
		USceneCaptureComponent2D* M = CreateDefaultSubobject<USceneCaptureComponent2D>(i ? TEXT("MirrorSide") : TEXT("MirrorCentre"));
		M->SetupAttachment(Shell);
		// Where mirrors.mjs puts its cameras: at the lens, looking back, tipped down a little.
		M->SetRelativeLocation(i ? FRVCarModel::ToUE(-.986, 1.061, .646) : FRVCarModel::ToUE(-.05, 1.473, .547));
		M->SetRelativeRotation(FRotator(FMath::RadiansToDegrees(i ? -.126 : -.069), 180 - (i ? FMath::RadiansToDegrees(.28) : 0), 0));
		M->FOVAngle = i ? 64.2f : 73.7f;
		M->CaptureSource = ESceneCaptureSource::SCS_SceneColorHDRNoAlpha;
		M->bCaptureEveryFrame = false;
		M->bCaptureOnMovement = false;
		M->MaxViewDistanceOverride = 60000.f;
		M->LODDistanceFactor = 2.5f;
		M->ShowFlags.SetAmbientOcclusion(false);
		M->ShowFlags.SetScreenSpaceReflections(false);
		M->ShowFlags.SetAntiAliasing(false);
		M->ShowFlags.SetMotionBlur(false);
		M->ShowFlags.SetBloom(false);
		Mirrors.Add(M);
	}

	Audio = CreateDefaultSubobject<UAudioComponent>(TEXT("Audio"));
	Audio->SetupAttachment(Root);
	Audio->bAutoActivate = false;
	Audio->bAllowSpatialization = false;
	RadioAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("RadioAudio"));
	RadioAudio->SetupAttachment(Root);
	RadioAudio->bAutoActivate = false;
	RadioAudio->bAllowSpatialization = false;
}

ARVTraffic* ARVCar::Traffic() const { return World.IsValid() ? World->Traffic : nullptr; }

void ARVCar::UpdateTraffic(float Dt)
{
	ARVTraffic* T = Traffic();
	if (!T) return;
	ARVTraffic::FScene Now;
	const bool bTitle = OnTitle();
	Now.Eye = (ChaseCamera->IsActive() ? ChaseCamera : CockpitCamera)->GetComponentLocation();
	Now.Drive = Drives;
	Now.Amount = (Racing() && Foe<0) ? Link.RaceTraffic : TestTraffic >= 0 ? TestTraffic : Option(RVOpt::Traffic);
	Now.Detail = Graphics;
	Now.bOutside = Screen != ERVScreen::Garage && Screen != ERVScreen::Wardrobe;
	Now.bMoving = Screen == ERVScreen::Driving || Screen == ERVScreen::Finished || bTitle;
	Now.bOncomingOnly = bTitle;
	Now.bSprint=Sprint.Active;
	if(Racing() && Foe<0) { Now.SharedTime=Link.RoadTime(this->Now()); Now.SharedRace=Link.Race; }
	Now.bSolid = Screen == ERVScreen::Driving && (!Sprint.Active || Sprint.Clock>=0) && (!Racing() || this->Now()>=GoAt);
	T->Update(P, Spec(), Now, Dt);
	double Hz; float Level;
	if (T->TakeHorn(Hz, Level) && Screen == ERVScreen::Driving) Synth.Toot(Hz, Level * (bInside ? .6f : 1.f));
	Synth.Pass(T->PassNoise * (bInside ? .45f : 1.f), T->PassTone);
}

void ARVCar::Through(const FString& Title, TFunction<void()> Do)
{
	if (CoverDo) return;
	CoverText = Title; CoverDo = MoveTemp(Do);
	CoverFrom = Now(); CoverDone = -1; CoverFrames = 0;
	CoverPicture = (CoverPicture + 1) % FRVLoading::Pictures;
	CoverMore.Reset(); CoverStep.Empty(); CoverPart = 0; CoverSteps = 0;
}

double ARVCar::TitleS() { return FRVTrack::Get().Spot(); }

double ARVCar::BestHere() const { return Profile.Best(FRVTrack::Get().Key()); }

void ARVCar::OpenRoad(int32 Ghat, bool bDown, TFunction<void()> Do, bool bLoop)
{
	const FRVTrack& T = FRVTrack::Get();
	const FRVGhat& G = FRVTrack::Ghats()[Ghat];
	if (!bLoop) { Profile.Ghat = FRVTrack::KeyOf(Ghat, bDown); Profile.Save(); }
	Through(G.Name, Do);
	if (!World.IsValid() || (T.Ghat == Ghat && T.bDown == bDown && T.bRegion == bLoop)) return;
	CoverStep = TEXT("Reading the map");
	CoverMore.Add({CoverStep, [this, Ghat, bDown, bLoop]
	{
		FRVTrack::Open(Ghat, bDown, bLoop);
		LoadError = FRVTrack::Get().Error;
		for (ARVWorld::FStep& S : World->BuildSteps()) CoverMore.Add({S.Text, MoveTemp(S.Do)});
		CoverMore.Add({TEXT("Nearly there"), [this] { SetGraphics(Graphics, false); }});
		CoverSteps = CoverMore.Num() + 1;
	}});
	CoverSteps = 7;
}

void ARVCar::Curtain(double& Closed, double& Opened) const
{
	Closed = CoverFrom < 0 ? 0 : FMath::Clamp((Now() - CoverFrom) / .26, 0.0, 1.0);
	Opened = CoverDone < 0 ? 0 : FMath::Clamp((Now() - CoverDone - .5) / .38, 0.0, 1.0);
}

FString ARVCar::TimeName() const { return World.IsValid() ? World->TimeName() : FString(); }

void ARVCar::BeginPlay()
{
	Super::BeginPlay();
	ImpactFX = LoadObject<UNiagaraSystem>(nullptr, TEXT("/Game/RV/FX/NS_Impact.NS_Impact"));
	RotorGlow = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor(.08f,.07f,.06f), .7f, .42f);
	// Double-sided annuli just inboard of the spokes. No per-frame geometry uploads.
	for (auto& Disc : HotDiscs)
	{
		TArray<FVector> Vert, Norm;
		TArray<int32> Idx;
		for (int32 j=0;j<=32;++j)
		{
			const double A=j*UE_TWO_PI/32.;
			const FVector Radial(FMath::Cos(A),0,FMath::Sin(A));
			Vert.Add(Radial*.30); Vert.Add(Radial*.47);
			Norm.Add(FVector::RightVector); Norm.Add(FVector::RightVector);
			const int32 K=2*j;
			if(j<32) Idx.Append({K,K+1,K+2,K+2,K+1,K+3,K,K+2,K+1,K+2,K+3,K+1});
		}
		Disc->CreateMeshSection(0,Vert,Idx,Norm,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>(),false);
		Disc->SetMaterial(0,RotorGlow);
	}
	for (TActorIterator<ARVWorld> It(GetWorld()); It; ++It) { World = *It; break; }

	if (!FRVFleet::Get().Error.IsEmpty()) LoadError = FRVFleet::Get().Error;
	Profile.Load();
	bWantManual = Profile.bManual;
	SetUp();
	FString Wanted = Profile.Current;
	FParse::Value(FCommandLine::Get(), TEXT("car="), Wanted); // testing: -car=vayu
	LoadCar(FRVFleet::Get().Find(Wanted));
	P = RVDrive::Start(TitleS(), CarIndex, Tune);
	Wound();
	SnapCamera();
	DressDriver();
	BuildRainParts();

	Wave = NewObject<USoundWaveProcedural>(this);
	Wave->SetSampleRate(uint32(SampleRate));
	Wave->NumChannels = 1;
	Wave->Duration = INDEFINITELY_LOOPING_DURATION;
	Wave->SoundGroup = SOUNDGROUP_Default;
	Wave->bLooping = false;
	Audio->SetSound(Wave);
	Audio->Play();
	RadioWave = NewObject<USoundWaveProcedural>(this);
	RadioWave->SetSampleRate(FRVRadio::Rate);
	RadioWave->NumChannels = 2;
	RadioWave->Duration = INDEFINITELY_LOOPING_DURATION;
	RadioWave->SoundGroup = SOUNDGROUP_Default;
	RadioWave->bLooping = false;
	RadioAudio->SetSound(RadioWave);
	RadioAudio->Play();

	if (!FRVTrack::Get().IsValid()) LoadError = FRVTrack::Get().Error;
	{
		// First run: a card with under 5 GB, such as the laptop RTX 3050, starts on Medium.
		int32 Level = FirstLevel();
		if (Profile.Graphics >= 0) Level = Profile.Graphics;
		FParse::Value(FCommandLine::Get(), TEXT("graphics="), Level); // testing: -graphics=0..3
		SetGraphics(Level, false);
		if (World.IsValid() && !FCString::Strifind(FCommandLine::Get(), TEXT("tod="))) World->SetTimeOfDay(Profile.Opt(RVOpt::Time), true);
		if (World.IsValid()) { int32 Sky = Profile.Opt(RVOpt::Weather); FParse::Value(FCommandLine::Get(), TEXT("weather="), Sky); World->SetWeather(Sky); }
		ViewMode = Profile.Opt(RVOpt::View);
		ApplyOptions();
		UE_LOG(LogTemp, Display, TEXT("Redline: graphics %s"), *GraphicsName());
	}
	// The start's own loading screen hands over to the curtain, which opens on the first finished pictures.
	CoverPicture = FRVLoading::Picture();
	CoverText = FRVTrack::Get().Info().Name;
	CoverFrom = Now() - 1; CoverDone = -1; CoverDo = [] {};
	ReadTestFlags();
}

int32 ARVCar::FirstLevel() const
{
	FTextureMemoryStats Memory;
	RHIGetTextureMemoryStats(Memory);
	return Memory.DedicatedVideoMemory > 0 && Memory.DedicatedVideoMemory < 5000ll * 1024 * 1024 ? 1 : 2;
}

void ARVCar::SetGraphics(int32 Level, bool bSave)
{
	Graphics = FMath::Clamp(Level, 0, 3);
	struct FLevel { float Scale, Plants, Shadow; int32 Cascades, ShadowMap, ShadowSoft, Mirror, Occlusion, Contact; float Trees; int32 Pool; };
	static const FLevel Levels[] = {
		{60, .5f, 90, 2, 1024, 2, 0, 1, 0, .7f, 700},
		{72, .75f, 140, 3, 2048, 3, 1, 2, 1, .85f, 1000},
		{85, 1.f, 190, 3, 2048, 4, 2, 2, 1, 1.f, 1400},
		{75, 1.45f, 250, 4, 4096, 5, 3, 3, 1, 1.5f, 1650},
	};
	const FLevel& L = Levels[Graphics];
	auto Set = [](const TCHAR* Name, float Value)
	{
		if (IConsoleVariable* V = IConsoleManager::Get().FindConsoleVariable(Name)) V->Set(Value, ECVF_SetByCode);
	};
	if (bSteady) DrawScale = L.Scale;
	SlowFor = FastFor = 0;
	if (bSteady) Set(TEXT("r.ScreenPercentage"), L.Scale);
	Set(TEXT("r.Shadow.MaxCSMResolution"), L.ShadowMap);
	Set(TEXT("r.Shadow.MaxResolution"), FMath::Max(2048, L.ShadowMap)); // the car's own shadow
	Set(TEXT("r.Shadow.CSM.MaxCascades"), L.Cascades);
	Set(TEXT("r.ShadowQuality"), L.ShadowSoft);
	const bool bUltra = Graphics == 3;
	Set(TEXT("r.Shadow.Virtual.Enable"), bUltra);
	Set(TEXT("r.DynamicGlobalIlluminationMethod"), bUltra ? 1 : 0);
	Set(TEXT("r.ReflectionMethod"), bUltra ? 1 : 2);
	Set(TEXT("r.SSR.Quality"), L.Mirror);
	Set(TEXT("r.SSR.HalfResSceneColor"), Graphics < 3);
	Set(TEXT("r.MaxAnisotropy"), Graphics >= 2 ? 16 : 8);
	if (World.IsValid()) World->SetAtmospherics(bUltra);
	ChaseCamera->PostProcessSettings.bOverride_ScreenSpaceReflectionIntensity=true;
	ChaseCamera->PostProcessSettings.ScreenSpaceReflectionIntensity=100;
	ChaseCamera->PostProcessSettings.bOverride_ScreenSpaceReflectionMaxRoughness=true;
	ChaseCamera->PostProcessSettings.ScreenSpaceReflectionMaxRoughness=.64f;
	Set(TEXT("r.AmbientOcclusionLevels"), L.Occlusion);
	Set(TEXT("r.ContactShadows"), L.Contact);
	Set(TEXT("foliage.LODDistanceScale"), L.Trees);
	Set(TEXT("r.Streaming.PoolSize"), L.Pool);
	static const float Drops[] = {.5f, .75f, 1.f, 1.f};
	if (World.IsValid()) { World->SetDetail(L.Plants, L.Shadow, L.Cascades); World->SetRainDetail(Drops[Graphics]); World->SetBeams(Graphics >= 1); }
	Set(TEXT("r.VolumetricFog.GridPixelSize"), Graphics >= 3 ? 12 : 16);
	Set(TEXT("r.VolumetricFog.GridSizeZ"), Graphics >= 3 ? 80 : 64);
	// From High on, shadows are sharp where they start and soften with distance from what casts them.
	Set(TEXT("r.Shadow.FilterMethod"), Graphics >= 2 ? 1 : 0);
	if (bSave) { Profile.Graphics = Graphics; Profile.Save(); }
}

// If the graphics card cannot hold 60, draw slightly fewer pixels until it can. The picture is
// rebuilt at full size either way, so this is far less visible than a stutter.
void ARVCar::HoldFrameRate(float DeltaSeconds)
{
	if (!bSteady || Screen != ERVScreen::Driving || DeltaSeconds > .25f) return;
	SlowFor = Fps > 1 && Fps < 63 ? SlowFor + DeltaSeconds : 0;
	FastFor = Fps > 82 ? FastFor + DeltaSeconds : 0;
	float Want = DrawScale;
	if (SlowFor > 1.5f) Want = FMath::Max(DrawScale - 6, FMath::Max(50.f, BaseScale() - 24));
	else if (FastFor > 8) Want = FMath::Min(DrawScale + 3, BaseScale());
	if (Want == DrawScale) { if (SlowFor > 1.5f) SlowFor = 0; return; }
	DrawScale = Want; SlowFor = FastFor = 0;
	if (IConsoleVariable* V = IConsoleManager::Get().FindConsoleVariable(TEXT("r.ScreenPercentage"))) V->Set(Want, ECVF_SetByCode);
}

void ARVCar::SetUp()
{
	{
		FRVMeshBuilder Patch;
		for (int32 i = 0; i < 4; ++i)
		{
			const float A = i == 1 || i == 2 ? 1.f : 0.f, B = i > 1 ? 1.f : 0.f;
			Patch.Add(FVector((A - .5f) * 520, (B - .5f) * 250, 3.5f), FVector::UpVector, FLinearColor::White);
			Patch.UV.Add(FVector2D(B, A));
		}
		Patch.QuadAuto(0, 1, 2, 3);
		Patch.Commit(Shade, 0, RVMaterials::Get(TEXT("M_RV_Shade")));
	}
}

void ARVCar::SnapCamera()
{
	Heading = P.A;
	Rush = Lean = KickView = Nod = Bank = Shake = 0;
}

void ARVCar::Finish()
{
	Screen = ERVScreen::Finished;
	bInside = false;
	FinishedAt = GetWorld()->GetRealTimeSeconds();
	MenuIndex = 0;
	Acc = 0;
	JudgeLegend();
	// A run that began part-way up (testing) is not a record.
	if(!Racing()) Stage.Complete();
	if (!Challenge && StartS <= 0 && !bAuto && !bSlide)
	{
		const double Old = BestHere();
		const bool bBest = Old <= 0 || P.Time < Old;
		if (bBest) Profile.SetBest(FRVTrack::Get().Key(), P.Time);
		PayFinish(bBest && Old > 0);
		Profile.Save();
	}
	else if (bTestPay) PayFinish(false);
	BookDrive();
}

bool RVDumpPeople(AActor* Owner); // RVPeopleDump.cpp
void ARVCar::ReadTestFlags()
{
	if (RVDumpPeople(this)) return;
	const TCHAR* Cmd = FCommandLine::Get();
	FString File;
	if (FParse::Value(Cmd, TEXT("rv010test="), File))
	{
		FFileHelper::SaveStringToFile(FRVStage::Check(File+TEXT(".test")),*File);
		UKismetSystemLibrary::QuitGame(this,Cast<APlayerController>(GetController()),EQuitPreference::Quit,false);
		return;
	}
	if (FParse::Value(Cmd, TEXT("rvtrace="), File))
	{
		RVDrive::Trace(File);
		UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		return;
	}
	if (FParse::Value(Cmd, TEXT("rvroads="), File))
	{
		RVDrive::TraceRoads(File);
		if(FParse::Param(Cmd,TEXT("rvregion")))
			FFileHelper::SaveStringToFile(RVCity::Check()+RVSprint::Verify(),*(File+TEXT(".gps")));
		if(FParse::Param(Cmd,TEXT("checkcity")))
		{
			FRVTrack::Open(FRVTrack::TownGhat(),false);
			FFileHelper::SaveStringToFile(RVCity::Check(),*(File+TEXT(".gps")));
		}
		UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		return;
	}
	if (FParse::Param(Cmd, TEXT("rvtips")))
	{
		// Where every exhaust of every car ends.
		for (int32 c = 0; c < FRVFleet::Get().Cars.Num(); ++c)
		{
			LoadCar(c);
			for (int32 k = 0; k < 6; ++k)
			{
				FRVBuild B;
				B.Part[RVPart::Pipes] = k;
				Model.Dress(B, this, PartList(), PlateView);
				FString Line;
				for (const FVector& T : Model.Tips) Line += FString::Printf(TEXT(" (%.0f %.0f %.0f)"), T.X, T.Y, T.Z);
				UE_LOG(LogTemp, Display, TEXT("Redline: tips %s %d: %d%s"), *Spec().Id, k, Model.Tips.Num(), *Line);
			}
		}
		UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		return;
	}
	if (FParse::Value(Cmd, TEXT("rvradio="), File))
	{
		FRVRadio::Test(File);
		UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		return;
	}
	const bool bSound = FParse::Value(Cmd, TEXT("rvsound="), File);
	if (bSound) { const double T0 = FPlatformTime::Seconds(); FRVSynth::Test(File); UE_LOG(LogTemp, Display, TEXT("Redline: 24 s of engine sound made in %.0f ms"), (FPlatformTime::Seconds() - T0) * 1000); }
	if (FParse::Param(Cmd, TEXT("rvlever"))) { LeverTest(); UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false); return; }
	if (FParse::Value(Cmd, TEXT("rv011test="), File))
	{
		FFileHelper::SaveStringToFile(RVCareer::Check(File), *File);
		UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		return;
	}
	bTestPay = FParse::Param(Cmd, TEXT("rvpay"));
	if (bSound) { UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false); return; }
	float Number = 0;
	if (FParse::Value(Cmd, TEXT("at="), Number)) StartS = Number;
	bAuto = FParse::Param(Cmd, TEXT("auto"));
	bShowFps |= FParse::Param(Cmd, TEXT("fps"));
	bHideHud = FParse::Param(Cmd, TEXT("nohud"));
	FParse::Value(Cmd, TEXT("hazards="), TestHazards); // testing: -hazards=0..2
	FParse::Value(Cmd, TEXT("traffic="), TestTraffic); // testing: -traffic=0..3
	if (FParse::Param(Cmd, TEXT("drive")) || bAuto) StartDrive();
	if (FParse::Param(Cmd, TEXT("inside"))) SetView(RVOpt::Cockpit);
	{ int32 V = 0; if (FParse::Value(Cmd, TEXT("view="), V)) SetView(V); }
	if (FParse::Param(Cmd, TEXT("paused"))) { Screen = ERVScreen::Paused; MenuIndex = 0; }
	if (FParse::Value(Cmd, TEXT("tour="), File)) { FFileHelper::LoadFileToStringArray(Tour, *File); TourFolder = FPaths::GetPath(File); }
	FParse::Value(Cmd, TEXT("rvmenus="), MenuTest);
	if (FParse::Value(Cmd, TEXT("shot="), ShotFile)) { Number = 12; FParse::Value(Cmd, TEXT("after="), Number); ShotAt = Number; }
	if (FParse::Value(Cmd, TEXT("bench="), BenchFile)) { Frames.Reserve(10000); BenchFrom = 15; Number = 30; FParse::Value(Cmd, TEXT("for="), Number); BenchFor = Number; }
}

// Mouse movements as a hand makes them, a frame at a time, and the gear each should end in.
void ARVCar::LeverTest()
{
	struct FMove { const TCHAR* Name; double V; int32 From, Want; TArray<FVector2D> Path; };
	const FMove Moves[] = {
		{TEXT("1 to 2, straight back"), 9, 1, 2, {{0, -2.1}}},
		{TEXT("2 to 3, up, across, up"), 14, 2, 3, {{0, 1}, {1, 0}, {0, 1.1}}},
		{TEXT("2 to 3, one loose diagonal"), 14, 2, 3, {{.15, .9}, {.8, .35}, {.1, .9}}},
		{TEXT("3 to 4, crooked"), 19, 3, 4, {{.2, -2.2}}},
		{TEXT("4 to 5"), 27, 4, 5, {{0, 1}, {1.1, .1}, {0, 1}}},
		{TEXT("5 to 4"), 24, 5, 4, {{0, -1}, {-1, 0}, {0, -1.1}}},
		{TEXT("3 to neutral"), 12, 3, -1, {{0, -1}}},
		{TEXT("neutral to reverse at rest"), 0, -1, 0, {{1.2, 0}, {0, -1.2}}},
		{TEXT("5 to reverse at speed, refused"), 25, 5, -1, {{0, -2}}},
		{TEXT("4 to 1 at speed, refused"), 25, 4, -1, {{0, 1}, {-1.2, 0}, {0, 1}}},
	};
	int32 Good = 0;
	for (const FMove& M : Moves)
	{
		StartDrive();
		P.bManual = true; P.V = M.V; P.Gear = M.From;
		for (const FVector2D& Q : M.Path) for (int32 i = 0; i < 9; ++i) { MoveLever(true, Q.X / 9, Q.Y / 9); Hands.Update(P, 1.0 / 60); }
		MoveLever(false, 0, 0);
		for (int32 i = 0; i < 40; ++i) Hands.Update(P, 1.0 / 60);
		const bool bOk = P.Gear == M.Want;
		Good += bOk;
		UE_LOG(LogTemp, Display, TEXT("Redline: lever %s: gear %d, wanted %d, lever at %.2f %.2f %s"), M.Name, P.Gear, M.Want, Hands.Stick.X, Hands.Stick.Y, bOk ? TEXT("ok") : TEXT("WRONG"));
	}
	UE_LOG(LogTemp, Display, TEXT("Redline: lever %d of %d right"), Good, int32(UE_ARRAY_COUNT(Moves)));
}

bool ARVCar::RunTour(float DeltaSeconds)
{
	if (Tour.Num() == 0) return false;
	RunTime += DeltaSeconds;
	if (RunTime < TourUntil + (TourAt < 0 ? 3 : 0)) return true;
	TArray<FString> W;
	if (TourAt >= 0)
	{
		Tour[TourAt].ParseIntoArray(W, TEXT(" "));
		if (!bShotTaken)
		{
			if(Sprint.Active || Sprint.Result>0)
			{
				TArray<FVector2D> Visible;
				if(Traffic()) Traffic()->Dots(Visible);
				FFileHelper::SaveStringToFile(FString::Printf(TEXT("cars=%d traffic=%d position=%d damage=%.3f lane=%.2f distance=%.1f defend=%.1f"),Opponents,Visible.Num(),SprintPlace,P.Damage,Sprint.Lane,Sprint.Distance,Sprint.Defend),*(TourFolder/W[0]+TEXT(".race")));
			}
			// Take the picture, then give it a moment to be written.
			UE_LOG(LogTemp, Display, TEXT("Redline: %s at %.0f m, %.0f fps, %.1f ms"), *W[0], P.S, Fps, 1000 / FMath::Max(1.f, Fps));
			FScreenshotRequest::RequestScreenshot(TourFolder / W[0] + TEXT(".png"), true, false);
			bShotTaken = true;
			TourUntil = RunTime + .5;
			return true;
		}
	}
	bShotTaken = false;
	if (++TourAt >= Tour.Num())
	{
		Tour.Empty();
		UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		return true;
	}
	Tour[TourAt].ParseIntoArray(W, TEXT(" "));
	if (W.Num() < 5) { TourUntil = RunTime; bShotTaken = true; return true; }
	StartS = FCString::Atod(*W[1]);
	// "ghat=amba.down" builds another road first.
	for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("ghat=")))
	{
		int32 G; bool bDown;
		if (FRVTrack::Read(W[i].Mid(5), G, bDown) && World.IsValid())
		{
			const double T0 = FPlatformTime::Seconds();
			FRVTrack::Open(G, bDown);
			for (ARVWorld::FStep& Step : World->BuildSteps()) { const double T1 = FPlatformTime::Seconds(); Step.Do(); UE_LOG(LogTemp, Display, TEXT("Redline: %s, %.1f s"), *Step.Text, FPlatformTime::Seconds() - T1); }
			SetGraphics(Graphics, false);
			UE_LOG(LogTemp, Display, TEXT("Redline: %s in %.1f s"), *FRVTrack::Get().Key(), FPlatformTime::Seconds() - T0);
		}
		W.RemoveAt(i--);
	}
	// "car=vayu" as the last word drives another car; "garage" may be followed by row=choice pairs.
	if (Screen == ERVScreen::Garage) CloseGarage(false);
	if (Screen == ERVScreen::Wardrobe) CloseWardrobe(false);
	for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("car="))) { const int32 C = FRVFleet::Get().Find(W[i].Mid(4)); if (C != CarIndex) LoadCar(C); W.RemoveAt(i--); }
	for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("gfx="))) { SetGraphics(FCString::Atoi(*W[i].Mid(4)), false); W.RemoveAt(i--); }
	for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("sky="))) { if (World.IsValid()) World->SetWeather(FCString::Atoi(*W[i].Mid(4)), true); W.RemoveAt(i--); }
	for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("speed="))) { TourSpeed = FCString::Atod(*W[i].Mid(6)); W.RemoveAt(i--); }
	// "build=5:3,6:2" fits parts, "fire" keeps the exhaust crackling.
	bTestFire = false;
	for (int32 i = 5; i < W.Num(); ++i)
	{
		if (W[i] == TEXT("fire")) { bTestFire = true; W.RemoveAt(i--); }
		else if (W[i].StartsWith(TEXT("build=")))
		{
			TArray<FString> V;
			W[i].Mid(6).ParseIntoArray(V, TEXT(","));
			W.RemoveAt(i--);
			FRVBuild B;
			for (const FString& Q : V) { FString Row, Value; if (Q.Split(TEXT(":"), &Row, &Value)) { const int32 R = FCString::Atoi(*Row); if (R >= RVPart::Swap) { FString Head, Layer; const int32 K = Row.Split(TEXT("."), &Head, &Layer) ? FCString::Atoi(*Layer) : 0; if (R == RVPart::Words) B.Vinyl[FMath::Clamp(K, 0, 5)].Words = CleanPlate(Value); else RVRow::Set(B, R, FCString::Atoi(*Value), K); } else if (R == RVPart::Livery) B.Livery = FCString::Atoi(*Value); else B.Part[FMath::Clamp(R, 0, RVPart::Plate - 1)] = FCString::Atoi(*Value); } }
			DressCar(B);
		}
	}
	// "haz=2" or "haz=slide" stands 25 m before the first hazard of that kind after the given metre.
	for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("haz=")))
	{
		static const TCHAR* Kinds[] = {TEXT("slide"), TEXT("tree"), TEXT("stream"), TEXT("holes"), TEXT("cows")};
		for (const FRVHazard& H : RVHazards::All()) { FString Kind = W[i].Mid(4), Off; double Back = 20; if (Kind.Split(TEXT(":"), &Kind, &Off)) Back = FCString::Atod(*Off); if (H.S > StartS && Kind == Kinds[H.Kind]) { TestHazards = H.Set; StartS = H.S - Back; break; } }
		W.RemoveAt(i--);
	}
	Roam = -1; Challenge = 0;
	if (W[2] == TEXT("title")) ToTitle(); else StartDrive();
	// "hands=steer,gear,brake,gas,handbrake,seconds" stops the driver part of the way through a movement;
	// "look" looks down at the pedals; "swap=.3" stops a part half fitted.
	bTestGlance = bTestHands = bTestFit = false;
	double SwapAt = -1;
	for (int32 i = 5; i < W.Num(); ++i)
	{
		if (W[i].StartsWith(TEXT("signal=")))
		{
			TurnSignal=FMath::Clamp(FCString::Atoi(*W[i].Mid(7)),-1,1);
			W.RemoveAt(i--);
		}
		else if (W[i].StartsWith(TEXT("outfit=")))
		{
			TArray<FString> Values;
			W[i].Mid(7).ParseIntoArray(Values, TEXT(","));
			if (Values.Num()==4)
			{
				auto Outfit = Profile.Look;
				Outfit.Add(TEXT("gender"), FCString::Atoi(*Values[0]));
				Outfit.Add(TEXT("top"), FCString::Atoi(*Values[1]));
				Outfit.Add(TEXT("jacket"), FCString::Atoi(*Values[2]));
				Outfit.Add(TEXT("gloves"), FCString::Atoi(*Values[3]));
				Swap(Profile.Look, Outfit);
				DressDriver();
				Swap(Profile.Look, Outfit);
			}
			W.RemoveAt(i--);
		}
		else if (W[i].StartsWith(TEXT("heat=")))
		{
			// Capture a known tyre / wear / disc state in a screenshot tour.
			TArray<FString> Values;
			W[i].Mid(5).ParseIntoArray(Values, TEXT(","));
			if (Values.Num()==3)
			{
				P.TyreC = FMath::Clamp(FCString::Atod(*Values[0]), 0., 200.);
				P.Wear = FMath::Clamp(FCString::Atod(*Values[1]), 0., 1.);
				P.DiscC = FMath::Clamp(FCString::Atod(*Values[2]), 26., 930.);
				P.Fade = FMath::SmoothStep(420., 750., P.DiscC);
			}
			W.RemoveAt(i--);
		}
		else if (W[i] == TEXT("look")) { bTestGlance = bGlance = true; W.RemoveAt(i--); }
		else if (W[i].StartsWith(TEXT("swap="))) { SwapAt = FCString::Atod(*W[i].Mid(5)); W.RemoveAt(i--); }
		else if (W[i].StartsWith(TEXT("hands=")))
		{
			TArray<FString> V;
			W[i].Mid(6).ParseIntoArray(V, TEXT(","));
			W.RemoveAt(i--);
			if (V.Num() < 6) continue;
			FRVCarState Q = P;
			for (int32 k = 0; k < 240; ++k) Hands.Update(Q, 1.0 / 120);
			Q.SteerAmount = FCString::Atod(*V[0]); Q.Gear = FCString::Atoi(*V[1]); Q.Brake = FCString::Atod(*V[2]); Q.Gas = FCString::Atod(*V[3]); Q.bHandbrake = FCString::Atoi(*V[4]) != 0;
			for (double T = 0; T < FCString::Atod(*V[5]); T += 1.0 / 120) Hands.Update(Q, 1.0 / 120);
			bTestHands = true;
		}
	}
	if (W[2] == TEXT("garage"))
	{
		ToTitle();
		OpenGarage();
		for (int32 i = 5; i < W.Num(); ++i)
		{
			FString Row, Value;
			if (!W[i].Split(TEXT("="), &Row, &Value)) continue;
			const int32 R = FCString::Atoi(*Row);
			if (R == RVPart::Gift) { for (const FRVGift& Q : RVGift::List()) Profile.Beaten.Add(Q.Key, 1); Draft.Gift = FCString::Atoi(*Value); GarageTab = FRVFleet::Get().Tabs.IndexOfByPredicate([](const FRVTab& T) { return T.Rows.Contains(int32(RVPart::Motor)); }); GarageRow = TabRows().Find(R); continue; }
					// Set-up rows by number; a vinyl row may say its layer: "42.1=6" is the shape of the second layer.
					if (R >= RVPart::Swap)
					{
						FString Head, Layer;
						if (Row.Split(TEXT("."), &Head, &Layer)) VinylLayer = FMath::Clamp(FCString::Atoi(*Layer), 0, RVVinyl::Layers - 1);
						if (R == RVPart::Words) Draft.Vinyl[VinylLayer].Words = CleanPlate(Value.Replace(TEXT("_"), TEXT(" "))); else RVRow::Set(Draft, R, FCString::Atoi(*Value), VinylLayer);
						GarageTab = FRVFleet::Get().Tabs.IndexOfByPredicate([&](const FRVTab& T) { return T.Rows.Contains(R); });
						GarageRow = FMath::Max(0, TabRows().Find(R));
						continue;
					}
				if (R == RVPart::Livery) { Draft.Livery = FCString::Atoi(*Value); GarageTab = 0; GarageRow = 1; continue; }
				if (R == RVPart::Plate) Draft.Plate = CleanPlate(Value); else if (R >= 0 && R < RVPart::Plate) Draft.Part[R] = FCString::Atoi(*Value);
			for (int32 t = 0; t < FRVFleet::Get().Tabs.Num(); ++t) { const int32 At = FRVFleet::Get().Tabs[t].Rows.Find(R); if (At >= 0) { GarageTab = t; GarageRow = At; } }
		}
		DressCar(Draft);
		Look();
		if (SwapAt >= 0) { Fit = SwapAt; FitRow = ActiveRow(); bTestFit = true; }
		W.SetNum(5);
	}
	{
		static const TCHAR* Views[] = {TEXT("chase"), TEXT("far"), TEXT("bonnet"), TEXT("bumper"), TEXT("inside")};
		SetView(0);
		for (int32 i = 0; i < 5; ++i) if (W[2] == Views[i]) SetView(i);
		if (W[2].StartsWith(TEXT("settings"))) { ToTitle(); OpenSettings(); SettingsTab = FCString::Atoi(*W[2].Mid(8)); }
		if (W[2].StartsWith(TEXT("driver"))) { ToTitle(); OpenWardrobe(); LookTab = FCString::Atoi(*W[2].Mid(6));
			for (int32 i = 5; i < W.Num(); ++i) { FString Key, Value; if (W[i].Split(TEXT("="), &Key, &Value)) Profile.Look.Add(Key, FCString::Atoi(*Value)); }
			DressDriver();
			W.SetNum(5);
		}
		if (W[2].StartsWith(TEXT("credit"))) { ToTitle(); TestCredit = FCString::Atoi(*W[2].Mid(6)); }
		if (W[2] == TEXT("lobby")) { ToTitle(); OpenLobby(); }
		if (W[2].StartsWith(TEXT("board"))) { ToTitle(); Profile.Rank = 5; OpenLegends(); MenuIndex = FCString::Atoi(*W[2].Mid(5)); ShownLegend = -1; }
		if (W[2].StartsWith(TEXT("versus"))) { StartLegend(FCString::Atoi(*W[2].Mid(6))); if (TourSpeed <= 0) GoAt = Now() - .5; }
		// "intro4:5" is 5 s into the scene with rival 4, "taunt4" a word from them, "won4" the prize, "order5" a full field.
		if (W[2].StartsWith(TEXT("intro"))) { FString A, B; W[2].Mid(5).Split(TEXT(":"), &A, &B); StartLegend(FCString::Atoi(*A), true); IntroAt = Now() - FCString::Atod(*B) + FCString::Atod(*W[4]); GoAt = IntroAt + RVIntro::Long + 3.6; }
		if (W[2].StartsWith(TEXT("taunt"))) { StartLegend(FCString::Atoi(*W[2].Mid(5))); GoAt = Now() - .5; TauntNext = 0; Taunt(RVTaunt::YouPass); }
		if (W[2].StartsWith(TEXT("won"))) { StartLegend(FCString::Atoi(*W[2].Mid(3))); GoAt = Now() - 420; MyTime = 401.37; FriendTime = 405.9; Finish(); WonGift = Foe + 1; bClimbed = true; Profile.Rank = Foe + 1; }
		if (W[2] == TEXT("home")) { ToTitle(); MenuIndex = 8; }
		// "career3:2" is the third row of the workshop.
		if (W[2].StartsWith(TEXT("career"))) { FString A, B; if (!W[2].Mid(6).Split(TEXT(":"), &A, &B)) A = W[2].Mid(6); ToTitle(); OpenCareer(FCString::Atoi(*A)); MenuIndex = FCString::Atoi(*B); }
		if (W[2] == TEXT("payslip")) { P.Time = 702.4; P.Damage = .22; P.Dents[1] = .6; P.S = FRVTrack::Get().Length(); Earn(2750, TEXT("Clean kilometres")); Earn(3120, TEXT("Drifts")); Gain(170); Finish(); }
		// "roam3" begins a free drive at the fourth place, "places3" shows the list, "placed3" the list from a pause.
		if (W[2].StartsWith(TEXT("valley")))
		{
			const auto& Region=FRVTrack::Get();
			if (Region.bRegion)
			{
				const int32 D=FCString::Atoi(*W[2].Mid(6));
				if(Region.Hubs.IsValidIndex(D)) StartS=Region.Hubs[D].Centre+StartS;
				Roam=PassDrive; StartDrive();
				if(W[2].EndsWith(TEXT("sprint"))) { Opponents=3; StartSprint(0,false,1); }
				if(W[2].EndsWith(TEXT("bump")) || W[2].EndsWith(TEXT("pass")) || W[2].EndsWith(TEXT("block")))
				{
					Opponents=1; StartSprint(0,false,1); Sprint.Clock=1;
					if(W[2].EndsWith(TEXT("block"))) { Sprint.Distance=19; Sprint.Speed=15; P.V=20; Sprint.Lane=Sprint.Aim=2.15; P.X-=4.3*FMath::Cos(P.A); P.Z+=4.3*FMath::Sin(P.A); P.Side=-2.15; SnapCamera(); }
					else { Sprint.Lane=Sprint.Aim=2.15;
						if(W[2].EndsWith(TEXT("pass"))) { Sprint.Distance=-17; Sprint.Speed=13; }
						else { Sprint.Distance=5.7; P.V=18; }
					}
				}
				if(W[2].EndsWith(TEXT("backrun"))) StartSprint(2,false,7);
				if(W[2].EndsWith(TEXT("podium"))) { StartSprint(0,false,2); Sprint.Clock=472.1; Sprint.Distance=Sprint.Route.Length-65; P=RVDrive::Start(Sprint.Route.At(Sprint.Route.Length-8),CarIndex,Tune); P.V=16; SnapCamera(); }
				if(W[2].EndsWith(TEXT("loss"))) { StartSprint(1,true,4); Sprint.Clock=693; Chasers[0].OpponentTime=689; Chasers[0].Distance=Sprint.Route.Length; Sprint.Distance=Sprint.Route.Length; Sprint.OpponentTime=683; P=RVDrive::Start(Sprint.Route.At(Sprint.Route.Length-7),CarIndex,Tune); P.V=16; SnapCamera(); }
				if(W[2].EndsWith(TEXT("flag"))) { StartSprint(0,false,1); Sprint.Clock=588; Sprint.Distance=Sprint.Route.Length-180; P=RVDrive::Start(Sprint.Route.At(Sprint.Route.Length-108),CarIndex,Tune); P.V=17; SnapCamera(); }
				if(W[2].EndsWith(TEXT("events"))) { OpenRoads(); bSprintPicker=true; MenuIndex=5; }
				if(W[2].EndsWith(TEXT("atlas"))) OpenRoam();
				if(W[2].EndsWith(TEXT("zoom"))) { OpenRoam(); AtlasTown=D+1; MenuIndex=0; }
				if(W[2].EndsWith(TEXT("nav"))) { NavTown=(D+2)%8; const auto Target=RVCity::Destinations(NavTown)[0]; Navigate(Target.S,Target.Name); }
			}
		}
		if (W[2] == TEXT("races")) { ToTitle(); bRacePicker = true; }
		if (W[2] == TEXT("network")) { ToTitle(); Junction(false); }
		if (W[2] == TEXT("connect")) { Roam = PassDrive; StartS = FRVTrack::Get().Length()-12; StartDrive(); Junction(true); ChooseMenu(); }
		if (W[2] == TEXT("driftattack") || W[2] == TEXT("cleanrace")) { Challenge = W[2] == TEXT("driftattack") ? 1 : 2; StartSolo(); }
		if (W[2] == TEXT("gate")) { Roam = PassDrive; StartS = FRVTrack::Get().Length()-12; StartDrive(); Junction(true); }
		if (W[2].StartsWith(TEXT("roam"))) StartRoam(FCString::Atoi(*W[2].Mid(4)));
		if (W[2].StartsWith(TEXT("gps"))) { StartRoam(0); const int32 Dest=FMath::Clamp(FCString::Atoi(*W[2].Mid(3)),0,11); Navigate(RVCity::Stop(Dest),FRVTrack::Places()[Dest].Name); }
		if (W[2].StartsWith(TEXT("places"))) { ToTitle(); OpenRoam(); MenuIndex = FCString::Atoi(*W[2].Mid(6)); }
		if (W[2].StartsWith(TEXT("placed"))) { StartRoam(0); Screen = ERVScreen::Paused; OpenRoam(); MenuIndex = FCString::Atoi(*W[2].Mid(6)); }
		if (W[2].StartsWith(TEXT("rested"))) { StartRoam(FCString::Atoi(*W[2].Mid(6))); Screen = ERVScreen::Paused; MenuIndex = 0; }
		if (W[2] == TEXT("roamend")) { StartRoam(11); P = RVDrive::Start(FRVTrack::Get().Length() - 60, CarIndex, Tune); }
		// "press=2" chooses the marked row twice, as Enter would.
		for (int32 i = 5; i < W.Num(); ++i) if (W[i].StartsWith(TEXT("press="))) { for (int32 k = FCString::Atoi(*W[i].Mid(6)); k > 0; --k) ChooseMenu(); W.RemoveAt(i--); }
		if (W[2].StartsWith(TEXT("roads"))) { ToTitle(); OpenRoads(); MenuIndex = FCString::Atoi(*W[2].Mid(5)); }
	}
	// "pool7" looks at the nearest waterfall from 7 m away.
	TestPool = W[2].StartsWith(TEXT("pool")) ? FCString::Atod(*W[2].Mid(4)) : W[2] == TEXT("slideback") ? -1 : W[2] == TEXT("slidemarks") ? -2 : 0;
	TestAir = W[2].StartsWith(TEXT("air")) ? FCString::Atod(*W[2].Mid(3)) : 0; // "air90" looks down on the car from 90 m up
	TestSee = FVector::ZeroVector; // "see-480:760:40" looks at a place from 40 m away, from the street side
	if (TArray<FString> Q; W[2].StartsWith(TEXT("see")) && W[2].Mid(3).ParseIntoArray(Q, TEXT(":")) == 3) TestSee = FVector(FCString::Atod(*Q[0]), FCString::Atod(*Q[1]), FCString::Atod(*Q[2]));
	bSlide = W[2].StartsWith(TEXT("slide"));
	if (bSlide) P.V = 17;
	if (TourSpeed > 0) P.V = TourSpeed;
	bAuto = TourSpeed > 0;
	TourSpeed = 0;
	if (W[2] == TEXT("paused")) { Screen = ERVScreen::Paused; MenuIndex = 0; }
	if (W[2] == TEXT("finish")) { P.Time = 754.32; Finish(); }
	if (World.IsValid() && World->GetTimeOfDay() != FCString::Atoi(*W[3])) World->SetTimeOfDay(FCString::Atoi(*W[3]), true);
	TourUntil = RunTime + FCString::Atod(*W[4]);
	if (W.Num() > 5)
	{
		FString Command;
		for (int32 i = 5; i < W.Num(); ++i) Command += (i > 5 ? TEXT(" ") : TEXT("")) + W[i];
		TArray<FString> Each;
		Command.ParseIntoArray(Each, TEXT(";"));
		for (const FString& C : Each) UKismetSystemLibrary::ExecuteConsoleCommand(this, C.TrimStart());
	}
	return true;
}

void ARVCar::RunTests(float DeltaSeconds)
{
	if (RunTour(DeltaSeconds)) return;
	static FString DemoFolder;
	FString DemoProfile;
	if(!RunTime && bAuto && FParse::Value(FCommandLine::Get(),TEXT("save="),DemoProfile) && FParse::Param(FCommandLine::Get(),TEXT("rvtestprofile")) && FParse::Value(FCommandLine::Get(),TEXT("rv010demo="),DemoFolder)) MenuStep=0;
	if(!DemoFolder.IsEmpty())
	{
		RunTime+=DeltaSeconds;
		if(RunTime<4+MenuStep*1.4) return;
		auto Snap=[&](const TCHAR* Name){FScreenshotRequest::RequestScreenshot(DemoFolder/(FString(Name)+TEXT(".png")),true,false);};
		switch(MenuStep++)
		{
			case 0: Snap(TEXT("ghost")); break;
			case 1: P.Dents[3]=.85; P.Damage=.5; break;
			case 2: Screen=ERVScreen::Paused; MenuIndex=0; Snap(TEXT("pause")); break;
			case 3: Watch(); break;
			case 4: Snap(TEXT("film")); FilmView=1; break;
			case 5: FilmView=2; Snap(TEXT("orbit")); break;
			case 6: StopFilm(); FFileHelper::SaveStringToFile(P.Time==BeforeFilm.Time && P.S==BeforeFilm.S && P.Dents[3]==BeforeFilm.Dents[3] && ViewMode==SavedView && !bReplay?TEXT("PASS"):TEXT("FAIL"),*(DemoFolder/TEXT("restore.txt"))); break;
			case 7: OpenSettings(); SettingsTab=4; Snap(TEXT("race")); break;
			case 8: SettingsTab=5; Snap(TEXT("wheel")); break;
			case 9: SettingsTab=2; Snap(TEXT("camera")); break;
			case 10: CloseSettings(); Profile.SetOpt(RVOpt::PracticeKm,3); StartSolo(); break;
			case 11: Snap(TEXT("practice")); break;
			case 12: StartS=FRVTrack::Get().Length()-20; StartDrive(); break;
			case 15: Snap(TEXT("finish")); break;
			case 13: case 14: break;
			default: UKismetSystemLibrary::QuitGame(this,Cast<APlayerController>(GetController()),EQuitPreference::Quit,false);
		}
		return;
	}
	if (!MenuTest.IsEmpty())
	{
		struct FStep { double At; const TCHAR* Shot; int32 Do; };
		static const FStep Steps[] = {
			{5, nullptr, 1}, {5.12, TEXT("closing"), 0}, {5.6, TEXT("shut"), 0}, {8, TEXT("garage"), 0},
			{9, nullptr, 2}, {12, TEXT("title"), 0}, {13, nullptr, 3}, {14.3, TEXT("opening"), 0}, {17, TEXT("drive"), 0},
			{18, nullptr, 4}, {19, TEXT("gate"), 0}, {21, nullptr, 5}};
		RunTime += DeltaSeconds;
		if (MenuStep >= 10) { P.bManual = true; Hands.Stick.bHeld = MenuStep < 12; }
		if (MenuStep < int32(UE_ARRAY_COUNT(Steps)) && RunTime > Steps[MenuStep].At)
		{
			const FStep& Now1 = Steps[MenuStep++];
			UE_LOG(LogTemp, Display, TEXT("Redline: menus %.2f s, step %d, screen %d"), RunTime, MenuStep, int32(Screen));
			if (Now1.Shot) FScreenshotRequest::RequestScreenshot(MenuTest / FString(Now1.Shot) + TEXT(".png"), true, false);
			auto Press = [&](ERVRow Id) { const TArray<FRVMenuRow> Rows = MenuRows(); const int32 i = Rows.IndexOfByPredicate([&](const FRVMenuRow& Q) { return Q.Id == Id; }); if (i != INDEX_NONE) { MenuIndex = i; ChooseMenu(0); } };
			if (Now1.Do == 1) Press(ERVRow::Garage);
			if (Now1.Do == 2) Back();
			if (Now1.Do == 3) Press(ERVRow::Start);
			if (Now1.Do == 5) UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
		}
		return;
	}
	if (ShotFile.IsEmpty() && BenchFile.IsEmpty()) return;
	RunTime += DeltaSeconds;
	auto Quit = [this]() { UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false); };
	if (!ShotFile.IsEmpty())
	{
		if (!bShotTaken && RunTime > ShotAt) { bShotTaken = true; FScreenshotRequest::RequestScreenshot(ShotFile, true, false); }
		if (bShotTaken && RunTime > ShotAt + 1.5 && BenchFile.IsEmpty()) Quit();
	}
	if (!BenchFile.IsEmpty() && RunTime > BenchFrom)
	{
		Frames.Add(DeltaSeconds);
		if (RunTime > BenchFrom + BenchFor)
		{
			double Sum = 0;
			for (float F : Frames) Sum += F;
			Frames.Sort();
			int32 Over60=0, Over30=0;
			for(float D:Frames){Over60+=D>1.f/60; Over30+=D>1.f/30;}
			const int32 Slow = FMath::Max(1, Frames.Num() / 100);
			double Worst = 0;
			for (int32 i = 0; i < Slow; ++i) Worst += Frames[Frames.Num() - 1 - i];
			FFileHelper::SaveStringToFile(FString::Printf(TEXT("average %.1f fps, slowest 1%% %.1f fps, worst frame %.1f ms, %d frames, at %.0f m, %.0f km/h, damage %.2f, >16.67ms %d, >33.33ms %d, audio playing %d, 10ms blocks %d, empty queue observations %d"),
				Frames.Num() / Sum, Slow / Worst, Frames.Last() * 1000, Frames.Num(), P.S, P.V * 3.6, P.Damage,
				Over60, Over30,
				int32(Audio->IsPlaying()), BenchBlocks,BenchEmpty), *BenchFile);
			FString RenderReport = FString::Printf(TEXT("Preset=%d\nGPU=%s\n"), Graphics,*GRHIAdapterName);
			for(const TCHAR* Setting : { TEXT("r.AntiAliasingMethod"),TEXT("r.ScreenPercentage"),TEXT("r.DynamicGlobalIlluminationMethod"),TEXT("r.ReflectionMethod"),TEXT("r.Lumen.Supported"),TEXT("r.Lumen.HardwareRayTracing"),TEXT("r.Nanite"),TEXT("r.Nanite.ProjectEnabled"),TEXT("r.Shadow.Virtual.Enable"),TEXT("r.VolumetricCloud"),TEXT("r.VolumetricFog"),TEXT("r.Streaming.PoolSize"),TEXT("r.SSR.HalfResSceneColor") })
			{
				const IConsoleVariable* CV = IConsoleManager::Get().FindConsoleVariable(Setting);
				if(CV) RenderReport+= FString::Printf(TEXT("%s=%.2f\n"), Setting, CV->GetFloat());
			}
			FFileHelper::SaveStringToFile(RenderReport,*(BenchFile+TEXT(".renderer")));
			BenchFile.Empty();
			Quit();
		}
	}
}

void ARVCar::Message(const FString& Text)
{
	Notice = Text;
	NoticeUntil = GetWorld()->GetRealTimeSeconds() + 2.1;
}

void ARVCar::StartDrive()
{
	SpringAngle=SpringRate=FVector::ZeroVector; StopSprint(); Sprint={}; LocalTown=LocalDriver=-1; if(Rival) Rival->SetActorHiddenInGame(true);
	GPS={}; NavTown=-1; NavSite=0;
	SpeechAt=SpeechEnd=0; StreetWait=1; BellTime=8;
	if(FRVTrack::Get().Town>0 && CityPCM.IsEmpty()) FFileHelper::LoadFileToArray(CityPCM,*(FPaths::ProjectContentDir()/TEXT("Data/city.pcm")));
	const bool bManual = bWantManual;
	BookDrive();
	FRVTrack::OpenStreets(Foe < 0 && !Link.IsUp()); // races keep to the main road
	P = Roaming() && Roam != PassDrive ? RVDrive::Arrive(Roam, CarIndex, Tune) : RVDrive::Start(StartS, CarIndex, Tune);
	if (Roam == PassDrive && bReverseSpawn) { P.X -= 4.3*FMath::Cos(P.A); P.Z += 4.3*FMath::Sin(P.A); P.A=RV::Wrap(P.A+UE_DOUBLE_PI); P.Slope=-P.Slope; }
	Wound();
	OpenBooks();
	P.Compound=Option(RVOpt::Compound);
	if(GhostCar){GhostCar->Destroy();GhostCar=nullptr;}
	Stage.Begin((Challenge || Foe>=0 || Link.IsUp() || Roaming())?FString():Profile.SavePath(),P,!bAuto && !bSlide && !Challenge && !Tour.Num() && Foe<0 && !Link.IsUp() && !Roaming() && StartS<=0);
	MirrorDue[0]=MirrorDue[1]=0;
	++Drives;
	PlaceHazards(1 + Drives % 2);
	Score = FRVScore();
	P.bManual = bManual;
	SnapCamera();
	Hands.Reset();
	Acc = 0; SeenImpacts = 0; Grime = 0; GrimeShown = -1; TurnSignal = 0;
	FinishedAt = 0;
	Screen = ERVScreen::Driving;
	NoticeUntil = 0;
	SetView(ViewMode);
}

// The other set of hazards for every new drive; in a race with friends the host's choice counts.
void ARVCar::PlaceHazards(int32 Set, bool bOrder)
{
	if (TestHazards >= 0) Set = TestHazards;
	else if (!bOrder && !Option(RVOpt::Hazards)) Set = 0;
	PitRest = 0;
	if (World.IsValid()) World->SetHazards(Set);
}

void ARVCar::ToTitle()
{
	StopSprint(); Dressed=LocalTown=LocalDriver=-1; Sprint={}; bSprintPicker=false;
	BookDrive();
	LeaveLegend();
	GoAt = 0; Roam = -1; bRacePicker = bNetwork = false; Challenge = 0;
	HideOthers();
	if (bDeal || (FRVProfile::bShop && Spec().Id != Profile.Current && Tour.Num() == 0)) { bDeal = false; LoadCar(FRVFleet::Get().Find(Profile.Current)); }
	Screen = ERVScreen::Title;
	bInside = false;
	MenuIndex = 0;
	P = RVDrive::Start(TitleS(), CarIndex, Tune);
	Wound();
	++Drives;
	SnapCamera();
}

void ARVCar::Shift(int32 Gear)
{
	if (!RVDrive::SelectGear(P, Gear)) Message(Gear == 0 ? TEXT("Stop before reversing") : TEXT("Slow down before selecting this gear"));
}

FRVInput ARVCar::ReadInput(APlayerController* PC) const
{
	FRVInput K;
	auto Down = [&](const FKey& Key) { return PC->IsInputKeyDown(Key); };
	K.Throttle = FMath::Max(Down(EKeys::W) || Down(EKeys::Up) ? 1.f : 0.f, PC->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis));
	K.Brake = FMath::Max(Down(EKeys::S) || Down(EKeys::Down) ? 1.f : 0.f, PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis));
	float Steer = (Down(EKeys::D) || Down(EKeys::Right) ? 1.f : 0.f) - (Down(EKeys::A) || Down(EKeys::Left) ? 1.f : 0.f);
	const float Stick = PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
	if (FMath::Abs(Stick) > .12f) Steer += FMath::Sign(Stick) * (FMath::Abs(Stick) - .12f) / .88f;
	K.Steer = FMath::Clamp(Steer, -1.f, 1.f);
	K.Handbrake = Down(EKeys::SpaceBar) || Down(EKeys::Gamepad_FaceButton_Right);
	K.Clutch = Down(EKeys::LeftShift) || Down(EKeys::LeftMouseButton);
	return K;
}

void ARVCar::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	const double Dt = FMath::Min(.1, double(DeltaSeconds));
	APlayerController* PC = Cast<APlayerController>(GetController());

	FpsFrames++; FpsTime += DeltaSeconds;
	if (FpsTime > .5) { Fps = FpsFrames / FpsTime; FpsFrames = 0; FpsTime = 0; }

	if (CoverDo && Now() - CoverFrom > .28 && ++CoverFrames > 1)
	{
		// The curtain is shut and has been drawn that way. Long work goes in steps, with a picture between them.
		if (CoverMore.Num())
		{
			TFunction<void()> Next = MoveTemp(CoverMore[0].Value);
			CoverMore.RemoveAt(0);
			Next();
			CoverPart = 1 - float(CoverMore.Num()) / CoverSteps;
			CoverStep = CoverMore.Num() ? CoverMore[0].Key : FString(TEXT("Ready"));
			CoverFrames = 0;
			return;
		}
		TFunction<void()> Do = MoveTemp(CoverDo);
		CoverDo = nullptr;
		Do();
		CoverDone = Now();
	}
	if (CoverFrom >= 0 && CoverDone >= 0 && Now() > CoverDone + 1) CoverFrom = -1;
	if (PC && !Covered()) HandleKeys(PC);
	RunTests(DeltaSeconds);
	if(Screen!=ERVScreen::Driving || !Option(RVOpt::Wheel) || bAuto || Covered()) USB.Close();
	if(bReplay){FilmTick(Dt);return;}
	LinkTests();
	UpdateLink(DeltaSeconds);
	UpdateLegend(DeltaSeconds);
	SprintTick(float(Dt));
	ShowLegend(DeltaSeconds);
	ShowDeal();
	HoldFrameRate(DeltaSeconds);

	// Against a friend the road does not stop for a menu: the car rolls on by itself, braking.
	const bool bRolling = Racing() && Foe < 0 && MyTime <= 0 && (Screen == ERVScreen::Paused || (Screen == ERVScreen::Settings && Behind == ERVScreen::Paused));
	if (Screen != ERVScreen::Driving) MenuTime += Dt;
	if ((Sprint.Active && Sprint.Clock<0) || (Racing() && Now() < GoAt))
	{
		// On the line: rev as you like.
		if (PC && Screen == ERVScreen::Driving) { FRVInput K = ReadInput(PC); if(!bAuto && Option(RVOpt::Wheel)) USB.Poll(K,P,Option(RVOpt::Pedals),Option(RVOpt::WheelGain),0); P.Gas = Follow(P.Gas, K.Throttle, 9, Dt); P.Rpm = Follow(P.Rpm, 900 + 5200 * P.Gas, 5, Dt); P.SteerAmount = Follow(P.SteerAmount, K.Steer, 5, Dt); }
		UpdateTraffic(Dt);
	}
	else if (PC && !Covered() && (Screen == ERVScreen::Driving || bRolling))
	{
		FRVInput K;
		if (bRolling) K.Brake = P.V > .5 ? .4f : 0.f; else K = ReadInput(PC);
		if(!bRolling && !bAuto && Option(RVOpt::Wheel)) USB.Poll(K,P,Option(RVOpt::Pedals),Option(RVOpt::WheelGain),Option(RVOpt::Force));
		P.bABS=Option(RVOpt::Abs)!=0;
		P.bTC=Option(RVOpt::Traction)!=0;
		P.bESC=Option(RVOpt::Stability)!=0;
		if (bAuto)
		{
			// A steady lap for testing: follow the lane, ease off for bends.
			const FRVTrack& T = FRVTrack::Get();
			double Limit = 24, Lane = Racing() && Foe < 0 && MySpot.Y < 0 ? -1.8 : 1.5;
			RVHazards::Guide(P.S, P.V, Spec().Width, Lane, Limit);
			const double Error = Wrap(T.Angle(P.S + 5 + P.V * .55) - P.A) - (P.Side - Lane) * .1;
			for (double Q = 0; Q < 70; Q += 7) Limit = FMath::Min(Limit, 10 + 14 * FMath::Exp(-3.2 * FMath::Abs(T.Bend(P.S + Q))) + Q * .09);
			if (Traffic()) Limit = FMath::Min(Limit, Traffic()->Room(P, Spec()));
			K = FRVInput();
			K.Steer = float(FMath::Clamp(-Error * 1.8, -1.0, 1.0));
			K.Throttle = P.V < Limit ? 1.f : 0.f;
			K.Brake = P.V > Limit + 3 ? 1.f : 0.f;
		}
		if (bSlide)
		{
			// For pictures: a handbrake flick, held on the throttle, then straightened out.
			K = FRVInput();
			K.Throttle = 1;
			const FRVTrack& Way = FRVTrack::Get();
			const float Into = Wrap(Way.Angle(P.S + 30) - Way.Angle(P.S)) > 0 ? -1.f : 1.f;
			K.Steer = P.Time < .8 ? Into : float(FMath::Clamp(-1.8 * (Wrap(FRVTrack::Get().Angle(P.S + 5 + P.V * .55) - P.A) - (P.Side - 1.5) * .1), -1.0, 1.0));
			K.Handbrake = P.Time > .15 && P.Time < .5;
		}
		{
			const RVHazards::FFeel Road = RVHazards::Feel(P, PitRest, Dt);
			P.Wet = FMath::Max(World.IsValid() ? World->Wetness() : 0.0, Road.Wet * .85);
			bInWater = Road.bSplash;
			if (Road.Bump > 0)
			{
				Shake = FMath::Max(Shake, .28 * Road.Bump);
				Synth.Hit(float(.25 + .4 * Road.Bump));
				if (Effects) Effects->Kick(GetActorLocation(), 3);
			}
			else if (Road.Drag > .6 && P.V > 3) Shake = FMath::Max(Shake, .1);
		}
		Acc += Dt;
		while (Acc >= 1.0 / 120)
		{
			RVDrive::Step(P, K, 1.0 / 120);
			if(Sprint.Active && FMath::IsWithinInclusive(Sprint.Route.Progress(P.S)-Sprint.Route.Length,0.,3.)) { SprintFinish(); break; }
			if(!Racing() && !Sprint.Active) Stage.Step(P);
			Acc -= 1.0 / 120;
			if (P.bFinished && Roaming())
			{
				P.bFinished = false;
				P.X -= 2 * FMath::Sin(FRVTrack::Get().Angle(P.S)); P.Z -= 2 * FMath::Cos(FRVTrack::Get().Angle(P.S)); P.S = P.Main = P.S - 2;
				Acc = 0; Junction(true); return;
			}
			if (P.bFinished)
			{
				if (Racing()) MyTime = P.Time = Now() - GoAt;
				Finish();
				break;
			}
		}
		MeetFriend(Dt);
		UpdateTraffic(Dt);
		if (Racing() && MyTime <= 0) P.Time = Now() - GoAt;
		const bool bHit = P.Impacts != SeenImpacts;
		if (Screen == ERVScreen::Driving) UpdateScore(Dt, bHit && P.ImpactForce > .12);
		if (bHit)
		{
			SeenImpacts = P.Impacts;
			if (ImpactFX && Graphics > 0 && P.ImpactForce > .26 && Now() > SparkAfter)
			{
				const int32 Side = P.Dents[0]+P.Dents[1] > P.Dents[2]+P.Dents[3] ? 1 : -1;
				const int32 End = P.Dents[1]+P.Dents[3] > P.Dents[0]+P.Dents[2] ? 1 : -1;
				const FVector Point = GetActorTransform().TransformPosition(FVector(End*Spec().Length*87,Side*Spec().Width*95,39));
				UNiagaraFunctionLibrary::SpawnSystemAtLocation(this,ImpactFX,Point,GetActorRotation()+FRotator(15,180,0),FVector(.42),true,true,ENCPoolMethod::AutoRelease);
				SparkAfter=Now()+.32;
			}
			Shake = FMath::Max(Shake, P.ImpactForce);
			Synth.Hit(float(.35 + .65 * P.ImpactForce));
		}
	}

	else UpdateTraffic(Dt);

	UpdateGhost(Dt);
	DrawPlate();
	UpdateVisuals(Dt);
	UpdateCamera(Dt);
	UpdateRain(Dt);
	UpdateEffects(Dt);
	if (Roaming() && Screen==ERVScreen::Driving)
	{
		if (!FRVTrack::Get().bRegion && !FRVTrack::IsStreet(P.S) && P.S < 2 && P.Time > 2 && FMath::Cos(P.A - FRVTrack::Get().Angle(0)) < -.4)
		{
			P.V = P.Lat = 0;
			P.S = P.Main = 5;
			const auto Start = FRVTrack::Get().At(5);
			P.X = Start.X; P.Z = Start.Y;
			Junction(true, true); return;
		}
		if (GPS.Active()) GPS.Update(P,Dt);
		if(GPS.Active() && GPS.Turn==TEXT("Arrived")) { Message(TEXT("Arrived at ")+GPS.Name); GPS.Goal=-1; }
	}
	UpdateAudio(Dt);
}

// ---- rain on and around the car

namespace
{
	// The windscreen between the pillars (car.mjs), as a flat pane: x to the right, y up the slope, in cm.
	const FVector PaneRight(0, 1, 0), PaneUp(-.7406, 0, .672), PaneOut(.672, 0, .7406);
}

void ARVCar::BuildRainParts()
{
	SprayMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Spray")), this);
	ARVWorld::Squares(Spray, 720, 530, SprayMat, true);
	DropsMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Drops")), this);
	Screenwash->SetRelativeTransform(FTransform(FMatrix(PaneRight, PaneUp, PaneOut, FRVCarModel::ToUE(0, .91, 1.088) + PaneOut * 2.5)));
	FRVMeshBuilder Pane;
	constexpr double Tall = 102;
	for (const FVector2D& C : {FVector2D(-84.5, 0), FVector2D(84.5, 0), FVector2D(63, Tall), FVector2D(-63, Tall)}) { Pane.Add(FVector(C.X, C.Y, 0), FVector::UpVector, FLinearColor::White); Pane.UV.Add(C / 100); }
	Pane.QuadAuto(0, 1, 2, 3);
	Pane.Commit(Screenwash, 0, DropsMat);
	UMaterialInstanceDynamic* Black = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, 0);
	for (int32 i = 0; i < 2; ++i)
	{
		const double Long = i ? 57 : 65.5;
		FRVMeshBuilder B;
		const FLinearColor Dark(.012f, .013f, .015f), Rubber(.004f, .004f, .005f);
		B.Prism(FVector(0, 0, -1), 1.7f, 3.4f, 14, Dark, .8f);
		B.Box(FTransform(FRotator(0, 0, 0), FVector(Long * .31, 0, 1.8)), FVector(Long * .62, 1.1, .7), Dark);
		B.Box(FTransform(FVector(Long * .56, 0, 1.3)), FVector(Long * .87, .8, .8), Dark);
		B.Box(FTransform(FVector(Long * .56, 0, .5)), FVector(Long * .88, .35, 1.1), Rubber);
		B.Commit(Wipers[i], 0, Black);
		Wipers[i]->SetRelativeLocation(FVector(i ? -60 : 0, 0, .3));
	}
}

void ARVCar::UpdateEffects(float Dt)
{
	if (!Effects)
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		Effects = GetWorld()->SpawnActor<ARVEffects>(ARVEffects::StaticClass(), FTransform::Identity, Params);
		if (!Effects) return;
	}
	const FVector Eye = (ChaseCamera->IsActive() ? ChaseCamera : CockpitCamera)->GetComponentLocation();
	const bool bGarage = Screen == ERVScreen::Garage, bOut = Screen == ERVScreen::Driving || Screen == ERVScreen::Finished;
	if (Screen == ERVScreen::Paused || (Screen == ERVScreen::Settings && Behind == ERVScreen::Paused)) return;
	// A new drive or another place: the old marks are gone.
	if (P.Time < FxTime - .5 || Screen == ERVScreen::Title) { if (FxTime > 0) Effects->Clear(); FxTime = 0; }
	else FxTime = P.Time;
	if (bOut || bGarage)
	{
		FRVCarState Now0 = P;
		if (bGarage) { Now0 = FRVCarState(); Now0.Car = P.Car; Now0.Tune = Tune; Now0.Gas = RevGas; Now0.Rpm = RevRpm; }
		const FTransform Ground(FRotator(FMath::RadiansToDegrees(P.Slope), YawDeg(P.A), 0), GetActorLocation());
		if (bTestFire) Effects->Crackle(0, 9);
		const float Bang = Effects->Run(0, Now0, Model, bGarage ? GetActorTransform() : Ground, Shell->GetComponentTransform(), bInside, Dt);
		if (Bang > 0) { Synth.Pop(Bang * (bInside ? .75f : 1.f)); Shake = FMath::Max(Shake, .05 * Bang); }
		for (int32 i = 0; bOut && Racing() && i < Field.Num() && i < 5; ++i)
			if (ARVRival* C = Field[i].Car; C && !C->IsHidden())
				if (const float Its = Effects->Run(1 + i, C->State(), C->Looks(), C->GetActorTransform(), C->ShellAt(), false, Dt); Its > 0) FieldSynth[i].Pop(Its);
	}
	UCameraComponent* View0 = ChaseCamera->IsActive() ? ChaseCamera : CockpitCamera;
	FallsNear = 0;
	if (World.IsValid() && bOut)
	{
		const FTransform Here(FRotator(FMath::RadiansToDegrees(P.Slope), YawDeg(P.A), 0), GetActorLocation());
		if (bInWater && Screen == ERVScreen::Driving) Effects->Splash(Here, FMath::Abs(P.V), Dt);
		const FVector Going = Here.GetUnitAxis(EAxis::X) * P.V * 100 - Here.GetUnitAxis(EAxis::Y) * P.Lat * 100;
		if (World->RunHazards(GetActorLocation(), Going, YawDeg(P.A), Spec().Width, Spec().Length, Dt)) { Synth.Knock(1); Synth.Hit(.22f); Shake = FMath::Max(Shake, .08); }
	}
	if (World.IsValid() && !bGarage && Screen != ERVScreen::Wardrobe)
	{
		double Far;
		if (const ARVWorld::FPool* Pool = World->NearPool(Eye, Far); Pool && Far < 150) { Effects->Mist(Pool->Hit, Dt); FallsNear = float(1 / (1 + FMath::Square(Far / 22))) * (bInside ? .5f : 1.f); }
		if (const ARVWorld::FStream* Fall = World->NearStream(Eye, Far); Fall && Far < 110) { Effects->Mist(Fall->Hit, Dt); FallsNear = FMath::Max(FallsNear, float(.8 / (1 + FMath::Square(Far / 16))) * (bInside ? .5f : 1.f)); }
		World->DrawFalls(View0, Graphics);
	}
	else if (World.IsValid() && Studio && Studio->FloorMat) World->Reflect(View0, ARVStudio::Spot().Z, Studio->Floor(), Studio->FloorMat, Graphics > 1 ? 720 : 480);
	Effects->Draw(World.Get(), Eye, Dt);
}

void ARVCar::UpdateRain(float Dt)
{
	if (!World.IsValid()) return;
	const bool bOutside = Screen != ERVScreen::Garage && Screen != ERVScreen::Wardrobe;
	const FRVCarSpec& C = Spec();
	const FVector Forward = GetActorForwardVector(), Here = GetActorLocation();
	const UCameraComponent* Camera = ChaseCamera->IsActive() ? ChaseCamera : CockpitCamera;
	ARVWorld::FRainView V;
	V.Eye = Camera->GetComponentLocation();
	V.Car = Here; V.Forward = Forward;
	V.Half = C.Length * 100; V.Wide = C.Width * 100; V.Roof = 138 + C.Lift * 100;
	V.bHide = !bOutside;
	const FRVTrack& T = FRVTrack::Get();
	const FVector2D Mid = T.At(P.S), On = T.At(P.S + 6);
	V.Road = ToUE(Mid.X, P.Y, Mid.Y) + FVector(0, 0, 1.5);
	V.RoadWay = (ToUE(On.X, P.Y + 6 * T.Grade(P.S), On.Y) - ToUE(Mid.X, P.Y, Mid.Y)).GetSafeNormal();
	World->DrawRain(V, Dt);

	const float Rain = float(World->Rainfall()), Wet = float(World->Wetness());
	const bool bSpray = bOutside && !bInside && Wet > .05f && FMath::Abs(P.V) > 3 && !OnTitle();
	Spray->SetVisibility(bSpray);
	const FLinearColor Lit = World->RainLight();
	if (bSpray)
	{
		const FVector Car = Here - V.Eye;
		double Front = 134, Rear = -134, Wide = 80;
		for (const auto& W : Model.Wheels) { (W.Position.X > 0 ? Front : Rear) = W.Position.X; Wide = FMath::Abs(W.Position.Y); }
		SprayMat->SetScalarParameterValue(TEXT("Clock"), float(World->Clock()));
		SprayMat->SetScalarParameterValue(TEXT("Speed"), float(P.V));
		SprayMat->SetScalarParameterValue(TEXT("Amount"), Graphics<2?.6f:1.f);
		SprayMat->SetVectorParameterValue(TEXT("CarAt"), FLinearColor(Car));
		SprayMat->SetVectorParameterValue(TEXT("CarWay"), FLinearColor(Forward));
		SprayMat->SetVectorParameterValue(TEXT("Axles"), FLinearColor(Front, Rear, Wide));
		SprayMat->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R, Lit.G, Lit.B, 1.1f));
	}
	// Wipers: faster in heavier rain; they finish the stroke and park when it stops.
	const double Period = FMath::Lerp(2.1, 1.05, double(Rain));
	const bool bWipe = Rain > .04f || WipePhase > .001;
	const double Was = WipePhase;
	if (bWipe && Screen != ERVScreen::Paused) { WipePhase = FMath::Fmod(WipePhase + Dt / Period, 1.0); WipeStill = 0; }
	if (Rain <= .04f && WipePhase < Was) WipePhase = 0;
	if (!bWipe) WipeStill += Dt;
	const double Sweep = .05 + 1.85 * (1 - FMath::Cos(WipePhase * UE_TWO_PI)) / 2;
	const bool bPane = bInside && bOutside;
	Screenwash->SetVisibility(bPane && (Rain > .01f || Wet > .3f));
	for (UProceduralMeshComponent* W : Wipers) { W->SetVisibility(bPane); W->SetRelativeRotation(FRotator(0, FMath::RadiansToDegrees(Sweep), 0)); }
	if (!bPane) return;
	DropsMat->SetScalarParameterValue(TEXT("Clock"), float(World->Clock()));
	DropsMat->SetScalarParameterValue(TEXT("Amount"), FMath::Max(Rain * .8f + .15f * FMath::Min(1.f, Rain * 8), FMath::Max(0.f, Wet - .3f) * .25f));
	DropsMat->SetScalarParameterValue(TEXT("Phase"), float(WipePhase));
	DropsMat->SetScalarParameterValue(TEXT("Period"), float(Period));
	DropsMat->SetScalarParameterValue(TEXT("Still"), float(FMath::Min(WipeStill, 60.0)));
	// Gravity pulls the drops down; at speed the wind takes them up and over the roof.
	DropWay = Follow(DropWay, 1 - 2.5 * Smoothstep(8, 27, FMath::Abs(P.V)), 1.6, Dt);
	if (Screen != ERVScreen::Paused) DropFlow = FMath::Fmod(DropFlow + Dt * DropWay * (.05 + .11 * Rain), 1000.0);
	DropsMat->SetScalarParameterValue(TEXT("Flow"), float(DropFlow));
	DropsMat->SetScalarParameterValue(TEXT("Way"), float(DropWay));
	DropsMat->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R * .6f, Lit.G * .6f, Lit.B * .6f, 1));
}

void ARVCar::UpdateVisuals(float Dt)
{
	const double Speed = FMath::Abs(P.V);
	const double Travel = FMath::Atan2(P.Lat, FMath::Max(1.0, P.V)); // how far the car points away from where it goes
	Heading += Wrap(P.A - Heading) * (1 - FMath::Exp(-(bInside ? 25 : 11) * Dt));
	Rush = Follow(Rush, Smoothstep(6, 34, Speed), 7, Dt);
	Lean = Follow(Lean, P.Skid ? Travel * .62 : 0, P.Skid ? 5 : 3.4, Dt);
	KickView = Follow(KickView, P.Skid ? .5 : P.Kick > .05 ? 1 : 0, 5, Dt);
	Nod = Follow(Nod, P.Pitch * .16, 4.6, Dt);
	Bank = Follow(Bank, P.Roll * .12, 4.6, Dt);
	Shake *= FMath::Exp(-6 * Dt);
	const double Sway = Option(RVOpt::Shake) / 100.0;

	const bool bGarage = Screen == ERVScreen::Garage, bWardrobe = Screen == ERVScreen::Wardrobe;
	if (bGarage || bWardrobe) SetActorLocationAndRotation(ARVStudio::Spot(), FRotator::ZeroRotator);
	else SetActorLocationAndRotation(ToUE(P.X, P.Y, P.Z), FRotator(FMath::RadiansToDegrees(P.Slope), YawDeg(bInside ? Heading : P.A), 0));
	const bool bSeats = bGarage && View == TEXT("seats"), bCockpit = bInside || (bGarage && (View == TEXT("dashboard") || View == TEXT("lever")));
	PanelDamage();
	Shell->SetRelativeLocation(FVector(0,0,-Tune.Drop*100+P.Heave*(bInside ? 23*Sway : 100)));
	Shell->SetRelativeRotation(FRotator(-FMath::RadiansToDegrees(bInside ? Nod * Sway : P.Pitch), 0, FMath::RadiansToDegrees(bInside ? Bank * Sway : P.Roll)));
	const double Turn = FMath::RadiansToDegrees(FMath::Clamp(P.SteerAmount - (P.Skid ? Travel * 2.6 : 0), -1.7, 1.7) * .36);
	for (int32 i = 0; i < Wheels.Num() && i < Model.Wheels.Num(); ++i)
	{
		if (i < HotDiscs.Num())
		{
			const bool bVisible = P.DiscC > 460 && !bCockpit && !bGarage && !bSeats;
			auto* Disc = HotDiscs[i].Get();
			if (Disc->IsVisible()!=bVisible) Disc->SetVisibility(bVisible);
			if (bVisible)
			{
				Disc->SetRelativeLocation(FVector(0,Model.Wheels[i].bLeft ? -5 : 5,0));
				Disc->SetRelativeScale3D(FVector(100*Spec().Wheel));
				const float Heat = float(RV::Smoothstep(460,850,P.DiscC));
				if (FMath::Abs(LastHeat-Heat)>.005f)
				{
					RotorGlow->SetVectorParameterValue(TEXT("Emissive"), FLinearColor(10*Heat,1.35f*Heat*Heat,.035f*Heat));
					LastHeat=Heat;
				}
			}
		}
		const bool bFront = Model.Wheels[i].Position.X > 0;
		const double SpinDeg = i < 4 ? FMath::Fmod(FMath::RadiansToDegrees(bFront ? P.Spin : P.RearSpin), 360.0) : 0;
		Wheels[i]->SetRelativeRotation(Tune.Stand(bFront, Model.Wheels[i].bLeft, FMath::DegreesToRadians(bFront ? Turn : 0)) * FQuat(FVector::RightVector, FMath::DegreesToRadians(SpinDeg)));
		Wheels[i]->SetVisibility(!bCockpit && !bSeats);
		if (bGarage) PoseWheel(i);
	}
	// The body has its own simple interior and driver for the outside view.
	Body->SetVisibility(!bCockpit && !bSeats);
	DoorMirrors->SetVisibility(!bSeats);
	Shade->SetVisibility(!bCockpit && !bSeats);
	// Only on a change: asking again makes the engine build everything in the cabin anew.
	if (Cabin->GetVisibleFlag() != bCockpit) Cabin->SetVisibility(bCockpit, true);
	Seats->SetVisibility(bCockpit || bSeats);
	const bool bGarageOnly = bGarage && !bCockpit && !bSeats;
	auto Show = [this](const TCHAR* Name, bool bOn) { Moving[Name]->SetVisibility(bOn); };
	Show(TEXT("lid"), !bCockpit && !bSeats);
	Show(TEXT("rimOut"), !bCockpit && !bSeats);
	Driver->SetVisibility(!bGarage && Person.IsReady());
	DriverHead->SetVisibility(!bGarage && !bInside && Person.IsReady());
	WorksVisuals(Dt, bGarageOnly);
	// From the driver's seat the door mirror shows the road; from outside it is plain glass.
	if (const bool bWant = bInside && Option(RVOpt::Mirrors); bLiveLens != bWant && Model.SideLens >= 0) { bLiveLens = bWant; DoorMirrors->SetMaterial(Model.SideLens, bWant ? Model.Lens[1] : Model.PlainLens); }

	// Steering wheel, the driver, levers, pedals and dials.
	if (!bTestHands && Hands.Update(P, Dt) && Screen == ERVScreen::Driving) Synth.Knock(bInside ? .8f : .35f);
	auto Turned = [](const FTransform& At, double Radians) { return FTransform(FRVCarModel::TurnZ(Radians)) * At; };
	const double Kmh = Speed * 3.6;
	Rim->SetRelativeTransform(Turned(Model.RimAt, Hands.Rim));
	if (const FTransform* At = Model.Spots.Find(TEXT("rimOut"))) Moving[TEXT("rimOut")]->SetRelativeTransform(Turned(*At, Hands.Rim));
	auto Tilt = [&](const TCHAR* Name, double X, double Z)
	{
		const FQuat Q = RVPack::ToUE(FQuat(FVector(1, 0, 0), X) * FQuat(FVector(0, 0, 1), Z));
		if (const FTransform* At = Model.Spots.Find(Name)) Moving[Name]->SetRelativeTransform(FTransform(Q) * *At);
	};
	Tilt(TEXT("stick"), Hands.StickAlong, Hands.StickSide);
	Tilt(TEXT("handbrake"), Hands.Lever(), 0);
	Tilt(TEXT("pedal0"), -Hands.Clutch * .4, 0); Tilt(TEXT("pedal1"), -Hands.Brake * .4, 0); Tilt(TEXT("pedal2"), -Hands.Gas * .4, 0);
	if (Driver->CastShadow != bWardrobe) { Driver->SetCastShadow(bWardrobe); DriverHead->SetCastShadow(bWardrobe); }
	if (bWardrobe)
	{
		// Standing easy: the weight shifts from foot to foot and the eyes wander.
		const double T = GetWorld()->GetRealTimeSeconds();
		FRVPose Stand;
		Stand.bFeet = true;
		Stand.Hip = FVector(.014 * FMath::Sin(T * .55), Person.HipHeight() - .012, .0);
		Stand.Breath = .008 * FMath::Sin(T * 1.7);
		Stand.Yaw = .16 * FMath::Sin(T * .37) + .06; Stand.Nod = .03 * FMath::Sin(T * .61);
		for (int32 i = 0; i < 2; ++i) Stand.Foot[i] = FVector(i ? -.13 : .13, .0897, i ? .02 : -.045);
		Driver->SetRelativeLocation(FRVCarModel::ToUE(-.2, Tune.Drop, Spec().Length + 1.15));
		Person.Pose(Stand);
	}
	else Driver->SetRelativeLocation(bInside ? Model.CabinOffset : FVector::ZeroVector);
	if (!bGarage && !bWardrobe) Person.Pose(Hands.PoseIn(bInside ? Model.Inside : Model.Outside));
	NeedleSpeed->SetRelativeTransform(Turned(Model.NeedleAt[0], -2.35 - FMath::Min(1.0, Kmh / 240) * 4.72));
	NeedleRpm->SetRelativeTransform(Turned(Model.NeedleAt[1], -2.35 - FMath::Clamp(P.Rpm / 8000, 0.0, 1.0) * 4.72));
	if(const FTransform* Mount=Model.Spots.Find(TEXT("mascot")))
	{
		const double Motion=FMath::Clamp(P.Yaw*P.V,-15.,15.);
		const double Bounce=FMath::Sin(P.Travel*2.1)*FMath::Min(.26,FMath::Abs(P.V)*.01);
		const FVector Target(FMath::Clamp(P.Pitch*115+P.Brake*13-P.Gas*5,-19.,19.),Motion*1.55, Bounce);
		if(Screen==ERVScreen::Driving || bGarage)
			for(double Left=FMath::Min(.1,double(Dt));Left>0;)
			{
				const double Step=FMath::Min(Left,1./120.);
				SpringRate+=((Target-SpringAngle)*185.-SpringRate*7.5)*Step;
				SpringAngle+=SpringRate*Step; Left-=Step;
			}
		const FRotator ToyTilt(FMath::Clamp(SpringAngle.X,-26.,26.),0,FMath::Clamp(SpringAngle.Y,-32.,32.));
		Moving[TEXT("mascot")]->SetRelativeTransform(FTransform(ToyTilt,FVector(0,0,SpringAngle.Z))* *Mount);
	}
	if (const FTransform* At = Model.Spots.Find(TEXT("boost"))) Moving[TEXT("boost")]->SetRelativeTransform(Turned(*At, -2.35 - FMath::Clamp(P.Boost * .8, 0.0, 1.0) * 4.72));
	const FString Gear = RVDrive::Label(P);
	if (Gear != ShownGear && Model.Dial)
	{
		ShownGear = Gear;
		if (UTexture2D* const* T = Model.Dials.Find(Gear)) Model.Dial->SetTextureParameterValue(TEXT("Map"), *T);
	}

	const bool bDark = World.IsValid() && World->NeedLamps() && !bGarage && !bWardrobe;
	CabinLight->SetVisibility(bCockpit || bSeats);
	if(Model.Dial && bCockpit) Model.Dial->SetScalarParameterValue(TEXT("Glow"),bDark?.87f:.52f);
	CabinLight->SetIntensity(World.IsValid() && World->IsDark() ? .066f : 1.18f);
	UpdateMirrors(Dt);
	HeadLeft->SetVisibility(bDark && P.Dents[3]<.63);
	HeadRight->SetVisibility(bDark && P.Dents[1]<.63);
	// In a daytime storm they are only there to be seen.
	for (USpotLightComponent* L : {HeadLeft.Get(), HeadRight.Get()}) L->SetIntensity(World.IsValid() && World->IsDark() ? (Screen == ERVScreen::Driving && (ViewMode == RVOpt::Bumper || ViewMode == RVOpt::Bonnet) ? 1000.f : 2800.f) : 420.f);
	const bool bBraking = P.Brake > .1 && (Screen == ERVScreen::Driving || bReplay);
	if (Screen == ERVScreen::Driving)
	{
		const double Dirt = FMath::Abs(P.Side)>4.65 ? .00085 : .000018;
		Grime = FMath::Clamp(Grime + float(Dt * (Dirt*FMath::Abs(P.V)*(1+P.Wet) - .003*P.Wet)),0.f,.93f);
	}
	else if (bGarage) Grime = 0;
	if (FMath::Abs(Grime-GrimeShown)>.012f)
	{
		for (int32 J=0;J<Body->GetNumMaterials();++J)
			if (auto* M=Cast<UMaterialInstanceDynamic>(Body->GetMaterial(J)); M && M->Parent==RVMaterials::Paint())
				M->SetScalarParameterValue(TEXT("RoadGrime"),Grime);
		GrimeShown=Grime;
	}
	const bool bBlink = TurnSignal && Screen==ERVScreen::Driving && FMath::Fmod(Now(),.76)<.38;
	const FLinearColor Amber(9.f,2.f,.03f);
	for (int32 i = 0; i < Model.BrakeLamps.Num(); ++i)
		Model.BrakeLamps[i]->SetVectorParameterValue(TEXT("Emissive"), bBlink && Model.BrakeOnLeft[i]==(TurnSignal<0) ? Amber : Model.BrakeBase[i] * (bBraking ? 9.f : bDark ? 1.2f : .3f));
	for (int32 i = 0; i < Model.HeadLamps.Num(); ++i)
		Model.HeadLamps[i]->SetVectorParameterValue(TEXT("Emissive"), bBlink && Model.HeadOnLeft[i]==(TurnSignal<0) ? Amber : Model.HeadBase[i] * (P.Dents[Model.HeadOnLeft[i]?3:1]>=.63 ? .01f : bDark ? 8.f : .8f));
}

void ARVCar::UpdateCamera(float Dt)
{
	// The bonnet, bumper and cockpit cameras ride on the body; the chase cameras follow it.
	const bool bDrive = Screen == ERVScreen::Driving || Screen == ERVScreen::Paused || (Screen == ERVScreen::Settings && Behind == ERVScreen::Paused);
	const bool bRiding = bDrive && ViewMode >= RVOpt::Bonnet && !InIntro();
	if (ChaseCamera->IsActive() == bRiding) { ChaseCamera->SetActive(!bRiding); CockpitCamera->SetActive(bRiding); }
	const double Speed = FMath::Abs(P.V);
	if (Screen == ERVScreen::Garage) { GarageView(Dt); return; }
	if (Screen == ERVScreen::Wardrobe) { WardrobeView(Dt); return; }
	if (InIntro() && Rival) { IntroView(); return; }
	const FRVCarSpec& Car = Spec();
	const double Longer = Car.Length - 1.98;

	if (OnTitle())
	{
		// Slow orbit with the car framed to the right of the menu.
		const double A = P.A + .717 + .064 * FMath::Sin(MenuTime * .26);
		// Bigger cars get a wider lens: further back the camera would stand in the bushes.
		const FRVCarSpec& Seen = Screen == ERVScreen::Legends && Rival ? Rival->Spec() : Car;
		const double D = 7.65, Wider = 1 + (FMath::Max(0.0, Seen.Length - 1.98) * 2 + Seen.Lift * 2.2) / D;
		const FVector Eye = ToUE(P.X + D * FMath::Sin(A), P.Y + 1.42 + D * .75 * P.Slope, P.Z + D * FMath::Cos(A));
		const FVector Target = ToUE(P.X, P.Y + 1.02 + Seen.Lift * .4, P.Z);
		FRotator Look = (Target - Eye).Rotation();
		Look.Yaw -= 13.0;
		// On the rivals' board the car stands above what is written about its driver.
		const bool bBoard = Screen == ERVScreen::Legends;
		if (bBoard) { Look.Pitch -= 9.5; Look.Yaw -= 1.5; }
		ChaseCamera->SetWorldLocationAndRotation(Eye, Look);
		ChaseCamera->SetFieldOfView((float)HorizontalFov((bBoard ? 43 : 40) * Wider));
		return;
	}
	// The settings give view angles across a 16:9 screen.
	auto Upright = [](double Across) { return FMath::RadiansToDegrees(2 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Across / 2)) * 9 / 16)); };
	const double Sway = Option(RVOpt::Shake) / 100.0;
	if (bRiding)
	{
		const double Turn = P.SteerAmount * Option(RVOpt::Look) / 100.0;
		LookTurn = Follow(LookTurn, FMath::Clamp(Turn, -1.0, 1.0) * 15, 5, Dt);
		const FVector Bump = FVector(FMath::FRandRange(-1.0, 1.0), FMath::FRandRange(-1.0, 1.0), FMath::FRandRange(-1.0, 1.0)) * Shake * 3 * Sway;
		if (bInside)
		{
			CockpitCamera->SetRelativeLocation(FRVCarModel::ToUE(-.36, 1.298 + Car.Lift + Option(RVOpt::SeatHeight) * .01, (Car.Is(TEXT("suv")) ? -.37 : -.24) + Option(RVOpt::SeatReach) * .01) + Bump);
			// V, or the right mouse button with a movement, looks down at the levers or around the cabin.
			Glance = Follow(Glance, bGlance ? 1 : 0, 9, Dt);
			CockpitCamera->SetRelativeRotation(FRotator(FMath::RadiansToDegrees(-.226) - 33 * Glance + FreePitch, LookTurn * (1 - Glance) - 11 * Glance + FreeYaw, 0));
			CockpitCamera->AddRelativeLocation(FVector(-3, 0, 4) * Glance);
			CockpitCamera->SetFieldOfView((float)HorizontalFov(Upright(Option(RVOpt::CockpitFov)) + 6 * Rush + 5 * KickView));
			return;
		}
		const bool bHood = ViewMode == RVOpt::Bonnet;
		CockpitCamera->SetRelativeLocation((bHood ? FRVCarModel::ToUE(0, BonnetHeight + .2, Car.Length - .98) : FRVCarModel::ToUE(0, .52 + Car.Lift * .7, Car.Length + .16)) + Bump);
		CockpitCamera->SetRelativeRotation(FRotator(bHood ? -5 : -1, LookTurn * .5, 0));
		CockpitCamera->SetFieldOfView((float)HorizontalFov(FMath::Min(105.0, Upright(Option(RVOpt::ChaseFov)) + 10 * Rush + 5 * KickView)));
		return;
	}
	// Chase camera from main.mjs: closer and lower with speed, swinging out in a drift.
	double A = Heading + Lean;
	if (Screen == ERVScreen::Finished) A += .38 * (1 - FMath::Cos((GetWorld()->GetRealTimeSeconds() - FinishedAt) * 1.55));
	const double Far = ViewMode == RVOpt::ChaseFar ? 1.34 : 1;
	const double Back = (6.76 - .86 * Rush + Longer * 1.4 + Car.Lift) * Far;
	const double Up = (Far > 1 ? 3.5 : 2.76) - .67 * Rush + Car.Lift * .9 + FMath::Sin(P.Spin * 1.9) * FMath::Min(.007, Speed * .00023);
	FVector Eye = ToUE(P.X - Back * FMath::Sin(A), P.Y - Back * P.Slope + Up, P.Z - Back * FMath::Cos(A));
	Eye += FVector(FMath::FRandRange(-1.0, 1.0), FMath::FRandRange(-1.0, 1.0), FMath::FRandRange(-1.0, 1.0)) * Shake * 9.0 * Sway;
	ChaseCamera->SetWorldLocationAndRotation(Eye, FRotator(FMath::RadiansToDegrees(-.177 + .058 * Rush + P.Slope), YawDeg(A), -FMath::RadiansToDegrees(P.Yaw * .014 * Sway)));
	ChaseCamera->SetFieldOfView((float)HorizontalFov(FMath::Min(105.0, Upright(Option(RVOpt::ChaseFov)) + 12 * Rush + 5 * KickView)));
	if (TestPool < 0)
	{
		// "slidemarks" stays where the slide began.
		const FRVTrack& Q = FRVTrack::Get();
		const FVector2D Began = Q.At(StartS + 6);
		const FVector Aim = ToUE(P.X, P.Y + .3, P.Z), Stand = TestPool < -1 ? ToUE(Began.X, Q.Height(StartS + 6) + 4, Began.Y) : ToUE(P.X + 5 * FMath::Sin(P.A + .5), P.Y + 5, P.Z + 5 * FMath::Cos(P.A + .5));
		ChaseCamera->SetWorldLocationAndRotation(Stand, (Aim - Stand).Rotation());
	}
	if (TestSee.Z > 0)
	{
		const FRVTrack& T = FRVTrack::Get();
		FVector2D On = T.Middle; double Best = 1e18;
		for (const FRVTrack::FStreet& Q : T.Streets()) for (double S = 0; S < (Q.Base ? Q.Long : T.Town); S += 6) { const FVector2D C = T.At(Q.Base + (Q.Base || !T.bDown ? S : T.Length() - S)); if (const double D = FVector2D::DistSquared(C, FVector2D(TestSee.X, TestSee.Y)); D < Best) { Best = D; On = C; } }
		const FVector2D Off = (On - FVector2D(TestSee.X, TestSee.Y)).GetSafeNormal(), At = FVector2D(TestSee.X, TestSee.Y) + Off * TestSee.Z;
		const double Y = World.IsValid() ? World->TownGround(At.X, At.Y, false) : P.Y;
		const FVector Stand = ToUE(At.X, Y + 2.6 + TestSee.Z * .08, At.Y), Aim = ToUE(TestSee.X, Y + 3.4, TestSee.Y);
		ChaseCamera->SetWorldLocationAndRotation(Stand, (Aim - Stand).Rotation());
	}
	if (TestAir > 0)
	{
		const FVector Aim = ToUE(P.X + FMath::Sin(P.A) * TestAir * .5, P.Y, P.Z + FMath::Cos(P.A) * TestAir * .5), Stand = ToUE(P.X - FMath::Sin(P.A) * TestAir, P.Y + TestAir, P.Z - FMath::Cos(P.A) * TestAir);
		ChaseCamera->SetWorldLocationAndRotation(Stand, (Aim - Stand).Rotation());
	}
	if (double Gap; TestPool > 0 && World.IsValid()) if (const ARVWorld::FPool* Pool = World->NearPool(ToUE(P.X, P.Y, P.Z), Gap))
	{
		const FVector Aim = Pool->Hit + FVector(0, 0, 90), Stand = Pool->At + (Pool->At - Pool->Hit).GetSafeNormal2D().RotateAngleAxis(28, FVector::UpVector) * TestPool * 100 + FVector(0, 0, 190);
		ChaseCamera->SetWorldLocationAndRotation(Stand, (Aim - Stand).Rotation());
	}
}

void ARVCar::TurnDial(int32 Step)
{
	const int32 Num = FRVRadio::Stations().Num() + 1;
	SetOption(RVOpt::Radio, (Option(RVOpt::Radio) + Step + Num) % Num);
	RadioShown = Now();
}

void ARVCar::UpdateRadio(float Dt)
{
	if (!RadioWave) return;
	const int32 Want = Option(RVOpt::Radio) - 1;
	if (Want != Radio.Station()) { Radio.Tune(Want); if (Screen != ERVScreen::Title) RadioShown = Now(); }
	Radio.Feed(RadioWave);
	if (Radio.Song() != SongSeen) { SongSeen = Radio.Song(); RadioShown = Now(); }
	// Quieter in the menus and while the game is paused; the same inside the car and out.
	const double Level = Screen == ERVScreen::Driving || Screen == ERVScreen::Finished ? 1 : Screen == ERVScreen::Paused ? .45 : .6;
	RadioLevel = Follow(RadioLevel, Covered() ? Level * .5 : Level, 4, Dt);
	RadioAudio->SetVolumeMultiplier(FMath::Max(.0001f, float(RadioLevel) * Option(RVOpt::RadioVolume) / 100.f * Option(RVOpt::Master) / 90.f * .8f));
}

void ARVCar::TownAudio(float Dt,bool bLive)
{
	if(!bLive || CityPCM.Num()==0) return;
	const auto& T=FRVTrack::Get();
	int32 Clip=-1;
	if(Roaming() && GPS.Cue>0)
	{
		const int32 Voice=Option(RVOpt::Navigation);
		if(Voice) { Clip=GPS.Cue-1+(Voice==2 ? 4 : 0); SpeechGain=.92f; }
		GPS.Cue=-1;
	}
	if(T.InTown(P.S) && (StreetWait-=Dt)<=0 && SpeechAt>=SpeechEnd && Clip<0)
	{
		auto Nearby=[&](int32 Index)
		{
			const FRVPlace& Q=T.Places()[Index];
			return FVector2D::Distance({P.X,P.Z},{Q.X,Q.Z});
		};
		const double Depot=Nearby(2), Market=Nearby(4), Temple=Nearby(5);
		const float Level=Option(RVOpt::CityVolume)*.01f*(bInside ? .55f : 1.f);
		StreetWait=.4;
		if(Depot<95) { Clip=8; SpeechGain=Level*.6f*(1-Depot/115); StreetWait=32; }
		else if(Market<80 && World.IsValid() && !World->IsDark())
		{ Clip=9+(Chatter++%3); SpeechGain=Level*.53f*(1-Market/92); StreetWait=6.5; }
		else if(Temple<85 && Level>0) { BellTime=0; SpeechGain=Level*.085f*(1-Temple/100); StreetWait=8; }
	}
	if(Clip>=0)
	{
		static const int32 CueMs[][2]={{1240,2650},{4240,5650},{7340,8620},{10040,11390},{13060,14470},{16050,17620},{19400,20510},{21640,23450},{24450,26740},{27800,29530},{30460,31790},{33100,35800}};
		SpeechAt=CueMs[Clip][0]*48;
		SpeechEnd=FMath::Min(CityPCM.Num()/2,CueMs[Clip][1]*48);
		BellTime=8;
	}
}

void ARVCar::UpdateAudio(float Dt)
{
	UpdateRadio(Dt);
	if (!Wave) return;
	const bool bDriving = Screen == ERVScreen::Driving || bReplay;
	const bool bGarage = Screen == ERVScreen::Garage;
	const float Volume = Screen == ERVScreen::Paused ? .16f : bDriving || bGarage ? .8f : Screen == ERVScreen::Wardrobe ? .08f : .5f;
	// What the engine hears: the drive itself, a stationary engine you can rev in the garage, or idling.
	FRVCarState Heard = P;
	if (!bDriving) { Heard.V = 0; Heard.Gear = 1; Heard.Shift = 0; Heard.Boost = 0; Heard.Rpm = 900; Heard.Gas = .05; Heard.Lift = 0; }
	if (bGarage)
	{
		const bool bRev = !bTyping && Cast<APlayerController>(GetController()) && Cast<APlayerController>(GetController())->IsInputKeyDown(EKeys::SpaceBar);
		RevGas = Follow(RevGas, bRev ? 1 : 0, 14, Dt);
		RevRpm = Follow(RevRpm, 900 + 5500 * RevGas, bRev ? 3.4 : 2.4, Dt);
		Heard.Tune = Tune;
		Heard.Gas = FMath::Max(.05, RevGas);
		Heard.Rpm = RevRpm;
		Heard.Boost = Tune.Turbo ? RevGas * FMath::Max(0.0, (RevRpm - 2150) / 4350) : 0;
	}
	APlayerController* PC = Cast<APlayerController>(GetController());
	const bool bHorn = bDriving && PC && (PC->IsInputKeyDown(EKeys::H) || PC->IsInputKeyDown(EKeys::Gamepad_LeftThumbstick));
	const float Skid = bDriving ? float(FMath::Max(P.Burn * .8, FMath::Max(FMath::Clamp((P.Slip - .1) * 4, 0.0, 1.0), P.Lock * .8) * FMath::Clamp(FMath::Abs(P.V) / 12, 0.0, 1.0))) : 0.f;
	Synth.Mix.Engine = Option(RVOpt::Engine) / 100.f; Synth.Mix.Tyres = Option(RVOpt::Tyres) / 100.f;
	Synth.Mix.Effects = Option(RVOpt::Effects) / 100.f; Synth.Mix.Weather = Option(RVOpt::RainSound) / 100.f;
	Synth.Mix.Rain = World.IsValid() && !bGarage && Screen != ERVScreen::Wardrobe ? float(World->Rainfall()) : 0.f;
	Synth.Mix.bRoof = bInside && bDriving;
	Synth.Mix.Falls = bDriving ? FallsNear : 0;
	if (float Clap = 0; World.IsValid() && World->TakeThunder(Clap) && (bDriving || OnTitle())) Synth.Thunder(Clap);
	const float Gain=FMath::Max(.0001f, Option(RVOpt::Master) / 90.f);
	if(Gain!=LastEngineVolume) { Audio->SetVolumeMultiplier(Gain); LastEngineVolume=Gain; }
	// Don't build a mix or sort rivals when the mixer still has a full buffer.
	const int32 Target = int32(SampleRate * .09f) * 2;
	TownAudio(Dt,bDriving);
	const int32 ReadyBytes=Wave->GetAvailableAudioByteCount();
	if(ReadyBytes>=Target) return;
	const bool Measuring=!BenchFile.IsEmpty() && RunTime>BenchFrom;
	if(Measuring && ReadyBytes==0) ++BenchEmpty;
	// The other engines, fainter with distance.
	// The three nearest are plenty for the ear.
	struct FHeard { int32 I; double Apart; };
	TArray<FHeard,TInlineAllocator<5>> Near;
	if (Racing() && (bDriving || Screen == ERVScreen::Finished))
		for (int32 i = 0; i < Field.Num() && i < 5; ++i)
			if (Field[i].Car && !Field[i].Car->IsAway()) Near.Add({i, FVector::Dist(Field[i].Car->GetActorLocation(), GetActorLocation()) / 100});
	Near.Sort([](const FHeard& A, const FHeard& B) { return A.Apart < B.Apart; });
	if (Near.Num() > 3) Near.SetNum(3);
	for (const FHeard& H : Near) { FRVSynth& F = FieldSynth[H.I]; F.Mix = Synth.Mix; F.Mix.Rain = F.Mix.Falls = 0; F.Mix.bRoof = false; }
	// Keep ~90 ms queued; generate in 10 ms blocks on the game thread.
	int16 Block[480];
	float Sound[480];
	for (int32 Guard = 0; Guard < 30 && Wave->GetAvailableAudioByteCount() < Target; ++Guard)
	{
		Synth.Aim(Heard, Spec(), bInside && bDriving, 480 / SampleRate);
		Synth.Generate(Sound, 480, SampleRate, Volume, bHorn, Skid);
		for (const FHeard& H : Near)
		{
			const ARVRival& C = *Field[H.I].Car;
			const float Loud = float((bInside ? .3 : .6) / (1 + FMath::Square(H.Apart / 13)));
			const float Slide = float(FMath::Clamp((C.State().Slip - .1) * 4, 0.0, 1.0) * FMath::Clamp(FMath::Abs(C.State().V) / 12, 0.0, 1.0));
			float Theirs[480];
			FieldSynth[H.I].Aim(C.State(), C.Spec(), false, 480 / SampleRate);
			FieldSynth[H.I].Generate(Theirs, 480, SampleRate, Loud, false, Slide);
			for (int32 i = 0; i < 480; ++i) Sound[i] += Theirs[i];
		}
		if(bDriving && SpeechAt<SpeechEnd)
		{
			const int16* Voice=reinterpret_cast<const int16*>(CityPCM.GetData());
			for(int32 i=0;i<480 && SpeechAt<SpeechEnd;++i) Sound[i]=Sound[i]*(1-.28f*SpeechGain)+Voice[SpeechAt++]*SpeechGain/32768.f;
		}
		if(bDriving && BellTime<3.8)
		{
			for(int32 i=0;i<480;++i,BellTime+=1./48000)
			{
				const double A=BellTime*UE_TWO_PI;
				Sound[i]+=SpeechGain*FMath::Exp(-1.65*BellTime)*(FMath::Sin(A*735)+.48*FMath::Sin(A*1119)+.31*FMath::Sin(A*1930));
			}
		}
		for (int32 i = 0; i < 480; ++i) Block[i] = int16(FMath::Clamp(Sound[i], -1.f, 1.f) * 32000);
		Wave->QueueAudio(reinterpret_cast<const uint8*>(Block), sizeof(Block));
		if(Measuring) ++BenchBlocks;
	}
}

// "-linkbots=4" adds drivers of its own to a race hosted by this copy. Each has its own FRVLink and joins
// through the network like anybody else; their times are compared with what the host saw.
struct ARVCar::FLinkBot
{
	FRVLink Line;
	FRVCard Card;
	FRVCarState P;
	RVDrive::FBot Mind;
	int32 Race = 0, Seen = 0;
	double Acc = 0, Time = 0, Pit = 0;
};

// "-link=host" or "-link=nearby" or "-link=CODE" races another copy of the game by itself.
void ARVCar::LinkTests()
{
	if (LinkSeen.IsEmpty())
	{
		if (!FParse::Value(FCommandLine::Get(), TEXT("link="), LinkSeen)) LinkSeen = TEXT("-");
		else { OpenLobby(); if (LinkSeen == TEXT("host")) Link.Host(); else if (LinkSeen == TEXT("nearby")) Link.Nearby(); else if (!Link.Join(LinkSeen)) UE_LOG(LogTemp, Warning, TEXT("Redline: bad code")); }
	}
	if (LinkSeen == TEXT("-")) return;
	int32 Bots = 0, Want = 0;
	FParse::Value(FCommandLine::Get(), TEXT("linkbots="), Bots);
	FParse::Value(FCommandLine::Get(), TEXT("linkwait="), Want); // how many friends to wait for
	Want = FMath::Max3(1, Bots, Want);
	const FRVTrack& T = FRVTrack::Get();
	while (LinkBots.Num() < Bots)
	{
		static const TCHAR* Names[] = {TEXT("Asha"), TEXT("Ravi"), TEXT("Sana"), TEXT("Dev"), TEXT("Isha")};
		static const TCHAR* Models[] = {TEXT("e30"), TEXT("rudra"), TEXT("hatch"), TEXT("vayu"), TEXT("bijli")};
		const int32 i = LinkBots.Num() % 5;
		TSharedPtr<FLinkBot> B = MakeShared<FLinkBot>();
		B->Card.Name = Names[i]; B->Card.Car = Models[i];
		B->Card.Build.Part[RVPart::Paint] = i + 1; B->Card.Build.Part[RVPart::Rims] = i + 1;
		B->Card.Look.Add(TEXT("gender"), i % 2 == 0);
		B->Mind.Skill = .55 + .08 * i;
		B->Line.Nearby();
		LinkBots.Add(B);
	}
	for (const TSharedPtr<FLinkBot>& B : LinkBots)
	{
		const double Tn = Now();
		B->Card.Road = T.Ghat * 2 + (T.bDown ? 1 : 0);
		B->Card.bReady = B->Line.IsUp() && Link.Others().Num() >= Want && B->Race == B->Line.Race;
		B->Line.Tick(Tn, B->Card, false);
		if (B->Race != B->Line.Race && B->Line.RaceAt > 0)
		{
			B->Race = B->Line.Race;
			const FVector2D At = GridSpot(B->Line.Grid.Find(B->Line.Me())+B->Line.RaceAI, B->Line.Grid.Num()+B->Line.RaceAI);
			B->P = RVDrive::Start(StartS + At.X, FRVFleet::Get().Find(B->Card.Car), FRVTune(B->Card.Build));
			B->P.X -= (2.15 - At.Y) * FMath::Cos(B->P.A); B->P.Z += (2.15 - At.Y) * FMath::Sin(B->P.A);
			B->Mind.Lane = At.Y > 0 ? 1.7 : -1.7;
			B->Acc = B->Time = 0;
			UE_LOG(LogTemp, Display, TEXT("Redline: robot %s starts as player %d of %d, hazards %d"), *B->Card.Name, B->Line.Me(), B->Line.Grid.Num(), B->Line.RaceHazards);
		}
		if (B->Race == 0) continue;
		if (Tn >= B->Line.RaceAt && B->Time <= 0)
		{
			const double Keep = B->Mind.Lane;
			B->Mind.Room = 99;
			RVHazards::Guide(B->P.S, B->P.V, FRVFleet::Get().Car(B->P.Car).Width, B->Mind.Lane, B->Mind.Room);
			for (B->Acc = FMath::Min(.1, B->Acc + GetWorld()->GetDeltaSeconds()); B->Acc >= 1.0 / 120 && !B->P.bFinished; B->Acc -= 1.0 / 120) RVDrive::Step(B->P, RVDrive::Bot(B->Mind, B->P, 1.0 / 120), 1.0 / 120);
			B->Mind.Lane = Keep;
			if (B->P.bFinished) { B->Time = Tn - B->Line.RaceAt; UE_LOG(LogTemp, Display, TEXT("Redline: robot %s finishes in %.2f s"), *B->Card.Name, B->Time); }
		}
		else if (B->Time > 0) B->P.V = 0;
		FRVMoment M = Moment(B->P);
		M.Finished = float(B->Time);
		B->Line.Send(Tn, M);
	}
	// The reply code, passed through a file: the friend's game knocks nowhere until the host has it.
	static FString ReplyTo;
	if (ReplyTo.IsEmpty() && !FParse::Value(FCommandLine::Get(), TEXT("linkreply="), ReplyTo)) ReplyTo = TEXT("-");
	if (ReplyTo != TEXT("-") && (!Link.IsUp() || Link.IsHost()))
	{
		FString Text;
		if (Link.Mode() == FRVLink::EMode::Join) { static bool bDone = false; if (!bDone) Link.Deafen(); bDone = true; FFileHelper::SaveStringToFile(Link.Code(), *ReplyTo); }
		else if (Link.IsHost() && FFileHelper::LoadFileToString(Text, *ReplyTo)) { UE_LOG(LogTemp, Display, TEXT("Redline: reply taken %d"), Link.AddReply(Text)); ReplyTo = TEXT("-"); }
	}
	// Pictures along the way: "-linkshots=folder", then the game closes itself.
	static FString Folder;
	static int32 Shot = 0;
	static double DoneAt = 0, UpAt = 0;
	const bool bAll = Link.IsUp() && Link.Others().Num() >= Want;
	if (bAll && UpAt <= 0) UpAt = Now();
	if (Shot == 0) { FParse::Value(FCommandLine::Get(), TEXT("linkshots="), Folder); Shot = 1; }
	bool bEnd = MyTime > 0 && Field.Num() > 0;
	for (const FRVRacer& F : Field) bEnd &= F.Time > 0 || F.bGone;
	if (!Folder.IsEmpty())
	{
		auto Snap = [&](int32 I, bool bWhen) { if (Shot == I && bWhen) { FScreenshotRequest::RequestScreenshot(Folder / FString::Printf(TEXT("%d.png"), I), true, false); ++Shot; } };
		if (Shot == 1 && UpAt > 0) Shot = 2; // too quick for a picture of the waiting screen
		Snap(1, Link.Waited(Now()) > 4);
		Snap(2, UpAt > 0 && Now() - UpAt > 1);
		const double Since = Racing() ? Now() - GoAt : -99;
		if(FParse::Param(FCommandLine::Get(),TEXT("rvpair")))
		{
			static double SampleAt=-1;
			if(Since>SampleAt && Racing() && Traffic())
			{
				SampleAt=Since+.35;
				TArray<ARVTraffic::FMovingBody> NearbyCars; Traffic()->Nearby(NearbyCars);
				FString Row=FString::Printf(TEXT("%.3f %d %d %d"),Link.RoadTime(Now()),Link.RaceTraffic,Link.RaceAI,NearbyCars.Num());
				for(const auto& R:Field) if(R.Id>=FRVLink::Most) Row+=FString::Printf(TEXT(" %.2f"),R.At.S);
				for(const auto& Q:NearbyCars) Row+=FString::Printf(TEXT(" %.1f,%.1f"),Q.X,Q.Z);
				FFileHelper::SaveStringToFile(Row+TEXT("\n"),*(Folder/TEXT("sync.txt")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM,&IFileManager::Get(),FILEWRITE_Append);
			}
			if(Since>22 || RunTime>100) { UKismetSystemLibrary::QuitGame(this,Cast<APlayerController>(GetController()),EQuitPreference::Quit,false); return; }
		}
		Snap(3, Since > -1.6); Snap(4, Since > 2.5); Snap(5, Since > 6); Snap(6, Since > 12); Snap(7, Since > 20);
		if (bEnd && DoneAt <= 0) DoneAt = Now();
		Snap(8, DoneAt > 0 && Now() - DoneAt > 1.5);
		static int32 Rounds = 0;
		if (Rounds == 0 && !FParse::Value(FCommandLine::Get(), TEXT("linkrounds="), Rounds)) Rounds = 1;
		if (Shot == 9 && Rounds > 1 && Now() - DoneAt > 5) { --Rounds; Shot = 2; DoneAt = 0; UpAt = Now(); OpenLobby(); }
		if (Shot == 9 && Now() - DoneAt > 5) UKismetSystemLibrary::QuitGame(this, Cast<APlayerController>(GetController()), EQuitPreference::Quit, false);
	}
	static double Spoke = 0;
	if (Now() - Spoke < 2) return;
	Spoke = Now();
	if (Link.IsHost() && !Link.IsUp()) UE_LOG(LogTemp, Display, TEXT("Redline: code %s internet %d"), *Link.Code(), Link.KnowsInternet());
	if (bAll && Now() - UpAt > 3 && Screen == ERVScreen::Lobby && !Racing()) bReady = true;
	FString Rest;
	for (const FRVRacer& F : Field) Rest += FString::Printf(TEXT(" | %s %.0f m %.0f m/s%s%s"), *F.Name, F.At.S, F.At.V, F.Time > 0 ? *FString::Printf(TEXT(" in %.2f"), F.Time) : TEXT(""), F.bGone ? TEXT(" gone") : TEXT(""));
	UE_LOG(LogTemp, Display, TEXT("Redline: player %d with %d others, screen %d, place %d, me %.1f m %.1f m/s, go in %.3f, time %.2f, %.0f fps%s"), Link.Me(), Link.Others().Num(), int32(Screen), Placed(), P.S, P.V, GoAt - Now(), MyTime, Fps, *Rest);
}
