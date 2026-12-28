#pragma once
#include "CoreMinimal.h"

namespace RVSprint
{
	struct FCourse
	{
		int32 From,To,Sign;
		double Start,Length;
		FString Destination,Key;
		double At(double Travel) const;
		double Progress(double S) const;
	};
	struct FDriver { const TCHAR* Name; const TCHAR* Style; int32 Car; double Top,Grip,Accel; };
	const FDriver& Driver(int32 Id);
	FCourse Course(int32 Road,bool Down);
	const TArray<FVector>& Preview(int32 Road);
	FString Verify();
}

struct FRVSprint
{
	bool Active=false,Down=false,Won=false,Record=false;
	int32 Road=0,Driver=0;
	RVSprint::FCourse Route{};
	double Clock=-3.5,Distance=0,Speed=0,OpponentTime=0,Result=0,Time=0,Lane=-2.15;
	double Aim=-2.15,Rate=0,Hold=0,Defend=0,Limit=100;
	void Advance(double Dt,double Wet);
};
