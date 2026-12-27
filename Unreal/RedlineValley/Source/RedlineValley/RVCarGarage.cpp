// The parts of ARVCar that are about owning cars: loading one, dressing it, the garage and coins.
#include "RVCar.h"
#include "RVMesh.h"
#include "RVStudio.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "ProceduralMeshComponent.h"
#include "Camera/CameraComponent.h"
#include "CanvasItem.h"
#include "Components/PointLightComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/SpotLightComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Font.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Fonts/CompositeFont.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/KismetRenderingLibrary.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/Paths.h"
#include "RVPack.h"

using namespace RV;

FRVCarParts ARVCar::PartList() const
{
	FRVCarParts Parts;
	Parts.Body = Body; Parts.Mirrors = DoorMirrors; Parts.Cabin = Cabin; Parts.Seats = Seats; Parts.Rim = Rim; Parts.Gauges = Gauges;
	for (const auto& M : Moving) Parts.Named.Add(M.Key, M.Value);
	Parts.Needles[0] = NeedleSpeed; Parts.Needles[1] = NeedleRpm;
	for (UProceduralMeshComponent* M : Wheels) Parts.Wheels.Add(M);
	return Parts;
}

void ARVCar::LoadCar(int32 Index, const FRVBuild* With)
{
	const double T0 = FPlatformTime::Seconds();
	CarIndex = Index;
	const FRVCarSpec& C = Spec();
	FString Error;
	if (!Model.Load(C.Id, this, PartList(), Error)) { LoadError = Error; return; }
	if (MirrorViews.Num() == 0) for (int32 i = 0; i < 2; ++i)
	{
		UTextureRenderTarget2D* Glass = NewObject<UTextureRenderTarget2D>(this);
		Glass->RenderTargetFormat = RTF_RGBA16f;
		Glass->InitAutoFormat(i ? 256 : 480, i ? 128 : 120);
		MirrorViews.Add(Glass);
		Mirrors[i]->TextureTarget = Glass;
		Mirrors[i]->HiddenActors.Add(this);
	}
	DressCar(With ? *With : Profile.BuildOf(C.Id));

	Cabin->SetRelativeLocation(Model.CabinOffset);
	Gauges->SetRelativeTransform(Model.GaugesAt);
	for (int32 i = 0; i < Wheels.Num() && i < Model.Wheels.Num(); ++i) Wheels[i]->SetRelativeLocation(Model.Wheels[i].Position);
	// The driver's eye, right-hand drive (car.mjs and main.mjs). Tall cars carry the whole cabin higher.
	CockpitCamera->SetRelativeLocation(FRVCarModel::ToUE(-.36, 1.298 + C.Lift, C.Is(TEXT("suv")) ? -.37 : -.24));
	CockpitCamera->SetRelativeRotation(FRotator(FMath::RadiansToDegrees(-.226), 0, 0));
	CabinLight->SetRelativeLocation(FRVCarModel::ToUE(-.1, 1.42 + C.Lift, .05));
	Mirrors[0]->SetRelativeLocation(FRVCarModel::ToUE(-.05, 1.473 + C.Lift, .547));
	Mirrors[1]->SetRelativeLocation(Model.SideLensAt);
	for (int32 i = 0; i < 2; ++i)
	{
		USpotLightComponent* L = i ? HeadRight : HeadLeft;
		L->SetRelativeLocation(FRVCarModel::ToUE((i ? -.63 : .63) * C.Width, .72 + C.Lift * .6, C.Length + .27));
		L->SetRelativeRotation(FRotator(-4.f - 2.f * C.Lift, i ? 2.f : -2.f, 0));
	}
	BonnetHeight = Model.HeightAt(C.Length - .95);
	for (const auto& M : Moving) if (const FTransform* At = Model.Spots.Find(M.Key)) M.Value->SetRelativeTransform(*At);
	Hands.Reset();
	Shade->SetRelativeScale3D(FVector(C.Length / 1.98, C.Width / .89, 1));
	UE_LOG(LogTemp, Display, TEXT("Redline: %s ready in %.0f ms"), *C.Name, (FPlatformTime::Seconds() - T0) * 1000);
}

