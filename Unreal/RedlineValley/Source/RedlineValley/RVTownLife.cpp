#include "Misc/FileHelper.h"
#include "Serialization/JsonSerializer.h"
#include "RVTraffic.h"
#include "RVWorld.h"
#include "RVTrack.h"
#include "RVMesh.h"
#include "Async/ParallelFor.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace RV;

// Sawantwadi's buildings, palms, lamps and people. Shapes and places come from town.rvc
// (Unreal/tools/export-buildings.mjs); the ground under them is levelled here.

namespace
{
	struct FThing { int32 Model; double X, Z, A, Y; };
	struct FTownPlan
	{
		RVPack::FFile File;
		TArray<FString> Names;
		TArray<FVector> Lo, Hi; // metres, x to the side, y up, z to the front
		TArray<FThing> Things;
		TArray<FIntPoint> Wires;
	};
	TSharedPtr<FTownPlan> Layout;

	FVector2D Spot(const FThing& Q, double X, double Z) { return FVector2D(Q.X + FMath::Cos(Q.A) * X + FMath::Sin(Q.A) * Z, Q.Z - FMath::Sin(Q.A) * X + FMath::Cos(Q.A) * Z); }
	bool IsLoose(const FString& N) { return N.StartsWith(TEXT("palm")) || N.StartsWith(TEXT("banana")) || N.StartsWith(TEXT("fence")) || N == TEXT("drive") || N == TEXT("lamp") || N == TEXT("pole") || N == TEXT("bench") || N == TEXT("town") || N == TEXT("lake") || N == TEXT("way") || N == TEXT("ghat"); }
}

void ARVTraffic::Survey(ARVWorld* W)
{
	const double T0 = FPlatformTime::Seconds();
	Layout = MakeShared<FTownPlan>();
	FString Error;
	if (!Layout->File.Open(TEXT("town"), Error)) { UE_LOG(LogTemp, Warning, TEXT("Redline: %s"), *Error); Layout.Reset(); return; }
	const RVPack::FObj& Root = Layout->File.Root;
	for (const auto& E : Root->GetArrayField(TEXT("models")))
	{
		const RVPack::FObj O = E->AsObject();
		Layout->Names.Add(O->GetStringField(TEXT("name")));
		Layout->Lo.Add(RVPack::Point(O->GetArrayField(TEXT("lo")))); Layout->Hi.Add(RVPack::Point(O->GetArrayField(TEXT("hi"))));
	}
	for (const auto& E : Root->GetArrayField(TEXT("placed")))
	{
		const RVPack::FValues& A = E->AsArray();
		Layout->Things.Add({int32(A[0]->AsNumber()), A[1]->AsNumber(), A[2]->AsNumber(), A[3]->AsNumber(), 0});
	}
	if (FRVTrack::Get().bRegion)
	{
		FString Json;
		TSharedPtr<FJsonObject> Plan;
		if (FFileHelper::LoadFileToString(Json, *(FPaths::ProjectContentDir()/TEXT("Data/region_town.json"))) &&
			FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),Plan) && Plan)
			for (const auto& Entry : Plan->GetArrayField(TEXT("props")))
			{
				const auto& A = Entry->AsArray();
				const int32 M = Layout->Names.IndexOfByKey(A[0]->AsString());
				if (M>=0) Layout->Things.Add({M,A[1]->AsNumber(),A[2]->AsNumber(),A[3]->AsNumber(),0});
			}
	}
	for (const auto& E : Root->GetArrayField(TEXT("wires"))) { const RVPack::FValues& A = E->AsArray(); Layout->Wires.Add(FIntPoint(int32(A[0]->AsNumber()), int32(A[1]->AsNumber()))); }

	// Every floor at the height of the ground around it, then the ground levelled to the floors.
	ParallelFor(Layout->Things.Num(), [&](int32 i)
	{
		FThing& Q = Layout->Things[i];
		const FVector &Lo = Layout->Lo[Q.Model], &Hi = Layout->Hi[Q.Model];
		if (IsLoose(Layout->Names[Q.Model])) return;
		double Sum = 0;
		for (int32 k = 0; k < 9; ++k) { const FVector2D P = Spot(Q, FMath::Lerp(Lo.X, Hi.X, (k % 3) / 2.0), FMath::Lerp(Lo.Z, Hi.Z, (k / 3) / 2.0)); Sum += W->TownGround(P.X, P.Y, false) * (k / 3 == 2 ? 2 : 1); }
		Q.Y = Sum / 12;
	});
	TArray<ARVWorld::FPlot> Plots;
	for (const FThing& Q : Layout->Things)
	{
		if (IsLoose(Layout->Names[Q.Model])) continue;
		const FVector &Lo = Layout->Lo[Q.Model], &Hi = Layout->Hi[Q.Model];
		const FVector2D C = Spot(Q, (Lo.X + Hi.X) / 2, (Lo.Z + Hi.Z) / 2);
		Plots.Add({C.X, C.Y, Q.A, (Hi.X - Lo.X) / 2, (Hi.Z - Lo.Z) / 2, Q.Y});
	}
	W->SetPlots(MoveTemp(Plots));
	ParallelFor(Layout->Things.Num(), [&](int32 i) { FThing& Q = Layout->Things[i]; if (IsLoose(Layout->Names[Q.Model])) Q.Y = W->TownGround(Q.X, Q.Z, false); });
	UE_LOG(LogTemp, Display, TEXT("Redline: %d things in the town, %d plots, %.2f s"), Layout->Things.Num(), W->Plots.Num(), FPlatformTime::Seconds() - T0);
}

