#include "RVTraffic.h"
#include "RVContact.h"
#include "RVWorld.h"
#include "RVTrack.h"
#include "RVMesh.h"
#include "RVHazards.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace RV;

namespace
{
	constexpr double Span = 1540;       // the stretch of road that has traffic on it, centred on the player
	constexpr float NearTo = 6000;      // cm: the full shapes up to here, plain ones beyond
	constexpr double Shoulder = .33;    // the ground of a lay-by lies this far under the road
}

bool ARVTraffic::FSolid::IsHere() const { return !Set || Set == RVHazards::Live(); }

ARVTraffic::ARVTraffic()
{
	Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Root->SetMobility(EComponentMobility::Movable);
	RootComponent = Root;
}

// ---- shapes

ARVTraffic::FShape ARVTraffic::Load(const RVPack::FFile& File, const RVPack::FValues& Sections, const FVector2D& Patch, const RVPack::FValues* Away, float AwaySize)
{
	static const TMap<FString, ECoat> Names = {{TEXT("paint"), ECoat::Paint}, {TEXT("glass"), ECoat::Glass}, {TEXT("surface"), ECoat::Surface}, {TEXT("picture"), ECoat::Picture}, {TEXT("brake"), ECoat::Brake}, {TEXT("head"), ECoat::Head}, {TEXT("glow"), ECoat::Glow},
		{TEXT("plaster"), ECoat::Plaster}, {TEXT("laterite"), ECoat::Laterite}, {TEXT("tile"), ECoat::Tile}, {TEXT("tin"), ECoat::Tin}, {TEXT("concrete"), ECoat::Concrete}, {TEXT("window"), ECoat::Window}};
	FShape Out;
	TArray<FRVMeshBuilder> Builders;
	RVPack::FValues Both = Sections; // the full shape, then the plain one for far away
	if (Away) Both.Append(*Away);
	Builders.Reserve(Both.Num() + 1);
	int32 Full = 0;
	for (int32 e = 0; e < Both.Num(); ++e)
	{
		const auto& E = Both[e];
		if (e == Sections.Num()) Full = Builders.Num();
		const RVPack::FObj O = E->AsObject();
		const ECoat* Coat = Names.Find(O->GetStringField(TEXT("kind")));
		if (!Coat) continue;
		FRVMeshBuilder& B = Builders.AddDefaulted_GetRef();
		File.Shape(O, B.V, B.N);
		File.Corners(O, B.T);
		const TArrayView<const uint8> Rgb = File.Get<uint8>(O, TEXT("rgb")), Shine = File.Get<uint8>(O, TEXT("shine"));
		const TArrayView<const float> Uv = File.Get<float>(O, TEXT("uv"));
		for (int32 i = 0; i < B.V.Num(); ++i)
		{
			B.C.Add(Rgb.IsValidIndex(i * 4 + 2) ? FColor(Rgb[i * 4], Rgb[i * 4 + 1], Rgb[i * 4 + 2]) : FColor::White);
			B.Shine.Add(Shine.IsValidIndex(i * 2 + 1) ? FVector2D(Shine[i * 2] / 255.0, Shine[i * 2 + 1] / 255.0) : FVector2D(0, .6));
			if (Uv.IsValidIndex(i * 2 + 1)) B.UV.Add(FVector2D(Uv[i * 2], Uv[i * 2 + 1]));
		}
		Out.Coats.Add(*Coat);
	}
	if (!Patch.IsZero())
	{
		// The dark patch under a vehicle.
		FRVMeshBuilder& B = Builders.AddDefaulted_GetRef();
		for (int32 i = 0; i < 4; ++i)
		{
			const double A = i == 1 || i == 2 ? 1 : 0, C = i > 1 ? 1 : 0;
			B.Add(FVector((A - .5) * 262 * Patch.X, (C - .5) * 280 * Patch.Y, 4), FVector::UpVector, FLinearColor::White);
			B.UV.Add(FVector2D(C, A));
		}
		B.QuadAuto(0, 1, 2, 3);
		Out.Coats.Add(ECoat::Shade);
	}
	TArray<TPair<FRVMeshBuilder*, UMaterialInterface*>> List;
	for (int32 i = 0; i < Builders.Num(); ++i)
	{
		UMaterialInterface* M = Plain;
		switch (Out.Coats[i])
		{
		case ECoat::Paint: M = RVMaterials::Paint(); break;
		case ECoat::Glass: M = Pane; break;
		case ECoat::Picture: M = Signs; break;
		case ECoat::Glow: M = Bulb; break;
		case ECoat::Shade: M = Shade; break;
		case ECoat::Plaster: M = RVMaterials::Get(TEXT("MI_Plaster")); break;
		case ECoat::Laterite: M = RVMaterials::Get(TEXT("MI_Laterite")); break;
		case ECoat::Tile: M = RVMaterials::Get(TEXT("MI_Tile")); break;
		case ECoat::Tin: M = RVMaterials::Get(TEXT("MI_Tin")); break;
		case ECoat::Concrete: M = RVMaterials::Get(TEXT("MI_Plaster")); break;
		case ECoat::Window: M = Windows; break;
		default: break;
		}
		List.Emplace(&Builders[i], M);
	}
	Out.Mesh = List.Num() ? FRVMeshBuilder::Bake(this, List, Full, AwaySize) : nullptr;
	if (Out.Mesh) Held.Add(Out.Mesh);
	return Out;
}

UStaticMeshComponent* ARVTraffic::Put(USceneComponent* Parent, const FShape& Shape, const FTransform& At, bool bShadow, float From, float To, const TMap<ECoat, UMaterialInterface*>& Own)
{
	if (!Shape.Mesh) return nullptr;
	UStaticMeshComponent* M = NewObject<UStaticMeshComponent>(this);
	M->SetupAttachment(Parent);
	M->SetMobility(EComponentMobility::Movable);
	M->SetRelativeTransform(At);
	M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	M->SetStaticMesh(Shape.Mesh);
	for (int32 i = 0; i < Shape.Coats.Num(); ++i) if (UMaterialInterface* const* Coat = Own.Find(Shape.Coats[i])) M->SetMaterial(i, *Coat);
	M->SetCastShadow(bShadow);
	M->bCastContactShadow = false;
	M->MinDrawDistance = From;
	M->SetCullDistance(To);
	M->RegisterComponent();
	Parts.Add(M);
	return M;
}

void ARVTraffic::PutProp(const FString& Name, const FTransform& At, float Near, float Far, int32 Set)
{
	const FProp* P = Props.Find(Name);
	if (!P) return;
	UStaticMeshComponent* Both[] = {Put(Root, P->Near, At, true, 0, Near), Put(Root, P->Far, At, false, Near, Far)};
	if (Set) for (UStaticMeshComponent* M : Both) if (M) Herds.Emplace(M, Set);
}

void ARVTraffic::Park(int32 Kind, const FTransform& At, const FLinearColor& Colour)
{
	const FKind& K = Kinds[Kind];
	UMaterialInstanceDynamic* Coat = RVMaterials::Make(RVMaterials::Paint(), this, Colour * .8f, 0, .3f);
	UMaterialInstanceDynamic* Lamp = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor(1, .05f, .03f), 0, .2f);
	UMaterialInstanceDynamic* Beam = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, .1f);
	Held.Append({Coat, Lamp, Beam});
	const TMap<ECoat, UMaterialInterface*> Own = {{ECoat::Paint, Coat}, {ECoat::Brake, Lamp}, {ECoat::Head, Beam}};
	Put(Root, K.Near, At, true, 0, NearTo, Own);
	Put(Root, K.Far, At, false, NearTo, 40000, Own);
	for (const FAxle& W : K.Wheels) Put(Root, W.At.Y < 0 || K.bSmall ? K.Left : K.Right, FTransform(W.At) * At, true, 0, NearTo);
}

