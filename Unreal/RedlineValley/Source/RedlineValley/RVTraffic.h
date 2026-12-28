#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RVDrive.h"
#include "RVPack.h"
#include "RVTraffic.generated.h"

class ARVWorld;
class UStaticMesh;
class UStaticMeshComponent;
class USpotLightComponent;
class UPointLightComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;

// Everybody else on the ghat: buses, lorries, cars, rickshaws and two-wheelers both ways, and the
// tea stalls, viewpoints, people and animals beside the road. Shapes come from traffic.rvc
// (Unreal/tools/export-traffic.mjs), the driving from the web game's traffic.mjs.
UCLASS()
class REDLINEVALLEY_API ARVTraffic : public AActor
{
	GENERATED_BODY()

public:
	ARVTraffic();
	void Build(ARVWorld* World);
	static void Survey(ARVWorld* World); // tells the ground where the buildings will stand

	struct FScene
	{
		FVector Eye;
		int32 Drive = 0;       // changes with every new drive
		int32 Amount = 2;      // RVOpt::Traffic
		int32 Detail = 2;      // graphics level
		bool bMoving = true;   // not in a menu that stops the road
		bool bOutside = true;  // not in the garage
		bool bOncomingOnly = false; // the title screen's car stands in the other lane
		double SharedTime=-1;
		int32 SharedRace=0;
		bool bSolid = true, bSprint=false;
	};
	// Drives everyone on and lets the player's car touch them.
	void Update(FRVCarState& P, const FRVCarSpec& Car, const FScene& Now, float Dt);
	// How fast a car that drives itself may go behind whoever is in front.
	double Room(const FRVCarState& P, const FRVCarSpec& Car) const;
	bool TakeHorn(double& Hz, float& Level);
	float PassNoise = 0, PassTone = 0; // the nearest vehicle going by: loudness, and 0 small .. 1 lorry
	void Dots(TArray<FVector2D>& Out) const;
	int32 Count() const;
	struct FMovingBody { double X,Z,A,V,W,L; };
	void RaceGuide(FRVCarState& Driver,RVDrive::FBot& Mind,double Time,int32 Heat,int32 Amount) const;
	void Nearby(TArray<FMovingBody>& Out) const;

private:
	enum class ECoat : uint8 { Paint, Glass, Surface, Picture, Brake, Head, Glow, Shade, Plaster, Laterite, Tile, Tin, Concrete, Window };
	struct FShape { UStaticMesh* Mesh = nullptr; TArray<ECoat> Coats; };
	struct FAxle { FVector At; bool bFront; };
	struct FKind
	{
		FString Name;
		double Wide = .9, Long = 2, Radius = .32, FrontZ = 1.3, RearZ = -1.3;
		bool bSmall = false, bHeavy = false;
		TArray<FAxle> Wheels;
		TArray<FLinearColor> Paints;
		FVector Beam;
		FShape Near, Far, Left, Right;
	};
	struct FMover
	{
		int32 Kind = 0, Dir = 1, Order = 0;
		double Start = 0, S = 0, V = 0, Lane = 0, Home = 0, Cruise = 12, Limit = 12, Turn = 0, Spin = 0, Stunned = 0, Stuck = 0;
		bool bOn = true, bBraking = false, bPass = false;
		double PassLane = 0, Waited = 0; // Waited: for a gap at a hazard
		int32 Lead = -1; // -2 is the player
		int32 Lamps = -1;
		double X = 0, Z = 0, A = 0; // where it was last drawn
		TObjectPtr<USceneComponent> Root;
		TArray<UStaticMeshComponent*> Wheels;
		UMaterialInstanceDynamic* Brake = nullptr;
		UMaterialInstanceDynamic* Head = nullptr;
	};
	struct FSolid { double X, Z, A, Wide, Long, S; int32 Set = 0; bool IsHere() const; }; // Set: which hazards it belongs to, 0 always there
	struct FWalker { int32 Pad, Look; double From, To, Out, At, Way, Pause; int32 Frame; UStaticMeshComponent* Body; };
	struct FProp { FShape Near, Far; };