void ARVTraffic::BuildTown()
{
	const FRVTrack& T = FRVTrack::Get();
	if (T.Town <= 0 || !Layout) return;
	const double T0 = FPlatformTime::Seconds();
	ARVWorld* W = World.Get();
	const FTownPlan& Q = *Layout;
	if (const TArrayView<const uint8> Png = Q.File.Get<uint8>(Q.File.Root, TEXT("image")); Png.Num())
	{
		TownSigns = RVMaterials::Make(RVMaterials::Picture(), this, FLinearColor(.8f, .8f, .8f), 0, .5f);
		if (UTexture2D* Tex = FImageUtils::ImportBufferAsTexture2D(TArray<uint8>(Png.GetData(), Png.Num()))) { Held.Add(Tex); TownSigns->SetTextureParameterValue(TEXT("Map"), Tex); }
	}
	Windows = RVMaterials::Make(RVMaterials::Surface(), this, FLinearColor::White, 0, 0);

	// ---- the shapes, near and far in one mesh, and all of a kind drawn together
	TArray<TArray<FTransform>> Where;
	Where.SetNum(Q.Names.Num());
	for (const FThing& E : Q.Things) Where[E.Model].Add(FTransform(FRotator(0, YawDeg(E.A), 0), ToUE(E.X, E.Y, E.Z)));
	const RVPack::FValues& Models = Q.File.Root->GetArrayField(TEXT("models"));
	Swap(Signs, TownSigns); // Load looks for the pictures there
	for (int32 m = 0; m < Q.Names.Num(); ++m)
	{
		if (!Where[m].Num()) continue;
		const RVPack::FObj O = Models[m]->AsObject();
		const FString& Name = Q.Names[m];
		const double Size = (Q.Hi[m] - Q.Lo[m]).Size() / 2;
		const bool bPalm = Name.StartsWith(TEXT("palm")), bSmall = Size < 3 || Name == TEXT("pole") || Name == TEXT("lamp") || Name.StartsWith(TEXT("banana"));
		const double Fine = bPalm ? 55 : bSmall ? 40 : 60 + Size * 5; // metres for the full shape
		const FShape Shape = Load(Q.File, O->GetArrayField(TEXT("near")), FVector2D::ZeroVector, &O->GetArrayField(TEXT("far")), float(1.78 * Size / Fine));
		if (!Shape.Mesh) continue;
		UHierarchicalInstancedStaticMeshComponent* H = NewObject<UHierarchicalInstancedStaticMeshComponent>(this);
		H->SetupAttachment(Root);
		H->SetMobility(EComponentMobility::Movable);
		H->SetStaticMesh(Shape.Mesh);
		H->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		H->SetCastShadow(Name != TEXT("bench"));
		H->bCastContactShadow = false;
		const int32 Reach = bPalm ? 90000 : Name == TEXT("bench") ? 15000 : bSmall ? 26000 : 160000;
		H->SetCullDistances(Reach * 8 / 10, Reach);
		H->bAutoRebuildTreeOnInstanceChanges = false;
		H->RegisterComponent();
		H->AddInstances(Where[m], false, true, false);
		H->BuildTreeIfOutdated(true, true);
		Parts.Add(H);
		if(Name.StartsWith(TEXT("market"))) DayMarket.Add(H);
	}
	Swap(Signs, TownSigns);

	// ---- wires sag from pole to pole
	{
		FRVMeshBuilder B;
		for (const FIntPoint& E : Q.Wires)
		{
			const FThing &P0 = Q.Things[E.X], &P1 = Q.Things[E.Y];
			for (int32 k = 0; k < 4; ++k)
			{
				const double Out = k < 3 ? (k - 1) * .75 : .4, Up = k < 3 ? 8.03 : 7.4;
				const FVector2D A = Spot(P0, Out, .13), C = Spot(P1, Out, .13);
				const FVector From = ToUE(A.X, P0.Y + Up, A.Y), To = ToUE(C.X, P1.Y + Up, C.Y), Side = FVector::CrossProduct(To - From, FVector::UpVector).GetSafeNormal() * 1.1;
				constexpr int32 N = 7;
				for (int32 i = 0; i <= N; ++i)
				{
					const double t = double(i) / N;
					const FVector P = FMath::Lerp(From, To, t) - FVector(0, 0, 320 * t * (1 - t) * (k == 3 ? 1.3 : 1));
					for (const FVector& D : {Side, FVector(0, 0, 1.1)}) { B.Add(P - D, FVector::UpVector, FLinearColor(.02f, .02f, .022f)); B.Add(P + D, FVector::UpVector, FLinearColor(.02f, .02f, .022f)); }
				}
				const int32 First = B.V.Num() - 4 * (N + 1);
				for (int32 i = 0; i < N; ++i) for (int32 s = 0; s < 2; ++s)
				{
					const int32 a = First + i * 4 + s * 2;
					B.T.Append({a, a + 1, a + 5, a, a + 5, a + 4, a, a + 5, a + 1, a, a + 4, a + 5});
				}
			}
		}
		B.Shine.Init(FVector2D(0, .8), B.V.Num());
		FShape S;
		S.Mesh = FRVMeshBuilder::Bake(this, {{&B, Plain}});
		if (S.Mesh) { Held.Add(S.Mesh); Put(Root, S, FTransform::Identity, false, 0, 0); }
	}

	// Closed fronts share a roller mesh. Only the hour change toggles the batch.
	auto Finish = [&](FRVMeshBuilder& B)
	{
		FShape S;
		B.Shine.Init(FVector2D(.04,.57),B.V.Num());
		S.Mesh=FRVMeshBuilder::Bake(this,{{&B,Plain}});
		if(S.Mesh) Held.Add(S.Mesh);
		return S;
	};
	FRVMeshBuilder Blind;
	auto Box=[](FRVMeshBuilder& B,double X,double Y,double Z,double L,double D,double H,uint32 Colour)
	{
		B.Box(FTransform(FVector(X,Y,Z)),FVector(L,D,H),FLinearColor(FColor((Colour>>16)&255,(Colour>>8)&255,Colour&255)));
	};
	Box(Blind,0,0,142,6,100,230,0x49606b);
	for(int32 J=0;J<18;++J) Box(Blind,3,0,34+J*12,2,100,1.6,0x263e4a);
	Box(Blind,6,0,42,6,7,6,0xb29a54);
	const FShape Gate=Finish(Blind);
	TArray<FTransform> Closed;
	FRVMeshBuilder Cart;
	Box(Cart,0,0,75,84,183,48,0xb94624);
	Box(Cart,0,0,103,90,193,9,0xe4cd95);
	for(int32 Side:{-1,1})
	{
		Box(Cart,0,88*Side,146,6,6,162,0x462720);
		Box(Cart,0,75*Side,30,57,6,56,0x293438);
	}
	for(int32 J=0;J<9;++J) Box(Cart,0,(J-4)*23,225,125,23,13,J%2 ? 0xf2cd78:0xb02922);
	for(int32 J=0;J<3;++J)
	{
		Cart.Prism(FVector(0,-52+52*J,107),19,26,12,FLinearColor(.34f,.31f,.26f));
		Cart.Prism(FVector(0,-52+52*J,133),21,5,12,FLinearColor(.64f,.62f,.56f),.5f);
	}
	const FShape Food=Finish(Cart);

	// ---- who is about
	FRandomStream R(6061);
	auto Kind = [this](const TCHAR* Name) { return Kinds.IndexOfByPredicate([&](const FKind& K) { return K.Name == Name; }); };
	auto Turned = [&](const FThing& E, double X, double Z, double Turn, double Up = 0) { const FVector2D P = Spot(E, X, Z); return FTransform(FRotator(0, YawDeg(E.A + Turn), 0), ToUE(P.X, FMath::Max(E.Y + .05, W->TownGround(P.X, P.Y, false)) + Up, P.Y)); };
	auto Stop = [&](const TCHAR* Name, const FThing& E, double X, double Z, double Turn)
	{
		const int32 K = Kind(Name);
		if (K < 0) return;
		const FVector2D P = Spot(E, X, Z);
		FRVTrack::FHits Near; T.Around(P.X, P.Y, Near);
		const double Reach = FMath::Abs(FMath::Cos(Turn)) > .7 ? Kinds[K].Long : Kinds[K].Wide;
		for (const FRVTrack::FHit& H : Near) if (FMath::Abs(H.Side) < T.Half(H.S) + .55 + Reach) return; // never in the way
		Park(K, FTransform(FRotator(0, YawDeg(E.A + Turn), 0), ToUE(P.X, FMath::Max(E.Y + .05, W->TownGround(P.X, P.Y, false) + .02), P.Y)), Kinds[K].Paints.Num() ? Kinds[K].Paints[R.RandHelper(Kinds[K].Paints.Num())] : FLinearColor::White);
	};
	static const TCHAR* Folk[] = {TEXT("woman"), TEXT("man_tea"), TEXT("boy"), TEXT("vendor"), TEXT("walk0_2"), TEXT("walk1_2"), TEXT("walk2_2"), TEXT("lean_man"), TEXT("man_tea")};
	auto Person = [&](const FThing& E, double X, double Z, double Turn, int32 Who, double Up = 0) { PutProp(Folk[Who % UE_ARRAY_COUNT(Folk)], Turned(E, X, Z, Turn, Up), 5000, 16000); };
	int32 Shops = 0, Homes = 0, Halls = 0;
	for (const FThing& E : Q.Things)
	{
		const FString& N = Q.Names[E.Model];
		const FVector& Hi = Q.Hi[E.Model];
		const double Far = FVector2D::Distance(FVector2D(E.X, E.Z), T.Lake.Num() ? T.Lake[0] : T.Middle);
		if (N.StartsWith(TEXT("shop")) || N.StartsWith(TEXT("block")) || N.StartsWith(TEXT("toys")))
		{
			LampSpots.Add({ToUE(Spot(E, 0, 1.3).X, E.Y + 2.35, Spot(E, 0, 1.3).Y), false});
			++Shops;
			if(N.StartsWith(TEXT("shop")))
			{
				const int32 Index=FCString::Atoi(*N.Right(1)), Bays=Index%4==1 ? 3 : 2;
				const double Bay=Index%3==0 ? 3.5 : Index%3==1 ? 3.2 : 3.8;
				for(int32 J=0;J<Bays;++J)
				{
					const auto Front=Spot(E,(J-(Bays-1)*.5)*Bay,.14);
					Closed.Add(FTransform(FRotator(0,YawDeg(E.A),0),ToUE(Front.X,E.Y,Front.Y),FVector(1,Bay-.3,1)));
				}
			}
			if(Shops%11==0 && Far<850)
			{
				const auto Point=Spot(E,0,2.35);
				FRVTrack::FHits Roads; T.Around(Point.X,Point.Y,Roads);
				bool Clear=true;
				for(const auto& H:Roads) if(FMath::Abs(H.Side)<T.Half(H.S)+1.6) Clear=false;
				if(Clear)
				{
					if(auto* Stall=Put(Root,Food,Turned(E,0,2.35,0),true,0,9500)) NightFood.Add(Stall);
					if(const auto* Cook=Props.Find(TEXT("vendor"))) if(auto* Seller=Put(Root,Cook->Near,Turned(E,0,1.58,0),true,0,8500)) NightFood.Add(Seller);
				}
			}
			if (Far > 900 && Shops % 3) continue;
			if (Shops % 4 == 0) { Person(E, R.FRandRange(-2.f, 2.f), .95, UE_PI + R.FRandRange(-.5f, .5f), Shops); }
			if (Shops % 9 == 1) { Person(E, 1.1, 1.7, 2.6, Shops + 2); Person(E, .3, 1.9, -.7, Shops + 5); }
			if (Shops % 7 == 3) Stop(Shops % 2 ? TEXT("scooter") : TEXT("bike"), E, Hi.X * .55, 1.35, UE_HALF_PI + .25);
			else if (Shops % 23 == 5) Stop(TEXT("rickshaw"), E, 0, 2.4, UE_HALF_PI);
		}
		else if (N.StartsWith(TEXT("house")) || N.StartsWith(TEXT("wada")))
		{
			++Homes;
			LampSpots.Add({ToUE(Spot(E, 0, Hi.Z - 3).X, E.Y + 2.5, Spot(E, 0, Hi.Z - 3).Y), false});
			if (Homes % 19 == 0) Person(E, 1.6, Hi.Z + .4, R.FRandRange(-1.f, 1.f), Homes);
			if (Homes % 41 == 7) Stop(Homes % 2 ? TEXT("scooter") : TEXT("hatch"), E, Hi.X + 1.4, 0, 0);
			if (Homes % 83 == 11) PutProp(TEXT("cowlie"), Turned(E, -Hi.X - 1.6, 1, R.FRandRange(0.f, 6.f)));
			if (Homes % 97 == 13) PutProp(TEXT("dog"), Turned(E, 1.5, Hi.Z + 1, R.FRandRange(0.f, 6.f)), 4000, 12000);
		}
		else if (N.StartsWith(TEXT("market")))
		{
			const int32 Begin=Parts.Num();
			PutProp(TEXT("vendor"), Turned(E, .75, -.95, 0, .1), 5000, 16000);
			Person(E, R.FRandRange(-1.f, .2f), 1.75, UE_PI + R.FRandRange(-.4f, .4f), Halls++);
			for(int32 J=Begin;J<Parts.Num();++J) DayMarket.Add(Parts[J]);
		}
		else if (N == TEXT("busstand"))
		{
			for (const double X : {-10.5, -2.0, 6.5}) Stop(TEXT("bus"), E, X, Hi.Z + 6.2, UE_PI);
			for (int32 i = 0; i < 9; ++i) Person(E, -14 + i * 3.3, 1.6 + 2.6 * R.FRand(), R.FRandRange(-1.2f, 1.2f), i, .22);
			for (int32 i = 0; i < 4; ++i) PutProp(i % 2 ? TEXT("sit_man") : TEXT("sit_woman"), Turned(E, -11 + i * 6.6, .62, 0, .24), 5000, 16000);
			for (int32 i = 0; i < 3; ++i) Stop(TEXT("rickshaw"), E, Hi.X + 2.4 + i * 1.9, 4, 0);
			LampSpots.Add({ToUE(Spot(E, -8, 3).X, E.Y + 4.2, Spot(E, -8, 3).Y), true}); LampSpots.Add({ToUE(Spot(E, 8, 3).X, E.Y + 4.2, Spot(E, 8, 3).Y), true});
		}
		else if (N == TEXT("pump"))
		{
			Stop(TEXT("hatch"), E, -2.6, 4, 0); Person(E, -3.6, 5.4, 1.2, 3, .1);
			LampSpots.Add({ToUE(Spot(E, 0, 4).X, E.Y + 4.6, Spot(E, 0, 4).Y), true});
		}
		else if (N == TEXT("temple"))
		{
			Person(E, -1, 9.6, UE_PI, 0); Person(E, .2, 10.4, 2.8, 1); PutProp(TEXT("cowlie"), Turned(E, -5.6, 8.4, 1));
			LampSpots.Add({ToUE(E.X, E.Y + 3.2, E.Z), true});
		}
		else if (N.StartsWith(TEXT("hall")) || N == TEXT("palace") || N == TEXT("gate")) { for (int32 i = 0; i < 3; ++i) Person(E, -3 + i * 2.7, Hi.Z + 1.2 + R.FRand(), R.FRandRange(-2.f, 2.f), Halls++); LampSpots.Add({ToUE(Spot(E, 0, Hi.Z - 1).X, E.Y + 3, Spot(E, 0, Hi.Z - 1).Y), true}); }
		else if (N == TEXT("lamp")) LampSpots.Add({ToUE(Spot(E, 0, 2).X, E.Y + 7.6, Spot(E, 0, 2).Y), true});
	}
	for (int32 i = 0; i < 12; ++i)
	{
		UPointLightComponent* L = NewObject<UPointLightComponent>(this);
		L->SetupAttachment(Root);
		L->SetMobility(EComponentMobility::Movable);
		L->SetIntensityUnits(ELightUnits::Lumens);
		L->Intensity = 0; L->AttenuationRadius = 1800; L->SourceRadius = 12;
		L->LightColor = FColor(255, 214, 160);
		L->SetCastShadows(false);
		L->VolumetricScatteringIntensity = .04f;
		L->SetVisibility(false);
		L->RegisterComponent();
		TownLamps.Add(L);
	}

	if(Gate.Mesh && Closed.Num())
	{
		auto* H=NewObject<UHierarchicalInstancedStaticMeshComponent>(this);
		H->SetupAttachment(Root); H->SetMobility(EComponentMobility::Movable);
		H->SetStaticMesh(Gate.Mesh); H->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		H->SetCastShadow(false); H->SetCullDistances(8500,10500); H->RegisterComponent();
		H->AddInstances(Closed,false,true,false);
		Parts.Add(H); Shutters.Add(H);
	}
	TArray<FShape> Canopy;
	for(const auto& Tint : {FLinearColor(.03f,.26f,.48f),FLinearColor(.88f,.24f,.03f),FLinearColor(.57f,.034f,.13f),FLinearColor(.06f,.37f,.23f)})
	{
		FRVMeshBuilder B;
		B.Prism(FVector(7,0,181),59,13,12,Tint,.73f);
		B.Prism(FVector(7,0,194),43,10,12,Tint*1.18f,.32f);
		B.Prism(FVector(7,0,204),14,5,12,Tint,.08f);
		Box(B,12,20,151,2,2,90,0x3a3a39);
		Canopy.Add(Finish(B));
	}
	FRVMeshBuilder Bag;
	Box(Bag,-17,0,119,15,32,39,0x193457);
	Box(Bag,-25,0,115,5,26,17,0xc36a25);
	const FShape Pack=Finish(Bag);

	// Strollers along the busy streets: they walk between two crossings, off the tarmac.
	for (int32 Route = 0; Route < T.Streets().Num()+T.Hubs.Num(); ++Route)
	{
		const bool Market = Route>=T.Streets().Num();
		const int32 k = Market ? 0 : Route;
		const FRVTrack::FStreet& S = T.Streets()[k];
		const double Base = Market ? T.Hubs[Route-T.Streets().Num()].Centre-330 : S.Base;
		const double Long = Market ? 660 : k ? S.Long : T.Town;
		const int32 Limit = Market ? Strollers.Num()+21 : k>=51 ? Strollers.Num()+3 : 82;
		for (double At = 30; At + 40 < Long && Strollers.Num() < Limit; At += Market ? 23 + 10 * R.FRand() : 32 + 55 * R.FRand())
		{
			const double Mid = Market ? Base+At : k ? S.Base + At : T.bDown ? T.Length() - At : At;
			const FVector2D P = T.At(Mid);
			if (!Market && k<51 && FVector2D::Distance(P, FVector2D(-120, 860)) > 520) continue;
			FStroller G;
			G.Look = Strollers.Num() % 3; G.Side = R.FRand() < .5f ? 1 : -1;
			G.From = G.To = Mid;
			// As far as nothing opens on that side.
			auto Clear = [&](double At2)
			{
				const FVector2D C = T.At(At2); const double A = T.Angle(At2), U = G.Side * (T.Half(At2) + .95), X = C.X + FMath::Cos(A) * U, Z = C.Y - FMath::Sin(A) * U;
				FRVTrack::FHits Near; T.Around(X, Z, Near);
				for (const FRVTrack::FHit& H : Near) if (FMath::Abs(H.Side) < T.Half(H.S) + .6) return false;
				return !W->OnWater(X, Z, .5) && W->Built(X, Z) > .2;
			};
			if (!Clear(Mid)) continue;
			while (G.To < Base+Long-4 && G.To < Mid + 30 && Clear(G.To + 1)) G.To += 1;
			while (G.From > Base+4 && G.From > Mid - 30 && Clear(G.From - 1)) G.From -= 1;
			if (G.To - G.From < 8) continue;
			G.At = Mid; G.Way = R.FRand() < .5f ? 1 : -1;
			if (const FProp* Shape = Props.Find(FString::Printf(TEXT("walk%d_0"), G.Look))) G.Body = Put(Root, Shape->Near, FTransform::Identity, true, 0, 11000);
			if(G.Body)
			{
				G.Pace=R.FRandRange(.94f,1.62f);
				G.Centre=P;
				G.bStudent=FVector2D::Distance(P,{-199.74,491.88})<180 || Strollers.Num()%9==7;
				if(G.bStudent)
				{
					G.Body->SetRelativeScale3D(FVector(Strollers.Num()%2 ? .91:.79));
					G.Bag=Put(G.Body,Pack,FTransform::Identity,false,0,6500);
				}
				G.Umbrella=Put(G.Body,Canopy[Strollers.Num()%4],FTransform::Identity,false,0,9000);
				G.Body->SetVisibility(false,true);
				Strollers.Add(G);
			}
		}
	}
	// Cross on a marked strip only after a clear gap in both directions.
	TArray<double> Strips={570.,999.,1285.,1752.,2110.};
	for(const auto& H:T.Hubs) for(double Side:{-1.,1.}) Strips.Add(H.Centre+Side*H.Pitch*.5);
	for(double At:Strips)
	{
		FCrosswalk C;
		C.S=T.Out(At); C.Look=Walkways.Num()%3; C.Dir=C.Look==1 ? -1 : 1;
		C.Delay=2+(Walkways.Num()%5)*1.4; C.Offset=-C.Dir*(T.Half(C.S)+1);
		if(const auto* Shape=Props.Find(FString::Printf(TEXT("walk%d_0"),C.Look)))
			C.Body=Put(Root,Shape->Near,FTransform::Identity,true,0,9200);
		if(!C.Body) continue;
		C.Umbrella=Put(C.Body,Canopy[C.Look],FTransform::Identity,false,0,8500);
		C.Body->SetVisibility(false,true);
		Walkways.Add(C);
	}
	UE_LOG(LogTemp, Display, TEXT("Redline: town built in %.2f s, %d shops, %d homes, %d lamps, %d strollers"), FPlatformTime::Seconds() - T0, Shops, Homes, LampSpots.Num(), Strollers.Num());
	Layout.Reset();
}