void ARVTraffic::Build(ARVWorld* InWorld)
{
	World = InWorld;
	const double T0 = FPlatformTime::Seconds();
	RVPack::FFile File;
	FString Error;
	if (!File.Open(TEXT("traffic"), Error)) { UE_LOG(LogTemp, Warning, TEXT("Redline: %s"), *Error); return; }

	Plain = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, 0);
	Pane = RVMaterials::Make(RVMaterials::Glass(), this, FLinearColor(.012f, .017f, .02f), 0, .05f);
	Pane->SetScalarParameterValue(TEXT("Opacity"), .5f);
	Bulb = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, .3f);
	Signs = RVMaterials::Make(RVMaterials::Picture(), this, FLinearColor(.85f, .85f, .85f), 0, .5f);
	Shade = RVMaterials::Get(TEXT("M_RV_Shade"));
	{
		const TArrayView<const uint8> Png = File.Get<uint8>(File.Root, TEXT("image"));
		if (UTexture2D* T = FImageUtils::ImportBufferAsTexture2D(TArray<uint8>(Png.GetData(), Png.Num()))) { Held.Add(T); Signs->SetTextureParameterValue(TEXT("Map"), T); }
	}
	File.Root->TryGetNumberField(TEXT("steps"), Steps);
	for (const auto& E : File.Root->GetArrayField(TEXT("vehicles")))
	{
		const RVPack::FObj O = E->AsObject();
		FKind K;
		K.Name = O->GetStringField(TEXT("name"));
		K.Wide = O->GetArrayField(TEXT("half"))[0]->AsNumber(); K.Long = O->GetArrayField(TEXT("half"))[1]->AsNumber();
		K.Radius = O->GetNumberField(TEXT("radius"));
		K.bSmall = K.Name == TEXT("bike") || K.Name == TEXT("scooter");
		K.bHeavy = K.Name == TEXT("bus") || K.Name == TEXT("truck");
		K.Beam = RVPack::ToUE(RVPack::Point(O->GetArrayField(TEXT("beams"))));
		K.FrontZ = -99; K.RearZ = 99;
		for (const auto& W : O->GetArrayField(TEXT("wheels")))
		{
			const RVPack::FValues& A = W->AsArray();
			const FVector At = RVPack::Point(A);
			K.Wheels.Add({RVPack::ToUE(At), At.Z > 0});
			K.FrontZ = FMath::Max(K.FrontZ, At.Z); K.RearZ = FMath::Min(K.RearZ, At.Z);
		}
		for (const auto& C : O->GetArrayField(TEXT("paint"))) { const FVector P = RVPack::Point(C->AsArray()); K.Paints.Add(FLinearColor(P.X, P.Y, P.Z)); }
		const FVector2D Patch = K.bSmall ? FVector2D(K.Long * .9, .42) : FVector2D(K.Long, K.Wide);
		K.Near = Load(File, O->GetArrayField(TEXT("near")), Patch);
		K.Far = Load(File, O->GetArrayField(TEXT("far")), Patch);
		K.Left = Load(File, O->GetArrayField(TEXT("wheelL")));
		K.Right = Load(File, O->GetArrayField(TEXT("wheelR")));
		Kinds.Add(MoveTemp(K));
	}
	for (const auto& E : File.Root->GetObjectField(TEXT("props"))->Values)
	{
		const RVPack::FObj O = E.Value->AsObject();
		Props.Add(FString(E.Key), {Load(File, O->GetArrayField(TEXT("near"))), Load(File, O->GetArrayField(TEXT("far")))});
	}
	BuildFleet();
	BuildLife();
	BuildTown();
	if (FRVTrack::Get().Town>0) BuildServices();
	UE_LOG(LogTemp, Display, TEXT("Redline: traffic built in %.2f s, %d kinds, %d vehicles, %d lay-bys, %d parts"), FPlatformTime::Seconds() - T0, Kinds.Num(), Fleet.Num(), InWorld->Pads.Num(), Parts.Num());
}

void ARVTraffic::BuildFleet()
{
	// What drives up and what drives down, in order. Fewer vehicles leave out the last ones first.
	static const TCHAR* Up[] = {TEXT("hatch"), TEXT("bus"), TEXT("scooter"), TEXT("sedan"), TEXT("truck"), TEXT("rickshaw"), TEXT("suv"), TEXT("bike"), TEXT("chimni"), TEXT("bhaar"), TEXT("taxi"), TEXT("scooter"), TEXT("pravas")};
	static const TCHAR* Down[] = {TEXT("truck"), TEXT("bike"), TEXT("taxi"), TEXT("hatch"), TEXT("rickshaw"), TEXT("bus"), TEXT("sedan"), TEXT("scooter"), TEXT("gadh"), TEXT("pravas"), TEXT("suv"), TEXT("bike"), TEXT("chimni")};
	// The order in which the thirteen places on the road are filled, so few vehicles are still spread out.
	static const int32 Filled[] = {0, 7, 3, 10, 5, 1, 8, 12, 4, 9, 2, 6, 11};
	FRandomStream R(4711);
	static const TCHAR* City[] = { TEXT("rickshaw"), TEXT("bus"), TEXT("scooter"), TEXT("taxi"), TEXT("hatch"), TEXT("bike"), TEXT("rickshaw"), TEXT("scooter"), TEXT("sedan"), TEXT("bus"), TEXT("rickshaw"), TEXT("bike"), TEXT("hatch"), TEXT("scooter"), TEXT("taxi"), TEXT("suv") };
	for (int32 Side = 0; Side < (FRVTrack::Get().Town>0 ? 3 : 2); ++Side) for (int32 i = 0; i < (Side==2 ? int32(UE_ARRAY_COUNT(City)) : 13); ++i)
	{
		const FString Name = Side==2 ? City[i] : Side ? Down[i] : Up[i];
		const int32 Kind = Kinds.IndexOfByPredicate([&](const FKind& K) { return K.Name == Name; });
		if (Kind < 0) continue;
		const FKind& K = Kinds[Kind];
		FMover F;
		F.Kind = Kind; F.Dir = Side ? -1 : 1; F.Order = i;
		F.Home = F.Lane = F.Dir * (K.bSmall ? 3.2 : K.bHeavy ? 2.45 : 2.25);
		F.Start = Span * (Filled[i%13] + .5) / 13 - Span / 2 + (R.FRand() - .5) * 46;
		F.Cruise = (K.bHeavy ? 8.5 : Name == TEXT("rickshaw") ? 8 : K.bSmall ? 10 : 11.5) + R.FRand() * 3.5;
		F.V = F.Cruise;
		F.Root = NewObject<USceneComponent>(this);
		F.Root->SetupAttachment(Root);
		F.Root->SetMobility(EComponentMobility::Movable);
		F.Root->RegisterComponent();
		Parts.Add(F.Root);
		UMaterialInstanceDynamic* Coat = RVMaterials::Make(RVMaterials::Paint(), this, K.Paints.Num() ? K.Paints[(i + Side * 2) % K.Paints.Num()] * .8f : FLinearColor::White, 0, .3f);
		F.Brake = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor(1, .05f, .03f), 0, .2f);
		F.Head = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, .1f);
		Held.Append({Coat, F.Brake, F.Head});
		const TMap<ECoat, UMaterialInterface*> Own = {{ECoat::Paint, Coat}, {ECoat::Brake, F.Brake}, {ECoat::Head, F.Head}};
		Put(F.Root, K.Near, FTransform::Identity, true, 0, NearTo, Own);
		Put(F.Root, K.Far, FTransform::Identity, false, NearTo, 60000, Own);
		for (const FAxle& W : K.Wheels) F.Wheels.Add(Put(F.Root, W.At.Y < 0 || K.bSmall ? K.Left : K.Right, FTransform(W.At), true, 0, NearTo));
		F.Root->SetVisibility(false, true);
		if(Side==2) {F.bOn=false; Local.Add(F);} else Fleet.Add(F);
	}
	for (int32 i = 0; i < 6; ++i)
	{
		USpotLightComponent* L = NewObject<USpotLightComponent>(this);
		L->SetupAttachment(Root);
		L->SetMobility(EComponentMobility::Movable);
		L->SetIntensityUnits(ELightUnits::Lumens);
		L->Intensity = 1500;
		L->AttenuationRadius = 4500;
		L->InnerConeAngle = 8; L->OuterConeAngle = 32;
		L->LightColor = FColor(255, 236, 200);
		L->SetCastShadows(false);
		L->VolumetricScatteringIntensity = .1f;
		L->SetVisibility(false);
		L->RegisterComponent();
		Beams.Add(L);
	}
}

