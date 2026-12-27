#include "RVEffects.h"
#include "RVCarModel.h"
#include "RVMesh.h"
#include "RVWorld.h"
#include "ProceduralMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

ARVEffects::ARVEffects() : Dice(4711)
{
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent = Root;
	auto Part = [this](const TCHAR* Name, int32 Order)
	{
		UProceduralMeshComponent* M = CreateDefaultSubobject<UProceduralMeshComponent>(Name);
		M->SetupAttachment(Root);
		M->SetUsingAbsoluteLocation(true);
		M->SetUsingAbsoluteRotation(true);
		M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		M->SetCastShadow(false);
		M->SetTranslucentSortPriority(Order);
		return M;
	};
	Skids = Part(TEXT("Skids"), -2); Smoke = Part(TEXT("Smoke"), 1); Fire = Part(TEXT("Fire"), 2);
	Flash = CreateDefaultSubobject<UPointLightComponent>(TEXT("Flash"));
	Flash->SetupAttachment(Root);
	Flash->SetUsingAbsoluteLocation(true);
	Flash->SetIntensityUnits(ELightUnits::Lumens);
	Flash->LightColor = FColor(255, 150, 60);
	Flash->AttenuationRadius = 550;
	Flash->SetCastShadows(false);
	Flash->SetVisibility(false);
}

void ARVEffects::Clear()
{
	Puffs.Reset(); Flames.Reset(); Marks.Reset();
	MarkAt = 0; bMarks = true; Glare = 0;
	for (FCarFx& C : Cars) C = FCarFx();
}

void ARVEffects::Puff(const FVector& At, const FVector& Way, float Life, float Size, float Grow, float Thick, const FLinearColor& Tint)
{
	if (Puffs.Num() >= MaxPuffs) return;
	Puffs.Add({At, Way, 0, Life, Size, Grow, Thick, Dice.FRand(), Tint});
}

void ARVEffects::Mist(const FVector& At, float Dt)
{
	Wetting += Dt * 9;
	for (; Wetting > 1; Wetting -= 1) Puff(At + FVector(Dice.FRandRange(-90, 90), Dice.FRandRange(-90, 90), 15), FVector(Dice.FRandRange(-50, 50), Dice.FRandRange(-50, 50), Dice.FRandRange(40, 110)), Dice.FRandRange(1.4f, 2.6f), 45, 130, .13f, FLinearColor::White);
}

void ARVEffects::Splash(const FTransform& Ground, double Speed, float Dt)
{
	const float Hard = float(FMath::Clamp((Speed - 2) / 16, 0.0, 1.0));
	Wetting += Dt * (20 + 70 * Hard);
	for (; Wetting > 1; Wetting -= 1)
	{
		const float Side = Dice.FRand() < .5f ? 1.f : -1.f;
		Puff(Ground.TransformPosition(FVector(Dice.FRand() < .6f ? 130 : -130, Side * 82, 12)), Ground.TransformVectorNoScale(FVector(Speed * Dice.FRandRange(30, 62), Side * Dice.FRandRange(110, 260) * (.4f + Hard), Dice.FRandRange(90, 300) * (.35f + .65f * Hard))),
			Dice.FRandRange(.4f, .85f), 12, 70 + 60 * Hard, .16f + .2f * Hard, FLinearColor(1, 1, 1));
	}
}

void ARVEffects::Kick(const FVector& At, int32 Num)
{
	for (int32 i = 0; i < Num; ++i) Puff(At + FVector(Dice.FRandRange(-40, 40), Dice.FRandRange(-40, 40), 12), FVector(Dice.FRandRange(-120, 120), Dice.FRandRange(-120, 120), Dice.FRandRange(40, 130)), Dice.FRandRange(.6f, 1.2f), 14, 90, .2f, FLinearColor(.66f, .55f, .45f));
}

void ARVEffects::Crackle(int32 Slot, int32 Pops)
{
	FCarFx& C = Cars[Slot];
	if (C.Pops > 0) return;
	C.Pops = Pops; C.Next = 0; C.Force = 1;
}

