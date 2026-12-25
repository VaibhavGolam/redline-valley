#include "RVDriver.h"
#include "RVDrive.h"

namespace
{
	// How far a hand can go with the rim before the wrist gives up: over the top, and down to the lap.
	constexpr double High = 2.0, Low = -1.25, Apart = 2.5;
	double Ease(double X) { X = FMath::Clamp(X, 0.0, 1.0); return X * X * (3 - 2 * X); }
	double Between(double T, double A, double B) { return Ease((T - A) / (B - A)); }
	double Glide(double Now, double Want, double Rate, double Dt) { return Want + (Now - Want) * FMath::Exp(-Rate * Dt); }
	FQuat TurnX(double A) { return FQuat(FVector(1, 0, 0), A); }
	FQuat TurnZ(double A) { return FQuat(FVector(0, 0, 1), A); }
	// The gate of a five-speed box, reverse beside first (driver.mjs).
	void Gate(int32 G, double& Side, double& Along)
	{
		Side = Along = 0;
		if (G < 0) return;
		Side = (G == 0 ? -1 : 1 - (G - 1) / 2) * .297;
		Along = (G % 2 ? 1 : -1) * .33;
	}
}

void FRVDriver::Reset()
{
	*this = FRVDriver();
	double Side, Along;
	Gate(Gear, Side, Along);
	StickSide = -Side; StickAlong = Along;
}

void FRVDriver::FLever::Take(int32 G)
{
	double Side, Along;
	Gate(G, Side, Along);
	X = -Side / .297; Y = Along / .33; bHeld = true;
}

int32 FRVDriver::FLever::Push(double Dx, double Dy, int32 G)
{
	// Across only in the neutral lane, along only in line with a slot: a corner is rounded off, never stuck on.
	const double Slot = FMath::RoundToDouble(FMath::Clamp(X, -1.0, 1.0)), Off = FMath::Abs(X - Slot);
	if (FMath::Abs(Y) > .3) X = FMath::Lerp(X, Slot, .5); // the walls of the slot
	else
	{
		X = FMath::Clamp(X + Dx, -1.0, 1.0);
		if (FMath::Abs(Dy) > FMath::Abs(Dx)) X = FMath::Lerp(X, FMath::RoundToDouble(X), .35); // and its mouth
	}
	const double Most = Off < .34 ? 1 : .28;
	Y = FMath::Clamp(Y + Dy, -FMath::Max(Most, FMath::Abs(Y) > .3 ? 1.0 : 0.0), FMath::Max(Most, FMath::Abs(Y) > .3 ? 1.0 : 0.0));
	if (FMath::Abs(Y) < (G >= 0 ? .45 : .72)) return -1;
	const int32 Column = FMath::RoundToInt(Slot) + 1;
	return Y > 0 ? 1 + Column * 2 : Column == 2 ? 0 : 2 + Column * 2;
}

void FRVDriver::FLever::Refuse()
{
	Y = FMath::Clamp(Y, -.5, .5);
	Grind = 1;
}

void FRVDriver::FLever::Settle(int32 G, double Dt)
{
	double Side, Along;
	Gate(G, Side, Along);
	bHeld = false;
	Y = Glide(Y, Along / .33, 22, Dt);
	if (G >= 0 || FMath::Abs(Y) < .25) X = Glide(X, -Side / .297, 16, Dt);
}

double FRVDriver::Reach() const
{
	if (Holding > .001) return Ease(Holding);
	const double T = Since / Length;
	return Between(T, 0, .25) * (1 - Between(T, .76, 1));
}

void FRVDriver::Release(int32 I, double To, double Seconds)
{
	FArm& A = Arm[I];
	A.bMoving = true;
	A.T = 0;
	A.Dur = Seconds;
	A.From = A.Off;
	// Never land on top of the other hand.
	A.To = FMath::Min(To, Apart - (Arm[1 - I].bMoving ? Arm[1 - I].To : Arm[1 - I].Off));
}

