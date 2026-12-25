#include "RVStudio.h"
#include "RVMesh.h"
#include "ProceduralMeshComponent.h"
#include "Components/RectLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

ARVStudio::ARVStudio()
{
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Root->SetMobility(EComponentMobility::Movable);
	RootComponent = Root;
	for (int32 i = 0; i < 5; ++i)
	{
		UProceduralMeshComponent* M = CreateDefaultSubobject<UProceduralMeshComponent>(*FString::Printf(TEXT("Room%d"), i));
		M->SetupAttachment(Root);
		M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Room.Add(M);
	}
	// One broad lamp over the car with shadows, two softer ones from the sides without.
	struct FLamp { FVector At; FRotator Turn; float Power, Wide, Tall; bool bShadow; FColor Colour; };
	const FLamp Set[] = {
		{FVector(60, 40, 470), FRotator(-90, 0, 0), 460, 560, 190, true, FColor(255, 247, 236)},
		{FVector(520, -560, 330), FRotator(-24, 133, 0), 90, 420, 120, false, FColor(222, 236, 255)},
		{FVector(-560, 520, 330), FRotator(-24, -43, 0), 80, 420, 120, false, FColor(255, 236, 214)}};
	for (int32 i = 0; i < 3; ++i)
	{
		URectLightComponent* L = CreateDefaultSubobject<URectLightComponent>(*FString::Printf(TEXT("Lamp%d"), i));
		L->SetupAttachment(Root);
		L->SetMobility(EComponentMobility::Movable);
		L->SetRelativeLocationAndRotation(Set[i].At, Set[i].Turn);
		L->SetIntensityUnits(ELightUnits::Candelas);
		L->Intensity = Set[i].Power;
		L->LightColor = Set[i].Colour;
		L->SourceWidth = Set[i].Wide;
		L->SourceHeight = Set[i].Tall;
		L->AttenuationRadius = 1600;
		L->BarnDoorLength = 0;
		L->SpecularScale = i ? 1.f : .2f;
		L->SetCastShadows(Set[i].bShadow);
		// A coarse shadow map laid the whole body in its own shade when seen from further away.
		L->ShadowResolutionScale = 3;
		L->ShadowBias = .9f;
		L->ShadowSlopeBias = .9f;
		Lamps.Add(L);
	}
	// Four soft lamps so the walls and shelves read behind the car.
	for (int32 i = 0; i < 4; ++i)
	{
		const FRotator Turn(0, 90 * i, 0);
		URectLightComponent* L = CreateDefaultSubobject<URectLightComponent>(*FString::Printf(TEXT("Wall%d"), i));
		L->SetupAttachment(Root);
		L->SetMobility(EComponentMobility::Movable);
		L->SetRelativeLocationAndRotation(Turn.RotateVector(FVector(560, 0, 440)), FRotator(-24, 90 * i, 0));
		L->SetIntensityUnits(ELightUnits::Candelas);
		L->Intensity = 260;
		L->LightColor = FColor(236, 242, 255);
		L->SourceWidth = 900;
		L->SourceHeight = 60;
		L->AttenuationRadius = 1500;
		L->SpecularScale = .25f;
		L->BarnDoorLength = 0;
		L->SetCastShadows(false);
		Lamps.Add(L);
	}
}

