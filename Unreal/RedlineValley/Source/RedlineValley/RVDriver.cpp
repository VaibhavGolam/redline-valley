#include "RVDriver.h"
#include "RVDrive.h"

namespace
{
	// How far a hand goes with the rim, up and down from a quarter to three, and how near the two may come at the top.
	constexpr double High = 1.9, Low = -1.9, Apart = 2.2, Closest = 2.4, Slipping = .9;
	constexpr double FullTurn = 270; // degrees of the wheel to one side
	double Ease(double X) { X = FMath::Clamp(X, 0.0, 1.0); return X * X * (3 - 2 * X); }
	double Uneased(double Y) { return .5 - FMath::Sin(FMath::Asin(1 - 2 * FMath::Clamp(Y, 0.0, 1.0)) / 3); }
	// An arm starts and stops without a jerk.
	double Swing(double X) { X = FMath::Clamp(X, 0.0, 1.0); return X * X * X * (X * (6 * X - 15) + 10); }
	constexpr double OnKnob = .3, OffKnob = .66; // of a gear change: the hand is on the knob, and leaves it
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
	return Between(T, 0, OnKnob) * (1 - Between(T, OffKnob, 1));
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
	// Three quarters of a turn at walking pace, much less at speed. In a slide it follows the front wheels.
	const double Speed = FMath::Abs(P.V), Travelled = FMath::Atan2(P.Lat, FMath::Max(1.0, P.V));
	const double Steer = FMath::Clamp(P.SteerAmount - (P.Skid ? Travelled * 2.6 : 0), -1.0, 1.0);
	const double Want = Steer * FMath::DegreesToRadians(FullTurn) * FMath::Lerp(1.0, .42, P.Skid ? 0 : FMath::SmoothStep(11.0, 38.0, Speed));
	// Drawn to where it should be without overshooting; it gathers speed and loses it again.
	double Step;
	{
		constexpr double Pull = 12, Fastest = 6.2;
		const double Off = FMath::Clamp(Rim - Want, -2 * Fastest / Pull, 2 * Fastest / Pull), Way = (RimSpeed + Pull * Off) * Dt, Fade = FMath::Exp(-Pull * Dt);
		Step = (Off + Way) * Fade - Off;
		RimSpeed = (RimSpeed - Pull * Way) * Fade;
	}
	Rim += Step;
	Look = Glide(Look, FMath::Clamp(-Steer * .4, -.42, .42), 5, Dt);