// ---- lay-bys, people and animals

void ARVTraffic::BuildLife()
{
	ARVWorld* W = World.Get();
	const FRVTrack& T = FRVTrack::Get();
	FRandomStream R(90210);
	auto Kind = [this](const TCHAR* Name) { return Kinds.IndexOfByPredicate([&](const FKind& K) { return K.Name == Name; }); };
	static const TCHAR* Cars[] = {TEXT("chimni"), TEXT("rickshaw"), TEXT("gadh"), TEXT("truck"), TEXT("hatch"), TEXT("pravas"), TEXT("taxi"), TEXT("bus"), TEXT("bhaar"), TEXT("sedan")};
	int32 Stall = 0, Parked = 0;
	for (int32 p = 0; p < W->Pads.Num(); ++p)
	{
		const ARVWorld::FPad& Pad = W->Pads[p];
		if (Pad.Kind == ARVWorld::Falls) continue;
		// A spot in the lay-by: metres along the road and out from its middle, facing Turn away from the road's direction.
		auto Spot = [&](double Along, double Out, double Turn, double Up = 0)
		{
			const double A = Pad.A, X = Pad.X + FMath::Sin(A) * Along + FMath::Cos(A) * Out * Pad.Side, Z = Pad.Z + FMath::Cos(A) * Along - FMath::Sin(A) * Out * Pad.Side;
			return FTransform(FRotator(0, YawDeg(A + Turn), 0), ToUE(X, Pad.Y + Pad.Slope * Along - Shoulder + Up, Z));
		};
		// Facing the road, whichever side this is.
		const double In = -Pad.Side * UE_HALF_PI;
		auto Inside = [](const FTransform& Base, double X, double Y, double Z, double Turn) { return FTransform(FRotator(0, -FMath::RadiansToDegrees(Turn), 0), RVPack::ToUE(X, Y, Z)) * Base; };
		if (Pad.Kind == 2)
		{
			const FTransform Base = Spot(0, 10.6, In, .03);
			PutProp(TEXT("viewpoint"), Base, 12000, 60000);
			PutProp(TEXT("lean_man"), Inside(Base, 3.2, .03, -1.62, UE_PI));
			PutProp(TEXT("lean_woman"), Inside(Base, 2.4, .03, -1.62, UE_PI));
			PutProp(TEXT("sit_woman"), Inside(Base, -2.6, .03, -.9, UE_PI));
			PutProp(TEXT("boy"), Inside(Base, -.8, .03, .4, 1.1));
			PutProp(TEXT("man_tea"), Inside(Base, .3, .03, .7, -1.7));
		}
		else
		{
			const int32 Num = Pad.Kind + 1;
			for (int32 i = 0; i < Num; ++i, ++Stall)
			{
				const FTransform Base = Spot(Num > 1 ? (i ? 4.1 : -4.1) : 0, 10.4, In, .03);
				PutProp(FString::Printf(TEXT("stall%d"), Stall % 7), Base, 9000, 60000);
				PutProp(TEXT("vendor"), Inside(Base, -.7, .03, .28, .1));
				PutProp(Stall % 2 ? TEXT("sit_man") : TEXT("sit_woman"), Inside(Base, -1.95, .03, 2.18, Stall % 2 ? 0 : UE_PI * .06));
				PutProp(Stall % 2 ? TEXT("sit_woman") : TEXT("sit_man"), Inside(Base, 1.6, .03, 2.36, -.1));
				PutProp(TEXT("man_tea"), Inside(Base, -.5, -.02, 3.1, 2.6));
				PutProp(Stall % 3 ? TEXT("woman") : TEXT("boy"), Inside(Base, .35, -.02, 2.85, -2.0));
				if (Stall % 2) PutProp(TEXT("dog"), Inside(Base, 3.4, -.02, 2.7, 1.9));
				UPointLightComponent* L = NewObject<UPointLightComponent>(this);
				L->SetupAttachment(Root);
				L->SetMobility(EComponentMobility::Movable);
				L->SetWorldLocation(Inside(Base, 0, 2.15, 1.3, 0).GetLocation());
				L->SetIntensityUnits(ELightUnits::Lumens);
				L->Intensity = 900; L->AttenuationRadius = 1300; L->SourceRadius = 8;
				L->LightColor = FColor(255, 205, 140);
				L->SetCastShadows(false);
				L->MaxDrawDistance = 30000; L->MaxDistanceFadeRange = 5000;
				L->SetVisibility(false);
				L->RegisterComponent();
				Bulbs.Add(L);
			}
		}
		// Visitors have stopped on both sides of it, the way they were driving.
		const double Free = Pad.Kind == 1 ? 8.8 : 5.9;
		for (int32 End = -1; End <= 1; End += 2)
		{
			const int32 K = Kind(Cars[Parked++ % UE_ARRAY_COUNT(Cars)]);
			if (K < 0 || Free + 2 * Kinds[K].Long > Pad.Long + 1.5) continue;
			const FTransform At = Spot(End * (Free + Kinds[K].Long), 7.6 + Kinds[K].Wide * .4, (Pad.Side > 0 ? 0 : UE_PI) + (R.FRand() - .5) * .16);
			Park(K, At, Kinds[K].Paints.Num() ? Kinds[K].Paints[Parked % Kinds[K].Paints.Num()] : FLinearColor::White);
		}
		if (p % 2 == 0) PutProp(TEXT("cowlie"), Spot(Pad.Long - 3, 12, 2.2 * Pad.Side));
		// Someone strolls along the front.
		FWalker Go{p, p % 3, -Pad.Long * .75, Pad.Long * .75, 6.15, -3 + 5 * R.FRand(), p % 2 ? 1.0 : -1.0, 0, -1, nullptr};
		if (const FProp* Shape = Props.Find(FString::Printf(TEXT("walk%d_0"), Go.Look))) Go.Body = Put(Root, Shape->Near, FTransform::Identity, true, 0, 11000);
		if (Go.Body) Walkers.Add(Go);
	}

	// Cows stand at the edge of the road: slow down for them.
	int32 Herd = 0;
	for (double S = 700; S < T.Length() - 300; S += 1050 + 500 * R.FRand())
	{
		if (T.InTown(S) || FMath::Abs(S - T.Spot()) < 90 || FMath::Abs(T.Bend(S)) > .22 || W->PadAt(S, 0)) continue;
		if (RVHazards::All().ContainsByPredicate([&](const FRVHazard& H) { return FMath::Abs(H.S - S) < 90; })) continue;
		const int32 Side = R.FRand() < .5f ? 1 : -1;
		for (int32 i = 0; i < 1 + Herd % 2; ++i)
		{
			const double At = S + i * 3.4, U = Side * (4.45 + .12 * i), A = T.Angle(At) + (i ? UE_PI : 0) + (R.FRand() - .5) * .3;
			const FVector2D C = T.At(At);
			const double X = C.X + FMath::Cos(T.Angle(At)) * U, Z = C.Y - FMath::Sin(T.Angle(At)) * U;
			PutProp(FString::Printf(TEXT("cow%d"), (Herd + i) % 3), FTransform(FRotator(0, YawDeg(A), 0), ToUE(X, T.Height(At) - .01, Z)));
			Solids.Add({X, Z, A, .33, 1.1, At});
		}
		++Herd;
	}
	// What stands or lies in the lane: solid while its set is on the road.
	for (const FRVHazard& H : RVHazards::All())
	{
		FRandomStream Q(int32(H.Seed) + 3);
		auto Block = [&](double Along, double Out, double Wide, double Long, double Turn)
		{
			const FVector2D C = T.At(H.S + Along);
			const double A = T.Angle(H.S + Along), U = Out * H.Side;
			Solids.Add({C.X + FMath::Cos(A) * U, C.Y - FMath::Sin(A) * U, A + Turn, Wide, Long, H.S + Along, H.Set});
			return FTransform(FRotator(0, YawDeg(A + Turn), 0), ToUE(C.X + FMath::Cos(A) * U, T.Height(H.S + Along) + .035 * (1 - FMath::Abs(U) / 4.9) - .01, C.Y - FMath::Sin(A) * U));
		};
		if (H.Kind == FRVHazard::Slide)
		{
			// Three boxes make a heap that is widest in the middle.
			for (const FVector& K : {FVector(0, H.From + .75, .3), FVector(-.5, H.From + 1.9, .2), FVector(.5, H.From + 1.9, .2)})
				Block(K.X * H.Half, (K.Y + 5.4) / 2, (5.4 - K.Y) / 2, K.Z * H.Half, 0);
		}
		else if (H.Kind == FRVHazard::Tree) Block(-.6, (H.From + .5 + 5.4) / 2, (4.9 - H.From) / 2, 1.0, 0);
		else if (H.Kind == FRVHazard::Cows)
		{
			const int32 Num = 2 + Q.RandHelper(2);
			for (int32 i = 0; i < Num; ++i)
			{
				const bool bLies = i < 2;
				const double Turn = Q.FRandRange(-1.3f, 1.3f) + (i % 2 ? UE_PI : 0);
				PutProp(bLies ? FString(TEXT("cowlie")) : FString::Printf(TEXT("cow%d"), Q.RandHelper(3)), Block(i == 0 ? -2.0 : i == 1 ? .9 : 3.6, i == 1 ? 3.7 : 2.25, bLies ? .48 : .36, bLies ? .95 : 1.1, Turn), 7000, 32000, H.Set);
			}
		}
	}
	// Langurs sit on the walls and watch.
	for (double S = 380; S < T.Length() - 200; S += 620 + 400 * R.FRand())
	{
		const int32 Side = W->IsWall(S, 1) ? 1 : W->IsWall(S, -1) ? -1 : 0;
		if (!Side || T.InTown(S) || W->PadAt(S, 0)) continue;
		const int32 Troop = 1 + R.RandHelper(3);
		for (int32 i = 0; i < Troop; ++i)
		{
			const double At = S + i * (1.1 + R.FRand());
			if (!W->IsWall(At, Side)) continue;
			const FVector2D C = T.At(At);
			const double A = T.Angle(At), U = 5.24 * Side;
			PutProp(TEXT("langur"), FTransform(FRotator(0, YawDeg(A - Side * UE_HALF_PI + (R.FRand() - .5) * 1.1), 0), ToUE(C.X + FMath::Cos(A) * U, T.Height(At) + .63, C.Y - FMath::Sin(A) * U)), 5000, 14000);
		}
	}
	if (const FProp* Kite = Props.Find(TEXT("bird")))
		for (int32 i = 0; i < 9; ++i) if (UStaticMeshComponent* B = Put(Root, Kite->Near, FTransform::Identity, false, 0, 40000)) Birds.Add(B);
}

