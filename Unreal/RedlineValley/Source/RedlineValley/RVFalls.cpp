// Waterfalls with a clear pool beside the road, and the mirrored picture they and the garage floor show.
#include "RVWorld.h"
#include "RVMesh.h"
#include "RVTrack.h"
#include "Camera/CameraComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace RV;

// The best cut banks for a fall: a lay-by whose back wall is the cliff it comes down.
void ARVWorld::FindFalls()
{
	const FRVTrack& T = FRVTrack::Get();
	int32 Made = 0;
	for (double Want = 1000; Want < T.Length() - 500 && Made < 6; Want += 2300)
	{
		double Best = 1e9;
		FPad Pick{};
		for (double S = Want - 850; S < Want + 850; S += 10)
		{
			if (S < 300 || S > T.Length() - 200 || FMath::Abs(S - T.Spot()) < 110) continue;
			if (Pads.ContainsByPredicate([&](const FPad& P) { return FMath::Abs(P.S - S) < 62; })) continue;
			double Turn = 0;
			for (double Q = -20; Q <= 20; Q += 10) Turn = FMath::Max(Turn, FMath::Abs(Wrap(T.Angle(S + Q) - T.Angle(S))));
			for (int32 Side = -1; Side <= 1; Side += 2)
			{
				const double High = Rise(S, Side);
				if (High < 4.5) continue;
				const FVector2D C = T.At(S);
				const double A = T.Angle(S), X = C.X + FMath::Cos(A) * 14 * Side, Z = C.Y - FMath::Sin(A) * 14 * Side;
				if (Foreign(X, Z, S, 27)) continue;
				const double Cost = FMath::Abs(High - 9) + Turn * 30 + FMath::Abs(T.Grade(S)) * 60 + FMath::Abs(S - Want) * .003;
				if (Cost < Best) { Best = Cost; Pick = {S, C.X, C.Y, A, T.Height(S), T.Grade(S), Side, Falls, 10.5, 13.2}; }
			}
		}
		if (Best < 20) { Pads.Add(Pick); ++Made; UE_LOG(LogTemp, Display, TEXT("Redline: waterfall at %.0f m, side %d, cost %.1f"), Pick.S, Pick.Side, Best); }
	}
}

