#include "RVRival.h"
#include "RVMesh.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "ProceduralMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace RV;

ARVRival::ARVRival()
{
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent = Root;
	Shell = CreateDefaultSubobject<USceneComponent>(TEXT("Shell"));
	Shell->SetupAttachment(Root);
	auto Part = [this](const TCHAR* Name, USceneComponent* Parent)
	{
		UProceduralMeshComponent* M = CreateDefaultSubobject<UProceduralMeshComponent>(Name);
		M->SetupAttachment(Parent);
		M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		M->bCastContactShadow = false;
		return M;
	};
	for (const TCHAR* Name : {TEXT("body"), TEXT("mirrors"), TEXT("lid"), TEXT("rimOut"), TEXT("driver"), TEXT("head")}) Pieces.Add(Name, Part(Name, Shell));
	for (const TCHAR* Name : {TEXT("shade"), TEXT("spray")}) { Pieces.Add(Name, Part(Name, Root)); Pieces[Name]->SetCastShadow(false); }
	Pieces[TEXT("head")]->SetupAttachment(Pieces[TEXT("driver")]);
	for (const TCHAR* Name : {TEXT("rimOut"), TEXT("driver"), TEXT("head")}) Pieces[Name]->SetCastShadow(false);
	Pieces[TEXT("body")]->bCastInsetShadow = Pieces[TEXT("lid")]->bCastInsetShadow = true;
	for (int32 i = 0; i < 8; ++i) { Wheels.Add(Part(*FString::Printf(TEXT("Wheel%d"), i), Root)); Wheels[i]->bCastInsetShadow = true; }
	for (int32 i = 0; i < 2; ++i)
	{
		USpotLightComponent* L = CreateDefaultSubobject<USpotLightComponent>(i ? TEXT("BeamRight") : TEXT("BeamLeft"));
		L->SetupAttachment(Shell);
		L->SetIntensityUnits(ELightUnits::Lumens);
		L->Intensity = 2000.f;
		L->AttenuationRadius = 5000.f;
		L->InnerConeAngle = 9.f; L->OuterConeAngle = 34.f;
		L->LightColor = FColor(255, 241, 214);
		L->SetCastShadows(false);
		L->SetVisibility(false);
		Beams.Add(L);
	}
	SetActorHiddenInGame(true);
}

void ARVRival::Wear(const FRVCard& Card)
{
	FRVCarParts Parts;
	Parts.Body = Pieces[TEXT("body")]; Parts.Mirrors = Pieces[TEXT("mirrors")];
	Parts.Named.Add(TEXT("lid"), Pieces[TEXT("lid")]); Parts.Named.Add(TEXT("rimOut"), Pieces[TEXT("rimOut")]);
	for (UProceduralMeshComponent* W : Wheels) Parts.Wheels.Add(W);
	P.Car = FRVFleet::Get().Find(Card.Car);
	const FRVCarSpec& C = Spec();
	FString Error;
	if (Loaded != C.Id && !Model.Load(C.Id, this, Parts, Error)) { UE_LOG(LogTemp, Warning, TEXT("Redline: %s"), *Error); return; }
	Loaded = C.Id;
	if (!PlateView)
	{
		PlateView = NewObject<UTextureRenderTarget2D>(this);
		PlateView->ClearColor = FLinearColor::White;
		PlateView->RenderTargetFormat = RTF_RGBA8_SRGB;
		PlateView->bAutoGenerateMips = true;
		PlateView->InitAutoFormat(640, 144);
		FRVMeshBuilder Patch;
		for (int32 i = 0; i < 4; ++i)
		{
			const float A = i == 1 || i == 2 ? 1.f : 0.f, B = i > 1 ? 1.f : 0.f;
			Patch.Add(FVector((A - .5f) * 520, (B - .5f) * 250, 3.5f), FVector::UpVector, FLinearColor::White);
			Patch.UV.Add(FVector2D(B, A));
		}
		Patch.QuadAuto(0, 1, 2, 3);
		Patch.Commit(Pieces[TEXT("shade")], 0, RVMaterials::Get(TEXT("M_RV_Shade")));
		SprayMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Spray")), this);
		ARVWorld::Squares(Pieces[TEXT("spray")], 420, 450, SprayMat, true);
	}
	Worn = Card.Build;
	if (Worn.Vinyls() && !VinylView) VinylView = RVVinyl::Sheet(this, false);
	Model.Dress(Card.Build, this, Parts, PlateView, VinylView);
	Model.Collect(Kept);
	Plate = Card.Build.Plate.IsEmpty() ? C.Plate : Card.Build.Plate;
	PlateDraws = 3;
	P.Tune = FRVTune(Card.Build);
	Shell->SetRelativeLocation(FVector(0, 0, -P.Tune.Drop * 100));
	for (int32 i = 0; i < Wheels.Num() && i < Model.Wheels.Num(); ++i) Wheels[i]->SetRelativeLocation(Model.Wheels[i].Position);
	for (const TCHAR* Name : {TEXT("lid"), TEXT("rimOut")}) if (const FTransform* At = Model.Spots.Find(Name)) Pieces[Name]->SetRelativeTransform(*At);
	for (int32 i = 0; i < 2; ++i)
	{
		Beams[i]->SetRelativeLocation(FRVCarModel::ToUE((i ? -.63 : .63) * C.Width, .72 + C.Lift * .6, C.Length + .27));
		Beams[i]->SetRelativeRotation(FRotator(-4.f - 2.f * C.Lift, i ? 2.f : -2.f, 0));
	}
	Pieces[TEXT("shade")]->SetRelativeScale3D(FVector(C.Length / 1.98, C.Width / .89, 1));
	Person.Wear(Card.Look, this, Pieces[TEXT("driver")], Pieces[TEXT("head")]);
	PersonKept.Reset();
	Person.Collect(PersonKept);
	Hands.Reset();
}

