#pragma once

#include "CoreMinimal.h"
#include "RVFleet.h"
#include "RVDriver.h"

class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UTexture2D;
class UTexture;
class UObject;

// The procedural meshes one car is drawn with. The owner creates them; Dress fills them.
struct FRVCarParts
{
	UProceduralMeshComponent* Body = nullptr;
	UProceduralMeshComponent* Mirrors = nullptr; // door mirrors, seen from inside too
	UProceduralMeshComponent* Cabin = nullptr;
	UProceduralMeshComponent* Seats = nullptr;
	UProceduralMeshComponent* Rim = nullptr;
	UProceduralMeshComponent* Gauges = nullptr;
	UProceduralMeshComponent* Needles[2] = {nullptr, nullptr};
	TArray<UProceduralMeshComponent*> Wheels; // four turning wheels, then four fixed hubs
	// The rest by name: lid, lining, rimOut, stick, handbrake, pedal0-2, and what is under the bonnet.
	TMap<FString, UProceduralMeshComponent*> Named;
};

// Reads Content/Data/Cars/<style>.rvc, exported from the web game's car.mjs by
// Unreal/tools/export-vehicles.mjs: the car with every garage part it can wear.
struct FRVCarModel
{
	struct FWheel { FVector Position; bool bLeft; };
	TArray<FWheel> Wheels;
	FVector CabinOffset = FVector::ZeroVector;
	FTransform GaugesAt, RimAt, NeedleAt[2];
	TMap<FString, FTransform> Spots; // where the moving parts sit
	FVector BodySize = FVector(200, 85, 140); // of the painted shell, cm
	double LidOpen = -1.155;         // the bonnet's angle when it is up
	FRVSeat Inside, Outside;         // the driver in the cockpit, and behind the windows
	TArray<FVector> Tips;            // ends of the exhaust pipes, on the body
	TArray<FTransform> Rotors[3];    // the turbos' wheels, for each turbo choice
	// The mirrors with a live picture: centre and driver's side.
	UMaterialInstanceDynamic* Lens[2] = {nullptr, nullptr};
	FVector SideLensAt = FVector::ZeroVector; // middle of the driver's side lens
	int32 SideLens = -1;                      // its section in Mirrors
	UMaterialInstanceDynamic* PlainLens = nullptr; // what that lens looks like from outside
	// Lamps, so the car can light them.
	TArray<UMaterialInstanceDynamic*> BrakeLamps, HeadLamps;
	TArray<FLinearColor> BrakeBase, HeadBase;
	TArray<bool> HeadOnLeft, BrakeOnLeft;
	UMaterialInstanceDynamic* Dial = nullptr;
	TMap<FString, UTexture2D*> Dials; // one picture per gear label

	bool Load(const FString& Style, UObject* Outer, const FRVCarParts& Parts, FString& OutError);
	// The engine bay, gearbox and springs, read when the garage is first opened.
	bool LoadWorks(UObject* Outer);
	// Rebuilds what these parts change. Plate is the picture for the number plates.
	// Sheet is the picture with the player's own design, or none.
	void Dress(const FRVBuild& Build, UObject* Outer, const FRVCarParts& Parts, UTexture* Plate, UTexture* Sheet = nullptr);
	// The highest point of the painted body this far forward of the middle, in metres.
	double HeightAt(double Forward) const;
	// Everything the garbage collector must keep.
	void Collect(TArray<TObjectPtr<UObject>>& Out) const;

	// three.js car space (+x left, +y up, +z forward, metres) to Unreal (cm).
	static FVector ToUE(double X, double Y, double Z) { return FVector(Z * 100.0, -X * 100.0, Y * 100.0); }
	// A turn about three.js z (the axis the rim and the dial needles spin on).
	static FQuat TurnZ(double Radians);

private:
	struct FLook { FLinearColor Color, Emit; float Metal = 0, Rough = .5f; };
	struct FShape { TArray<FVector> V, N; };
	struct FPiece
	{
		FShape At;
		TArray<int32> T;
		TArray<FVector2D> UV;
		TArray<FLinearColor> C;
		FString Kind, Lamp, Side;
		FLook Look;
		float Opacity = 1;
		int32 Image = -1;
		int32 Grain = 0; // what it is made of, for M_RV_Cabin
		TMap<int32, uint32> When;          // garage row -> choices that show this piece
		TMap<int32, TArray<FLook>> Tints;  // garage row -> finish for every choice
	};
	TMap<FString, TArray<FPiece>> Pieces;
	TArray<UTexture2D*> Images;
	TArray<UObject*> Pictures;
	// What each part is wearing, so a change only touches the parts it shows on.
	struct FWorn { TArray<UObject*> Finishes; TArray<UMaterialInstanceDynamic*> Brake, Head; TArray<FLinearColor> BrakeBase, HeadBase; TArray<bool> Left, RearLeft; };
	TMap<FString, FWorn> Worn;
	FRVBuild Last;
	FString WorksFile;
	// The car's own engine, kept while another one stands in the bay.
	TMap<FString, TArray<FPiece>> OwnEngine;
	TArray<FTransform> OwnRotors[3];
	int32 InBay = 0;
	void SwapEngine(int32 Swap, UObject* Outer);

	void FindTips(const FRVBuild& Build);
	void ReadParts(const struct FRVPackRef& File, UObject* Outer);
};
