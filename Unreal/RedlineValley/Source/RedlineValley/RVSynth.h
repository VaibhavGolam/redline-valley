#pragma once

#include "CoreMinimal.h"

struct FRVCarState;
struct FRVCarSpec;

// The web game's engine.mjs, sample by sample: six harmonic banks and filtered noise through a cabin
// filter and a limiter, with turbo, shift and overrun bursts. Horn, tyre scrub and thumps on top.
class FRVSynth
{
public:
	// Aims every filter and level at the car's present state. Call before each short block.
	void Aim(const FRVCarState& P, const FRVCarSpec& Car, bool bInside, double Dt);
	void Generate(float* Out, int32 Count, float SampleRate, float Volume, bool bHorn, float Skid);
	void Hit(float Force) { Thump = FMath::Max<double>(Thump, Force); }
	void Reset();
	void Pop(float Force); // fire in the exhaust
	void Knock(float Force) { Click = FMath::Max<double>(Click, Force); } // the gear lever
	// Somebody else's horn, and the noise of a vehicle going by (0..1; Tone 0 a scooter, 1 a lorry).
	void Toot(double Hz, float Level) { TootHz = Hz; TootLevel = Level; TootAt = 0; }
	void Pass(float Level, float Tone) { PassTo = Level; PassTone = Tone; }
	void Thunder(float Force) { Rumbling = FMath::Max<double>(Rumbling, Force); Rolling = 0; Crack = FMath::Max(0.0, (Force - .55) * 2.2); }
	// Loudness of each kind of sound. Rain is how hard it falls, 0..1; Roof: heard from inside the car.
	struct FMix { float Engine = 1, Tyres = 1, Effects = 1, Weather = 1, Rain = 0; bool bRoof = false; float Falls = 0; } Mix;
	// For checking against the web game: steady notes of several cars, as raw 48 kHz floats.
	static void Test(const FString& Folder);

private:
	// A value that glides to its target, like setTargetAtTime.
	struct FGlide { double Now = 0, To = 0, Time = .032; void Set(double V, double T = .032) { To = V; Time = T; } };
	enum class EKind : uint8 { Low, Band };
	struct FFilter
	{
		double B0 = 0, B1 = 0, B2 = 0, A1 = 0, A2 = 0, X1 = 0, X2 = 0, Y1 = 0, Y2 = 0;
		void Tune(EKind Kind, double Hz, double Q, double Rate);
		double Run(double X);
	};
	struct FVoice { EKind Kind = EKind::Low; double Q = 1; FFilter Filter; FGlide Cut, Level; double Shown = 0; };
	struct FLayer { FVoice Voice; FGlide Hz; double Phase = 0; };
	struct FBurst { double Wait = 0, Age = 0, Peak = 0, From = 0, End = 0, Length = 0, Q = 1; FFilter Filter; };
	enum { Exhaust, Intake, BodyTone, Rasp, Cam, Collector, NumLayers };

	static constexpr int32 Size = 2048;
	static const TArray<float>& Waves(); // [profile][layer][sample]

	bool bReady = false, bArmed = false;
	FLayer Layer[NumLayers];
	FVoice Hiss, Rumble, Breath, Turbo, Second;
	FFilter Flutter, Cabin;
	FGlide Irregular, PulseHz, Depth, CabinHz, Out, RoadBed, AirRush, SprayHiss;
	TArray<FBurst> Bursts;
	int32 Profile = 0, Gear = 1;
	double Boost = 0, Previous = 0, PulsePhase = 0, Clock = 0, Envelope = 0;
	double HornPhase = 0, Noise = 0, Scrub = 0, Thump = 0, ThumpNoise = 0, Click = 0, ClickPhase = 0, Rumbling = 0, RumbleNoise = 0, Rolling = 0;
	double Crack = 0, Snap = 0, CrackNoise = 0, RumbleSlow = 0, Swell = 1, SwellTo = 1;
	double FallsLevel = 0, FallsLow = 0, FallsSlow = 0;
	double RainLevel = 0, RainLow = 0, RainCut = .5, Drops = 0, DropTone = 0, DropPhase = 0;
	double TootHz = 0, TootAt = 9, TootPhase = 0, TootLevel = 0, PassTo = 0, PassNow = 0, PassTone = 0, PassLow = 0, PassPhase = 0;
	uint32 Seed = 0x9e3779b9u;

	void Prepare();
	double White();
	void Burst(double Wait, double Level, double From, double End, double Length, double Q);
};