	// The gear lever: hand over, out of gear, across, in, and back to the wheel.
	double Side, Along;
	Gate(Gear, Side, Along);
	Stick.Grind = FMath::Max(0.0, Stick.Grind - Dt * 4);
	if (Stick.bHeld && Holding <= 0) Holding = Uneased(Reach()); // it may be on its way already
	Holding = FMath::Clamp(Holding + (Stick.bHeld ? Dt / .26 : -Dt / .32), 0.0, 1.0);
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
		const double Was = Since / Length;
		Length = P.bManual ? .92 : .88;
		// On the way out it carries on, on the way back it turns round where it is.
		Since = Length * (Was < OnKnob ? Was : Was < OffKnob ? OnKnob : Was < 1 ? OnKnob * (1 - (Was - OffKnob) / (1 - OffKnob)) : 0);
		Gear = P.Gear;
		bKnocked = false;
		Gate(Gear, Side, Along);
	}
	Since += Dt;
	const double T = Since / Length;
	StickSide = -FMath::Lerp(FromSide, Side, Between(T, .35, .47));
	StickAlong = FromAlong * (1 - Between(T, .29, .38)) + Along * Between(T, .45, .58);
	if (Holding > 0) { StickSide = Stick.X * .297; StickAlong = Stick.Y * .33 + .02 * Stick.Grind * FMath::Sin(Stick.Grind * 60); }
	if (!bKnocked && T > .52) bKnocked = bKnock = true;

	// The handbrake: even a quick tap is finished.
	if (P.bHandbrake && !bPressed) HoldLever = .45;
	bPressed = P.bHandbrake;
	Travel = FMath::Clamp(Travel + (bPressed || HoldLever > 0 ? Dt / .44 : -Dt / .52), 0.0, 1.0);
	HoldLever = FMath::Max(0.0, HoldLever - Dt);
	const double Gone = FMath::Max(Reach(), Grasp());
	const bool bAway = Gone > .02;

	// As driving schools teach it: the hands never cross. The one that has pushed up as far as it goes slides back
	// down its own side for a new hold while the other one keeps turning, and then the other way about. With one hand busy, the other lets the rim slip through.
	const double Turning = FMath::Abs(RimSpeed);
	Quiet = Turning < .8 ? Quiet + Dt : 0;
	for (int32 i = 0; i < 2; ++i)
	{
		FArm& A = Arm[i];
		const double Up = (i ? -1 : 1) * Step;
		if (A.bMoving)
		{
			A.T += Dt / A.Dur;
			// It leaves the rim and meets it again at the rim's own speed.
			const double With = Up * FMath::Square(2 * FMath::Min(1.0, A.T) - 1) * (A.T < .5 ? A.Hold : Ease((Closest - A.To - Arm[1 - i].Off) / Slipping));
			A.From += With; A.To = FMath::Clamp(A.To + With, Low, High);
			A.Off = FMath::Lerp(A.From, A.To, Swing(A.T));
			if (A.T >= 1) A.bMoving = false;
			continue;
		}
		if (i == 0 && bAway) { A.Off = Glide(A.Off, 0, 7 * Gone, Dt) + Up * FMath::Square(1 - Gone); A.Off = FMath::Clamp(A.Off, Low, High); continue; }
		// Near the end of its reach the rim slides through the hand, more and more.
		const double Room = Up > 0 ? FMath::Min(High - A.Off, Closest - A.Off - Arm[1 - i].Off) : A.Off - Low;
		A.Hold = Ease(Room / Slipping);
		A.Off += Up * A.Hold;
	}
	for (int32 i = 0; i < 2; ++i)
	{
		FArm& A = Arm[i];
		const FArm& B = Arm[1 - i];
		if (A.bMoving || (i == 0 && bAway)) continue;
		const bool bHeld = !B.bMoving && !(i == 1 && bAway); // the other hand has the wheel
		// Only for a turn that still has some way to go.
		const double Left = Want - Rim, Going = (i ? -1 : 1) * Left;
		if (bHeld && FMath::Abs(Left) > .5 && ((Going > 0 && A.Off > High - Slipping * .6) || (Going < 0 && A.Off < Low + Slipping * .6)))
			Release(i, A.Off > 0 ? -.8 : .35, FMath::Clamp(2.4 / FMath::Max(1.0, Turning), .44, .56));
		// Settled into a bend, or straight again: back to a comfortable hold, one hand at a time.
		else if (bHeld && Quiet > .35 && FMath::Abs(Left) < .15 && FMath::Abs(A.Off) > 1.1 && FMath::Abs(A.Off) >= FMath::Abs(B.Off) - .01) { Release(i, 0, .5); Quiet = -.2; }
	}

	// Feet.
	Clutch = Glide(Clutch, P.Shift > .05 || P.bClutch || (T > .1 && T < .6) ? 1 : 0, 20, Dt);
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
		const double Side = i ? -1 : 1, U = A.bMoving ? FMath::Sin(UE_PI * Swing(A.T)) * FMath::Clamp(FMath::Abs(A.To - A.From) / 1.6, .35, 1.0) : 0, Turn = Side * A.Off;
		// Between two holds the hand cuts across the wheel, lifted towards the driver, fingers open.
		const double R = S.Radius * (1 - .2 * U);
		const FVector Local(Side * R * FMath::Cos(Turn), Side * R * FMath::Sin(Turn), -.055 * U);
		FRVHold& H = W.Hand[i];
		H.At = Column.RotateVector(Local) + S.Wheel;
		H.Turn = Column * TurnZ(Turn) * FRVFigure::OnWheel(i);
		H.Open = A.bMoving ? Ease(FMath::Min(A.T, 1 - A.T) * 3) * .5 : 0;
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
			H.At.Y += FMath::Square(FMath::Sin(K * UE_PI)) * .055;
			H.Turn = FQuat::Slerp(H.Turn, Knob, K * K);
			H.Open = FMath::Max(H.Open, FMath::Square(FMath::Sin(K * UE_PI)) * .55);
		}
		if (const double K = Grasp(); K > 0)
		{
			const FQuat Tilt = TurnX(Lever());
			H.At = FMath::Lerp(H.At, Tilt.RotateVector(FVector(0, 0, .337)) + S.Handbrake, K);
			H.At.Y += .055 * FMath::Square(FMath::Sin(K * UE_PI));
			// The wrist turns over the lever only as the hand comes down on it, and not all the way: the arm comes from behind.
			H.Turn = FQuat::Slerp(H.Turn, TurnX(UE_HALF_PI + Lever() - .32) * FRVFigure::OnWheel(0), K * K * K);
			H.Open = FMath::Max(H.Open, FMath::Square(FMath::Sin(K * UE_PI)) * .55);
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

FString FRVDriver::Check()
{
	const FRVSeat S;
	double Most = 0, Fast = 0, Jerk = 0, Near = 9; int32 Holds = 0, Worst = 0;
	for (int32 Case = 0; Case < 6; ++Case)
	{
		FRVDriver D; D.Reset();
		FRVCarState P; P.Gear = 1; P.V = Case < 4 ? 3 : 25;
		FVector Last[2], Speed[2]; bool bWas[2] = {}, bSeen = false;
		int32 Here = 0;
		constexpr double Dt = 1.0 / 60;
		for (int32 n = 0; n < 60 * 14; ++n)
		{
			const double T = n * Dt;
			double In = 0;
			if (Case == 0) In = T > 1 && T < 4 ? 1 : 0;                                    // to the stop and back
			else if (Case == 1) In = T > 1 && T < 9 ? FMath::Sin((T - 1) * 2.2) : 0;       // weaving
			else if (Case == 2) In = T > 1 && T < 3 ? 1 : T >= 3 && T < 5 ? -1 : 0;        // stop to stop
			else if (Case == 3) { In = T > 1 && T < 6 ? .7 : 0; P.Gear = 1 + int32(T) % 4; }  // gears in a bend
			else if (Case == 4) { In = FMath::Sin(T * 1.3) * .8; P.bHandbrake = FMath::Fmod(T, 3.0) < .4; P.Gear = 2 + int32(T / 1.7) % 3; }
			else In = FMath::Fmod(T, .5) < .25 ? 1 : -1;                                   // nervous keys
			P.SteerAmount = P.SteerAmount + (In - P.SteerAmount) * (1 - FMath::Exp(-14 * Dt));
			D.Update(P, Dt);
			const FRVPose W = D.PoseIn(S);
			Most = FMath::Max(Most, FMath::Abs(D.Rim));
			for (int32 i = 0; i < 2; ++i)
			{
				if (D.Arm[i].bMoving && !bWas[i]) { ++Holds; ++Here; }
				bWas[i] = D.Arm[i].bMoving;
				const FVector V = bSeen ? (W.Hand[i].At - Last[i]) / Dt : FVector::ZeroVector;
				if (n > 2) { Fast = FMath::Max(Fast, V.Size()); Jerk = FMath::Max(Jerk, (V - Speed[i]).Size()); }
				Last[i] = W.Hand[i].At; Speed[i] = V;
			}
			bSeen = true;
			if (D.Reach() < .02 && D.Grasp() < .02) Near = FMath::Min(Near, FVector::Dist(W.Hand[0].At, W.Hand[1].At));
		}
		if (Case == 0) Worst = Here;
	}
	return FString::Printf(TEXT("wheel %.0f degrees at most, hand %.2f m/s at most, largest change in one frame %.2f m/s, hands never closer than %.0f mm, %d new holds to the stop and back, %d in all"), FMath::RadiansToDegrees(Most), Fast, Jerk, Near * 1000, Worst, Holds);
}