void ARVTraffic::UpdateTown(const FRVCarState& P, const FScene& Now, float Dt, bool bRun, float Night, double Glow)
{
	if (!Windows) return;
	ARVWorld* W = World.Get();
	const FRVTrack& T = FRVTrack::Get();
	if (FMath::Abs(Glow - WindowShown) > .02) { WindowShown = Glow; Windows->SetVectorParameterValue(TEXT("Emissive"), FLinearColor(1, .6f, .27f) * float(1.5 * Glow * Smoothstep(.1, .6, Night))); }

	// The lamps nearest to the player really light the street.
	static const int32 Most[] = {0, 4, 8, 12};
	LampWait -= Dt;
	if (LampWait <= 0)
	{
		LampWait = .2;
		TArray<TPair<double, int32>> Near;
		if (Glow > 0 && Night > .15 && T.InTown(P.S)) for (int32 i = 0; i < LampSpots.Num(); ++i) if (const double D = FVector::Dist(LampSpots[i].At, Now.Eye) / (LampSpots[i].bStreet ? 100 : 160); D < 85) Near.Emplace(D, i);
		Near.Sort([](const auto& A, const auto& B) { return A.Key < B.Key; });
		for (int32 i = 0; i < TownLamps.Num(); ++i)
		{
			const bool bOn = i < Near.Num() && i < Most[FMath::Clamp(Now.Detail, 0, 3)];
			UPointLightComponent* L = TownLamps[i];
			if (L->IsVisible() != bOn) L->SetVisibility(bOn);
			if (!bOn) continue;
			const FLamp& Q = LampSpots[Near[i].Value];
			L->SetWorldLocation(Q.At);
			L->SetAttenuationRadius(Q.bStreet ? 2400 : 1100);
			L->SetIntensity(float((Q.bStreet ? 1900 : 420) * Smoothstep(.15, .6, Night) * (1 - Smoothstep(60, 85, Near[i].Key))));
		}
	}

	const int32 Hour=W->CityHour();
	if(TradingHour!=Hour)
	{
		TradingHour=Hour;
		for(auto* M:DayMarket) M->SetVisibility(Hour<3);
		for(auto* M:NightFood) M->SetVisibility(Hour>=3);
		for(auto* M:Shutters) M->SetVisibility(Hour==4 || Hour==0);
	}
	if(bRun) for(auto& C:Walkways)
	{
		const auto Q=T.At(C.S);
		const bool Active=!Now.bOncomingOnly && FMath::Square(P.X-Q.X)+FMath::Square(P.Z-Q.Y)<95*95 && Hour!=4 && T.StreetsOpen();
		if(C.Body->IsVisible()!=Active) C.Body->SetVisibility(Active,true);
		if(!Active) continue;
		const bool Rain=W->Rainfall()>.13;
		if(C.Umbrella && C.Umbrella->IsVisible()!=Rain) C.Umbrella->SetVisibility(Rain);
		const double A=T.Angle(C.S), Sn=FMath::Sin(A), Cs=FMath::Cos(A);
		if(C.Delay>0)
		{
			C.Delay-=Dt;
			if(C.Delay<=0)
			{
				auto Near=[&](double X,double Z,double Heading,double V)
				{
					const double Speed=V*FMath::Cos(Heading-A), D=(Q.X-X)*Sn+(Q.Y-Z)*Cs;
					return FMath::Abs((Q.X-X)*Cs-(Q.Y-Z)*Sn)<8 && (FMath::Abs(D)<8 || (Speed*D>0 && FMath::Abs(D)<10+FMath::Abs(Speed)*3));
				};
				if(Near(P.X,P.Z,P.A,P.V)) C.Delay=.5;
				for(auto* Group:{&Fleet,&Local}) for(const auto& B:*Group)
					if(B.bOn && Near(B.X,B.Z,B.A,B.V)) C.Delay=.5;
			}
		}
		else
		{
			C.Offset+=C.Dir*Dt*(Rain?2.1:1.65);
			if(C.Offset*C.Dir>=T.Half(C.S)+1) {C.Dir=-C.Dir; C.Delay=12+C.Look*3;}
		}
		C.NextFrame-=Dt;
		if(C.NextFrame>0) continue;
		C.NextFrame=.04;
		const double X=Q.X+C.Offset*Cs,Z=Q.Y-C.Offset*Sn;
		const int32 Frame=C.Delay>0 ? 2 : FMath::FloorToInt((C.Dir*C.Offset+10)*Steps/1.25)%Steps;
		if(const auto* S=Props.Find(FString::Printf(TEXT("walk%d_%d"),C.Look,Frame))) C.Body->SetStaticMesh(S->Near.Mesh);
		C.Body->SetWorldLocationAndRotation(ToUE(X,T.Surface(X,Z,T.Height(C.S))+.04,Z),FRotator(0,YawDeg(A+C.Dir*UE_HALF_PI),0));
	}
	for (FStroller& G : Strollers)
	{
		if (!bRun) break;
		const FVector2D& C=G.Centre;
		const double Away=FMath::Square(C.X-P.X)+FMath::Square(C.Y-P.Z);
		const bool Active=(!Now.bOncomingOnly || Away>12*12) && Away<110*110 && (!G.bStudent || Hour==1 || Hour==2) && (Hour!=4 || G.Look==1);
		const bool Entering=Active && !G.Body->IsVisible();
		if(G.Body->IsVisible()!=Active) G.Body->SetVisibility(Active,true);
		if(!Active) continue;
		const bool Rain=W->Rainfall()>.13;
		if(G.Umbrella && G.Umbrella->IsVisible()!=Rain) G.Umbrella->SetVisibility(Rain);
		const double Interval=Away>42*42 ? .095:.033;
		G.Elapsed+=Dt;
		G.Due-=Dt;
		if(!Entering && G.Due>0) continue;
		const double StepTime=G.Elapsed;
		G.Elapsed=0;
		// Stable individual phase so all the people in a block don't
		// change mesh on the same frame. Integrate actual elapsed time.
		G.Due=Entering ? Interval*(.1+.9*FMath::Frac(FMath::Abs(G.From)*.618034))
			: Interval+FMath::Fmod(G.Due,Interval);
		if (G.Pause > 0) G.Pause -= StepTime;
		else G.At += G.Way * G.Pace * StepTime * (Rain ? 1.22 : 1.);
		if (G.At > G.To || G.At < G.From) { G.At = FMath::Clamp(G.At, G.From, G.To); G.Way = -G.Way; G.Pause = 1.5 + 3 * FMath::FRand(); }
		G.Centre=T.At(G.At);
		const double A = T.Angle(G.At), U = G.Side * (T.Half(G.At) + .95), X = C.X + FMath::Cos(A) * U, Z = C.Y - FMath::Sin(A) * U;
		const int32 Frame = G.Pause > 0 ? Steps / 4 : FMath::FloorToInt(FMath::Fmod(FMath::Abs(G.At - G.From) / 1.2, 1.0) * Steps) % Steps;
		const int32 Shown = G.Way > 0 ? Frame : (Steps - Frame) % Steps;
		if (Shown != G.Frame) { G.Frame = Shown; if (const FProp* S = Props.Find(FString::Printf(TEXT("walk%d_%d"), G.Look, Shown))) G.Body->SetStaticMesh(S->Near.Mesh); }
		G.Body->SetWorldLocationAndRotation(ToUE(X, W->TownGround(X, Z, false) + .02, Z), FRotator(0, YawDeg(A + (G.Way > 0 ? 0 : UE_PI)), 0));
	}
}