// ---- driving

void ARVTraffic::Restart(double S)
{
	Decide = 0; HornWait = 3;
	for (FMover& F : Fleet)
	{
		F.S = S + F.Start;
		// Nobody appears on top of the player.
		if (FMath::Abs(F.S - S) < 48) F.S = S + (F.Start < 0 ? -48 : 48);
		F.V = F.Cruise; F.Lane = F.Home; F.bPass = false; F.Stunned = F.Stuck = 0;
		// Testing: -rvmeet=bus stands one ahead in each lane, showing its back and its face.
		static const FString Meet = [] { FString M; FParse::Value(FCommandLine::Get(), TEXT("rvmeet="), M); return M; }();
		if (!Meet.IsEmpty() && Kinds[F.Kind].Name == Meet) { F.S = S + (F.Dir > 0 ? 15 : 13); F.V = F.Cruise = 0; }
	}
}

int32 ARVTraffic::Count() const
{
	int32 N = 0;
	for (const FMover& F : Fleet) N += F.bOn;
	return N;
}

// Who overtakes whom, looked at six times a second.
void ARVTraffic::Plan(const FRVCarState& P, const FRVCarSpec& Car, double PlayerV)
{
	const FRVTrack& T = FRVTrack::Get();
	struct FOther { double S, Lane, W, L, V; int32 Dir, Id; bool bPass; };
	TArray<FOther> All;
	for (int32 i = 0; i < Fleet.Num(); ++i) if (const FMover& F = Fleet[i]; F.bOn) All.Add({F.S, F.Lane, Kinds[F.Kind].Wide, Kinds[F.Kind].Long, F.V, F.Dir, i, F.bPass});
	All.Add({Here, Aside, Car.Width, Car.Length, FMath::Abs(PlayerV), PlayerV < 0 ? -1 : 1, -2, false});
	for (int32 i = 0; i < Fleet.Num(); ++i)
	{
		FMover& F = Fleet[i];
		if (!F.bOn) continue;
		const FKind& K = Kinds[F.Kind];
		const int32 D = F.Dir;
		auto Ahead = [&](const FOther& B) { return (B.S - F.S) * D; };
		double Bend = 0;
		for (const double Q : {6.0, 18.0, 32.0}) Bend = FMath::Max(Bend, FMath::Abs(T.Bend(F.S + Q * D)));
		F.Limit = FMath::Min(F.Cruise, FMath::Sqrt((K.bHeavy ? 62 : 95) / (Bend * 1.05 + .08)) * .62);
		if (F.bPass)
		{
			const FOther* Lead = All.FindByPredicate([&](const FOther& B) { return B.Id == F.Lead; });
			const double To = Lead ? Ahead(*Lead) : -99;
			bool bClear = true, bDanger = false;
			for (const FOther& B : All)
			{
				if (B.Id == i) continue;
				if (FMath::Abs(B.Lane - F.Home) <= B.W + K.Wide + .32 && FMath::Abs(Ahead(B)) <= K.Long + B.L + 3) bClear = false;
				if (B.Dir != D && FMath::Abs(B.Lane - F.PassLane) < B.W + K.Wide + .32 && Ahead(B) > 0 && Ahead(B) < 40) bDanger = true;
			}
			if (bClear && (To < -6 || bDanger || To > 34)) F.bPass = false;
			else if (bDanger && To > 5) F.Limit = 0;
			continue;
		}
		if (T.InTown(F.S) || (Bend > .3 && F.V > 2) || RVHazards::Next(F.S, D, 90, false)) continue;
		const FOther* Lead = nullptr;
		double Dist = 27;
		for (const FOther& B : All) { const double Q = Ahead(B); if (B.Id != i && B.Dir == D && Q > 0 && Q < Dist && FMath::Abs(B.Lane - F.Lane) < K.Wide + B.W + .4) { Lead = &B; Dist = Q; } }
		if (!Lead || Lead->bPass || F.Cruise - Lead->V < 2.1 || Dist < 3.4 || (K.bHeavy && Lead->V > 2)) continue;
		const double Lane = D * (Lead->Lane * D - Lead->W - K.Wide - .73), Seconds = (Dist + 9) / (F.Cruise + 2 - Lead->V) + 1 + (F.V < 3 ? 1.35 : 0);
		if (Seconds > 8 || FMath::Abs(Lane) + K.Wide > 4.7) continue;
		bool bSafe = true;
		for (const FOther& B : All)
		{
			if (B.Id == i || &B == Lead) continue;
			const double Q = Ahead(B), Apart = FMath::Abs(B.Lane - Lane);
			if (B.bPass && FMath::Abs(Q) < 70) bSafe = false;
			else if (B.Dir != D) bSafe &= Q < -8 || Q > (F.Cruise + 2 + B.V) * Seconds + 14 || Apart > B.W + K.Wide + .62;
			else bSafe &= Q < -12 || Q > Dist + 26 || (Apart > B.W + K.Wide + .5 && Q < Dist);
		}
		// Only where the driver can see that far.
		for (double Q = 0; bSafe && Q < Seconds * 16; Q += 14) if (FMath::Abs(T.Bend(F.S + Q * D)) > .34) bSafe = false;
		if (bSafe) { F.bPass = true; F.PassLane = Lane; F.Lead = Lead->Id; }
	}
}

