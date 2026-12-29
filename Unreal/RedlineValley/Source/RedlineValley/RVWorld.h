#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RVWorld.generated.h"

class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UDirectionalLightComponent;
class USkyAtmosphereComponent;
class USkyLightComponent;
class UExponentialHeightFogComponent;
class UHierarchicalInstancedStaticMeshComponent;
class UPostProcessComponent;
class UStaticMeshComponent;

// Builds the chosen ghat from Content/Data: terrain from SRTM, the road with verges,
// barriers and bend chevrons, forest and undergrowth, sky, sun and fog.
UCLASS()
class REDLINEVALLEY_API ARVWorld : public AActor
{
	GENERATED_BODY()

public:
	ARVWorld();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	// 0 sunrise, 1 morning, 2 afternoon, 3 evening, 4 night
	// 5: the day passes by itself. Otherwise the light glides over to the new hour unless bNow.
	void SetTimeOfDay(int32 Preset, bool bNow = false);
	void StartClock(); // the same sky and showers for both cars in a race
	// The garage: no sun, fog or night, whatever the hour outside.
	void SetIndoors(bool bIn);
	int32 CityHour() const { return TimeOfDay; }
	int32 GetTimeOfDay() const { return bPassing ? 5 : TimeOfDay; }
	FString TimeName() const;
	bool IsDark() const { return Night() > .5; }
	double Night() const { return (TimeOfDay == 4 ? Mix : 0) + (HourWas == 4 ? 1 - Mix : 0); }
	double Misty() const { return Mist; }
	bool NeedLamps() const { return Night() > .2 || Gloom() > .5 || Mist > .3; }
	void SetBeams(bool bOn) { bBeams = bOn; } // light shafts in fog, for stronger graphics cards
	// Keep the original weather IDs stable for saves and private rooms.
	UFUNCTION(BlueprintCallable, Category="Redline|Weather", meta=(AdvancedDisplay="bNow"))
	void TransitionWeather(int32 Preset, bool bNow = false) { SetWeather(Preset, bNow); }
	UFUNCTION(BlueprintCallable, Category="Redline|Weather")
	void SetRoadFilm(float Amount) { FilmTarget = Amount < 0 ? -1.f : FMath::Clamp(Amount,0.f,1.f); }
	UFUNCTION(BlueprintPure, Category="Redline|Weather")
	float RoadFilm() const { return float(Wet); }
	void SetAtmospherics(bool bEnabled);

	void SetWeather(int32 Kind, bool bNow = false);
	int32 GetWeather() const { return Weather; }
	double Wetness() const { return Wet; }   // the road, 0..1; dries slowly
	double Rainfall() const { return Rain; } // falling now, 0..1
	void SetPicture(float Brightness, float Blur);
	// How dark the clouds make it, 0..1: headlights come on in a storm.
	double Gloom() const { return Cloud * FMath::Min(1.0, Rain * 2); }
	// Where the rain is seen from, and the car that keeps it off. Road: the centre line beside the car.
	struct FRainView { FVector Eye, Car, Forward, Road, RoadWay; double Half = 200, Wide = 85, Roof = 130; bool bHide = false; };
	void DrawRain(const FRainView& View, float Dt);
	double Clock() const { return RainClock; }
	FLinearColor RainLight() const; // the colour of lit water; alpha is how solid it looks
	bool TakeThunder(float& Force);  // true once for each clap
	void SetRainDetail(float Part) { RainPart = Part; }
	// Four corners with random numbers, for materials that move them.
	static void Squares(UProceduralMeshComponent* Mesh, int32 Count, float Spread, UMaterialInterface* Mat, bool bWheels = false);
	double BuildSeconds = 0;
	// Takes the old ghat down and builds the one FRVTrack holds now, in steps with a line for the loading screen.
	struct FStep { FString Text; TFunction<void()> Do; };
	TArray<FStep> BuildSteps();
	// Level ground beside the road for a tea stall (kind 0), two of them (1) or a viewpoint (2).
	// Kind 3 is a waterfall with a pool.
	enum : int32 { Falls = 3 };
	struct FPad { double S, X, Z, A, Y, Slope; int32 Side, Kind; double Long, Deep; };
	TArray<FPad> Pads;
	const FPad* PadAt(double S, int32 Side) const; // Side 0: either
	bool IsWall(double S, int32 Side) const { return Rise(S, Side) > 1.4 && !PadAt(S, Side); }
	struct FPool { FVector At, Hit; double S; UStaticMeshComponent* Surface; UMaterialInstanceDynamic *Mat, *Foam; };
	TArray<FPool> Pools; // their parts live in Pieces
	const FPool* NearPool(const FVector& Eye, double& Far) const; // metres
	// Hazards (RVHazards.cpp): a set of them on the road, 0 for none.
	void SetHazards(int32 Set);
	struct FStream { FVector Hit; double S; int32 Set; UMaterialInstanceDynamic *Foam, *Film; };
	const FStream* NearStream(const FVector& Eye, double& Far) const;
	// Moves what the car knocks over; returns how many it struck now.
	int32 RunHazards(const FVector& Car, const FVector& Moving, double Yaw, double Wide, double Long, float Dt);
	void DrawFalls(const class UCameraComponent* Eye, int32 Detail);
	// A true mirror picture for a flat surface: drawn again from the other side of it.
	void Reflect(const class UCameraComponent* Eye, double PlaneZ, class UPrimitiveComponent* Surface, UMaterialInstanceDynamic* Mat, int32 Tall);
	double TownGround(double X, double Z, bool bLow) const;
	bool OnWater(double X, double Z, double Margin) const;
	struct FPlot { double X, Z, A, W, L, Y; }; // half sizes and the floor
	TArray<FPlot> Plots; // where buildings stand: level, and nothing grows there
	TMap<int64, TArray<int32>> PlotGrid;
	void SetPlots(TArray<FPlot>&& New);
	double Built(double X, double Z, double* Floor = nullptr) const;
	UPROPERTY() TObjectPtr<class ARVTraffic> Traffic;
	// How far plants and shadows reach, for the graphics setting.
	void SetDetail(float Scale, float ShadowMetres, int32 Cascades);

