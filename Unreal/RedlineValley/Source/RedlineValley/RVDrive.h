#pragma once

#include "CoreMinimal.h"
#include "RVFleet.h"

// Port of drive.mjs and slide.mjs (V28): the tuned arcade model, run at 120 Hz on the ghat.
// Tools/check-drive.mjs compares it with the web game step by step.

struct FRVInput
{
	float Throttle = 0;   // 0..1  (W / right trigger)
	float Brake = 0;      // 0..1  (S / left trigger)
	float Steer = 0;      // -1..1 (A/D / left stick), +1 = right
	bool Handbrake = false;
	bool Clutch = false;  // manual only
};

struct FRVCarState
{
	int32 Car = 0; // in FRVFleet::Get().Cars
	FRVTune Tune;
	double Boost = 0; // turbo pressure
	double X = 0, Y = 0, Z = 0, S = 0, A = 0;
	double V = 0, Lat = 0, Yaw = 0, SteerAmount = 0, Gas = 0, Brake = 0, Pressure = 0;
	int32 Gear = 1;
	bool bManual = false, bClutch = false, bFinished = false, bHandbrake = false, bHighCam = false;
	double Rpm = 900, Shift = 0, Roll = 0, Pitch = 0, Slope = 0, Time = 0, Travel = 0;
	double Spin = 0, RearSpin = 0, WheelSlip = 0, Lift = 0, Lock = 0, Burn = 0;
	double Main = 0; // the last place on the main road, for those who race along it
	double ReverseHold = 0, Cooldown = 0, Drift = 0, Slip = 0, Damage = 0, Shock = 0, Side = 0;
	// A slide in progress: direction, how fast the tail swings, and the reward for a clean one.
	int32 Skid = 0;
	double Swing = 0, Charge = 0, Idle = 0, Kick = 0, Hold = 0;
	int32 Wall = 0, Lost = 0;
	double Dents[4] = {0, 0, 0, 0};
	double Wet = 0;
	int32 Compound = 1;
	bool bABS = true, bTC = true, bESC = true;
	double TyreC = 28, Wear = 0, DiscC = 32, Fade = 0, GripScale = 1;
	double RollRate = 0, PitchRate = 0, Heave = 0, HeaveRate = 0;
	// Last barrier hit, for camera shake and sound.
	double ImpactForce = 0;
	int32 Impacts = 0;
};

namespace RVDrive
{
	FRVCarState Start(double S, int32 Car, const FRVTune& Tune = FRVTune());
	FRVCarState Arrive(int32 Place, int32 Car, const FRVTune& Tune = FRVTune()); // a free drive, from beside a place in the town
	const FRVCarSpec& Spec(const FRVCarState& P);
	void Step(FRVCarState& P, const FRVInput& K, double D);
	bool SelectGear(FRVCarState& P, int32 G);
	void Automatic(FRVCarState& P);
	// A knock from another vehicle: Side +1 left, End +1 front.
	void Crash(FRVCarState& P, double Closing, double Side, double End);
	FString Label(const FRVCarState& P);
	// The driver behind a computer rival: steers, brakes, drifts and shifts through the same model.
	// Skill 0..1, Lane is where it wants to be across the road, Room the speed traffic or the player allows.
	struct FBot { double Skill = .7, Lane = 1.2, Room = 99, Flair = .5; double Drifting = 0, Rest = 0; int32 Way = 0; };
	FRVInput Bot(FBot& B, const FRVCarState& P, double D);
	// The set-up of a car: which wheels are driven (1 front, 2 rear, 3 all four), its gears and its engine.
	int32 Layout(int32 Car, const FRVTune& Tune);
	int32 Gears(int32 Car);
	double Geared(int32 Car, const FRVTune& Tune, int32 Gear);  // engine speed for every m/s
	double ShiftAt(int32 Car, const FRVTune& Tune);             // where the automatic changes up
	double FinalDrive(const FRVTune& Tune);                     // as it is written on the axle
	double Strength(int32 Car, const FRVTune& Tune);            // the engine against its factory one
	// Runs a fixed set of inputs and writes the car's path, for comparison with the web game.
	void Trace(const FString& File);
	// Sends computer drivers over every road, both ways.
	void TraceRoads(const FString& File);
}