// Both axles stand on the road, so long vehicles swing through bends the way they do.
void ARVTraffic::Place(FMover& F)
{
	const FRVTrack& T = FRVTrack::Get();
	const FKind& K = Kinds[F.Kind];
	auto On = [&](double S)
	{
		const FVector2D C = T.At(S);
		const double A = T.Angle(S);
		return FVector(C.X + FMath::Cos(A) * F.Lane, T.Height(S) + .035 * (1 - FMath::Abs(F.Lane) / 4.9), C.Y - FMath::Sin(A) * F.Lane);
	};
	const FVector Front = On(F.S + F.Dir * K.FrontZ), Rear = On(F.S + F.Dir * K.RearZ), At = Rear + (Front - Rear) * (-K.RearZ / (K.FrontZ - K.RearZ)), Way = Front - Rear;
	F.X = At.X; F.Z = At.Z;
	F.A = FMath::Atan2(Way.X, Way.Z) + F.Turn;
	const double Curve = T.Bend(F.S) / 24 * F.Dir;
	const double Lean = K.bSmall ? FMath::Clamp(FMath::Atan(F.V * F.V * Curve / 9.8), -.6, .6) : -FMath::Clamp(F.V * F.V * Curve * .006, -.05, .05);
	F.Root->SetWorldLocationAndRotation(ToUE(At.X, At.Y, At.Z), FRotator(FMath::RadiansToDegrees(FMath::Atan2(Way.Y, FMath::Sqrt(Way.X * Way.X + Way.Z * Way.Z))), YawDeg(F.A), -FMath::RadiansToDegrees(Lean)));
	const double Steer = -(Curve * (K.FrontZ - K.RearZ) + F.Turn * .5);
	for (int32 i = 0; i < F.Wheels.Num(); ++i)
		if (F.Wheels[i]) F.Wheels[i]->SetRelativeRotation(FQuat(FVector::UpVector, K.Wheels[i].bFront ? Steer : 0) * FQuat(FVector::RightVector, F.Spin));
}

double ARVTraffic::Room(const FRVCarState& P, const FRVCarSpec& Car) const
{
	double Most = 99;
	for (const FMover& F : Fleet)
	{
		if (!F.bOn) continue;
		const double Q = F.S - Here, L = Kinds[F.Kind].Long + Car.Length;
		if (Q < 0 || Q > 70 || FMath::Abs(F.Lane - Aside) > Kinds[F.Kind].Wide + Car.Width + .3) continue;
		Most = FMath::Min(Most, FMath::Max(0.0, (F.Dir > 0 ? F.V : 0) + (Q - L - 6) * .55));
	}
	for (const FSolid& O : Solids)
	{
		const double Q = O.S - Here;
		if (Q < 0 || Q > 40 || !O.IsHere()) continue;
		const FVector2D C = FRVTrack::Get().At(O.S);
		const double A = FRVTrack::Get().Angle(O.S), U = (O.X - C.X) * FMath::Cos(A) - (O.Z - C.Y) * FMath::Sin(A);
		if (FMath::Abs(U - Aside) < O.Wide + Car.Width + .3) Most = FMath::Min(Most, 4 + Q * .4);
	}
	// The self-driver must also brake for local services entering its lane.
	for(const FMover& F:Local)
	{
		if(!F.bOn || !F.Root->IsVisible()) continue;
		const double X=F.X-P.X,Z=F.Z-P.Z;
		const double Q=X*FMath::Sin(P.A)+Z*FMath::Cos(P.A);
		if(Q<0 || Q>40 || FMath::Abs(X*FMath::Cos(P.A)-Z*FMath::Sin(P.A))>Car.Width+Kinds[F.Kind].Wide+.32) continue;
		const double Along=FMath::Cos(F.A-P.A);
		if(Along<-.65) continue;
		Most=FMath::Min(Most,FMath::Max(0.,F.V*Along+(Q-Car.Length-Kinds[F.Kind].Long-5)*.58));
	}
	return CrossingLimit(P.X,P.Z,P.A,Car.Length,Most);
}