void ARVWorld::BuildFalls()
{
	Pools.Reset();
	FRandomStream R(909);
	for (const FPad& Pad : Pads)
	{
		if (Pad.Kind != Falls) continue;
		const double CA = FMath::Cos(Pad.A), SA = FMath::Sin(Pad.A);
		auto At = [&](double Along, double Out, double Up) { return ToUE(Pad.X + SA * Along + CA * Out * Pad.Side, Pad.Y + Up, Pad.Z + CA * Along - SA * Out * Pad.Side); };
		auto Land = [&](double Along, double Out) { return GroundAt(Pad.X + SA * Along + CA * Out * Pad.Side, Pad.Z + CA * Along - SA * Out * Pad.Side, 0) - Pad.Y; };
		constexpr double MidOut = 10.1, Long = 6.6, Deep = 3.0;
		// Level water; the lay-by follows the road's slope, so the bank is a little higher at one end.
		const double Water = -.35 + FMath::Abs(Pad.Slope) * Long + .1;
		const FVector Origin = At(0, MidOut, Water);
		FRVMeshBuilder Pool;
		constexpr int32 Around = 40, Rings = 5;
		auto Reach = [&](double A) { return .93 + .1 * FMath::Sin(A * 3 + Pad.S) + .06 * FMath::Sin(A * 5 + 1.7 * Pad.S); };
		for (int32 r = 0; r <= Rings; ++r) for (int32 a = 0; a < Around; ++a)
		{
			const double Q = UE_TWO_PI * a / Around, K = double(r) / Rings * Reach(Q);
			Pool.AddRaw(At(FMath::Cos(Q) * Long * K, MidOut + FMath::Sin(Q) * Deep * K, Water) - Origin, FVector::UpVector, 1 - float(r) / Rings, 0, 0, 1);
		}
		for (int32 r = 0; r < Rings; ++r) for (int32 a = 0; a < Around; ++a)
		{
			const int32 b = (a + 1) % Around;
			Pool.QuadAuto(r * Around + a, r * Around + b, (r + 1) * Around + b, (r + 1) * Around + a);
		}
		// The fall leaves the lip and swings clear of the rock on its way down.
		const double Lip = FMath::Clamp(Land(0, 18.2) + .1, 3.2, 10.0);
		FRVMeshBuilder Sheet;
		constexpr int32 Down = 14, Wide = 8;
		for (int32 Layer = 0; Layer < 2; ++Layer)
		{
			const int32 First = Sheet.V.Num();
			const double Half = Layer ? .75 : 1.35, Off = Layer ? -.28 : 0;
			for (int32 d = 0; d <= Down; ++d) for (int32 w = 0; w <= Wide; ++w)
			{
				const double K = double(d) / Down, Side = double(w) / Wide * 2 - 1;
				const double Out = 18.0 - 5.7 * FMath::Pow(K, .62) + Off - .22 * (1 - Side * Side), Up = FMath::Lerp(Lip, Water, FMath::Pow(K, 1.55));
				Sheet.AddRaw(At(Side * Half * (1 + .3 * K) + .16 * FMath::Sin(K * 7 + Layer * 2), Out, Up) - Origin, FVector::UpVector, 1, 1, 1, 1);
				Sheet.UV.Add(FVector2D(double(w) / Wide + Layer * 3.7, K * Lip / 3));
				Sheet.Shine.Add(FVector2D(K, Layer));
			}
			for (int32 d = 0; d < Down; ++d) for (int32 w = 0; w < Wide; ++w)
			{
				const int32 i = First + d * (Wide + 1) + w;
				Sheet.Quad(i, i + 1, i + Wide + 2, i + Wide + 1, At(0, 0, 0) - At(0, 5, 0));
			}
		}
		const FVector Hit = At(0, 12.35, Water);
		UMaterialInstanceDynamic* Mat = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Water")), this);
		Mat->SetVectorParameterValue(TEXT("Impact"), FLinearColor(Hit.X / 100, Hit.Y / 100, 0, 0));
		NewPiece(Origin, false, {{&Pool, Mat}});
		UStaticMeshComponent* Surface = Pieces.Last();
		UMaterialInstanceDynamic* Foam = UMaterialInstanceDynamic::Create(RVMaterials::Get(TEXT("M_RV_Falls")), this);
		NewPiece(Origin, false, {{&Sheet, Foam}});
		Pools.Add({Origin, Hit, Pad.S, Surface, Mat, Foam});

		// Rocks around the water, a cliff behind it.
		for (int32 i = 0; i < 34; ++i)
		{
			const double Q = UE_TWO_PI * (i + R.FRand() * .7) / 34, K = Reach(Q) * (1.03 + .06 * R.FRand());
			const bool bFront = FMath::Sin(Q) < -.3;
			const float Size = (bFront ? .42f : .6f) + R.FRand() * (bFront ? .3f : .6f);
			const FString Name = i % 3 ? FString::Printf(TEXT("rock_moss_set_02_%d"), R.RandHelper(7)) : FString(TEXT("boulder_01_0"));
			Plant(*Name, At(FMath::Cos(Q) * Long * K, MidOut + FMath::Sin(Q) * Deep * K, Water - (i % 3 ? .12 : .34) * Size), R.FRand() * 360, i % 3 ? Size : Size * .75f);
		}
		const FVector Face = (At(0, 0, 0) - At(0, 5, 0)).GetSafeNormal2D();
		const float Yaw = FMath::RadiansToDegrees(FMath::Atan2(Face.Y, Face.X)) + 90;
		for (const double Along : {-8.4, -4.4, 4.6, 8.8}) Plant(TEXT("rock_face_02_0"), At(Along, 16.4 + R.FRand(), FMath::Min(Land(Along, 18.5), Lip) - 5.4), Yaw + R.FRandRange(-16, 16), 1.05f + R.FRand() * .4f);
		Plant(TEXT("mountainside_0"), At(.4, 17.7, Lip - 8.4), Yaw, .8f);
		static const TCHAR* Green[] = {TEXT("fern_02_0"), TEXT("fern_02_1"), TEXT("nettle_plant_0"), TEXT("pachira_aquatica_01_0")};
		for (int32 i = 0; i < 30; ++i)
		{
			const double Q = UE_PI * (R.FRand() * 1.3 - .15), K = 1.16 + .25 * R.FRand();
			const double Along = FMath::Cos(Q) * Long * K, Out = MidOut + FMath::Abs(FMath::Sin(Q)) * Deep * K;
			Plant(Green[R.RandHelper(4)], At(Along, Out, Land(Along, Out) - .05), R.FRand() * 360, .7f + R.FRand() * .8f);
		}
	}
}

