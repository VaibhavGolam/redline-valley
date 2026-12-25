#pragma once

#include "CoreMinimal.h"
#include "RVFigure.h"

struct FRVCarState;

// Where a driver sits and what they hold, in the web game's space (x left, y up, z forward, metres).
struct FRVSeat
{
	FVector Hip = FVector(-.375, .575, -.325), Wheel = FVector(-.36, .881, .259);
	double Lean = .02, Curl = -.02, Elbow = .8, Tilt = .41, Radius = .154;
	bool bCabin = true; // the full cockpit, with pedals and a lever
	double Floor = .3;
	FVector Stick = FVector(-.018, .674, .274), Handbrake = FVector(-.126, .713, -.1);
};

// What the driver does: turns the wheel, each hand on its own half of it, changes gear, works the pedals.
class FRVDriver
{
public:
	void Reset();
	// Turns the wheel through quick bends and reports how the hands moved, for the self-test.
	static FString Check();
	// Returns true at the moment the lever goes into gear.
	bool Update(const FRVCarState& P, double Dt);
	FRVPose PoseIn(const FRVSeat& Seat) const;

	double Rim = 0;                      // how far the wheel is turned, radians, + to the right
	double Clutch = 0, Brake = 0, Gas = 0;
	// The player moves the lever with the mouse. X across the gate and Y along it, -1..1: 1 3 5 in front, 2 4 R behind.
	struct FLever
	{
		double X = 0, Y = 0, Grind = 0;
		bool bHeld = false;
		void Take(int32 Gear);                      // a hand goes on the knob
		int32 Push(double Dx, double Dy, int32 Gear); // moves it; returns the gear it stands in, -1 for neutral
		void Refuse();                              // the gear does not go in
		void Settle(int32 Gear, double Dt);         // let go: back to the middle, or home into its slot
	} Stick;
	double StickSide = 0, StickAlong = 0; // the gear lever's lean, as rotation.z and rotation.x in three.js
	double Lever() const { return -.135 - .794 * Pull(); } // the handbrake's angle

private:
	// Off is how far up the rim a hand sits from a quarter to three.
	struct FArm { double Off = 0, T = 1, Dur = .2, From = 0, To = 0, Hold = 1; bool bMoving = false; };
	FArm Arm[2];
	double RimSpeed = 0, Quiet = 0, Look = 0;
	int32 Gear = 1;
	double FromSide = 0, FromAlong = 0, Since = 9, Length = .6;
	bool bKnocked = true, bPressed = false;
	double Travel = 0, HoldLever = 0;
	double Holding = 0; // the hand rests on the lever while the player moves it
	double Reach() const; // 0 left hand on the wheel, 1 on the gear lever
	double Grasp() const { return FMath::SmoothStep(0.0, .62, Travel); }
	double Pull() const { return FMath::SmoothStep(.58, 1.0, Travel); }
	void Release(int32 I, double To, double Seconds);
};
