#pragma once
#include "CoreMinimal.h"
#include "RVDrive.h"
#include "RVLink.h"

// One local stage per road direction. The replay never drives the simulation.
struct FRVStage
{
	struct FFrame
	{
		FRVMoment M;
		float Spin=0, Rear=0, Yaw=0, Heave=0, Damage=0, Dent[4]={};
		void Serialize(FArchive& Ar);
	};
	struct FGate
	{
		double Begin=0, End=0, Entered=-1, Value=0, Chain=1, Grace=0;
		float Top[3]={};
		bool bDone=false;
	};
	TArray<FFrame> Tape, Best;
	TArray<int32> Progress;
	double Split[3]={}, SectorBest[3]={}, LastSplit=0, Delta=0, NextSample=0, Record=0;
	double Length=0, Furthest=0, LastTime=0, BannerEnd=0, Start=0;
	int32 Sector=0, BestCar=0, Impacts=0, Gate=0;
	bool bPractice=false, bRanked=false, bFull=false, bNewGhost=false, bSaveError=false;
	FString Base, Banner;
	FGate Gates[3]; // speed trap, drift section, flying average
	void Begin(const FString& ProfilePath, const FRVCarState& P, bool bCanRank);
	void Step(const FRVCarState& P);
	void Complete();
	static FFrame Sample(const TArray<FFrame>& Frames,double Time);
	double TimeAt(double S) const;
	static void Pose(const FFrame& F, FRVCarState& P);
	static const TCHAR* Name(int32 I);
	void Boards(bool bWrite);
	static FString Check(const FString& Path);
};
