#pragma once

#include "CoreMinimal.h"

class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UObject;

// The driver's choices, one row each in the wardrobe. Kept in the profile by key.
struct FRVLookRow
{
	const TCHAR* Key;
	int32 Tab;
	const TCHAR* Label;
	int32 Default;
	TArray<FString> Names;
	TArray<uint32> Colours; // 0xRRGGBB, one per name; empty for shapes
};
namespace RVLook
{
	enum : int32 { Gender, Face, Skin, Eyes, Mood, Beard, Hair, HairTint, Hat, Glasses, Top, Jacket, Accent, Trousers, Shoes, Gloves, Num };
	const TArray<FRVLookRow>& List();
	const TArray<FString>& Tabs();
	int32 Value(const TMap<FString, int32>& Look, int32 Id); // the default when nothing was picked
	FLinearColor Swatch(int32 Id, int32 Value);
}

// Where one hand is. The bar it holds runs through At. Open: 0 a fist round the bar, 1 fingers out.
struct FRVHold { FVector At = FVector::ZeroVector; FQuat Turn = FQuat::Identity; double Open = 0; };

// A whole pose, in the web game's space: x left, y up, z forward, metres.
struct FRVPose
{
	FVector Hip = FVector(0, .945, -.0126);
	double Lean = 0, Curl = 0, Elbow = .55, Knee = .12, Yaw = 0, Nod = 0, Breath = 0;
	bool bHands = false, bFeet = false;
	FRVHold Hand[2]; // left, right
	FVector Foot[2] = {FVector::ZeroVector, FVector::ZeroVector};
	double FootPitch[2] = {0, 0};
};

// The jointed person: figure.mjs and driver-model.mjs in C++. The body is bent on the processor,
// spread over its cores; the head and hair are stiff and only moved.
class FRVFigure
{
public:
	void Wear(const TMap<FString, int32>& Look, UObject* Outer, UProceduralMeshComponent* Body, UProceduralMeshComponent* Head, bool bCloseUp = false);
	void Pose(const FRVPose& Want, bool bForce = false);
	bool IsReady() const { return BodyMesh != nullptr; }
	void Collect(TArray<TObjectPtr<UObject>>& Out) const;
	// How a closed hand sits: where the thumb points, where the fingers go, where the palm looks. Side is 1 for left.
	static FQuat Clasp(double Side, const FVector& Thumb, const FVector& Fingers, const FVector& Palm);
	static FQuat OnWheel(int32 Hand); // in the wheel's axes
	double HipHeight() const;         // standing straight
	bool IsWoman() const { return Kind == 1; }

private:
	struct FSkinned
	{
		int32 Section = -1;
		TArray<FVector3f> V, N;
		TArray<uint8> Bone; // two per point
		TArray<float> Weight;
	};
	FSkinned Core, Fist, Palm, Neck; // body and feet, gripping hands, open hands, the neck
	int32 Kind = 0; // 0 a man, 1 a woman
	UProceduralMeshComponent* BodyMesh = nullptr;
	UProceduralMeshComponent* HeadMesh = nullptr;
	TArray<UObject*> Finishes;
	FVector BonesAt[32];
	FQuat BonesTurn[32];
	FQuat Cuff[2]; // the wrists, in line with the forearms
	FRVPose Now;
	void Bend(FSkinned& S, const double* Open);
};