	TArray<FKind> Kinds;
	TMap<FString, FProp> Props;
	TArray<FMover> Fleet, Local;
	struct FBusRoute
	{
		TArray<FVector> Lane;
		TArray<double> Stops;
		double Progress=0, Hold=0;
		int32 StopIndex=0;
		UStaticMeshComponent* Rider=nullptr;
	};
	TArray<FBusRoute> Routes;
	struct FLanePlan { TArray<FVector> Points; TArray<double> Stops; };
	TArray<TArray<FLanePlan>> DistrictLanes;
	int32 ActiveDistrict = -1;
	void BuildServices();
	void RunServices(const FRVCarState& P,const FScene& Now,float Dt,bool bRun);
	double CityLimit(const FMover& F,double Want) const;
	double ServiceClock=0;
	int32 CityDrive=-1;
	TArray<FSolid> Solids;
	TArray<FWalker> Walkers;
	int32 Steps = 10;
	TWeakObjectPtr<ARVWorld> World;
	UPROPERTY() TObjectPtr<USceneComponent> Root;
	UPROPERTY() TArray<TObjectPtr<UObject>> Held;
	UPROPERTY() TArray<TObjectPtr<USceneComponent>> Parts;
	UPROPERTY() TArray<TObjectPtr<USpotLightComponent>> Beams;
	UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Bulbs;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Birds;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Plain;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Pane;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Signs;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Bulb;
	UPROPERTY() TObjectPtr<UMaterialInterface> Shade;

	int32 DriveSeen = -1, AmountSeen = -1;
	double Decide = 0, HornWait = 3, Clock = 0, BulbShown = -1, HornHz = 0;
	float HornLevel = 0;

	FShape Load(const RVPack::FFile& File, const RVPack::FValues& Sections, const FVector2D& Patch = FVector2D::ZeroVector, const RVPack::FValues* Away = nullptr, float AwaySize = 0);
	UStaticMeshComponent* Put(USceneComponent* Parent, const FShape& Shape, const FTransform& At, bool bShadow, float From, float To, const TMap<ECoat, UMaterialInterface*>& Own = {});
	void PutProp(const FString& Name, const FTransform& At, float Near = 7000, float Far = 32000, int32 Set = 0);
	TArray<TPair<UStaticMeshComponent*, int32>> Herds; // cows in the lane, with their set
	int32 HerdShown = -1;
	void Park(int32 Kind, const FTransform& At, const FLinearColor& Paint);
	void BuildTown();
	void UpdateTown(const FRVCarState& P, const FScene& Now, float Dt, bool bRun, float Night, double Glow);
	struct FLamp { FVector At; bool bStreet; };
	TArray<FLamp> LampSpots;
	TArray<USceneComponent*> DayMarket, NightFood, Shutters;
	int32 TradingHour=-1;
	struct FStroller {
		bool bStudent=false;
		UStaticMeshComponent* Umbrella=nullptr;
		UStaticMeshComponent* Bag=nullptr;
		double Pace=1.2, Due=0, Elapsed=0;
		FVector2D Centre=FVector2D::ZeroVector;
		int32 Look = 0, Frame = -1; double From = 0, To = 0, At = 0, Way = 1, Side = 1, Pause = 0; UStaticMeshComponent* Body = nullptr; };
	TArray<FStroller> Strollers;
	struct FCrosswalk
	{
		double S=0, Offset=0, Dir=1, Delay=0, NextFrame=0;
		int32 Look=0;
		UStaticMeshComponent* Body=nullptr;
		UStaticMeshComponent* Umbrella=nullptr;
	};
	TArray<FCrosswalk> Walkways;
	double CrossingLimit(double X,double Z,double A,double Long,double Want) const;
	double Here = 0, Aside = 0; // the player on the main road; far to the side when in another street
	double LampWait = 0, WindowShown = -1;
	UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> TownLamps;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> TownSigns;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Windows;
	void BuildFleet();
	void BuildLife();
	void Restart(double S);
	void Plan(const FRVCarState& P, const FRVCarSpec& Car, double PlayerV);
	void Place(FMover& F);
	void RacePose(FMover& F,double Centre,double Seconds,int32 Heat) const;
	void Meet(FRVCarState& P, const FRVCarSpec& Car, float Dt);
};
