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

// Somewhere in the town to begin a free drive.
struct FRVPlace { const TCHAR* Name; const TCHAR* About; double X, Z; };

// The chosen ghat's road and the terrain around it, read from Content/Data.
class FRVTrack
{
public:
	static const FRVTrack& Get();
	static const TArray<FRVGhat>& Ghats();
	static int32 Find(const FString& Key);          // -1 when there is no such ghat
	static void Open(int32 Ghat, bool bDown, bool bLoop = false);       // the world must be built again after this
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

	// ---- a town: streets that leave the main road. Each has its own stretch of S, far beyond the main road's:
	// everything that asks for a place by S works on them as it is.
	static constexpr double Apart = 300000;
	bool bRegion = false;
	struct FHub { FString Name; double Centre, Pitch, Width; int32 First; };
	struct FLeg { int32 Index; double Start, End; bool Down; };
	TArray<FHub> Hubs;
	TArray<FLeg> Legs;
	int32 District(double S) const;
	double Spawn(int32 Index, bool Down, bool& Reverse) const;
	FString RegionLabel(double S, double Heading) const;
	struct FStreet { int32 First = 0, Num = 0; double Base = 0, Long = 0, Half = 4.9; bool Shut[2] = {false, false}; int32 Access=-2; };
	struct FCross { double X, Z, R; };                 // an open crossing: no kerbs inside it
	double Town = 0;                                   // how much of the main road runs through the town
	double Out(double S) const { return bDown ? L - S : S; } // metres from the town end of the main road
	bool InTown(double S) const { return Town > 0 && (IsStreet(S) || Out(S) < Town || District(S) >= 0); }
	static bool IsStreet(double S) { return S > Apart / 2; }
	const TArray<FStreet>& Streets() const { return All; } // the first one is the main road
	const TArray<FCross>& Crossings() const { return Crosses; }
	int32 Which(double S) const { return IsStreet(S) ? FMath::Clamp(FMath::RoundToInt32((S - Apart * .3) / Apart), 1, FMath::Max(1, All.Num() - 1)) : 0; }
	double Half(double S) const { return All.Num() ? All[Which(S)].Half : 4.9; } // to the edge of the tarmac
	double Kerb(double S) const { return InTown(S) ? Half(S) + .75 : 4.93; }     // to where a car is stopped
	TArray<FVector2D> Lake;
	double Level = 0;                                  // its water
	TArray<FVector> River;                             // x, z, water height
	FVector2D Middle = FVector2D::ZeroVector;
	// The nearest point of one street, looked for from Near. False beyond its ends.
	bool Project(int32 Street, double X, double Z, double Near, double& OutS, double& OutSide) const;
	struct FHit { int32 Street; double S, Side; bool bPast; }; // bPast: beyond an end, and Side is how far off
	using FHits = TArray<FHit, TInlineAllocator<8>>;
	void Around(double X, double Z, FHits& Out) const; // every street within some 40 m
	double Surface(double X, double Z, double Other) const; // the tarmac: one smooth sheet over every crossing
	bool MainAt(double X, double Z, double& OutS, double& OutSide) const;
	static void OpenStreets(bool bWant) { Mine().bOpen = bWant; } // shut in races: everyone takes the same way
	bool StreetsOpen() const { return bOpen && All.Num() > 1; }
	static const TArray<FRVPlace>& Places();
	static int32 TownGhat();                           // the road that begins in the town
	static const TArray<TArray<FVector2D>>& Plan();    // for the map: the main road, the streets, and the lake last
	// The street beside a place, a little before it. bBack: facing the way S falls.
	bool Beside(int32 Place, double& OutS, bool& bBack) const;

private:
	bool bOpen = true;
	TArray<FStreet> All;
	TArray<FCross> Crosses;
	TMap<int64, TArray<TPair<int32, double>>> Grid;
	void LoadTown();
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