const ARVWorld::FPool* ARVWorld::NearPool(const FVector& Eye, double& Far) const
{
	const FPool* Best = nullptr;
	Far = 1e9;
	for (const FPool& P : Pools) if (const double D = FVector::Dist(P.Hit, Eye) / 100; D < Far) { Far = D; Best = &P; }
	return Best;
}

// Draws the scene from under the surface, the way a flat mirror shows it. The picture comes out swapped
// left to right; the materials turn it back.
void ARVWorld::Reflect(const UCameraComponent* Eye, double PlaneZ, UPrimitiveComponent* Surface, UMaterialInstanceDynamic* Mat, int32 Tall)
{
	if (!Twin)
	{
		Twin = NewObject<USceneCaptureComponent2D>(this);
		Twin->SetupAttachment(Root);
		Twin->SetUsingAbsoluteLocation(true);
		Twin->SetUsingAbsoluteRotation(true);
		Twin->CaptureSource = ESceneCaptureSource::SCS_SceneColorHDRNoAlpha;
		Twin->bCaptureEveryFrame = Twin->bCaptureOnMovement = false;
		Twin->MaxViewDistanceOverride = 45000.f;
		Twin->LODDistanceFactor = 3;
		Twin->ShowFlags.SetAmbientOcclusion(false);
		Twin->ShowFlags.SetScreenSpaceReflections(false);
		Twin->ShowFlags.SetAntiAliasing(false);
		Twin->ShowFlags.SetMotionBlur(false);
		Twin->ShowFlags.SetBloom(false);
		Twin->ShowFlags.SetContactShadows(false);
		Twin->ShowFlags.SetVolumetricFog(false);
		Twin->RegisterComponent();
	}
	const float Aspect = FMath::Max(1.f, Eye->AspectRatio);
	const FIntPoint Size(FMath::RoundToInt(Tall * Aspect), Tall);
	if (!TwinView || TwinView->SizeX != Size.X || TwinView->SizeY != Size.Y)
	{
		TwinView = NewObject<UTextureRenderTarget2D>(this);
		TwinView->RenderTargetFormat = RTF_RGBA16f;
		TwinView->bAutoGenerateMips = true;
		TwinView->ClearColor = FLinearColor::Black;
		TwinView->InitAutoFormat(Size.X, Size.Y);
		Twin->TextureTarget = TwinView;
	}
	const FVector At = Eye->GetComponentLocation(), F = Eye->GetForwardVector(), U = Eye->GetUpVector();
	if (At.Z < PlaneZ + 5) return;
	Twin->SetWorldLocationAndRotation(FVector(At.X, At.Y, 2 * PlaneZ - At.Z), FRotationMatrix::MakeFromXZ(FVector(F.X, F.Y, -F.Z), FVector(U.X, U.Y, -U.Z)).ToQuat());
	Twin->FOVAngle = Eye->FieldOfView;
	Twin->HiddenComponents.Reset();
	Twin->HiddenComponents.Add(Surface);
	Mat->SetTextureParameterValue(TEXT("Mirror"), TwinView);
	Mat->SetScalarParameterValue(TEXT("Planar"), 1);
	Twin->CaptureScene();
}

void ARVWorld::DrawFalls(const UCameraComponent* Eye, int32 Detail)
{
	double Far;
	const FPool* Pool = NearPool(Eye->GetComponentLocation(), Far);
	if (!Pool || Far > 260 || !Pool->Surface) return;
	const FLinearColor Lit = RainLight();
	Pool->Foam->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R, Lit.G, Lit.B, 1));
	Pool->Mat->SetVectorParameterValue(TEXT("Lit"), FLinearColor(Lit.R, Lit.G, Lit.B, 1));
	const bool bMirror = Detail > 0 && Far < 70 && Pool->Surface->WasRecentlyRendered(.15f);
	if (bMirror) Reflect(Eye, Pool->At.Z, Pool->Surface, Pool->Mat, Detail > 1 ? 540 : 360);
	else Pool->Mat->SetScalarParameterValue(TEXT("Planar"), 0);
}