bool FRVDriver::Update(const FRVCarState& P, double Dt)
{
	// A full turn of the wheel at walking pace, much less at speed. In a slide it follows the front wheels.
	const double Speed = FMath::Abs(P.V), Travelled = FMath::Atan2(P.Lat, FMath::Max(1.0, P.V));
	const double Steer = FMath::Clamp(P.SteerAmount - (P.Skid ? Travelled * 2.6 : 0), -1.2, 1.2);
	const double Want = Steer * UE_TWO_PI * FMath::Lerp(1.0, .42, P.Skid ? 0 : FMath::SmoothStep(11.0, 38.0, Speed));
	RimSpeed = Glide(RimSpeed, FMath::Clamp((Want - Rim) * 10, -11.0, 11.0), 26, Dt);
	const double Step = RimSpeed * Dt;
	Rim += Step;
	Look = Glide(Look, FMath::Clamp(-Steer * .4, -.42, .42), 5, Dt);

	// The gear lever: hand over, out of gear, across, in, and back to the wheel.
	double Side, Along;
	Gate(Gear, Side, Along);
	Stick.Grind = FMath::Max(0.0, Stick.Grind - Dt * 4);
	Holding = FMath::Clamp(Holding + (Stick.bHeld ? Dt / .14 : -Dt / .2), 0.0, 1.0);
	bool bKnock = false;
	if (Holding > 0)
	{
		if (!Stick.bHeld) Stick.Settle(P.Gear, Dt);
		bKnock = P.Gear != Gear && P.Gear >= 0;
		Gear = P.Gear;
		Gate(Gear, Side, Along);
		FromSide = Side; FromAlong = Along; Since = 9; bKnocked = true;
	}
	if (P.Gear != Gear)
	{
		FromSide = -StickSide; FromAlong = StickAlong;
		// A second change while the hand is still there starts from the lever.
		Length = P.bManual ? .62 : .54;
		Since = Since / Length > .2 && Since / Length < .8 ? .25 * Length : 0;
		Gear = P.Gear;
		bKnocked = false;
		Gate(Gear, Side, Along);
	}
	Since += Dt;
	const double T = Since / Length;
	StickSide = -FMath::Lerp(FromSide, Side, Between(T, .38, .56));
	StickAlong = FromAlong * (1 - Between(T, .24, .4)) + Along * Between(T, .54, .72);
	if (Holding > 0) { StickSide = Stick.X * .297; StickAlong = Stick.Y * .33 + .02 * Stick.Grind * FMath::Sin(Stick.Grind * 60); }
	if (!bKnocked && T > .62) bKnocked = bKnock = true;

	// The handbrake: even a quick tap is finished.
	if (P.bHandbrake && !bPressed) HoldLever = .31;
	bPressed = P.bHandbrake;
	Travel = FMath::Clamp(Travel + (bPressed || HoldLever > 0 ? Dt / .26 : -Dt / .33), 0.0, 1.0);
	HoldLever = FMath::Max(0.0, HoldLever - Dt);
	const bool bAway = Reach() > .02 || Travel > .02;

	// Hand over hand. A hand rides with the rim until its wrist runs out, then lets go and takes a new hold
	// while the other one keeps turning. With one hand busy, the other lets the rim slip through.
	const double Turning = FMath::Abs(RimSpeed);
	Quiet = Turning < .8 ? Quiet + Dt : 0;
	for (int32 i = 0; i < 2; ++i)
	{
		FArm& A = Arm[i];
		const double Up = (i ? -1 : 1) * Step;
		if (A.bMoving)
		{
			A.T += Dt / A.Dur;
			if (A.T >= 1) { A.bMoving = false; A.Off = A.To; }
			else A.Off = FMath::Lerp(A.From, A.To, Ease(A.T));
			continue;
		}
		if (i == 0 && bAway) { A.Off = Glide(A.Off, 0, 9, Dt); continue; }
		A.Off += Up;
	}
	for (int32 i = 0; i < 2; ++i)
	{
		FArm& A = Arm[i];
		const FArm& B = Arm[1 - i];
		if (A.bMoving || (i == 0 && bAway)) continue;
		const bool bHeld = !B.bMoving && !(i == 1 && bAway); // the other hand has the wheel
		if (A.Off > High || A.Off < Low)
		{
			if (bHeld) Release(i, Turning < 1.2 ? 0 : A.Off > 0 ? -.45 : 1.3, FMath::Clamp(1.5 / FMath::Max(1.0, Turning), .13, .27));
			else A.Off = FMath::Clamp(A.Off, Low, High);
		}
		// Settled into a bend, or straight again: back to a comfortable hold, one hand at a time.
		else if (bHeld && Quiet > .28 && FMath::Abs(A.Off) > .3 && FMath::Abs(A.Off) >= FMath::Abs(B.Off) - .01) { Release(i, 0, .3); Quiet = .05; }
	}

	// Feet.
	Clutch = Glide(Clutch, P.Shift > .05 || P.bClutch || (T > .1 && T < .74) ? 1 : 0, 20, Dt);
	Brake = Glide(Brake, FMath::Clamp(P.Brake, 0.0, 1.0), 16, Dt);
	Gas = Glide(Gas, (1 - FMath::Clamp(Brake * 2, 0.0, 1.0)) * FMath::Clamp(P.Gas, 0.0, 1.0), 14, Dt);
	return bKnock;
}