// Two boxes that may not pass through each other, as in the race against a friend.
void ARVTraffic::Meet(FRVCarState& P, const FRVCarSpec& Car, float Dt)
{
	// N: the direction in which the player is pushed out. Returns how hard they met, or 0.
	auto Touch = [&](double X, double Z, double A, double V, double W, double L, double& Along, bool& bSide, double& N)
	{
		using namespace RVContact;
		const FBody Self(P.X,P.Z,P.A,Car.Width,Car.Length), Other(X,Z,A,W,L);
		FHit Hit;
		if(!Overlap(Self,Other,Hit)) return -1.;
		Along=(Other.Centre-Self.Centre)|Self.Forward;
		bSide=FMath::Abs(Hit.Normal|Self.Left)>.7071;
		N=(Hit.Normal|(bSide?Self.Left:Self.Forward))>0 ? 1 : -1;
		return Resolve(P,Self,Other.Forward*V,Hit,V==0?1.:.55);
	};
	auto Crash = [&](double Closing, double N, bool bSide, double Along, double VAlong)
	{
		if (Closing > 2.2 && P.Cooldown <= 0)
		{
			RVDrive::Crash(P, Closing, bSide ? -N : 1, Along > 0 ? 1 : -1);
			UE_LOG(LogTemp, Display, TEXT("Redline: touched traffic at %.0f m, side %.1f, %.0f km/h, theirs %.0f, closing %.1f, %s, %s"), P.S, P.Side, P.V * 3.6, VAlong * 3.6, Closing, bSide ? TEXT("sideways") : TEXT("end on"), Along > 0 ? TEXT("in front") : TEXT("behind"));
		}
	};
	double Along, N; bool bSide;
	for(auto* Group : {&Fleet,&Local}) for (FMover& F : *Group)
	{
		if (!F.bOn || !F.Root->IsVisible() || FMath::Abs(F.X-P.X)>14 || FMath::Abs(F.Z-P.Z)>14) continue;
		const FKind& K = Kinds[F.Kind];
		const double Hit = Touch(F.X, F.Z, F.A, F.V, K.Wide, K.Long, Along, bSide, N);
		if (Hit < 0) continue;
		const double Turn = Wrap(F.A - P.A), VAlong = F.V * FMath::Cos(Turn), Before = P.V;
		Crash(Hit, N, bSide, Along, VAlong);
		if (bSide)
		{
			// It gives way a little too, but stays on the road.
			const double Push = -N * FMath::Cos(P.A - FRVTrack::Get().Angle(P.S)) * Dt * (K.bHeavy ? .8 : 1.8);
			F.Lane = FMath::Clamp(F.Lane + Push, -4.75 + K.Wide, 4.75 - K.Wide);
			if (Hit > 2) F.Stunned = FMath::Max(F.Stunned, .8);
		}
		else
		{
			const double Share = K.bHeavy ? .15 : K.bSmall ? .55 : .4, After = VAlong + (Before - VAlong) * Share;
			// Speed along its own way, never backwards.
			F.V = FMath::Clamp(After * FMath::Sign(FMath::Cos(Turn)), 0.0, F.Cruise + 6);
			if (Hit > 3) F.Stunned = FMath::Max(F.Stunned, FMath::Cos(Turn) < 0 ? 2.5 : 1.2);
		}
	}
	for (const FSolid& O : Solids)
	{
		if (FMath::Abs(O.S - P.S) > 8 || !O.IsHere()) continue;
		const double Hit = Touch(O.X, O.Z, O.A, 0, O.Wide, O.Long, Along, bSide, N);
		if (Hit >= 0) Crash(Hit, N, bSide, Along, 0);
	}
}

bool ARVTraffic::TakeHorn(double& Hz, float& Level)
{
	if (HornHz <= 0) return false;
	Hz = HornHz; Level = HornLevel; HornHz = 0;
	return true;
}

void ARVTraffic::Dots(TArray<FVector2D>& Out) const
{
	for (const auto* Group : {&Fleet,&Local}) for (const FMover& F : *Group) if (F.bOn && F.Root->IsVisible()) Out.Add(FVector2D(F.X, F.Z));
}