void ARVStudio::BeginPlay()
{
	Super::BeginPlay();
	SetActorLocation(Spot());
	constexpr float Half = 1150, Height = 520;
	const FLinearColor White = FLinearColor::White;

	// Walls and ceiling, facing inwards.
	FRVMeshBuilder Walls;
	auto Panel = [&](const FVector& A, const FVector& B, const FVector& C, const FVector& D, const FVector& In)
	{
		const int32 I = Walls.Add(A, In, White);
		Walls.Add(B, In, White); Walls.Add(C, In, White); Walls.Add(D, In, White);
		Walls.Quad(I, I + 1, I + 2, I + 3, In);
	};
	const FVector P[] = {{-Half, -Half, 0}, {Half, -Half, 0}, {Half, Half, 0}, {-Half, Half, 0}}, Up(0, 0, Height);
	const FVector In[] = {{0, 1, 0}, {-1, 0, 0}, {0, -1, 0}, {1, 0, 0}};
	for (int32 i = 0; i < 4; ++i) Panel(P[i], P[(i + 1) % 4], P[(i + 1) % 4] + Up, P[i] + Up, In[i]);
	Walls.Commit(Room[0], 0, RVMaterials::Get(TEXT("MI_Concrete")));

	// Everything painted: floor, ceiling, wall bands, cabinets, shelves and tyres.
	FRVMeshBuilder Dark, Shiny;
	auto Box = [](FRVMeshBuilder& B, const FVector& At, const FVector& Size, const FLinearColor& Colour) { B.Box(FTransform(At), Size, Colour); };
	Box(Dark, FVector(0, 0, Height + 5), FVector(2 * Half, 2 * Half, 10), FLinearColor(.02f, .023f, .028f));
	for (int32 i = -4; i <= 4; ++i) Box(Dark, FVector(i * 250, 0, Height - 14), FVector(16, 2 * Half, 28), FLinearColor(.05f, .055f, .062f));
	// Polished floor: a real mirror under a coat of dark resin.
	FRVMeshBuilder Ground;
	Box(Ground, FVector(0, 0, -5), FVector(2 * Half, 2 * Half, 10), White);
	FloorMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Floor")), this);
	Ground.Commit(Room[4], 0, FloorMat);
	const FLinearColor Red(.55f, .02f, .035f), Steel(.22f, .24f, .27f), Rubber(.012f, .012f, .013f);
	for (int32 Side = 0; Side < 4; ++Side)
	{
		const FTransform Turn(FRotator(0, 90 * Side, 0));
		auto Put = [&](FRVMeshBuilder& B, const FVector& At, const FVector& Size, const FLinearColor& Colour) { B.Box(FTransform(Turn.GetRotation(), Turn.TransformPosition(At)), Size, Colour); };
		Put(Dark, FVector(Half - 3, 0, 60), FVector(6, 2 * Half, 120), FLinearColor(.035f, .04f, .05f));
		Put(Dark, FVector(Half - 4, 0, 124), FVector(8, 2 * Half, 8), Red);
		Put(Dark, FVector(Half - 10, Half - 10, Height / 2), FVector(34, 34, Height), FLinearColor(.06f, .066f, .075f));
		// Tool chests with drawers, a bench and a shelf of tyres.
		for (int32 k = 0; k < 3; ++k)
		{
			const float Y = -720 + k * 190.f;
			Put(Dark, FVector(Half - 48, Y, 52), FVector(80, 160, 96), k == 1 ? Steel : Red);
			for (int32 d = 0; d < 5; ++d) Put(Shiny, FVector(Half - 90, Y, 18 + d * 18), FVector(5, 140, 3), FLinearColor(.5f, .52f, .55f));
			Put(Shiny, FVector(Half - 48, Y, 103), FVector(86, 168, 6), FLinearColor(.09f, .095f, .1f));
		}
		for (int32 r = 0; r < 2; ++r) Put(Dark, FVector(Half - 45, 520, 95 + r * 120), FVector(80, 640, 6), Steel);
		for (int32 k = 0; k < 4; ++k) Put(Dark, FVector(Half - 45, 210 + k * 207, 115), FVector(74, 6, 230), Steel);
		for (int32 r = 0; r < 2; ++r) for (int32 k = 0; k < 9; ++k)
		{
			// Tyres stand on the shelves: rings of short blocks.
			const FVector C(Half - 45, 245 + k * 68, 131 + r * 120);
			for (int32 a = 0; a < 20; ++a)
			{
				const float A = a * UE_TWO_PI / 20;
				const FQuat Q = Turn.GetRotation() * FQuat(FVector::ForwardVector, A);
				Dark.Box(FTransform(Q, Turn.TransformPosition(C + FVector(0, -FMath::Sin(A) * 25, FMath::Cos(A) * 25))), FVector(22, 10, 13), Rubber);
			}
		}
	}
	// A painted bay around the car.
	auto Ring = [&](float R, float Wide, const FLinearColor& Colour)
	{
		constexpr int32 N = 128;
		for (int32 i = 0; i < N; ++i)
		{
			const float A = i * UE_TWO_PI / N, B = (i + 1) * UE_TWO_PI / N;
			auto At = [&](float T, float Q) { return FVector(FMath::Cos(T) * Q, FMath::Sin(T) * Q, .4f); };
			const int32 I = Shiny.Add(At(A, R), FVector::UpVector, Colour);
			Shiny.Add(At(A, R + Wide), FVector::UpVector, Colour); Shiny.Add(At(B, R + Wide), FVector::UpVector, Colour); Shiny.Add(At(B, R), FVector::UpVector, Colour);
			Shiny.Quad(I, I + 1, I + 2, I + 3, FVector::UpVector);
		}
	};
	Ring(345, 7, Red);
	Ring(362, 2.5f, FLinearColor(.6f, .62f, .65f));
	Dark.Commit(Room[1], 0, RVMaterials::Make(RVMaterials::Surface(), this, White, 0, .55f));
	Shiny.Commit(Room[2], 0, RVMaterials::Make(RVMaterials::Surface(), this, White, .1f, .2f));

	// Light tubes: what you see glowing, and what the paint mirrors.
	FRVMeshBuilder Tubes;
	for (int32 i = -2; i <= 2; ++i) for (int32 j = -1; j <= 1; ++j) Box(Tubes, FVector(j * 420, i * 210, Height - 38), FVector(330, 9, 7), White);
	for (int32 i = 0; i < 4; ++i) Tubes.Box(FTransform(FRotator(0, 90 * i, 0), FRotator(0, 90 * i, 0).RotateVector(FVector(Half - 6, 0, 330))), FVector(5, 1500, 5), White);
	Tubes.Commit(Room[3], 0, RVMaterials::Make(RVMaterials::Surface(), this, White, 0, .5f, FLinearColor(14, 13.4f, 12.6f)));
	Room[3]->SetCastShadow(false);
	Open(false);
}

void ARVStudio::Open(bool bOpen)
{
	SetActorHiddenInGame(!bOpen);
	for (URectLightComponent* L : Lamps) L->SetVisibility(bOpen);
}