float ARVEffects::Run(int32 Slot, const FRVCarState& P, const FRVCarModel& Model, const FTransform& Ground, const FTransform& Shell, bool bHideFlames, float Dt)
{
	FCarFx& C = Cars[Slot];
	const double Speed = FMath::Sqrt(P.V * P.V + P.Lat * P.Lat);
	C.Tips = Model.Tips; C.Shell = Shell; C.bHide = bHideFlames;

	// ---- tyres: smoke and marks from whichever wheels slide
	const FVector Forward = Ground.GetUnitAxis(EAxis::X), Right = Ground.GetUnitAxis(EAxis::Y);
	const FVector Moving = Forward * P.V * 100 - Right * P.Lat * 100;
	const double Slide = FMath::Clamp((P.Slip - .12) * 3.2, 0.0, 1.0) * FMath::Clamp((Speed - 3) / 6, 0.0, 1.0);
	const double Locked = P.bHandbrake ? FMath::Clamp((Speed - 2) / 7, 0.0, 1.0) : 0;
	// The driven wheels spin; which they are depends on the car.
	const int32 Way = RVDrive::Layout(P.Car, P.Tune);
	const double Spun = FMath::Max(P.Burn, FMath::Clamp((P.WheelSlip - .25) * 1.2, 0.0, .8));
	const double Rear = FMath::Max3(Slide, Locked, Way == 1 ? 0 : Spun), Front = Way == 2 ? 0 : Spun, Most = FMath::Max(Rear, Front);
	const double Dry = 1 - .9 * FMath::Min(1.0, P.Wet * 1.4);
	const bool bOff = FMath::Abs(P.Side) > 4.7;
	for (int32 i = 0; i < 4 && i < Model.Wheels.Num(); ++i)
	{
		const FVector Hub = Model.Wheels[i].Position;
		const bool bRear = Hub.X < 0;
		const double Grip = bRear ? Rear : FMath::Max(Slide * .55, Front);
		// The road is raised a little in the middle, more than the car's own height knows of.
		const double Crown = 3.5 * FMath::Max(0.0, 1 - FMath::Abs(P.Side + Hub.Y / 100 * FMath::Cos(P.Yaw)) / 4.9);
		const FVector At = Ground.TransformPosition(FVector(Hub.X, Hub.Y, 2.4 + Crown));
		if (Grip > .12 && !bOff)
		{
			const FVector Step = At - C.Last[i];
			const double Far = Step.Size();
			const bool bFresh = !C.bDown[i] || Far > 400;
			if (bFresh || Far > 22)
			{
				const FVector Side = FVector::CrossProduct(FVector::UpVector, bFresh ? FVector(Moving.GetSafeNormal() + Forward * .01).GetSafeNormal() : Step / Far) * 9.5;
				C.Along[i] = bFresh ? 0 : C.Along[i] + float(Far);
				const FMark M{At - Side, At + Side, Clock, float(FMath::Min(1.0, Grip * 1.15) * (.35 + .65 * Dry)), C.Along[i], bFresh};
				if (Marks.Num() < MaxMarks) Marks.Add(M); else Marks[MarkAt] = M;
				MarkAt = (MarkAt + 1) % MaxMarks;
				C.Last[i] = At; C.bDown[i] = true; bMarks = true;
			}
		}
		else C.bDown[i] = false;
	}
	C.Owed = Most > .16 && !bOff ? C.Owed + Dt * Most * Dry * 58 : 0;
	while (C.Owed > 1)
	{
		C.Owed -= 1;
		const int32 W = 2 + int32(Dice.FRand() * 2) % 2;
		int32 Which = -1, Seen = 0;
		const bool bAhead = Front > .16 && Dice.FRand() * (Front + Rear) < Front;
		for (int32 i = 0; i < 4 && i < Model.Wheels.Num(); ++i) if (Model.Wheels[i].Position.X < 0 != bAhead && Seen++ == W - 2) Which = i;
		if (Which < 0) break;
		const FVector Hub = Model.Wheels[Which].Position;
		const FVector At = Ground.TransformPosition(FVector(Hub.X - 22, Hub.Y + Dice.FRandRange(-9, 9), 14)) - Moving * Dt * Dice.FRand();
		Puff(At, Moving * .16 + Right * Dice.FRandRange(-60, 60) + FVector(0, 0, Dice.FRandRange(35, 95)) - Forward * (P.Burn * 130), Dice.FRandRange(.9f, 1.9f), 24, float(105 + 110 * Most), float((.16 + .3 * Most) * Dry), FLinearColor(1, 1, 1));
	}
	// Red dust off the verge.
	C.Dust = bOff && Speed > 5 ? C.Dust + Dt * FMath::Min(1.0, Speed / 16) * 30 * Dry : 0;
	while (C.Dust > 1)
	{
		C.Dust -= 1;
		Puff(Ground.TransformPosition(FVector(-140, Dice.FRandRange(-70, 70), 12)), Moving * .2 + FVector(0, 0, Dice.FRandRange(20, 70)), Dice.FRandRange(.9f, 1.7f), 26, 150, .2f, FLinearColor(.72f, .5f, .36f));
	}

	// ---- exhaust: only a tuned engine burns fuel in its pipes
	const FRVTune& Fit = P.Tune;
	const bool bElectric = RVDrive::Spec(P).Voice == TEXT("electric");
	const double Heat = bElectric ? 0 : .34 * Fit.Motor + .3 * Fit.Turbo + .2 * Fit.Box + (Fit.Pipe > 0 ? .16 : 0), Rev = P.Rpm / 6400;
	C.Rest = FMath::Max(0.0, C.Rest - Dt);
	C.GasHigh = P.Gas > .55 ? FMath::Min(1.0, C.GasHigh + Dt * 1.6) : FMath::Max(0.0, C.GasHigh - Dt * 2.2);
	auto Light = [&](int32 Most, double Force)
	{
		if (Heat < .1 || C.Pops > 0 || C.Rest > 0 || C.Tips.Num() == 0) return;
		C.Pops = FMath::Clamp(FMath::RoundToInt(Most * FMath::Min(1.0, .45 + Heat * .5)), 1, 9);
		C.Force = float(FMath::Min(1.25, (.55 + .5 * Heat) * Force));
		C.Next = 0;
		if (FApp::IsUnattended()) UE_LOG(LogTemp, Display, TEXT("Redline: exhaust %d fires %d times, gear %d to %d, %.0f km/h, gas %.2f"), Slot, C.Pops, C.Gear, P.Gear, P.V * 3.6, P.Gas);
	};
	const bool bUp = P.Gear > C.Gear && C.Gear > 0, bDown = P.Gear < C.Gear && P.Gear > 0;
	if (bUp && Rev > .5) Light(3, 1);
	if (bDown && Rev > .38) Light(4, .85);
	// Lifting off at high revs: about a second of crackle. Planting it again gives one bark.
	if (P.Gas > .6 && Rev > .5) C.bArmed = true;
	if (C.bArmed && P.Gas < .3 && P.Shift <= 0) { C.bArmed = false; if (Rev > .42 && C.GasHigh > .25) Light(9, .9); }
	if (P.Gas > .85 && C.GasHigh < .12 && Rev > .45) Light(1, .8);
	C.Gear = P.Gear;
	float Bang = 0;
	if (C.Pops > 0 && (C.Next -= Dt) <= 0)
	{
		--C.Pops;
		// Uneven gaps are what makes it sound like fire and not a drum.
		C.Next = Dice.FRandRange(.055f, .16f);
		if (C.Pops == 0) C.Rest = .35;
		Bang = C.Force * Dice.FRandRange(.6f, 1.f);
		for (int32 t = 0; t < C.Tips.Num(); ++t) if (C.Tips.Num() < 3 || Dice.FRand() < .7f || t == 0) Flames.Add({Slot, t, 0, float(Dice.FRandRange(.08f, .15f)), float(Bang * Dice.FRandRange(.8f, 1.15f)), Dice.FRand()});
		Glare = FMath::Max(Glare, Bang);
		GlareAt = Shell.TransformPosition(C.Tips[0] + FVector(-45, 0, 6));
		if (Dice.FRand() < .5f) Puff(Shell.TransformPosition(C.Tips[Dice.RandHelper(C.Tips.Num())] - FVector(25, 0, 0)), Moving * .55 - Forward * 120 + FVector(0, 0, 30), .7f, 9, 60, .13f, FLinearColor(.35f, .34f, .34f));
	}
	return Bang;
}