void ARVCar::DressCar(const FRVBuild& Build)
{
	Worn = Build;
	if (!PlateView)
	{
		PlateView = NewObject<UTextureRenderTarget2D>(this);
		PlateView->ClearColor = FLinearColor::White;
		PlateView->RenderTargetFormat = RTF_RGBA8_SRGB;
		PlateView->bAutoGenerateMips = true;
		PlateView->InitAutoFormat(640, 144);
	}
	if (Build.Vinyls() && !VinylView) VinylView = RVVinyl::Sheet(this, true);
	FactoryBody.Reset();
	for(double& V:DentSeen) V=-1;
	Model.Dress(Build, this, PartList(), PlateView, VinylView);
	Model.Collect(Kept);
	for (int32 i = 0; i < 2 && i < MirrorViews.Num(); ++i) if (Model.Lens[i]) Model.Lens[i]->SetTextureParameterValue(TEXT("Map"), MirrorViews[i]);
	ShownGear.Reset();
	bLiveLens = false;
	Tune = FRVTune(Build);
	Shell->SetRelativeLocation(FVector(0, 0, -Tune.Drop * 100));
	if (FColor* Beam = BeamColour(Build)) { HeadLeft->SetLightColor(*Beam); HeadRight->SetLightColor(*Beam); }
	PlateDraws = 3;
}

FColor* ARVCar::BeamColour(const FRVBuild& Build) const
{
	static FColor Beams[] = {FColor(255, 241, 214), FColor(255, 205, 140), FColor(255, 250, 238), FColor(205, 230, 255), FColor(255, 228, 96)};
	return &Beams[FMath::Clamp(Build.Part[RVPart::Lamps], 0, 4)];
}

// The plate is drawn a few times over: the first text drawn in a new size can come out empty.
void ARVCar::DrawPlate()
{
	if (PlateDraws <= 0 || !PlateView) return;
	--PlateDraws;
	PaintPlate(PlateView, Worn.Plate.IsEmpty() ? Spec().Plate : Worn.Plate);
	if (Worn.Vinyls()) RVVinyl::Paint(this, VinylView, Worn, Model.BodySize, PlateFont, PlateFace);
}