FRVPose FRVDriver::PoseIn(const FRVSeat& S) const
{
	FRVPose W;
	W.bHands = W.bFeet = true;
	W.Hip = S.Hip; W.Lean = S.Lean; W.Curl = S.Curl; W.Elbow = S.Elbow;
	W.Yaw = Look;
	const FQuat Column = TurnX(S.Tilt);
	for (int32 i = 0; i < 2; ++i)
	{
		const FArm& A = Arm[i];
		const double Side = i ? -1 : 1, U = A.bMoving ? FMath::Sin(UE_PI * Ease(A.T)) : 0, Turn = Side * A.Off;
		// Between two holds the hand cuts across the wheel, lifted towards the driver, fingers open.
		const double R = S.Radius * (1 - .3 * U);
		const FVector Local(Side * R * FMath::Cos(Turn), Side * R * FMath::Sin(Turn), -.075 * U);
		FRVHold& H = W.Hand[i];
		H.At = Column.RotateVector(Local) + S.Wheel;
		H.Turn = Column * TurnZ(Turn) * FRVFigure::OnWheel(i);
		H.Open = A.bMoving ? FMath::Clamp(FMath::Min(A.T, 1 - A.T) * 4, 0.0, 1.0) * .85 : 0;
	}
	if (S.bCabin)
	{
		FRVHold& H = W.Hand[0];
		// Palm down on the gear knob.
		if (const double K = Reach(); K > 0)
		{
			static const FQuat Knob = FRVFigure::Clasp(1, FVector(-.97, 0, .24), FVector(.24, -.1, .965).GetSafeNormal(), FVector(-.025, -.995, -.097).GetSafeNormal());
			const FVector Top = (TurnX(StickAlong) * TurnZ(StickSide)).RotateVector(FVector(0, .23, 0)) + S.Stick;
			H.At = FMath::Lerp(H.At, Top, K);
			H.At.Y += FMath::Sin(K * UE_PI) * .075;
			H.Turn = FQuat::Slerp(H.Turn, Knob, K);
			H.Open = FMath::Max(H.Open, FMath::Sin(K * UE_PI) * .8);
		}
		if (const double K = Grasp(); K > 0)
		{
			const FQuat Tilt = TurnX(Lever());
			H.At = FMath::Lerp(H.At, Tilt.RotateVector(FVector(0, 0, .337)) + S.Handbrake, K);
			H.At.Y += .07 * FMath::Sin(K * UE_PI);
			H.Turn = FQuat::Slerp(H.Turn, TurnX(UE_HALF_PI + Lever()) * FRVFigure::OnWheel(0), K);
			H.Open = FMath::Max(H.Open, FMath::Sin(K * UE_PI) * .8);
		}
		// The right foot swings from one pedal to the other, lifting on the way.
		const double Over = FMath::SmoothStep(.02, .3, Brake), Lift = FMath::Sin(Over * UE_PI) * .035, Press = Over > .5 ? Brake : Gas;
		W.Foot[0] = FVector(-.2, .42, .275 + Clutch * .05);
		W.FootPitch[0] = -.52 + Clutch * .2;
		W.Foot[1] = FVector(-.56 + .18 * Over, .42 + Lift, .275 + Press * .045 - Lift);
		W.FootPitch[1] = -.52 + Press * .2;
	}
	else
	{
		for (int32 i = 0; i < 2; ++i) W.Foot[i] = FVector(S.Wheel.X + (i ? -.13 : .13), FMath::Max(S.Floor, S.Hip.Y - .18), S.Hip.Z + (i ? .78 : .76));
		// Seen from outside only the arm's direction matters.
		if (const double K = Reach(); K > 0) { W.Hand[0].At = FMath::Lerp(W.Hand[0].At, S.Wheel + FVector(.3, -.2, -.02), K); }
	}
	return W;
}