void ARVTraffic::Update(FRVCarState& P, const FRVCarSpec& Car, const FScene& Now, float Dt)
{
	ARVWorld* W = World.Get();
	if (!W || !Kinds.Num()) return;
	const FRVTrack& T = FRVTrack::Get();
	Here = P.S; Aside = P.Side;
	if (FRVTrack::IsStreet(P.S)) { if (!T.MainAt(P.X, P.Z, Here, Aside)) { Here = P.Main; Aside = 99; } }
	if (Now.Drive != DriveSeen) { DriveSeen = Now.Drive; Restart(Here); }
	const bool bRun = Now.bMoving && Now.bOutside;
	if (HerdShown != RVHazards::Live()) { HerdShown = RVHazards::Live(); for (const auto& E : Herds) E.Key->SetVisibility(E.Value == HerdShown); }
	if (bRun) Clock += Dt;

	static const int32 Per[] = {0, 4, 8, 13}; // each way
	const int32 Most = Per[FMath::Clamp(Now.Amount, 0, 3)];
	for (FMover& F : Fleet)
	{
		const bool bWant = F.Order < Most && !(Now.bOncomingOnly && F.Dir > 0);
		// Switched on in the middle of a drive: only out of sight.
		if (bWant && !F.bOn && AmountSeen >= 0 && FMath::Abs(F.S - Here) < 200) F.S += F.S < Here ? -200 : 200;
		F.bOn = bWant;
	}
	AmountSeen = Now.Amount;

	const double Way = P.A - T.Angle(P.S), PlayerV = P.V * FMath::Cos(Way) - P.Lat * FMath::Sin(Way);
	if(Now.SharedTime>=0)
	{
		// The same slot recurs every Span metres. Wrap outside the visible
		// range, so cars stay synchronized even when racers are kilometres apart.
		for(auto& F:Fleet)
		{
			RacePose(F,Here,Now.SharedTime,Now.SharedRace);
		}
	}
	else if (bRun)
	{
		Decide -= Dt; HornWait -= Dt;
		if (Decide <= 0) { Plan(P, Car, PlayerV); Decide = .16; }
		for (int32 i = 0; i < Fleet.Num(); ++i)
		{
			FMover& F = Fleet[i];
			if (!F.bOn) continue;
			const FKind& K = Kinds[F.Kind];
			const double Ahead = (Here - F.S) * F.Dir, Dy = Aside - F.Lane;
			double Want = (F.Limit + (F.bPass && F.Limit > 0 ? 2 : 0)) * (1 - .16 * W->Wetness()) * (1 - .2 * W->Misty());
			for (int32 j = 0; j < Fleet.Num(); ++j)
			{
				const FMover& B = Fleet[j];
				if (j == i || !B.bOn || B.Dir != F.Dir || FMath::Abs(F.Lane - B.Lane) > K.Wide + Kinds[B.Kind].Wide + .31) continue;
				const double Space = (B.S - F.S) * F.Dir - K.Long - Kinds[B.Kind].Long;
				if (Space > -3 && Space < 34) Want = FMath::Min(Want, FMath::Max(0.0, B.V + (Space - 3 - .91 * F.V) * .91));
			}
			const bool bClose = Ahead > -4 && Ahead < 38 && FMath::Abs(Dy) < K.Wide + Car.Width + .48, bOpposing = F.Dir * PlayerV < -.4;
			// It stops well back, clear of the camera behind the player's car.
				const double Behind = Ahead - K.Long - Car.Length;
				if (bClose && Ahead > 0 && !bOpposing) Want = FMath::Min(Want, FMath::Max(0.0, (Behind - 6) * .8));
			if (bClose && Ahead > 0 && bOpposing) Want = FMath::Min(Want, F.Cruise * .45);
			// Round a blocked lane by the other one, once nobody comes the other way.
			double Round = 0;
			const FRVHazard* Trouble = RVHazards::Next(F.S, F.Dir, 55, false);
			if (Trouble)
			{
				const double Gap = (Trouble->S - F.S) * F.Dir - Trouble->Half - K.Long;
				if (Trouble->Kind == FRVHazard::Stream || Trouble->Kind == FRVHazard::Holes) Want = FMath::Min(Want, 6.5 + .3 * FMath::Max(0.0, Gap));
				else
				{
					Want = FMath::Min(Want, 6 + .32 * FMath::Max(0.0, Gap));
					if (Trouble->Side == F.Dir)
					{
						Round = F.Dir * (Trouble->From - K.Wide - .3);
						if (Round == 0) Round = .01;
						const double Past = 2 * Trouble->Half + K.Long + 6; // to the far end of it
						auto Comes = [&](double S, double V, double Long) { const double Q = (S - F.S) * F.Dir; return Q > -Long - K.Long && Q < Gap + Past + Long + 12 + V * 3.2; };
						bool bBusy = PlayerV * F.Dir < 1 && Comes(Here, FMath::Max(0.0, -PlayerV * F.Dir), Car.Length) && !(FMath::Abs(PlayerV) < 1 && F.Waited > 4);
						for (const FMover& B : Fleet) if (B.bOn && B.Dir != F.Dir && Comes(B.S, B.V, Kinds[B.Kind].Long)) { bBusy = true; break; }
						if (Gap > 1 && bBusy)
						{
							Want = FMath::Min(Want, FMath::Max(0.0, (Gap - 4.5) * .5));
							if (F.V < .5) F.Waited += Dt;
							if (Gap < 16) Round = 0;
						}
						else F.Waited = 0;
						// Never into it sideways: the lane first, then on.
						if (Gap < 9 && (F.Lane - Round) * F.Dir > .5 && Round != 0) Want = FMath::Min(Want, FMath::Max(1.4, Gap * .5));
					}
				}
			}
			if (T.InTown(F.S)) Want=CityLimit(F,Want);
			if (F.Stunned > 0) { F.Stunned -= Dt; Want = 0; }
			double Edge = 4.64;
			for (const FSolid& O : Solids) if (!O.Set && FMath::Abs(O.S - F.S) < 9) Edge = 3.9;
			// It moves aside for someone coming at it, and works its way round one who just stands there.
			F.Stuck = bClose && F.V < .5 && F.Stunned <= 0 ? F.Stuck + Dt : FMath::Max(0.0, F.Stuck - Dt * .5);
			double Wanted = Round != 0 ? Round : F.bPass ? F.PassLane : bClose && bOpposing ? F.Dir * (Edge - K.Wide) : F.Home;
				double Least = .1;
				if (Round != 0) Least = .35;
				if (F.Stuck > 2.5 && Round == 0)
				{
					// Over the middle if nobody is coming, else on the outside; only where it fits. Otherwise it waits.
					const double Need = Car.Width + K.Wide + .6, Middle = Aside - F.Dir * Need, Outer = Aside + F.Dir * Need;
					auto Fits = [&](double Lane) { return FMath::Abs(Lane) + K.Wide <= 4.7; };
					bool bFree = Fits(Middle);
					for (int32 j = 0; bFree && j < Fleet.Num(); ++j)
					{
						const FMover& B = Fleet[j];
						const double Q = (B.S - F.S) * F.Dir;
						if (B.bOn && B.Dir != F.Dir && Q > -8 && Q < 70 && FMath::Abs(B.Lane - Middle) < Kinds[B.Kind].Wide + K.Wide + .3) bFree = false;
					}
					const bool bAlready = FMath::Abs(F.Lane - Middle) < .5;
					if (Ahead < -(K.Long + Car.Length + 3)) F.Stuck = 0;
					else if (bFree || bAlready || Fits(Outer))
					{
						Wanted = bFree || bAlready ? Middle : Outer;
						F.Stuck = FMath::Max(F.Stuck, 7.0);
						Least = .4;
						if (bClose && Ahead > 0 && Behind > 2.2) Want = FMath::Max(Want, 1.2);
					}
				}
				const double Change = FMath::Clamp((Wanted - F.Lane) * 1.7, -1.9, 1.9) * FMath::Min(1.0, F.V / 4 + Least);
			F.Lane += Change * Dt;
			F.Turn = Follow(F.Turn, FMath::Atan2(Change * F.Dir, FMath::Max(F.V, 6.0)), 6, Dt);
			F.bBraking = Want < F.V - .72 || Want < .4;
			if (HornWait <= 0 && P.Time > 1 && FMath::Abs(Ahead) < 34 && ((bClose && Ahead > 2 && Ahead < 22 && (bOpposing || F.V - PlayerV * F.Dir > 4)) || (F.bPass && F.Lead == -2 && Ahead > 5 && Ahead < 17)))
			{
				HornHz = K.bHeavy ? 223 : K.bSmall ? 537 : 395;
				HornLevel = float(.55 / (1 + FMath::Abs(Ahead) * .045));
				HornWait = 4 + 3 * FMath::FRand();
			}
			F.V = FMath::Max(0.0, F.V + FMath::Clamp(Want - F.V, -9.0 * Dt, (K.bHeavy ? 1.6 : 2.7) * Dt));
			F.S += Dt * F.V * F.Dir;
			F.Spin = FMath::Fmod(F.Spin + Dt * F.V / K.Radius, UE_TWO_PI);
			if (FMath::Abs(F.S - Here) > Span / 2 + 5) { F.S += Span * FMath::RoundToDouble((Here - F.S) / Span); F.bPass = false; F.Lane = F.Home; F.V = F.Cruise; F.Waited = 0; }
			// Put down in the middle of one: beside it, not inside.
			if (Trouble && Round != 0 && (Trouble->S - F.S) * F.Dir < Trouble->Half + K.Long && (F.Lane - Round) * F.Dir > .9 && FMath::Abs(F.S - Here) > 130) F.Lane = Round;
		}
	}

	if(Local.Num()) RunServices(P,Now,Dt,bRun);
	// Only what may be seen is moved.
	const bool bLamps = W->NeedLamps();
	const float Night = float(W->Night());
	struct FNear { double D; const FMover* F; };
	TArray<FNear> Close;
	PassNoise = 0;
	for(auto* Group : {&Fleet,&Local}) for (FMover& F : *Group)
	{
		const bool bShow = F.bOn && Now.bOutside && (Group==&Local ? FMath::Square(F.X-P.X)+FMath::Square(F.Z-P.Z)<280*280 : FMath::Abs(F.S - Here) < 620 && F.S > -60 && F.S < T.Length() + 40);
		if (F.Root->IsVisible() != bShow) F.Root->SetVisibility(bShow, true);
		if (!bShow) continue;
		if(Group==&Fleet) Place(F);
		const int32 Lamps = (F.bBraking && bRun ? 1 : 0) + (bLamps ? 2 + (Night > .5 ? 2 : 0) : 0);
		if (Lamps != F.Lamps)
		{
			F.Lamps = Lamps;
			F.Brake->SetVectorParameterValue(TEXT("Emissive"), FLinearColor(1, .05f, .02f) * (Lamps & 1 ? 9.f : bLamps ? 1.6f : .1f));
			F.Head->SetVectorParameterValue(TEXT("Emissive"), FLinearColor(1, .88f, .66f) * (bLamps ? (Night > .5 ? 16.f : 9.f) : .15f));
		}
		const double D = FVector::Dist(F.Root->GetComponentLocation(), Now.Eye) / 100;
		if (bLamps) Close.Add({D, &F});
		const float Loud = float(FMath::Min(1.0, .25 + F.V / 14) / (1 + FMath::Square(D / 7)));
		if (Loud > PassNoise) { PassNoise = Loud; PassTone = Kinds[F.Kind].bHeavy ? 1.f : Kinds[F.Kind].bSmall ? 0.f : .45f; }
	}
	if (!bRun) PassNoise = 0;
	if (bRun && Now.bSolid) Meet(P, Car, Dt);

	static const int32 Lights[] = {0, 2, 4, 6};
	Close.Sort([](const FNear& A, const FNear& B) { return A.D < B.D; });
	for (int32 i = 0; i < Beams.Num(); ++i)
	{
		const bool bOn = i < Close.Num() && i < Lights[FMath::Clamp(Now.Detail, 0, 3)] && Close[i].D < 140 && Night > .2;
		if (Beams[i]->IsVisible() != bOn) Beams[i]->SetVisibility(bOn);
		if (!bOn) continue;
		const FTransform At = Close[i].F->Root->GetComponentTransform();
		const FVector Lamp = Kinds[Close[i].F->Kind].Beam;
		Beams[i]->SetWorldLocationAndRotation(At.TransformPosition(FVector(Lamp.X + 12, 0, Lamp.Z)), (At.GetRotation() * FQuat(FVector::RightVector, .07)).Rotator());
	}
	const double Glow = Now.bOutside && (bLamps || Night > .05) ? FMath::Max(.35, double(Night)) : 0;
	if (FMath::Abs(Glow - BulbShown) > .02)
	{
		BulbShown = Glow;
		Bulb->SetVectorParameterValue(TEXT("Emissive"), FLinearColor(1, .74f, .4f) * float(.12 + 9 * Glow));
		for (UPointLightComponent* L : Bulbs) { L->SetVisibility(Glow > 0); L->SetIntensity(float(1100 * Glow)); }
	}

	UpdateTown(P, Now, Dt, bRun, Night, Glow);
	for (FWalker& G : Walkers)
	{
		const ARVWorld::FPad& Pad = W->Pads[G.Pad];
		if (!bRun || FMath::Abs(Pad.S - Here) > 160) continue;
		if (G.Pause > 0) G.Pause -= Dt;
		else G.At += G.Way * 1.22 * Dt;
		if (G.At > G.To || G.At < G.From) { G.At = FMath::Clamp(G.At, G.From, G.To); G.Way = -G.Way; G.Pause = 2.5; }
		const double A = Pad.A, X = Pad.X + FMath::Sin(A) * G.At + FMath::Cos(A) * G.Out * Pad.Side, Z = Pad.Z + FMath::Cos(A) * G.At - FMath::Sin(A) * G.Out * Pad.Side;
		// 1.2 m to a full stride of two steps. Standing still, both feet are nearly side by side.
		const int32 Frame = G.Pause > 0 ? Steps / 4 : FMath::FloorToInt(FMath::Fmod(FMath::Abs(G.At - G.From * 3) / 1.2, 1.0) * Steps) % Steps;
		const int32 Shown = G.Way > 0 ? Frame : (Steps - Frame) % Steps;
		if (Shown != G.Frame) { G.Frame = Shown; if (const FProp* S = Props.Find(FString::Printf(TEXT("walk%d_%d"), G.Look, Shown))) G.Body->SetStaticMesh(S->Near.Mesh); }
		G.Body->SetWorldLocationAndRotation(ToUE(X, Pad.Y + Pad.Slope * G.At - Shoulder + .1, Z), FRotator(0, YawDeg(A + (G.Way > 0 ? 0 : UE_PI)), 0));
	}

	// Kites circle over the valley while it is light and dry.
	const bool bFly = Now.bOutside && Night < .4 && W->Rainfall() < .3;
	const double Middle = FMath::RoundToDouble(Here / 700) * 700;
	const FVector2D Over = T.At(FMath::Clamp(Middle, 0.0, T.Length()));
	const double High = T.Height(FMath::Clamp(Middle, 0.0, T.Length()));
	for (int32 i = 0; i < Birds.Num(); ++i)
	{
		if (Birds[i]->IsVisible() != bFly) Birds[i]->SetVisibility(bFly);
		if (!bFly) continue;
		const double R = 26 + 7 * i, Rate = 8.5 / R, A = Clock * Rate + i * 2.1, Beat = FMath::Max(0.0, FMath::Sin(Clock * .5 + i * 1.9) - .35);
		const FVector At = ToUE(Over.X + R * FMath::Sin(A) + 30 * FMath::Sin(i * 1.7), High + 27 + 4 * (i % 4) + 2 * FMath::Sin(Clock * .3 + i), Over.Y + R * FMath::Cos(A) + 30 * FMath::Cos(i * 1.7));
		Birds[i]->SetWorldTransform(FTransform(FRotator(0, YawDeg(A + UE_HALF_PI), -20), At, FVector(1.1, 1.1, 1.1 * (1 + 1.5 * Beat * FMath::Sin(Clock * 15 + i)))));
	}
}

