#pragma once

#include "CoreMinimal.h"

// Game space follows the web version (track.mjs / drive.mjs): metres, x and z on the
// ground, y up, heading a measured so that forward = (sin a, cos a) in (x, z).
// Unreal space: centimetres, X/Y ground, Z up.
namespace RV
{
	inline FVector ToUE(double X, double Y, double Z) { return FVector(X * 100.0, Z * 100.0, Y * 100.0); }
	inline double YawDeg(double A) { return 90.0 - FMath::RadiansToDegrees(A); }
	inline double Wrap(double X) { return FMath::Atan2(FMath::Sin(X), FMath::Cos(X)); }
	inline double Follow(double A, double B, double K, double Dt) { return A + (B - A) * (1.0 - FMath::Exp(-K * Dt)); }
	inline double ClampAbs(double X, double N) { return FMath::Min(N, FMath::Max(-N, X)); }
	inline double Smoothstep(double E0, double E1, double X) { const double T = FMath::Clamp((X - E0) / (E1 - E0), 0.0, 1.0); return T * T * (3.0 - 2.0 * T); }
}

// One mountain road of the game. A linked one climbs its first road and comes down its second.
struct FRVGhat
{
	const TCHAR* Key;
	const TCHAR* Name;
	const TCHAR* Ground;   // whose terrain file
	const TCHAR* Foot;     // the lower end
	const TCHAR* Top;
	const TCHAR* Code;     // the highway
	double Km;
	int32 Low, High;
	const TCHAR* About;
	const TCHAR* Second = nullptr;
};

// The chosen ghat's road and the terrain around it, read from Content/Data.
class FRVTrack
{
public:
	static const FRVTrack& Get();
	static const TArray<FRVGhat>& Ghats();
	static int32 Find(const FString& Key);          // -1 when there is no such ghat
	static void Open(int32 Ghat, bool bDown);       // the world must be built again after this
	static bool Read(const FString& Key, int32& Ghat, bool& bDown); // "amba.down"
	static FString KeyOf(int32 Ghat, bool bDown) { return FString(Ghats()[Ghat].Key) + (bDown ? TEXT(".down") : TEXT(".up")); }
	static FString WayOf(int32 Ghat, bool bDown);   // "Bottom to top"
	static const TArray<FVector>& Shape(int32 Ghat); // x, z, height every 30 m, for maps

	const FRVGhat& Info() const { return Ghats()[Ghat]; }
	FString Key() const { return KeyOf(Ghat, bDown); }
	FString Way() const { return WayOf(Ghat, bDown); }
	int32 Ghat = 0, Serial = 0; // the serial changes with every road
	bool bDown = false;
	double Spot() const { return Show; }            // where the title screen's car stands

	bool IsValid() const { return Path.Num() > 1; }
	double Length() const { return L; }

	FVector2D At(double S) const;      // road centre (x, z)
	double Height(double S) const;     // road surface height
	double Grade(double S) const { return (Height(S + 5) - Height(S - 5)) / 10.0; }
	double Angle(double S) const;      // road heading
	double Bend(double S) const { return RV::Wrap(Angle(S + 12) - Angle(S - 12)); }
	double Terrain(double X, double Z) const; // raw SRTM elevation

	void DemBounds(double& OutX0, double& OutZ0, double& OutX1, double& OutZ1) const;

	FString Error;

private:
	struct FSeg { double X, Z, A, S, D; int32 I; };
	TArray<FVector3d> Points; // x, z, height
	TArray<FSeg> Path;
	double L = 0, Show = 2695;

	int32 Cols = 0, Rows = 0;
	double X0 = 0, Z0 = 0, Step = 20;
	TArray<float> Dem;

	void Load();
	void FindSpot();
	static FRVTrack& Mine();
	static bool ReadRoad(const FRVGhat& G, TArray<FVector3d>& Out, FString& Error);
	const FSeg& Segment(double S) const;
};