FVector ARVRival::StandAt() const { return FVector(-Spec().Width - .45, 0, Spec().Length * .5); }

void ARVRival::Show(const FRVMoment& M, float Dt, ARVWorld* World, const FVector& Eye)
{
	if (Loaded.IsEmpty()) return;
	P.X = M.X; P.Y = M.Y; P.Z = M.Z; P.A = M.A; P.S = M.S; P.V = M.V; P.Lat = M.Lat; P.SteerAmount = M.Steer; P.Pitch = M.Pitch; P.Roll = M.Roll; P.Slope = M.Slope;
	P.Rpm = M.Rpm; P.Gas = M.Gas; P.Brake = M.Brake; P.Slip = M.Slip; P.Boost = M.Boost; P.Gear = M.Gear; P.Skid = M.Skid; P.bHandbrake = M.bHandbrake; P.bFinished = M.Finished > 0;
	const double Radius = FMath::Max(.2, Spec().Wheel);
	P.Spin = FMath::Fmod(P.Spin + P.V * Dt / Radius, UE_TWO_PI);
	SetActorLocationAndRotation(ToUE(P.X, P.Y, P.Z), FRotator(FMath::RadiansToDegrees(P.Slope), YawDeg(P.A), 0));
	{
		const double Room = bInTheWay ? 45 : 15; // a little more to come back, so it does not flicker
		const FVector Half(Spec().Length * 100 + Room, Spec().Width * 100 + Room, 85 + Spec().Lift * 50 + Room);
		const FVector A = GetActorTransform().InverseTransformPosition(Eye), B = Guarded ? GetActorTransform().InverseTransformPosition(Guarded->GetActorLocation() + FVector(0, 0, 90)) : A;
		const FVector Mid(0, 0, 80 + Spec().Lift * 50);
		// Only from the camera to just short of the player's own car: one beside or touching it stays.
		const FVector End = A + (B - A) * .72;
		bInTheWay = Guarded && FMath::LineBoxIntersection(FBox(Mid - Half, Mid + Half), A, End, End - A);
	}
	if (IsHidden() != bInTheWay) SetActorHiddenInGame(bInTheWay);
	Shell->SetRelativeRotation(FRotator(-FMath::RadiansToDegrees(P.Pitch), 0, FMath::RadiansToDegrees(P.Roll)));
	const double Travel = FMath::Atan2(P.Lat, FMath::Max(1.0, P.V));
	const double Turn = FMath::Clamp(P.SteerAmount - (P.Skid ? Travel * 2.6 : 0), -1.7, 1.7) * .36;
	for (int32 i = 0; i < Wheels.Num() && i < Model.Wheels.Num(); ++i)
		Wheels[i]->SetRelativeRotation(P.Tune.Stand(Model.Wheels[i].Position.X > 0, Model.Wheels[i].bLeft, Model.Wheels[i].Position.X > 0 ? Turn : 0) * FQuat(FVector::RightVector, i < 4 && !(P.bHandbrake && Model.Wheels[i].Position.X < 0) ? P.Spin : 0));
	const FVector Rel = GetActorLocation() - Eye;
	// Bending a body costs time: only when it can be seen.
	const bool bNear = Rel.SizeSquared() < FMath::Square(Reach);
	Hands.Update(P, Dt);
	// Only on a change: asking again makes the engine build the head anew.
	if (const bool bSeen = bNear && Person.IsReady(); Pieces[TEXT("driver")]->GetVisibleFlag() != bSeen || Pieces[TEXT("head")]->GetVisibleFlag() != bSeen) Pieces[TEXT("driver")]->SetVisibility(bSeen, true);
	for (const TCHAR* Name : {TEXT("driver"), TEXT("head")}) if (Pieces[Name]->CastShadow != bStanding) Pieces[Name]->SetCastShadow(bStanding);
	const FVector Out = bStanding ? FRVCarModel::ToUE(StandAt().X, P.Tune.Drop, StandAt().Z) : FVector::ZeroVector;
	if (!Pieces[TEXT("driver")]->GetRelativeLocation().Equals(Out)) Pieces[TEXT("driver")]->SetRelativeLocation(Out);
	if (bNear)
	{
		if (bStanding)
		{
			// Waiting for you, and in no hurry.
			const double T = GetWorld()->GetRealTimeSeconds();
			FRVPose Stand;
			Stand.bFeet = true;
			Stand.Hip = FVector(.02 * FMath::Sin(T * .7), Person.HipHeight() - .014, 0);
			Stand.Breath = .008 * FMath::Sin(T * 1.7);
			Stand.Yaw = .3 + .1 * FMath::Sin(T * .9); Stand.Nod = .05 * FMath::Sin(T * 2.1);
			for (int32 i = 0; i < 2; ++i) Stand.Foot[i] = FVector(i ? -.15 : .15, .0897, i ? .03 : -.05);
			Person.Pose(Stand);
		}
		else if (bMyTurn) Person.Pose(Hands.PoseIn(Model.Outside));
		if (const FTransform* At = Model.Spots.Find(TEXT("rimOut"))) Pieces[TEXT("rimOut")]->SetRelativeTransform(FTransform(FRVCarModel::TurnZ(Hands.Rim)) * *At);
	}
	const bool bNight = World && World->Night() > .2, bLit = World && World->NeedLamps();
	for (USpotLightComponent* L : Beams) L->SetVisibility(bNight && Rel.SizeSquared() < FMath::Square(15000.0));
	for (int32 i = 0; i < Model.BrakeLamps.Num(); ++i) Model.BrakeLamps[i]->SetVectorParameterValue(TEXT("Emissive"), Model.BrakeBase[i] * (P.Brake > .1 ? 9.f : bLit ? 1.2f : .3f));
	for (int32 i = 0; i < Model.HeadLamps.Num(); ++i) Model.HeadLamps[i]->SetVectorParameterValue(TEXT("Emissive"), Model.HeadBase[i] * (bLit ? 8.f : .8f));
	const bool bSpray = World && World->Wetness() > .05 && FMath::Abs(P.V) > 3 && Rel.SizeSquared() < FMath::Square(12000.0);
	Pieces[TEXT("spray")]->SetVisibility(bSpray);
	if (!bSpray) return;
	double Front = 134, Rear = -134, Wide = 80;
	for (const auto& W : Model.Wheels) { (W.Position.X > 0 ? Front : Rear) = W.Position.X; Wide = FMath::Abs(W.Position.Y); }
	const FLinearColor Lit = World->RainLight();
	SprayMat->SetScalarParameterValue(TEXT("Clock"), float(World->Clock()));
	SprayMat->SetScalarParameterValue(TEXT("Speed"), float(P.V));
	SprayMat->SetScalarParameterValue(TEXT("Amount"), 1);
	SprayMat->SetVectorParameterValue(TEXT("CarAt"), FLinearColor(Rel));
	SprayMat->SetVectorParameterValue(TEXT("CarWay"), FLinearColor(GetActorForwardVector()));
	SprayMat->SetVectorParameterValue(TEXT("Axles"), FLinearColor(Front, Rear, Wide));
	SprayMat->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R, Lit.G, Lit.B, 1.1f));
}