void ARVTraffic::Nearby(TArray<FMovingBody>& Out) const
{
	for(const auto* Group:{&Fleet,&Local}) for(const auto& F:*Group)
		if(F.bOn && F.Root->IsVisible()) Out.Add({F.X,F.Z,F.A,F.V,Kinds[F.Kind].Wide,Kinds[F.Kind].Long});
}

void ARVTraffic::RacePose(FMover& F,double Centre,double Seconds,int32 Heat) const
{
	const double Cruise=F.Dir==1?11.7:13.2;
	const double Phase=Seconds*.19+F.Dir*Heat;
	// Small differences in pace stay bounded so lane order can't invert.
	const double Beat=.31*Seconds+F.Order*1.9;
	const double Shift=Seconds*Cruise+6*(FMath::Sin(Phase)-FMath::Sin(F.Dir*double(Heat)))+7*FMath::Sin(Beat);
	const double Station=(FMath::Abs(F.Start)<62 ? (F.Start<0?-62.:62.) : F.Start)+Shift*F.Dir;
	F.S=Station+Span*FMath::RoundToDouble((Centre-Station)/Span);
	F.Lane=F.Home; F.Turn=0; F.bPass=false; F.bBraking=false;
	F.V=Cruise+1.14*FMath::Cos(Phase)+2.17*FMath::Cos(Beat); F.bBraking=FMath::Sin(Beat)>.85;
	F.Spin=FMath::Fmod(Shift/Kinds[F.Kind].Radius,UE_TWO_PI);
}

void ARVTraffic::RaceGuide(FRVCarState& Driver,RVDrive::FBot& Mind,double Seconds,int32 Heat,int32 Amount) const
{
	static constexpr int32 Per[]={0,4,8,13};
	const auto& T=FRVTrack::Get();
	const auto& Car=RVDrive::Spec(Driver);
	bool Oncoming=false, Slower=false;
	double Cap=99;
	for(const auto& Original:Fleet)
	{
		if(Original.Order>=Per[Amount]) continue;
		FMover F; F.Kind=Original.Kind; F.Order=Original.Order; F.Start=Original.Start; F.Home=Original.Home; F.Dir=Original.Dir;
		RacePose(F,Driver.S,Seconds,Heat);
		const double D=F.S-Driver.S;
		if(D<-12 || D>135 || F.S<0 || F.S>T.Length()) continue;
		const auto& K=Kinds[F.Kind];
		if(F.Dir<0 && D>-7 && D<(Driver.V+F.V)*2.3+10) Oncoming=true;
		if(F.Dir>0 && D>-9 && D<12+FMath::Max(0.,Driver.V-F.V)*1.7)
		{
			Slower=true;
			if(D>0) Cap=FMath::Min(Cap,F.V+FMath::Max(0.,D-Car.Length-K.Long-5)*.5);
		}
		if(FMath::Abs(D)>12) continue;
		const auto C=T.At(F.S);
		const double A=T.Angle(F.S);
		const RVContact::FBody Self(Driver.X,Driver.Z,Driver.A,Car.Width,Car.Length),
			Civil(C.X+F.Lane*FMath::Cos(A),C.Y-F.Lane*FMath::Sin(A),A,K.Wide,K.Long);
		RVContact::FHit Hit;
		if(RVContact::Overlap(Self,Civil,Hit)) RVContact::Resolve(Driver,Self,Civil.Forward*(F.V*F.Dir),Hit,1.);
	}
	if(Oncoming){Mind.Lane=1.95; Mind.Room=FMath::Min(Mind.Room,Cap);}
	else if(Slower) Mind.Lane=-1.82;
}