	UPROPERTY(VisibleAnywhere) TObjectPtr<USceneComponent> Root;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UDirectionalLightComponent> Sun;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UDirectionalLightComponent> Moon;
	UPROPERTY(VisibleAnywhere) TObjectPtr<USkyAtmosphereComponent> Atmosphere;
	UPROPERTY(VisibleAnywhere) TObjectPtr<USkyLightComponent> SkyLight;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UExponentialHeightFogComponent> Fog;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> SkyDome;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UPostProcessComponent> Post;

private:
	struct FRoadPt { double X, Z, Y, S; };
	TMap<int64, TArray<FRoadPt>> Cells;
	int32 TimeOfDay = 1, Weather = 0;
	int32 HourWas = 1;          // the light comes from HourWas and goes to TimeOfDay
	double Mix = 1, MixFor = 5, HourFor = 0, Mist = 0, ShownMist = -1, StrikeAt = -9, StrikeSeed = 0, Bolt = 0;
	bool bPassing = false, bBeams = false;
	int32 PictureShown[2] = {-1, -1};
	float Strokes[4] = {0, 9, 9, 9};
	double FogHour() const;
	UPROPERTY() TObjectPtr<class UVolumetricCloudComponent> CloudLayer;
	float FilmTarget = -1;
	double Snow = 0, Cover = 0;
	double Wet = 0, Rain = 0, Cloud = 0, RainClock = 0, Passing = 0;
	double ShownCloud = -1, ShownRain = -1, Flash = 0, ShownFlash = 0, NextFlash = 6, ThunderAt = -1, ThunderForce = 0;
	float RainPart = 1;
	bool bIndoors = false, bSnap = true;
	FVector EyeWas = FVector::ZeroVector, Ride = FVector::ZeroVector;
	void UpdateWeather(float Dt);
	void ApplyLight();
	UPROPERTY() TObjectPtr<class UMaterialParameterCollection> Shared;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Streaks;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Splashes;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> StreakMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SplashMat;

	UPROPERTY() TArray<TObjectPtr<class UStaticMeshComponent>> Pieces;
	UPROPERTY() TArray<TObjectPtr<class UTextRenderComponent>> Letters; // on the kilometre stones
	UPROPERTY() TArray<TObjectPtr<UHierarchicalInstancedStaticMeshComponent>> Plants;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SkyMat;
	UPROPERTY() TObjectPtr<UMaterialInterface> RoadMat;
	UPROPERTY() TObjectPtr<UMaterialInterface> LandMat;
	UPROPERTY() TObjectPtr<UMaterialInterface> StoneMat;
	UPROPERTY() TObjectPtr<UMaterialInterface> ConcreteMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> PropMat;
	UPROPERTY() TObjectPtr<UMaterialInterface> SteelMat;

	// Everything planted by mesh name, handed to instanced components at the end.
	TMap<FString, TArray<FTransform>> Placed;
	TArray<float> PlantReach; // metres, one per entry in Plants
	void Plant(const TCHAR* Mesh, const FVector& At, float Yaw, float Scale, const FVector& Up = FVector::UpVector);
	void CommitPlants();

	struct FCone { TWeakObjectPtr<UStaticMeshComponent> Body; FTransform Home; FVector Way = FVector::ZeroVector, Axis = FVector::UpVector; double Spin = 0, Floor = 0; int32 Set = 1; bool bFlying = false, bDown = false; };
	TArray<FCone> Cones;
	TArray<FStream> Streams;
	TArray<TWeakObjectPtr<class UPrimitiveComponent>> HazardParts[3];
	void FindHazards();
	void BuildHazards();
	double Bank(double S, int32 Side, double U) const; // the height of the roadside just as it was built

	// The town (RVTown.cpp).
	FBox2D LakeBox = FBox2D(ForceInit), RiverBox = FBox2D(ForceInit);
	UPROPERTY() TObjectPtr<UMaterialInterface> LakeMat;
	void MeasureTown();
	void BuildTown();
	void BuildLake();
	double TownShare(double X, double Z) const;

	static int64 CellKey(int32 I, int32 J) { return (int64)I * 1000003 + J; }
	void IndexRoad();
	void FindPads();
	void FindFalls();
	void BuildFalls();
	UPROPERTY() TObjectPtr<class USceneCaptureComponent2D> Twin;
	UPROPERTY() TObjectPtr<class UTextureRenderTarget2D> TwinView;
	// The height of the ground once the lay-bys are levelled; bOn when the point is on one.
	double Level(double X, double Z, double H, bool* bOn = nullptr) const;
	bool Nearest(double X, double Z, double& OutDist, double& OutY) const;
	double Cone(double X, double Z) const;
	// True when a point next to the road at S lies closer to another stretch of it (a hairpin's other arm).
	bool Foreign(double X, double Z, double S, double U) const;
	double Band(double T, double RoadY, double U) const;
	double GroundAt(double X, double Z, double Sink = 2.5) const;
	// How far the hillside stands above (or drops below) the road on one side, averaged over 40 m.
	double Rise(double S, int32 Side) const;

	void NewPiece(const FVector& Origin, bool bShadow, const TArray<TPair<struct FRVMeshBuilder*, UMaterialInterface*>>& Parts);
	void Clear();
	void SpawnTraffic();
	void BuildSky();
	void BuildRoad();
	void BuildTerrain();
};