void ARVEffects::Draw(ARVWorld* World, const FVector& Eye, float Dt)
{
	if (!SmokeMat)
	{
		SmokeMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Puff")), this);
		SkidMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Skid")), this);
		FireMat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Flame")), this);
	}
	Clock += Dt;
	auto& V=Vertices; auto& N=Normals;
	auto& UV=TexCoords; auto& Two=ExtraCoords;
	auto& C=Colours; auto& T=Indices;
	const TArray<FVector2D> None;
	auto Quad = [&](const FVector& Mid, const FVector& X, const FVector& Y, const FVector2D& Extra, const FColor& Tint)
	{
		const int32 F = V.Num();
		V.Append({Mid - X - Y, Mid + X - Y, Mid + X + Y, Mid - X + Y});
		UV.Append({FVector2D(0, 0), FVector2D(1, 0), FVector2D(1, 1), FVector2D(0, 1)});
		for (int32 k = 0; k < 4; ++k) { N.Add(FVector::UpVector); Two.Add(Extra); C.Add(Tint); }
		T.Append({F, F + 1, F + 2, F, F + 2, F + 3});
	};
	auto Send = [&](UProceduralMeshComponent* M, UMaterialInterface* Mat)
	{
		M->SetVisibility(V.Num() > 0);
		if (V.Num() == 0) return;
		// Reuse the index buffer and scene proxy. Pad unused quads with
		// degenerate triangles so changes in spray count need no rebuild.
		const auto* Existing=M->GetProcMeshSection(0);
		const int32 Old=Existing ? Existing->ProcVertexBuffer.Num() : 0;
		const int32 Size=FMath::Max(Old,((V.Num()+63)/64)*64);
		while(V.Num()<Size) Quad(V[0],FVector::ZeroVector,FVector::ZeroVector,FVector2D::ZeroVector,FColor::Transparent);
		if (Old==Size)
			M->UpdateMeshSection(0,V,N,UV,Two,None,None,C,TArray<FProcMeshTangent>());
		else M->CreateMeshSection(0, V, T, N, UV, Two, None, None, C, TArray<FProcMeshTangent>(), false);
		if (M->GetMaterial(0) != Mat) M->SetMaterial(0, Mat);
		V.Reset(); N.Reset(); UV.Reset(); Two.Reset(); C.Reset(); T.Reset();
	};

	// ---- smoke, farthest first
	for (FPuff& P : Puffs)
	{
		P.Age += Dt;
		P.At += P.Way * Dt;
		P.Way *= FMath::Exp(-1.9f * Dt);
		P.Way.Z += 14 * Dt;
	}
	Puffs.RemoveAll([](const FPuff& P) { return P.Age >= P.Life; });
	Puffs.Sort([&](const FPuff& A, const FPuff& B) { return FVector::DistSquared(A.At, Eye) > FVector::DistSquared(B.At, Eye); });
	for (const FPuff& P : Puffs)
	{
		const float K = P.Age / P.Life, Size = P.Size + P.Grow * FMath::Sqrt(K), Turn = P.Seed * 6.28f + P.Age * (P.Seed - .5f) * 1.6f;
		const FVector To = (P.At - Eye).GetSafeNormal(), X = FVector::CrossProduct(FVector::UpVector, To).GetSafeNormal(), Y = FVector::CrossProduct(To, X);
		const float Thick = P.Thick * FMath::Min(1.f, P.Age * 14) * FMath::Pow(1 - K, 1.3f);
		FColor Tint = P.Tint.ToFColor(false);
		Tint.A = uint8(FMath::Clamp(Thick, 0.f, 1.f) * 255);
		Quad(P.At - Eye, (X * FMath::Cos(Turn) + Y * FMath::Sin(Turn)) * Size, (Y * FMath::Cos(Turn) - X * FMath::Sin(Turn)) * Size, FVector2D(P.Seed, P.Age), Tint);
	}
	Smoke->SetWorldLocation(Eye);
	if (World) { FLinearColor L = World->RainLight(); SmokeMat->SetVectorParameterValue(TEXT("Lit"), FLinearColor(L.R, L.G, L.B, 1) * 1.15f); }
	Send(Smoke, SmokeMat);

	// ---- flames
	for (FFlame& F : Flames) F.Age += Dt;
	Flames.RemoveAll([](const FFlame& F) { return F.Age >= F.Life; });
	for (const FFlame& F : Flames)
	{
		const FCarFx& Car = Cars[F.Slot];
		if (Car.bHide || !Car.Tips.IsValidIndex(F.Tip)) continue;
		const FVector Tip = Car.Shell.TransformPosition(Car.Tips[F.Tip]), Back = -Car.Shell.GetUnitAxis(EAxis::X);
		const float K = F.Age / F.Life, Long = F.Size * (34 + 34 * FMath::Sqrt(K)), Wide = F.Size * (11 + 7 * K);
		const FVector To = (Tip - Eye).GetSafeNormal();
		const FVector Across = FVector::CrossProduct(Back, To).GetSafeNormal();
		const float End = float(FMath::Abs(FVector::DotProduct(Back, To))); // seen from straight behind it is a round burst
		const FColor Part(uint8(K * 255), uint8(F.Seed * 255), 0, uint8(255 * FMath::Lerp(1.f, .45f, End)));
		Quad(Tip + Back * (Long - 3) - Eye, Across * Wide, Back * Long, FVector2D(0, 0), Part);
		const FVector X = FVector::CrossProduct(FVector::UpVector, To).GetSafeNormal(), Y = FVector::CrossProduct(To, X);
		Quad(Tip + Back * Long * .5f - Eye, X * Wide * 1.9f, Y * Wide * 1.9f, FVector2D(1, 0), FColor(Part.R, Part.G, 0, uint8(60 + 195 * End)));
	}
	Fire->SetWorldLocation(Eye);
	Send(Fire, FireMat);
	Glare *= FMath::Exp(-16 * Dt);
	Flash->SetVisibility(Glare > .06f);
	if (Glare > .06f) { Flash->SetWorldLocation(GlareAt); Flash->SetIntensity(480 * Glare); }

	// ---- marks on the road, rebuilt only when there is a new one
	SkidMat->SetScalarParameterValue(TEXT("Clock"), Clock);
	if (!bMarks) return;
	bMarks = false;
	if (Marks.Num()) Anchor = Marks.Last().A;
	const int32 Num = Marks.Num(), First = Num < MaxMarks ? 0 : MarkAt;
	// Four wheels write in turn, so each mark looks back for the one its own wheel left before.
	for (int32 i = 0; i < Num; ++i)
	{
		const FMark& M = Marks[(First + i) % Num];
		if (M.bStart || Clock - M.Born > 40) continue;
		for (int32 b = i - 1; b >= 0 && b > i - 12; --b)
		{
			const FMark& L = Marks[(First + b) % Num];
			if (L.Along >= M.Along || M.Along - L.Along > 400 || !FMath::IsNearlyEqual(double(M.Along - L.Along), FVector::Dist((L.A + L.B) / 2, (M.A + M.B) / 2), 1.5)) continue;
			const int32 F = V.Num();
			V.Append({L.A - Anchor, L.B - Anchor, M.B - Anchor, M.A - Anchor});
			UV.Append({FVector2D(0, L.Along / 100), FVector2D(1, L.Along / 100), FVector2D(1, M.Along / 100), FVector2D(0, M.Along / 100)});
			for (int32 k = 0; k < 4; ++k) { const FMark& Q = k < 2 ? L : M; N.Add(FVector::UpVector); Two.Add(FVector2D(Q.Born, 0)); C.Add(FColor(255, 255, 255, uint8(255 * (Q.bStart ? 0.f : Q.Dark)))); }
			T.Append({F, F + 1, F + 2, F, F + 2, F + 3});
			break;
		}
	}
	Skids->SetWorldLocation(Anchor);
	UE_LOG(LogTemp, Verbose, TEXT("Redline: %d marks, %d drawn"), Num, V.Num() / 4);
	Send(Skids, SkidMat);
}