void ARVCar::PaintPlate(UTextureRenderTarget2D* Onto, const FString& Number)
{
	if (!Onto) return;
	if (!PlateFont)
	{
		PlateFont = NewObject<UFont>(this);
		PlateFont->FontCacheType = EFontCacheType::Runtime;
		PlateFace = MakeShared<FStandaloneCompositeFont>(NAME_None, FPaths::ConvertRelativePathToFull(FPaths::ProjectContentDir() / TEXT("Data/UI/Roboto-Bold.ttf")), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	}
	UCanvas* Canvas = nullptr;
	FVector2D Size;
	FDrawToRenderTargetContext Context;
	UKismetRenderingLibrary::BeginDrawCanvasToRenderTarget(this, Onto, Canvas, Size, Context);
	if (!Canvas) return;
	auto Fill = [&](float X, float Y, float W, float H, const FLinearColor& Colour)
	{
		FCanvasTileItem Tile(FVector2D(X, Y), FVector2D(W, H), Colour);
		Canvas->DrawItem(Tile);
	};
	Fill(0, 0, 640, 144, FLinearColor(FColor(0xff, 0xfc, 0xef)));
	Fill(0, 0, 47, 144, FLinearColor(FColor(0x14, 0x4d, 0x88)));
	auto Write = [&](const FString& Text, float X, float Y, float Points, const FLinearColor& Colour, float Widest)
	{
		FCanvasTextItem Item(FVector2D(X, Y), FText::FromString(Text), FSlateFontInfo(PlateFace, Points), Colour);
		Item.Font = PlateFont;
		Item.bCentreX = Item.bCentreY = true;
		// Long plates are squeezed to fit, as on the real thing.
		const float Wide = Text.Len() * Points * .8f;
		if (Wide > Widest) Item.Scale = FVector2D(Widest / Wide, 1);
		Canvas->DrawItem(Item);
	};
	Write(TEXT("IND"), 24, 108, 14, FLinearColor::White, 40);
	Write(Number, 344, 74, 70, FLinearColor(FColor(0x10, 0x14, 0x1c)), 565);
	UKismetRenderingLibrary::EndDrawCanvasToRenderTarget(this, Context);
	Onto->UpdateResourceImmediate(false); // fills the smaller copies used from further away
}

void ARVCar::PickCar(int32 Step)
{
	const int32 Num = FRVFleet::Get().Cars.Num();
	if (!Num) return;
	// Only the player's own: all of them in Sandbox.
	int32 To1 = FRVFleet::Get().Find(Profile.Current);
	do To1 = (To1 + Step + Num) % Num; while (!Profile.Owns(FRVFleet::Get().Car(To1)));
	if (Profile.Garaged() == 1 && FRVProfile::bShop) Message(TEXT("Your only car so far. The dealer is under Career"));
	Profile.Current = FRVFleet::Get().Car(To1).Id;
	Profile.Save();
	if (To1 != CarIndex) LoadCar(To1);
	P = RVDrive::Start(TitleS(), CarIndex, Tune);
	Wound();
}

TArray<int32> ARVCar::TabRows() const
{
	TArray<int32> Rows;
	const FRVFleet& F = FRVFleet::Get();
	if (F.Tabs.IsValidIndex(GarageTab)) for (const int32 R : F.Tabs[GarageTab].Rows) if (!Spec().Hidden.Contains(R)) { Rows.Add(R); if (R == RVPart::Paint) Rows.Add(RVPart::Livery); }
	// An empty layer has nothing to set but its shape; words need a shape that shows them. Not every box has six gears.
	const FRVVinyl& V = Draft.Vinyl[FMath::Clamp(VinylLayer, 0, RVVinyl::Layers - 1)];
	Rows.RemoveAll([&](int32 R) { return (RVRow::IsVinyl(R) && R > RVPart::Shape && !V.Shape) || (R == RVPart::Words && V.Shape != RVVinyl::WordsShape()) || (R == RVPart::Gear6 && RVDrive::Gears(CarIndex) < 6); });
	// The words come right after the shape.
	if (Rows.Remove(int32(RVPart::Words))) Rows.Insert(int32(RVPart::Words), Rows.Find(int32(RVPart::Shape)) + 1);
	// Parts won from rivals or bought at the dealer, once there are any.
	if (Rows.Contains(int32(RVPart::Motor))) for (int32 g = 1; g <= RVGift::List().Num(); ++g) if (Profile.HasGift(g)) { Rows.Add(RVPart::Gift); break; }
	return Rows;
}

int32 ARVCar::ActiveRow() const
{
	const TArray<int32> Rows = TabRows();
	return Rows.IsValidIndex(GarageRow) ? Rows[GarageRow] : 0;
}

void ARVCar::OpenGarage()
{
	if (!Studio) Studio = GetWorld()->SpawnActor<ARVStudio>();
	Studio->Open(true);
	if (World.IsValid()) World->SetIndoors(true);
	Screen = ERVScreen::Garage;
	Draft = Profile.BuildOf(Spec().Id);
	OpenWorks();
	GarageTab = GarageRow = 0;
	bTyping = bInside = false;
	Orbit = 0;
	View.Reset(); From.Reset();
	RevRpm = 910;
	Look();
}

void ARVCar::CloseGarage(bool bFit)
{
	bSwapping = bTestFit = false; Fit = 1; Pose.Reset();
	for (int32 i = 0; i < Wheels.Num() && i < Model.Wheels.Num(); ++i) Wheels[i]->SetRelativeLocation(Model.Wheels[i].Position);
	if (!(Worn == Draft) && bFit) DressCar(Draft);
	if (bFit)
	{
		const int32 Price = Profile.Quote(Spec().Id, Draft);
		if (const FString Why = Profile.Blocked(Draft); Price && !Why.IsEmpty()) { Message(Why + TEXT(". It is in Career, Workshop")); return; }
		if (!Profile.Fit(Spec().Id, Draft)) { Message(FString::Printf(TEXT("You need %s more"), *Money(Price - Profile.Coins))); return; }
		if (Price) Message(TEXT("Parts fitted"));
	}
	else if (!(Worn == Profile.BuildOf(Spec().Id))) DressCar(Profile.BuildOf(Spec().Id));
	if (Studio) Studio->Open(false);
	if (World.IsValid()) World->SetIndoors(false);
	if(ReturnShop>=0){const int32 Stop=ReturnShop; ReturnShop=-1; StartRoam(Stop); return;}
	ToTitle();
	const TArray<FRVMenuRow> Rows = MenuRows();
	for (int32 i = 0; i < Rows.Num(); ++i) if (Rows[i].Id == ERVRow::Garage) MenuIndex = i;
}

// Swings the garage camera to the part being looked at.
void ARVCar::Look()
{
	const FRVFleet& F = FRVFleet::Get();
	const int32 Row = ActiveRow();
	const int32 Where = Draft.Vinyl[FMath::Clamp(VinylLayer, 0, RVVinyl::Layers - 1)].Place;
	const FString Want = !bWholeCar && RVRow::IsVinyl(Row) ? FString(Where == 3 ? TEXT("above") : Where == 2 ? TEXT("sideR") : TEXT("side")) : !bWholeCar && Row >= RVPart::Swap ? FString(RVRow::Of(Row).Focus) : Row == RVPart::Gift && !bWholeCar ? FString(TEXT("wheel")) : bWholeCar || !F.Focus.IsValidIndex(Row) ? FString(TEXT("full")) : F.Focus[Row];
	const TArray<double>* Shot = Spec().Shots.Find(Want);
	if (!Shot || Want == View) return;
	// The last three: how far the bonnet, the gearbox stand and the front wheels are out.
	To = *Shot;
	To.SetNum(6);
	To.Append({Want == TEXT("engine") ? 1.0 : 0.0, Want == TEXT("trans") ? 1.0 : 0.0, Want == TEXT("brake") || Want == TEXT("shock") ? 1.0 : 0.0});
	From = Pose.Num() == 9 && !View.IsEmpty() ? Pose : To;
	From[3] += Orbit; From[3] = To[3] + FMath::UnwindDegrees(From[3] - To[3]);
	Orbit = 0;
	View = Want;
	Swing = 0;
}

bool ARVCar::Changed() const { return !(Draft == Profile.BuildOf(Spec().Id)); }

// The bay, engine, gearbox and springs are only read when a car first comes in.
void ARVCar::OpenWorks()
{
	if (!Model.LoadWorks(this)) return;
	DressCar(Draft);
}

// Parts you can watch being swapped lift out, change, and drop back in (garage.mjs).
void ARVCar::FitPart(int32 Row)
{
	static const int32 Watched[] = {RVPart::Rims, RVPart::Motor, RVPart::Turbo, RVPart::Box, RVPart::Springs, RVPart::Brakes, RVPart::RimTint, RVPart::Swap};
	bool bWatch = false;
	for (const int32 W : Watched) bWatch |= Row == W;
	if (!bWatch || bWholeCar) { bSwapping = false; Fit = 1; DressCar(Draft); return; }
	// Picking again half-way keeps the part in the air.
	if (!bSwapping || Fit > .5) Fit = FMath::Min(Fit < 1 ? 1 - Fit : 0, .5);
	bSwapping = true;
	FitRow = Row;
}

namespace { double Smooth(double X) { X = FMath::Clamp(X, 0.0, 1.0); return X * X * (3 - 2 * X); } }

void ARVCar::PoseWheel(int32 i)
{
	if (Pose.Num() < 9) return;
	const FVector At = Model.Wheels[i].Position;
	const bool bFront = At.X > 0;
	const double Side = Model.Wheels[i].bLeft ? 1 : -1, Out = Smooth(Pose[8]);
	const double Swap = View == TEXT("wheel") || View == TEXT("shock") || View == TEXT("brake") ? Pulse() : 0;
	// The wheel comes off its hub and spins; the disc follows part of the way out.
	const double X = i < 4 ? (bFront ? Out * 1.32 : 0) + Swap * .197 : bFront ? Out * .314 : 0;
	Wheels[i]->SetRelativeLocation(At + FVector(0, -Side * X * 100, 0));
	const double Roll = i < 4 ? Swap * 3.24 + RotorTurn * .04 * (View == TEXT("wheel") ? 1 : 0) : View == TEXT("brake") ? RotorTurn * .12 : 0;
	Wheels[i]->SetRelativeRotation(Tune.Stand(bFront, Model.Wheels[i].bLeft) * FQuat(FVector::RightVector, Roll));
}

double ARVCar::Pulse() const { const double S = FMath::Sin(UE_PI * Fit); return Fit >= 1 ? 0 : S * S; }

void ARVCar::WorksVisuals(float Dt, bool bShow)
{
	const bool bOpen = bShow && Pose.Num() >= 9;
	const double Hood = bOpen ? Smooth(Pose[6]) : 0, Box = bOpen ? Smooth(Pose[7]) : 0, Pull = bOpen ? Smooth(Pose[8]) : 0;
	auto Turn = [](double X) { return FTransform(RVPack::ToUE(FQuat(FVector(1, 0, 0), X))); };
	if (const FTransform* At = Model.Spots.Find(TEXT("lid"))) Moving[TEXT("lid")]->SetRelativeTransform(Turn(Model.LidOpen * Hood) * *At);
	if (!bOpen)
	{
		for (const TCHAR* Name : {TEXT("well"), TEXT("motor"), TEXT("blower"), TEXT("rotor"), TEXT("rotor2"), TEXT("lining"), TEXT("stand"), TEXT("gearbox"), TEXT("strut"), TEXT("strut2")})
			if (Moving[Name]->IsVisible()) Moving[Name]->SetVisibility(false);
		return;
	}
	if (bSwapping)
	{
		const double Was = Fit;
		Fit = FMath::Min(1.0, Fit + Dt / .7);
		if (Was < .5 && Fit >= .5) { DressCar(Draft); Synth.Knock(1); }
		if (Fit >= 1) { bSwapping = false; if (FitRow == RVPart::Motor || FitRow == RVPart::Turbo || FitRow == RVPart::Swap) RevGas = 1; }
	}
	const double Swap = Pulse(), Now = GetWorld()->GetRealTimeSeconds();
	const bool bBay = Hood > .002;
	for (const TCHAR* Name : {TEXT("well"), TEXT("motor"), TEXT("blower")}) Moving[Name]->SetVisibility(bBay);
	Moving[TEXT("lining")]->SetVisibility(bBay && Model.LidOpen > -2);
	// The engine shivers as it runs, harder with the revs. The turbo's wheel spins up with them.
	const double Shiver = .0011 + .0022 * RevGas, Beat = Now * 6.2832 * (8 + RevRpm / 500);
	const bool bMotor = View == TEXT("engine") && FitRow != RVPart::Turbo, bTurbo = View == TEXT("engine") && FitRow == RVPart::Turbo;
	const double LiftM = bMotor || FitRow < 0 ? Swap : Swap * .15, LiftT = bTurbo ? Swap : Swap * .15;
	Moving[TEXT("motor")]->SetRelativeLocationAndRotation(FRVCarModel::ToUE(FMath::Sin(Beat) * Shiver, LiftM * .34 + FMath::Sin(Beat * 1.31) * Shiver * .6, 0), FRotator(LiftM * 9, LiftM * 14, FMath::Sin(Beat * .5) * Shiver * 160));
	Moving[TEXT("blower")]->SetRelativeLocationAndRotation(FRVCarModel::ToUE(0, LiftT * .3, 0), FRotator(0, -LiftT * 16, 0));
	RotorTurn = FMath::Fmod(RotorTurn + Dt * (9 + 46 * FMath::Max(0.0, (RevRpm - 900) / 5500) + 30 * LiftT), 6.283185 * 100);
	const TArray<FTransform>& Rotors = Model.Rotors[FMath::Clamp(Worn.Part[RVPart::Turbo], 0, 2)];
	for (int32 i = 0; i < 2; ++i)
	{
		UProceduralMeshComponent* R = Moving[i ? TEXT("rotor2") : TEXT("rotor")];
		R->SetVisibility(bBay && Rotors.IsValidIndex(i));
		if (Rotors.IsValidIndex(i)) R->SetRelativeTransform(FTransform(FRVCarModel::TurnZ(RotorTurn * (i ? -1 : 1))) * Rotors[i] * FTransform(FRotator(0, -LiftT * 16, 0), FVector(0, 0, LiftT * 30)));
	}
	// The gearbox rolls out on its stand, shafts turning.
	const bool bBox = Box > .005;
	Moving[TEXT("stand")]->SetVisibility(bBox); Moving[TEXT("gearbox")]->SetVisibility(bBox);
	Moving[TEXT("stand")]->SetRelativeLocation(FRVCarModel::ToUE(Box * 1.99, 0, .475));
	Moving[TEXT("gearbox")]->SetRelativeTransform(FTransform(RVPack::ToUE(FQuat(FVector(0, 1, 0), -.51 * (1 - Box) + Swap * .9 + FMath::Sin(Now * .5) * .12)), FRVCarModel::ToUE(0, .516 + Swap * .24, 0)));
	// Springs: they squash and stretch as the new ones go in.
	static const double Tall[] = {1, .93, .864, 1.134};
	const bool bSprings = Pull > .002;
	const double Height = Tall[FMath::Clamp(Worn.Part[RVPart::Springs], 0, 3)] * (1 - .28 * (View == TEXT("shock") ? Swap : 0)) * (1 + (View == TEXT("shock") ? .03 * FMath::Sin(Now * 3.2) : 0));
	for (int32 k = 0; k < 2; ++k)
	{
		UProceduralMeshComponent* S = Moving[k ? TEXT("strut2") : TEXT("strut")];
		S->SetVisibility(bSprings);
		const FVector Wheel = Model.Wheels.Num() ? [&]() { for (const auto& W : Model.Wheels) if (W.Position.X > 0 && W.bLeft == (k == 0)) return W.Position; return Model.Wheels[0].Position; }() : FVector::ZeroVector;
		S->SetRelativeLocation(FVector(Wheel.X, (k ? 1 : -1) * (76.6 + 32.6 * Pull), Wheel.Z));
		S->SetRelativeScale3D(FVector(1, 1, Height));
	}
}

void ARVCar::GarageView(float Dt)
{
	if (To.Num() != 9) return;
	Swing = FMath::Min(1.0, Swing + Dt / .76);
	const double E = Swing * Swing * (3 - 2 * Swing);
	Pose.SetNum(9);
	for (int32 i = 0; i < 9; ++i) Pose[i] = FMath::Lerp(From[i], To[i], E);
	const double A = FMath::DegreesToRadians(Pose[3] + Orbit), B = FMath::DegreesToRadians(Pose[4]);
	const bool bClose = View == TEXT("dashboard") || View == TEXT("lever");
	const double Dist = Pose[5] * .5 / FMath::Tan(FMath::DegreesToRadians(16.5)) * (bClose ? .56 : .64);
	const FVector Middle = GetActorLocation() + FRVCarModel::ToUE(Pose[0], Pose[1], Pose[2]);
	FVector Eye = Middle + FRVCarModel::ToUE(Dist * FMath::Sin(A) * FMath::Cos(B), Dist * FMath::Sin(B), Dist * FMath::Cos(A) * FMath::Cos(B));
	const FRotator Facing = (Middle - Eye).Rotation();
	// The menu covers the left of the screen, so the car sits right of the middle.
	constexpr double Tall = 49;
	const double Aside = Dist * 100 * FMath::Tan(FMath::DegreesToRadians(Tall / 2)) * (16.0 / 9) * .33;
	Eye -= FRotationMatrix(Facing).GetUnitAxis(EAxis::Y) * Aside;
	ChaseCamera->SetWorldLocationAndRotation(Eye, Facing);
	ChaseCamera->SetFieldOfView((float)WideFov(Tall));
}

// Drift points with a chain that grows while the slide goes on. A crash loses the lot (score.mjs).
void ARVCar::UpdateScore(double Dt, bool bCrash)
{
	const double Speed = FMath::Sqrt(P.V * P.V + P.Lat * P.Lat), Now = GetWorld()->GetRealTimeSeconds();
	auto Clear = [&]() { Score.Points = 0; Score.Chain = 1; Score.Slide = 0; Score.Side = Score.Flips = 0; };
	auto Note = [&](const FString& Head, const FString& Tail, bool bGood) { Score.Head = Head; Score.Tail = Tail; Score.bGood = bGood; Score.Until = Now + 2.2; };
	if (bCrash)
	{
		Score.Clean = 0; CleanRun = 0;
		if (Score.Points > 40) Note(TEXT("DRIFT LOST"), TEXT("Crashed"), false);
		Clear();
		Score.Quiet = 9;
		return;
	}
	if (P.Slip > .14 && Speed > 4 && (P.Skid || P.Drift > .12 || P.Lat * P.Lat > 5))
	{
		Score.Quiet = 0; Score.Slide += Dt;
		Score.Points += FMath::Min(.9, P.Slip) * Speed * Dt * 27;
		// Swinging straight from one side to the other is worth extra.
		const int32 Side = P.Lat > 0 ? 1 : -1;
		if (P.Slip > .2) { if (Score.Side && Side != Score.Side) Score.Flips++; Score.Side = Side; }
		Score.Chain = FMath::Min(8.0, 1 + Score.Slide * .42 + Score.Flips * .5);
	}
	else Score.Quiet += Dt;
	if (Score.Points > 0 && Score.Quiet > 1.7)
	{
		const int32 Total = FMath::RoundToInt(Score.Points * Score.Chain);
		if (Total >= 60)
		{
			const bool bBest = Total > Profile.BestDrift;
			if (bBest) { Profile.BestDrift = Total; Profile.Save(); }
			const TCHAR* Rank = Total >= 6000 ? TEXT("LEGENDARY") : Total >= 3000 ? TEXT("INSANE") : Total >= 1500 ? TEXT("GREAT DRIFT") : Total >= 600 ? TEXT("NICE DRIFT") : TEXT("DRIFT");
			Note(FString::Printf(TEXT("%s  %d"), Rank, Total), Pays() ? TEXT("+") + Money(Earn(RVCareer::DriftPay(Total), TEXT("Drifts"))) : bBest ? FString(TEXT("New best")) : FString::Printf(TEXT("Best   %d"), Profile.BestDrift), true);
			DriftSum += Total;
			if (Pays()) { Gain(FMath::Min(20, Total / 150)); Work(RVCareer::EGoal::Drift, Total); JudgeDaily(false); }
		}
		Clear();
	}
	// Every kilometre without a scratch pays a little.
	Score.Clean += Speed * Dt;
	if (Score.Clean > 1000)
	{
		Score.Clean -= 1000; ++CleanRun;
		Message(Pays() ? TEXT("Clean kilometre   +") + Money(Earn(RVCareer::CleanPay, TEXT("Clean kilometres"))) : FString(TEXT("Clean kilometre")));
		if (Pays()) { Gain(5); Work(RVCareer::EGoal::CleanKm, 1); JudgeDaily(false); }
	}
}

// ---- the wardrobe: the driver stands in front of the car, in the garage

void ARVCar::OpenWardrobe()
{
	if (!Studio) Studio = GetWorld()->SpawnActor<ARVStudio>();
	Studio->Open(true);
	if (World.IsValid()) World->SetIndoors(true);
	Screen = ERVScreen::Wardrobe;
	LookBefore = Profile.Look;
	LookTab = MenuIndex = 0;
	bInside = false;
	Orbit = 0;
	LookPose.Reset();
}

void ARVCar::CloseWardrobe(bool bKeep)
{
	if (!bKeep) { Profile.Look = LookBefore; DressDriver(); }
	Profile.Save();
	if (Studio) Studio->Open(false);
	if (World.IsValid()) World->SetIndoors(false);
	if(ReturnShop>=0){const int32 Stop=ReturnShop; ReturnShop=-1; StartRoam(Stop); return;}
	ToTitle();
	const TArray<FRVMenuRow> Rows = MenuRows();
	for (int32 i = 0; i < Rows.Num(); ++i) if (Rows[i].Id == ERVRow::Driver) MenuIndex = i;
}

void ARVCar::StepLook(int32 Id, int32 Step)
{
	const FRVLookRow& R = RVLook::List()[Id];
	const int32 Num = R.Names.Num();
	Profile.Look.Add(R.Key, (RVLook::Value(Profile.Look, Id) + Step + Num) % Num);
	DressDriver();
}

void ARVCar::ShuffleLook()
{
	for (const FRVLookRow& R : RVLook::List()) Profile.Look.Add(R.Key, FMath::RandHelper(R.Names.Num()));
	DressDriver();
}

void ARVCar::WardrobeView(float Dt)
{
	// How high to look, from how far, and from which side: the whole outfit, the head, the face.
	static const double Shots[][3] = {{.93, 4.7, .42}, {1.6, 1.75, .5}, {1.645, 1.3, .22}};
	const double* Shot = Shots[FMath::Clamp(LookTab, 0, 2)];
	const double Want[] = {Shot[0] - (Person.IsWoman() && LookTab ? .055 : 0), Shot[1], Shot[2]};
	if (LookPose.Num() != 3) LookPose = {Want[0], Want[1], Want[2]};
	for (int32 i = 0; i < 3; ++i) LookPose[i] = Follow(LookPose[i], Want[i], 6, Dt);
	const double A = LookPose[2] + FMath::DegreesToRadians(Orbit), D = LookPose[1];
	const FVector Middle = Driver->GetComponentLocation() + FRVCarModel::ToUE(0, LookPose[0], 0);
	FVector Eye = Middle + FRVCarModel::ToUE(D * FMath::Sin(A), D * .06, D * FMath::Cos(A));
	const FRotator Facing = (Middle - Eye).Rotation();
	constexpr double Tall = 30;
	Eye -= FRotationMatrix(Facing).GetUnitAxis(EAxis::Y) * D * 100 * FMath::Tan(FMath::DegreesToRadians(Tall / 2)) * (16.0 / 9) * .3;
	ChaseCamera->SetWorldLocationAndRotation(Eye, Facing);
	ChaseCamera->SetFieldOfView((float)WideFov(Tall));
}

void ARVCar::DressDriver()
{
	Person.Wear(Profile.Look, this, Driver, DriverHead);
	PersonKept.Reset();
	Person.Collect(PersonKept);
}