// ---- levelled plots

void ARVWorld::SetPlots(TArray<FPlot>&& New)
{
	Plots = MoveTemp(New);
	PlotGrid.Reset();
	for (int32 i = 0; i < Plots.Num(); ++i)
	{
		const FPlot& P = Plots[i];
		const double R = FMath::Sqrt(P.W * P.W + P.L * P.L) + 7;
		for (int32 a = FMath::FloorToInt32((P.X - R) / 24); a <= FMath::FloorToInt32((P.X + R) / 24); ++a)
			for (int32 b = FMath::FloorToInt32((P.Z - R) / 24); b <= FMath::FloorToInt32((P.Z + R) / 24); ++b) PlotGrid.FindOrAdd(CellKey(a, b)).Add(i);
	}
}

// Metres to the nearest building, less than zero inside; 7 and more is just "far".
double ARVWorld::Built(double X, double Z, double* Floor) const
{
	const TArray<int32>* Near = Plots.Num() ? PlotGrid.Find(CellKey(FMath::FloorToInt32(X / 24), FMath::FloorToInt32(Z / 24))) : nullptr;
	double Best = 99, Sum = 0, Weight = 0;
	if (Near) for (const int32 i : *Near)
	{
		const FPlot& P = Plots[i];
		const double Dx = X - P.X, Dz = Z - P.Z, U = FMath::Abs(Dx * FMath::Cos(P.A) - Dz * FMath::Sin(P.A)) - P.W, V = FMath::Abs(Dx * FMath::Sin(P.A) + Dz * FMath::Cos(P.A)) - P.L;
		const double D = U > 0 && V > 0 ? FMath::Sqrt(U * U + V * V) : FMath::Max(U, V);
		Best = FMath::Min(Best, D);
		if (D > 7) continue;
		const double K = 1 / FMath::Cube(FMath::Max(0.0, D) + .4);
		Sum += K * P.Y; Weight += K;
	}
	if (Floor && Weight > 0) *Floor = Sum / Weight;
	return Best;
}
