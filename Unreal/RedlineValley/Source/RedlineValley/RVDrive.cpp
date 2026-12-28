#include "RVDrive.h"
#include "RVTrack.h"
#include "Async/ParallelFor.h"
#include "Misc/FileHelper.h"

using namespace RV;

namespace
{
	constexpr double ShiftRpm = 5850;
	const double Standard[7] = {131, 355, 225, 165, 135, 115, 98};
	// The first four ratios meet the full-throttle shift line at 30, 60, 80 and 98 km/h. Fifth runs out near 190.
	const double SedanBox[6] = {131, 3.6 * ShiftRpm / 30, 3.6 * ShiftRpm / 60, 3.6 * ShiftRpm / 80, 3.6 * ShiftRpm / 98, 3.6 * 6490 / 190};

	const double SkynixBox[6] = {131, 409, 268, 198, 152, 109};

	bool Is(const FRVCarState& P, const TCHAR* Id) { return RVDrive::Spec(P).Is(Id); }
	bool ShortFirst(const FRVCarState& P) { return Is(P, TEXT("sedan")) || Is(P, TEXT("e30")); }
	int32 TopGear(const FRVCarState& P) { return ShortFirst(P) || Is(P, TEXT("skynix")) ? 5 : 6; }
	double Stock(const FRVCarState& P, int32 Gear)
	{
		if (Gear < 0 || Gear > TopGear(P)) return 0;
		static const double Closer[7] = {0, -.032, -.014, .002, .008, -.022, -.022};
		const double R = ShortFirst(P) ? SedanBox[Gear] : Is(P, TEXT("skynix")) ? SkynixBox[Gear] : Standard[Gear];
		return Gear ? R * (1 + P.Tune.Box * Closer[Gear]) : R;
	}
	// With the player's own gears a ratio never crosses its neighbour's, nor leaves a gap the engine falls into.
	double Ratio(const FRVCarState& P, int32 Gear)
	{
		if (!P.Tune.bGears || Gear < 0 || Gear > TopGear(P)) return Stock(P, Gear);
		if (Gear == 0) return Stock(P, 0) * P.Tune.Final;
		double Last = 0, Before = 0;
		for (int32 g = 1; g <= Gear; ++g)
		{
			const double Base = Stock(P, g);
			double R = Base * P.Tune.Final * P.Tune.Gear[g];
			if (g > 1) R = FMath::Clamp(R, Last * FMath::Min(.58, Base / Before), Last * FMath::Max(.95, Base / Before));
			Last = R; Before = Base;
		}
		return Last;
	}
	bool TwinCam(const FRVCarState& P) { return P.Tune.Swap ? P.Tune.Swap == 1 : Is(P, TEXT("hatch")); }
	double ShiftPoint(const FRVCarState& P) { return TwinCam(P) ? 6370 : ShiftRpm; }
	// How hard an engine pulls in the car it was made for.
	double Pulls(const FRVCarSpec& C, double Lift) { return C.bMade ? C.Pull : C.Is(TEXT("suv")) ? .79 : C.Is(TEXT("hatch")) ? .91 + .165 * Lift : C.Is(TEXT("skynix")) ? 1.095 : 1; }
	// A bigger car is heavier and takes more moving.
	double Burden(const FRVCarSpec& C) { return 1 - .12 * (C.Width * C.Length / 1.762 - 1); }
	double Swapped(const FRVCarSpec& C, int32 Swap, double Lift) { const FRVCarSpec& E = RVSwap::Engine(C, Swap); return Pulls(E, Lift) * Burden(C) / Burden(E); }
	double Mass(int32 Swap) { return RVSwap::List().IsValidIndex(Swap - 1) ? RVSwap::List()[Swap - 1].Mass : 0; }
	double Topmost(const FRVCarSpec& C, int32 Swap) { return Swap ? (C.Max + RVSwap::Engine(C, Swap).Max) / 2 : C.Max; }
	// What other gears do to the pull: shorter ones pull harder but are used up sooner.
	double Leverage(const FRVCarState& P, double Speed)
	{
		const double At = ShiftPoint(P);
		int32 Same = P.Gear;
		while (Same > 1 && Speed * Stock(P, Same - 1) < At && Speed * Ratio(P, Same - 1) >= At) --Same;
		while (Same < TopGear(P) && Speed * Stock(P, Same) >= At) ++Same;
		return FMath::Pow(Ratio(P, P.Gear) / Stock(P, Same), .7);
	}
	double Sign(double X) { return X > 0 ? 1.0 : X < 0 ? -1.0 : 0.0; }
	double Sq(double X) { return X * X; }

	void LetGo(FRVCarState& P)
	{
		if (!P.Skid) return;
		P.Skid = 0; P.Swing = 0; P.Idle = 0; P.Drift *= .3;
		// A long clean slide pushes the car out of the corner.
		if (P.Charge > .45) P.Kick = FMath::Min(.8, P.Charge / 2);
		P.Charge = 0;
	}

	// Scale impact energy with approach speed and normal closing velocity.
	double CollisionCost(FRVCarState& P, double Normal)
	{
		const double Speed=FMath::Abs(P.V);
		// Tangential speed isn't impact energy. Door rubs should not total a fast car.
		const double Severity=FMath::Clamp((Normal-1.8)/25.,0.,1.);
		const double Loss=.035*Severity+.31*Sq(Severity);
		P.V*=1-Loss;
		const double Damage=.095*Severity+.36*Sq(Severity);
		P.Damage=FMath::Min(1.,P.Damage+Damage);
		P.Shock = 1.25;
		P.Lost = FMath::RoundToInt(Speed * Loss * 3.6);
		P.Drift = 0; P.Charge = P.Kick = 0;
		LetGo(P);
		return Damage;
	}

	struct FSlideArgs { double Input; bool bGas, bBrake, bHand; double Pull, Traction, Gravity, Top; bool bHeavy, bAble; double Fades = 1, Angle = 1, Spins = 1; };

	// A drift. A flick of the handbrake with the wheel turned starts it. After that throttle and steering
	// hold it for as long as the corner lasts: more lock, more angle; a dab of opposite lock trims it and
	// holding opposite lock swings the car over to the other side. Letting go of the wheel or the throttle
	// ends it within half a second, so it never drags on. Returns true when it moved the car.
	bool Slide(FRVCarState& P, const FSlideArgs& K, double D)
	{
		const double V = FMath::Sqrt(P.V * P.V + P.Lat * P.Lat);
		if (!P.Skid)
		{
			if (!K.bAble || P.V < 6 || FMath::Abs(K.Input) < .15 || FMath::Abs(P.SteerAmount) < .15) return false;
			if (!K.bHand && !(K.bGas && K.bBrake)) return false;
			P.Skid = K.Input > 0 ? 1 : -1; P.Swing = P.Skid * 1.7; P.Idle = P.Charge = 0; P.Hold = 1;
		}
		if (!K.bAble || V < 3.8) { P.Charge = 0; LetGo(P); return false; }
		const double S = P.Skid, B = FMath::Atan2(P.Lat, FMath::Max(.1, P.V)), Into = P.SteerAmount * S, Gas = FMath::Max(P.Gas, K.bHand ? .9 : 0.0);
		// While the road still bends that way, a tap off the wheel does not end it; on a straight it does at once.
		const FRVTrack& Road = FRVTrack::Get();
		const bool bInBend = K.bGas && Road.Bend(P.S + V * .35) * -S > .25;
		P.Idle = FMath::Abs(K.Input) < .15 && !K.bHand ? P.Idle + D * (bInBend ? .16 : 1) : 0;
		// Held on the throttle with the wheel turned in, a slide lasts through a hairpin. Otherwise the tyres bite.
		const bool bDriven = K.bGas && (Into > .12 || (bInBend && Into > -.3));
		P.Hold = K.bHand ? 1 : FMath::Max(0.0, P.Hold - D * (bDriven ? .13 : K.bGas ? 1.3 : 2.4) * K.Fades);
		const double Fade = (1 - FMath::Min(1.0, FMath::Max(0.0, P.Idle - .1) / .2)) * FMath::Min(1.0, P.Hold / .4);
		const double Fast = 1 - .3 * Smoothstep(26, 46, V);
		const double Want = (.3 + .34 * FMath::Max(0.0, Into) + (K.bHand ? .1 : 0)) * (.5 + .5 * Gas) * Fast * Fade * (K.bHeavy ? .86 : 1) * K.Angle + .5 * FMath::Min(0.0, Into);
		P.Swing += (50 * (S * Want - B) - 13.4 * P.Swing) * D;
		const double N = ClampAbs(B + P.Swing * D, 1.05), Size = FMath::Abs(N);
		// The tyres still pull the car round the corner, harder at a bigger angle.
		// Steering in tightens the line; easing off lets the car run wide.
		const double Most = K.Traction * (.8 + .45 * FMath::Min(1.0, Size / .5)) / FMath::Max(6.5, V);
		double Bend = ClampAbs(B / .12, 1) * Most * (.66 + .34 * Into), Wide = 0;
		// A light hand on the line: the slide leans towards the curve of the road, never against the wheel.
		const double Look = FMath::Max(7.0, V * .5), Path = P.A + B;
		if (FMath::Cos(P.A - Road.Angle(P.S)) > .3)
		{
			const double Ideal = Wrap(Path - Road.Angle(P.S + Look)) * V / Look + (P.Side - ClampAbs(P.Side, .8)) * .16;
			if (Ideal * S > -.15) { Bend += ClampAbs(Ideal - Bend, Most * .7) * .6; Wide = FMath::Max(0.0, (Ideal - Bend) * S); }
		}
		const double Cost = .42 + .00145 * V * V + K.Traction * .36 * Sq(FMath::Sin(B)) + (K.bHand ? 3.6 : 0) + (K.bGas ? 0 : 1.6 + 9 * P.Pressure)
			+ FMath::Min(5.0, Wide * V * .5); // too fast for the corner: the tyres scrub the speed off
		const double Speed = FMath::Max(0.0, V + ((V < K.Top ? K.Pull : 0) * (.7 + .3 * FMath::Cos(B)) - K.Gravity * FMath::Cos(B) - Cost) * D);
		const double Turn = Bend * D + (N - B);
		P.A -= Turn; P.V = Speed * FMath::Cos(N); P.Lat = Speed * FMath::Sin(N);
		P.Yaw += (Turn / D - P.Yaw) * (1 - FMath::Exp(-16 * D));
		P.Drift += (1 - P.Drift) * (1 - FMath::Exp(-10 * D)); P.Slip = Size;
		P.WheelSlip = FMath::Max(P.WheelSlip, .62 * Gas * K.Spins);
		if (Size > .2) P.Charge += D * FMath::Min(1.3, Size / .5);
		if (N * S < .04)
		{
			if (Into < -.5 && P.Gas > .35) { P.Skid = -P.Skid; P.Idle = 0; P.Hold = .9; }
			else if (Into < .2 && !bInBend) LetGo(P);
		}
		if (P.Skid && !(Fade > 0) && Size < .13) LetGo(P);
		return true;
	}
}

namespace
{
	// Among streets a car may be wherever one of them or a crossing has room for it. Finds the one it is on now,
	// and the edge that holds it when none has room: the line (C, A) and how far from it the kerb runs.
	void Bounds(const FRVCarState& P, double Width, double Length, double& S, FVector2D& C, double& A, double& Edge)
	{
		const FRVTrack& T = FRVTrack::Get();
		FRVTrack::FHits Near;
		T.Around(P.X, P.Z, Near);
		auto Reach = [&](double Way) { return Width * FMath::Abs(FMath::Cos(P.A - Way)) + Length * FMath::Abs(FMath::Sin(P.A - Way)); };
		const int32 Now = T.Which(S);
		int32 Best = -1, Mine = -1; double Most = -1e9, Own = -1e9;
		for (int32 i = 0; i < Near.Num(); ++i)
		{
			const FRVTrack::FHit& H = Near[i];
			if (H.bPast || (H.Street && !T.StreetsOpen() && H.Street != Now)) continue;
			const double Room = T.Kerb(H.S) - Reach(T.Angle(H.S)) - FMath::Abs(H.Side);
			if (H.Street == Now) { Mine = i; Own = Room; }
			// With room on several, the one that runs the way the car points.
			const double Score = FMath::Min(Room, .01) * 100 + (Room > 0 ? FMath::Abs(FMath::Cos(P.A - T.Angle(H.S))) + (H.Street == Now ? .25 : 0) : 0);
			if (Score > Most) { Most = Score; Best = i; }
		}
		auto Take = [&](int32 i) { S = Near[i].S; C = T.At(S); A = T.Angle(S); Edge = T.Kerb(S); };
		if (Best >= 0 && Most > 0) { Take(Best); return; }
		// No street has room: is it on the open ground of a crossing?
		double Wide = -1e9; const FRVTrack::FCross* On = nullptr;
		if (T.StreetsOpen()) for (const FRVTrack::FCross& Q : T.Crossings())
		{
			const double Dx = P.X - Q.X, Dz = P.Z - Q.Z, Far = FMath::Sqrt(Dx * Dx + Dz * Dz);
			if (Far > 40) continue;
			const double Room = Q.R - Reach(FMath::Atan2(-Dz, Dx)) - Far;
			if (Room > Wide) { Wide = Room; On = &Q; }
		}
		if (Best >= 0) Take(Best);
		const double Short = Best >= 0 ? Most / 100 : -1e9;
		if (!On || Wide <= Short) return;
		C = FVector2D(On->X, On->Z);
		A = FMath::Atan2(-(P.Z - On->Z), P.X - On->X);
		Edge = On->R;
	}
}

const FRVCarSpec& RVDrive::Spec(const FRVCarState& P) { return FRVFleet::Get().Car(P.Car); }

namespace { FRVCarState Bare(int32 Car, const FRVTune& Tune) { FRVCarState P; P.Car = Car; P.Tune = Tune; return P; } }
int32 RVDrive::Layout(int32 Car, const FRVTune& Tune) { return FMath::Clamp(Tune.Drive ? Tune.Drive : FRVFleet::Get().Car(Car).Drive, 1, 3); }
int32 RVDrive::Gears(int32 Car) { return TopGear(Bare(Car, FRVTune())); }
double RVDrive::Geared(int32 Car, const FRVTune& Tune, int32 Gear) { return Ratio(Bare(Car, Tune), Gear); }
double RVDrive::ShiftAt(int32 Car, const FRVTune& Tune) { return ShiftPoint(Bare(Car, Tune)); }
double RVDrive::FinalDrive(const FRVTune& Tune) { return 3.9 * Tune.Final; }
double RVDrive::Strength(int32 Car, const FRVTune& Tune) { const FRVCarSpec& C = FRVFleet::Get().Car(Car); return Tune.Swap ? Swapped(C, Tune.Swap, .4) / Pulls(C, .4) : 1; }

FRVCarState RVDrive::Start(double S, int32 Car, const FRVTune& Tune)
{
	const FRVTrack& T = FRVTrack::Get();
	FRVCarState P;
	P.Car = Car;
	P.Tune = Tune;
	const FVector2D C = T.At(S);
	const double A = T.Angle(S);
	P.S = S; P.A = A;
	P.Y = T.Height(S);
	P.Slope = FMath::Atan(T.Grade(S));
	P.Main = FRVTrack::IsStreet(S) ? 0 : S;
	// Drive on the left, as in India.
	P.X = C.X + 2.15 * FMath::Cos(A);
	P.Z = C.Y - 2.15 * FMath::Sin(A);
	return P;
}

FRVCarState RVDrive::Arrive(int32 Place, int32 Car, const FRVTune& Tune)
{
	const FRVTrack& T = FRVTrack::Get();
	double S = 0; bool bBack = false;
	T.Beside(Place, S, bBack);
	FRVCarState P = Start(S, Car, Tune);
	// On the left of the street, whichever way the car faces, and clear of the kerb of a narrow one.
	const double Lane = FMath::Clamp(T.Half(S) - 1.35, .4, 2.15) * (bBack ? -1 : 1), A = T.Angle(S);
	const FVector2D C = T.At(S);
	P.X = C.X + Lane * FMath::Cos(A); P.Z = C.Y - Lane * FMath::Sin(A); P.Side = Lane;
	if (bBack) { P.A = Wrap(A + UE_DOUBLE_PI); P.Slope = -P.Slope; }
	P.Y = T.Surface(P.X, P.Z, P.Y);
	if (FRVTrack::IsStreet(S)) { double M = 0, Off = 0; if (T.MainAt(P.X, P.Z, M, Off)) P.Main = M; }
	return P;
}

FString RVDrive::Label(const FRVCarState& P)
{
	if (P.Gear < 0) return TEXT("N");
	if (P.Gear == 0) return TEXT("R");
	return FString::Printf(TEXT("%s%d"), P.bManual ? TEXT("M") : TEXT("D"), P.Gear);
}

bool RVDrive::SelectGear(FRVCarState& P, int32 G)
{
	if (G < -1 || G > 5) return false;
	if ((G == 0 && P.V > .45) || (G > 0 && (P.V < -.45 || P.V * Ratio(P, G) > 6600))) return false;
	P.bManual = true;
	if (G != P.Gear) { P.Shift = .34 * P.Tune.Shift; P.Gas = 0; P.Gear = G; }
	return true;
}

void RVDrive::Automatic(FRVCarState& P)
{
	P.bManual = false; P.ReverseHold = 0; P.Gas = 0;
	P.Gear = P.V < -.45 ? 0 : 1;
	while (P.Gear > 0 && P.Gear < TopGear(P) && P.V * Ratio(P, P.Gear) >= ShiftPoint(P)) P.Gear++;
}

void RVDrive::Step(FRVCarState& P, const FRVInput& K, double D)
{
	if (P.bFinished) return;
	const FRVTrack& T = FRVTrack::Get();
	const double L = T.Length();
	const double Incline = T.Grade(P.S) * FMath::Cos(P.A - T.Angle(P.S));
	const double Wet = P.Wet;
	const FRVCarSpec& Car = Spec(P);
	const FRVTune& Tune = P.Tune;
	const bool Suv = Is(P, TEXT("suv")), Hatch = Is(P, TEXT("hatch")), Sky = Is(P, TEXT("skynix")), bShort = ShortFirst(P);
	const FVector2D BeforeStep(P.X,P.Z);
	const double Width = Car.Width*.95, Length = Car.Length*.967;
	const int32 Way = Layout(P.Car, Tune);
	const bool bFront = Way == 1, bAll = Way == 3; // neither: rear-wheel drive, as in the browser game
	const bool KW = K.Throttle > .08, KS = K.Brake > .08;

	P.bClutch = P.bManual && K.Clutch;
	P.Shock = FMath::Max(0.0, P.Shock - D);
	P.Cooldown = FMath::Max(0.0, P.Cooldown - D);
	double Speed = FMath::Abs(P.V);
	bool Rev = P.Gear == 0;
	if (!P.bManual && KW && Speed < .5 && Rev) { P.Gear = 1; Rev = false; }
	P.ReverseHold = KS && !KW && Speed < .25 ? P.ReverseHold + D : 0;
	if (!P.bManual && P.ReverseHold > .36) { P.Gear = 0; Rev = true; }
	const double Throttle = KW ? K.Throttle : 0, Pedal = KS ? K.Brake : 0;
	P.Gas = Follow(P.Gas, (!P.bManual && Rev) ? Pedal : Throttle, 9, D);
	P.Brake = (!P.bManual && Rev) ? Throttle : Pedal;
	P.Pressure = Follow(P.Pressure, P.Brake, P.Brake > 0 ? 32 : 42, D);
	P.Shift = FMath::Max(0.0, P.Shift - D);
	double Rpm = Speed * Ratio(P, P.Gear);
	if (!P.bManual && !Rev && P.Shift <= 0)
	{
		if (Rpm >= ShiftPoint(P) && P.Gear < TopGear(P)) { P.Gear++; P.Shift = (bShort ? .19 : .24) * Tune.Shift; }
		else if (P.Gear > 1 && (bShort ? Speed * Ratio(P, P.Gear - 1) < 4500 + FMath::Min(400.0, 4000 * FMath::Abs(Incline))
			: Rpm < 2750 + FMath::Min(600.0, 6500 * FMath::Abs(Incline)))) { P.Gear--; P.Shift = .16 * Tune.Shift; }
	}
	Rpm = Speed * Ratio(P, P.Gear);
	P.Rpm = Follow(P.Rpm, (P.bClutch || P.Gear < 0) ? 910 + 5350 * P.Gas
		: FMath::Max(910 + 1350 * P.Gas, FMath::Min(6640.0, Rpm * (1 + P.WheelSlip * .14))), 15, D);
	// Dual cam profile. Hysteresis prevents chatter at the crossover.
	P.bHighCam = TwinCam(P) && !Rev && P.Gear > 0 && !P.bClutch && P.Shift < .075 && P.Gas > .42 && P.Rpm > (P.bHighCam ? 4620 : 4900);
	P.Lift = Follow(P.Lift, P.bHighCam ? 1 : 0, P.bHighCam ? 19 : 28, D);
	const bool Hand = K.Handbrake;
	const double Shoulder = Smoothstep(T.Half(P.S)-.55,T.Half(P.S)+.45,FMath::Abs(P.Side));
	const bool Off=Shoulder>.48;
	P.bHandbrake = Hand;
	// A cable locks the rear wheels quickly. In a straight line they drag the car to a stop from any
	// speed, leaving two black lines; with the wheel turned the tail comes round.
	const double Glide = Smoothstep(5.8 - 1.2 * Wet, 16.5 - 2 * Wet, P.V);
	P.Lock = Follow(P.Lock, Hand ? 1 : 0, Hand ? 20 : 11, D);
	// Brake and accelerator together: the front brakes hold and the driven wheels spin.
	const bool Burning = KW && KS && !Rev && P.Gear > 0 && !Hand && !P.bClutch && Speed < 8;
	P.Burn = Follow(P.Burn, Burning ? bAll ? .6 : 1 : 0, Burning ? 5 : 7, D);
	if (P.Burn < .004) P.Burn = 0;

	double Acc = P.Gas * (Rev ? -4.5 : 8.1 / (1 + Speed * .019)) * (P.Shift > .09 * Tune.Shift ? .24 : 1);
	if (P.bManual)
	{
		if (P.Gear < 0 || P.Shift > .09 * Tune.Shift || Rpm > 6490) Acc = 0;
		else if (!Rev) Acc *= FMath::Min(1.0, (Rpm + 1250) / (1600 + 420 * P.Gear));
	}
	if (P.bClutch) Acc = 0;
	double Pull = Acc;
	if (P.Brake > 0) Acc = 0;
	const double Power = 1 - .32 * P.Damage;
	const double Body = (Tune.Swap ? Swapped(Car, Tune.Swap, P.Lift) : Car.bMade ? Car.Pull : Suv ? .79 : Hatch ? .91 + .165 * P.Lift : 1) * (1 - .2 * Wet);
	Acc *= Power * Body; Pull *= Power * Body * Tune.Power * (1 + Tune.Boost * P.Boost);
	const double Spool = Tune.Turbo && P.Gear > 0 && !P.bClutch && P.Brake <= 0 && P.Shift < .04 ? P.Gas * FMath::Clamp((P.Rpm - 1850) / 2840, 0.0, 1.0) : 0;
	P.Boost = Follow(P.Boost, Spool, Spool > P.Boost ? (Tune.Turbo == 1 ? 3.7 : 5) : 8, D);
	if (!Rev) Acc *= Tune.Power * (1 + Tune.Boost * P.Boost) * (Sky && !Tune.Swap ? 1.095 : 1);
	if (Tune.bGears && !Rev && P.Gear > 0)
	{
		const double Lever = Rpm > 6490 ? 0 : Leverage(P, Speed);
		Acc *= Lever; Pull *= Lever;
	}

	// Driven axle friction circle. Longitudinal torque consumes the rear tyres' cornering
	// capacity. Front steering remains available under power.
	if (P.Gear > 0 && bShort)
	{
		static const double Gain[6] = {0, 1.13, 1.045, 1.015, 1, .98};
		Acc *= Gain[P.Gear];
		if (Rpm > 6490) Acc = 0;
	}
	if (Sky && Rpm > 6490) Acc = 0;
	Acc *= 1 - P.Lock;
	// Pulling away lifts the nose: good for driven rear wheels, bad for front ones. Four wheels share the whole car.
	const double Shifted = ClampAbs(Acc * .016 - .07 * P.Pressure, .13);
	const double Load = bAll ? .84 : bFront ? .6 - Shifted : .5 + Shifted;
	// Heat from work at the contact patch, airflow and water cooling. Wear is a fraction.
	static constexpr double Optimum[] = {72, 82, 91, 54}, Life[] = {1.48, 1, .67, 1.18};
	const int32 Rubber = P.Compound;
	const double Scrub = FMath::Min(2.0, P.Slip * 2 + P.WheelSlip + Glide * P.Lock + .6 * P.Burn);
	const double Work = Speed * (.059 + .044 * FMath::Abs(P.Yaw * Speed) / 10 + .14 * P.Pressure + .54 * Scrub) + P.Burn * 13;
	P.TyreC = FMath::Clamp(P.TyreC + D * (Work * (Rubber == 0 ? 1.2 : 1) - (P.TyreC - 24) * (.019 + Speed * .00062 + Wet * .039)), 24., 155.);
	P.Wear = FMath::Min(1., P.Wear + D * Life[Rubber] * (Speed * (1 + 7 * Scrub) + 55 * P.Burn) / 82000 * (1 + Smoothstep(98, 140, P.TyreC) + (Rubber == 3 ? 2 * (1 - Wet) : 0)) * Tune.Rub);
	const double Bias = Rubber == 3 ? -.105 + .29 * Wet : Rubber == 0 ? .055 - .11 * Wet : Rubber == 2 ? -.026 : 0;
	P.GripScale = 1 + Bias - .09 * Smoothstep(14, 67, FMath::Abs(P.TyreC - Optimum[Rubber])) - .19 * P.Wear * P.Wear;
	P.DiscC = FMath::Clamp(P.DiscC + D * (Speed * P.Pressure * (Suv ? 4.4 : 3.8) / Tune.Stop - (P.DiscC - 26) * (.021 + .00073 * Speed + .018 * Wet)), 26., 930.);
	P.Fade = Smoothstep(420, 750, P.DiscC);
	const double Locked = P.bABS ? 0. : Smoothstep(.78 - .17 * Wet, .99, P.Pressure) * Smoothstep(2, 8, Speed);
	const double Budget = P.GripScale * (14.3-Shoulder*2.6) * Tune.Grip * Load * (1 - .39 * Wet) * (1 - .85 * P.Lock * Glide) * (Tune.Bite * (1 + .06 * Tune.PowerLock));
	const double Demand = FMath::Min(.98, FMath::Abs(P.Yaw * P.V) * .48 / FMath::Max(.1, Budget));
	const double Available = Budget * FMath::Sqrt(1 - Demand * Demand);
	const double Excess = FMath::Max(0.0, FMath::Abs(Acc) - Available);
	const bool Controlled = P.bTC && !Hand && !P.Skid && !Burning && Excess > 0;
	Acc = ClampAbs(Acc, Available * (Controlled ? .94 : 1.));
	P.WheelSlip = Follow(P.WheelSlip, Hand ? 0 : FMath::Min(1.0, Excess * (Controlled ? .045 : .32)), Excess > 0 ? 12 : 7, D);
	// What the driven tyres have left for the bend. At the back that loosens the tail, at the front it pushes wide.
	const double Left = FMath::Sqrt(FMath::Max(.25, 1 - Sq(Acc / Budget))) * (1 - .31 * P.WheelSlip);
	const double RearGrip = bFront ? 1 : bAll ? 1 - .4 * (1 - Left) : Left;
	const double Push = bFront ? .55 + .45 * Left : bAll ? .82 + .18 * Left : 1;
	if (P.Burn > 0)
	{
		P.WheelSlip = FMath::Max(P.WheelSlip, P.Burn);
		if (Burning) P.Rpm = Follow(P.Rpm, 6050 + 260 * FMath::Sin((bFront ? P.Spin : P.RearSpin) * .9), 7, D);
	}
	const double From = P.V, Gravity = (Speed > .15 || P.Gas > .12) ? 9.81 * FMath::Sin(FMath::Atan(Incline)) : 0;
	// The push out of a good drift.
	if (P.Kick > 0) { if (P.Gas > .3 && !Rev) Acc += 5.5 * P.Kick; P.Kick = FMath::Max(0.0, P.Kick - D * 1.05); }
	const double Drag = (!P.bClutch && P.Gear > 0) ? (1 - P.Gas) * Rpm * .00015 : 0;
	const double NewV = P.V + (Acc - Gravity - Sign(P.V) * Drag) * D;
	const double Top = Topmost(Car, Tune.Swap) + 2 * Tune.Box + Tune.Motor;
	P.V = ClampAbs(Sign(NewV) * FMath::Max(0.0, FMath::Abs(NewV) - D * (.42 + Tune.Scrub + .00145 * Speed * Speed
		+ (13.6 * Tune.Bite * P.GripScale * (1 - .38 * P.Fade) * (1 - .22 * Locked) * P.Pressure * Tune.Stop * Car.Stop + (9.2 - 1.2 * Glide) * P.Lock) * (1 - .31 * Wet) * (Suv ? .92 : 1) + (.29*Shoulder*Smoothstep(2.,12.,Speed)))), Top);
	if (Rev) P.V = FMath::Max(-9.0, P.V);

	const double Input = FMath::Clamp((double)K.Steer, -1.0, 1.0);
	const int32 Rail = P.Wall;
	const int32 AlongSign = FMath::Cos(P.A - T.Angle(P.S)) >= 0 ? 1 : -1;
	const bool Leaving = Rail * Input * AlongSign > 0;
	P.SteerAmount = Follow(P.SteerAmount, Input, Leaving ? 40 : Input * P.SteerAmount > 0 ? 12 : 19, D);
	const double Traction = P.GripScale * (1 - .56 * Locked) * (13.65-Shoulder*2.8) * Tune.Grip * Car.Hold * Tune.Corner * (1 - Wet * .32) * (Suv ? .91 : 1);
	if (P.Skid) P.V = From;
	const FSlideArgs Args{Input, KW, KS, P.bHandbrake, P.Gear > 0 ? Pull : 0, Traction, Gravity, Top, Suv, !Rev && P.Gear > 0,
		// Driven front wheels pull a slide straight; a locked differential keeps the tail out.
		(bFront ? 2.1 : bAll ? 1.2 : 1) * (1 - .35 * Tune.PowerLock), (bFront ? .82 : bAll ? .94 : 1) * (1 + .06 * Tune.PowerLock), bFront ? .3 : 1};
	if (!Slide(P, Args, D))
	{
		const bool Counter = P.Lat * Input < 0;
		const double Slip = FMath::Abs(P.Lat) / FMath::Max(Speed, 1.0);
		const double Corner = Smoothstep(.04, .72, FMath::Abs(P.SteerAmount));
		const double Saturation = Smoothstep(.35, 1, FMath::Abs(P.Yaw) * Speed / Traction);
		const double Breakout = P.Lock * FMath::Max(Corner, Smoothstep(.055, .25, Slip));
		const double SpinOut = P.WheelSlip * Corner * Saturation * (bFront ? .14 : bAll ? .34 : .54);
		const double Sustain = Smoothstep(.1, .36, Slip) * P.Gas * (1 - P.Pressure) * (.66 + .25 * P.WheelSlip) * (Counter ? .38 : 1);
		// Without the handbrake the car grips. Drifts are always on purpose.
		const double Drift = Off || Rev || !P.bHandbrake ? 0 : Glide * FMath::Max3(Breakout, SpinOut, Sustain);
		P.Drift = Follow(P.Drift, Drift, Drift > P.Drift ? 10 : Counter ? 7 : 3.5, D);
		double Target = P.V * P.SteerAmount * .238 / (1 + .014 * Speed + .0029 * Speed * Speed);
		Target *= Car.bMade ? Car.Turn : Suv ? .885 : Hatch ? 1.11 : Sky ? 1.047 : 1;
		// Weight over the nose, the toe of the wheels, and the differential on and off the accelerator.
		Target *= (1 - .02 * Mass(Tune.Swap)) * (1 - .02 * Tune.ToeF) * (1 - .025 * Tune.ToeR) * (1 - .05 * Tune.PowerLock * P.Gas) * (1 - .06 * Tune.CoastLock * (1 - P.Gas));
		const double Grip = Traction * (1 + .12 * P.Brake), YawLimit = Grip * Push / FMath::Max(1.0, Speed);
		const double Rotation = P.Drift * (Suv ? .72 : .92) * (1 + .38 * Wet) * (1 - .63 * Smoothstep(.35, .7, Slip)) * (1 - .15 * Tune.ToeR);
		P.Yaw = Follow(P.Yaw, ClampAbs(Target, YawLimit) * (1 + (P.bESC && !Hand ? .42 : 1.) * (Rotation + .21 * (1 - RearGrip))), (Counter ? 19 : 15) * Tune.Grip * (1 - .18 * Tune.ToeF), D);
		const double Turn = P.Yaw * D;
		P.A -= Turn;
		// Steering during a burnout swings the tail around the front wheels.
		if (P.Burn > .05)
		{
			const double A0 = P.A, Reach = Length * .66;
			P.A -= P.SteerAmount * P.Burn * 1.75 * (bFront ? .3 : 1) * D;
			P.X += Reach * (FMath::Sin(A0) - FMath::Sin(P.A)); P.Z += Reach * (FMath::Cos(A0) - FMath::Cos(P.A));
		}
		// Rotate momentum into body space. The sideways component comes from the forward
		// component, so swinging the tail cannot add kinetic energy.
		if (P.Drift > .001 || P.Lock > .01)
		{
			const double C = FMath::Cos(Turn), S = FMath::Sin(Turn), VX = P.V;
			P.V = VX * C - P.Lat * S;
			P.Lat = P.Lat * C + VX * S;
		}
		else P.Lat += Turn * P.V;
		const double Stiffness = (8.6-Shoulder*2.5) * (1 - .36 * Wet) * RearGrip * (1 + .2 * Tune.ToeR) * (1 + .12 * Tune.CoastLock * (1 - P.Gas));
		const double Skid = FMath::Min(.93, FMath::Max(P.Drift * .87, P.Lock * .84 * Glide));
		const double Recovery = Counter ? 1.7 * Glide : 0;
		P.Lat *= FMath::Exp(-D * ((P.bESC && !Hand ? 3 * Smoothstep(.03, .23, Slip) : 0) + Stiffness * (1 - Skid) + Recovery + (1 - Glide) * P.Lock * 10));
		// On countersteer the front tyres pull us clear. No impulse on passive contact.
		if (Leaving && Speed > .2)
		{
			const double Delta = Wrap(P.A - T.Angle(P.S));
			const double Normal = Rail * (FMath::Sin(Delta) * P.V + FMath::Cos(Delta) * P.Lat);
			const double Rate = FMath::Min(2.7, Speed * .32);
			if (Normal > -Rate)
			{
				const double Correction = Rail * (Normal + Rate) * (1 - FMath::Exp(-22 * D));
				P.V -= Correction * FMath::Sin(Delta);
				P.Lat -= Correction * FMath::Cos(Delta);
			}
		}
		P.Lat = ClampAbs(P.Lat, Speed * (.15 + .64 * Glide));
		P.Slip = FMath::Atan2(FMath::Abs(P.Lat), FMath::Max(1.0, Speed));
	}
	// Damped body modes driven by tyre forces and the change of road grade across the axles.
	auto Spring = [D](double& Position, double& Rate, double DemandPos, double Frequency)
	{
		Rate += D * ((DemandPos - Position) * Frequency * Frequency - 1.45 * Frequency * Rate);
		Position += Rate * D;
	};
	const double Frequency = (Suv ? 9.5 : 12.) / Tune.Roll;
	Spring(P.Roll, P.RollRate, ClampAbs(-P.Yaw * P.V * .005 * Tune.Roll, .13), Frequency);
	Spring(P.Pitch, P.PitchRate, (P.Brake * .042 - Acc * .003) * FMath::Min(1., Speed) * Tune.Roll, Frequency * 1.13);
	const double Crest = (T.Grade(P.S + 1.4) - T.Grade(P.S - 1.4)) * Speed * Speed / 2.8;
	Spring(P.Heave, P.HeaveRate, ClampAbs(-Crest * .0025 + FMath::Sin(P.S * 1.37) * .00021 * Speed, .038), Frequency * 1.6);
	const double RollStep = P.V * D / Car.Wheel;
	const double SlipF = bFront || bAll ? P.WheelSlip : 0, SlipR = bFront ? 0 : P.WheelSlip;
	P.Spin += RollStep * (1 + .48 * SlipF) + Sign(Acc) * SlipF * D * 6 + (bFront || bAll ? P.Burn * D * 46 : 0);
	P.RearSpin += (Hand ? 0 : RollStep * (1 + .48 * SlipR)) + Sign(Acc) * SlipR * D * 6 + (bFront ? 0 : P.Burn * D * 46);
	P.X += (FMath::Sin(P.A) * P.V + FMath::Cos(P.A) * P.Lat) * D;
	P.Z += (FMath::Cos(P.A) * P.V - FMath::Sin(P.A) * P.Lat) * D;

	double S = P.S;
	for (int32 i = 0; i < 3; ++i)
	{
		const FVector2D C = T.At(S);
		const double A = T.Angle(S);
		S += ClampAbs((P.X - C.X) * FMath::Sin(A) + (P.Z - C.Y) * FMath::Cos(A), .8);
	}
	FVector2D C = T.At(S);
	double A = T.Angle(S), Edge = T.Kerb(S);
	if (T.InTown(S)) Bounds(P, Width, Length, S, C, A, Edge);
	P.Side = (P.X - C.X) * FMath::Cos(A) - (P.Z - C.Y) * FMath::Sin(A);
	// Project the footprint onto the road normal. A sideways car touches
	// the barrier earlier than a car travelling parallel to it.
	const double AngleDiff = Wrap(P.A - A), Sn = FMath::Sin(AngleDiff), Cs = FMath::Cos(AngleDiff);
	const double Limit = Edge - Width * FMath::Abs(Cs) - Length * FMath::Abs(Sn);
	if (FMath::Abs(P.Side) < Limit - (Leaving ? .32 : .1)) P.Wall = 0;
	if (FMath::Abs(P.Side) > Limit)
	{
		const double Initial = FMath::Abs(P.V);
		const int32 N = P.Side > 0 ? 1 : -1;
		const double Impact = FMath::Max(0.0, N * (P.V * Sn + P.Lat * Cs));
		const double Tangent = P.V * Cs - P.Lat * Sn;
		const double SideN = N * (Cs < 0 ? -1 : 1);
		const double End = FMath::Abs(Sn) > .07 ? N * Sign(Sn) : (P.V < 0 ? -1 : 1);
		const int32 CornerIndex = (SideN > 0 ? 2 : 0) + (End > 0 ? 1 : 0);
		const double Force = FMath::Min(1.0, Impact / 12);
		bool bJustHit = false;
		if (Impact > 2.15 && P.Cooldown <= 0 && P.Wall != N)
		{
			P.Cooldown = .65; bJustHit = true;
			P.ImpactForce = Force; P.Impacts++;
			const double Cost = CollisionCost(P, Impact);
			P.Dents[CornerIndex] = FMath::Min(1.0, P.Dents[CornerIndex] + FMath::Pow(Force, 1.6) * .2 + Cost);
		}
		// Remove only the outward velocity. The car scrubs along the rail until steered away.
		if (Impact > 0)
		{
			const int32 Dir = Cs < 0 ? -1 : 1;
			const double Parallel = Tangent * (Initial > 1e-6 ? FMath::Abs(P.V) / Initial : 1);
			const double TargetAngle = A + (Dir < 0 ? UE_DOUBLE_PI : 0);
			P.A += Wrap(TargetAngle - P.A) * (1 - FMath::Exp(-(Leaving ? 32 : 18) * D));
			const double Delta = Wrap(P.A - A);
			const double Along = Sign(Parallel) * (P.Wall == N ? FMath::Abs(Parallel) : FMath::Min(FMath::Abs(P.V), FMath::Abs(Parallel)))
				* (P.Wall == N ? FMath::Exp(-D * (.032 + .062 * FMath::Abs(Input))) : 1 - .065 * Force);
			P.Wall = N;
			P.V = Along * FMath::Cos(Delta);
			P.Lat = -Along * FMath::Sin(Delta);
			P.Yaw *= FMath::Exp(-32 * D);
			P.Drift = 0; P.Charge = 0;
			LetGo(P);
			if (bJustHit) P.Lost = FMath::RoundToInt((Initial - FMath::Abs(P.V)) * 3.6);
		}
		P.Side = N * (Edge - Width * FMath::Abs(FMath::Cos(P.A - A)) - Length * FMath::Abs(FMath::Sin(P.A - A)));
		P.X = C.X + P.Side * FMath::Cos(A);
		P.Z = C.Y - P.Side * FMath::Sin(A);
	}

	const bool bStreet = FRVTrack::IsStreet(S);
	if (bStreet)
	{
		// A closed street ends at its barrier; at an open end the crossing takes over.
		const FRVTrack::FStreet& R = T.Streets()[T.Which(S)];
		for (int32 End = 0; End < 2; ++End)
		{
			const double Over = R.Shut[End] ? (End ? S - (R.Base + R.Long - Length - 1.4) : R.Base + Length + 1.4 - S) : 0;
			if (Over <= 0) continue;
			const int32 To = End ? 1 : -1;
			P.X -= To * Over * FMath::Sin(T.Angle(S)); P.Z -= To * Over * FMath::Cos(T.Angle(S)); S -= To * Over;
			const double Closing = To * (P.V * FMath::Cos(P.A - T.Angle(S)) - P.Lat * FMath::Sin(P.A - T.Angle(S)));
			if (Closing > (R.Access!=-2 ? 7. : 2.2) && P.Cooldown <= 0) { P.Cooldown = .38; P.ImpactForce = FMath::Min(1.0, Closing / 12); P.Impacts++; CollisionCost(P, Closing); }
			if (Closing > 0) { P.V = 0; P.Lat = 0; P.Yaw = 0; LetGo(P); }
		}
		P.S = FMath::Clamp(S, R.Base, R.Base + R.Long);
	}
	else if (T.bRegion)
	{
		if (S < 0) S += L; else if (S >= L) S -= L;
	}
	else if (S < 0)
	{
		P.X -= S * FMath::Sin(A); P.Z -= S * FMath::Cos(A);
		S = 0; P.V = P.Lat = 0;
	}
	if (!bStreet) P.S = P.Main = P.Travel = FMath::Min(L, S);
	// The nearest road normal can switch abruptly where two kerbs meet.
	// Spread excess correction over successive physics steps at these joints.
	if(T.InTown(P.S))
	{
		const FVector2D Travel=FVector2D(P.X,P.Z)-BeforeStep;
		const double BudgetMetres=(FMath::Sqrt(P.Lat*P.Lat+P.V*P.V)+24.)*D;
		if(Travel.SizeSquared()>FMath::Square(BudgetMetres))
		{
			const auto Adjusted=BeforeStep+Travel.GetSafeNormal()*BudgetMetres;
			P.X=Adjusted.X; P.Z=Adjusted.Y;
		}
	}
	P.Y = T.Height(P.S);
	P.Slope = FMath::Atan(T.Grade(P.S) * Cs / (1 - P.Side * ClampAbs(Wrap(T.Angle(S + 2) - T.Angle(S - 2)) / 4, .1)));
	if (T.InTown(P.S))
	{
		const FVector2D On = T.At(P.S);
		P.Side = (P.X - On.X) * FMath::Cos(T.Angle(P.S)) - (P.Z - On.Y) * FMath::Sin(T.Angle(P.S));
		// Across a crossing the car follows the sheet that joins its streets.
		const double Fx = FMath::Sin(P.A) * 1.4, Fz = FMath::Cos(P.A) * 1.4;
		P.Y = T.Surface(P.X, P.Z, P.Y);
		P.Slope = FMath::Atan((T.Surface(P.X + Fx, P.Z + Fz, P.Y) - T.Surface(P.X - Fx, P.Z - Fz, P.Y)) / 2.8);
	}
	if (Speed > .1 || P.Time > 0) P.Time += D;
	if (!bStreet && S >= L) { P.bFinished = true; P.V = P.Lat = 0; }
}

// The same script as Unreal/tools/check-drive.mjs. Steering follows the road, with a lane
// change, a handbrake drift, a burnout, a barrier hit, reversing and a manual stretch.
void RVDrive::Trace(const FString& File)
{
	const FRVTrack& T = FRVTrack::Get();
	FString Out;
	auto Row = [&](int32 Run, double Now, const FRVCarState& P)
	{
		Out += FString::Printf(TEXT("%d,%.2f,%.4f,%.4f,%.4f,%.4f,%.4f,%d,%.1f,%.4f,%.4f,%.4f\n"), Run, Now, P.S, P.Side, P.V, P.Lat, P.Yaw, P.Gear, P.Rpm, P.Slip, P.Damage, P.Drift);
	};
	auto Lane = [&](const FRVCarState& P) { return Wrap(T.Angle(P.S + 5 + FMath::Abs(P.V) * .45) - P.A) - (P.Side - 1.5) * .1; };
	// 90 seconds from the start line in each car: pulling away, braking, reversing, manual gears.
	// Every car, the odd ones with upgrades fitted.
	const TArray<FRVCarSpec>& Cars = FRVFleet::Get().Cars;
	auto Parts = [](int32 Car)
	{
		FRVBuild B;
		if (Car % 2) { B.Part[RVPart::Motor] = 1 + Car % 3; B.Part[RVPart::Turbo] = 1 + Car / 2 % 2; B.Part[RVPart::Box] = 1 + Car % 3; B.Part[RVPart::Springs] = 1 + Car / 2 % 3; B.Part[RVPart::Brakes] = 1 + Car % 3; }
		// The browser game drives every car by its rear wheels, and this is the comparison with it.
		FRVTune T(B);
		T.Drive = 2;
		return T;
	};
	for (int32 Car = 0; Car < Cars.Num(); ++Car)
	{
		FRVCarState P = Start(0, Car, Parts(Car));
		for (int32 i = 0; i < 120 * 90; ++i)
		{
			const double Now = i / 120.0;
			FRVInput K;
			K.Steer = float(FMath::Clamp(-Lane(P) * 1.5, -1.0, 1.0));
			K.Throttle = P.V < 9 ? 1 : 0;
			if (Now > 30 && Now < 33) { K.Throttle = 0; K.Brake = 1; }
			if (Now > 33 && Now < 34) { K.Throttle = 1; K.Brake = 1; }
			if (Now > 50 && Now < 56) { K.Throttle = 0; K.Brake = 1; }
			if (i == 60 * 120) SelectGear(P, 2);
			if (i == 66 * 120) SelectGear(P, 3);
			if (Now > 70 && Now < 71) K.Clutch = true;
			if (i == 75 * 120) Automatic(P);
			Step(P, K, 1.0 / 120);
			if (i % 60 == 59) Row(Car, Now, P);
		}
	}
	// 60 short drifts spread along the road: handbrake flick, throttle, counter-steer.
	for (int32 Run = 0; Run < 60; ++Run)
	{
		FRVCarState P = Start(200 + 235 * Run, Run % Cars.Num(), Parts(Run % Cars.Num()));
		P.V = 14 + Run % 5 * 3;
		const float Flick = Run % 2 ? 1.f : -1.f;
		for (int32 i = 0; i < 120 * 4; ++i)
		{
			const double Now = i / 120.0;
			FRVInput K;
			K.Steer = Now < 1.4 ? Flick : Now < 2 ? -Flick : float(FMath::Clamp(-Lane(P) * 1.5, -1.0, 1.0));
			K.Throttle = 1;
			K.Handbrake = Now > .2 && Now < .7;
			Step(P, K, 1.0 / 120);
			if (i % 30 == 29) Row(100 + Run, Now, P);
		}
	}
	// The handbrake on a straight, from 100 km/h; the same with the foot brake; and rolling out.
	for (int32 Way = 0; Way < 3; ++Way)
	{
		FRVCarState P = Start(200, 0);
		P.V = 100 / 3.6;
		const double From = P.S;
		int32 i = 0;
		for (; i < 120 * 30 && P.V > .1; ++i)
		{
			FRVInput K;
			K.Steer = float(FMath::Clamp(-Lane(P) * 1.5, -.14, .14));
			K.Handbrake = Way == 0; K.Brake = Way == 1 ? 1.f : 0.f;
			Step(P, K, 1.0 / 120);
		}
		Out += FString::Printf(TEXT("stop,%d,%.2f,%.2f,%.3f\n"), Way, i / 120.0, P.S - From, P.Damage);
	}
	// A drift through each hairpin the way a player does it: flick, then throttle and steering only.
	TArray<double> Pins;
	for (double At = 300; At < T.Length() - 200; At += 10) if (FMath::Abs(T.Bend(At + 24)) > .75) { Pins.Add(At); At += 120; }
	TArray<FString> Lines;
	Lines.SetNum(Pins.Num() + 8);
	ParallelFor(Pins.Num(), [&](int32 n)
	{
		const double At = Pins[n];
		FRVCarState P = Start(At - 14, 0);
		P.X -= 2.15 * FMath::Cos(P.A); P.Z += 2.15 * FMath::Sin(P.A); P.V = 13;
		const double Way = T.Bend(At + 24) > 0 ? -1 : 1;
		double Slid = 0, Deep = 0, After = 0, Least = 99, HitS = 0, HitSide = 0, HitAt = 0;
		double Clear = 0, Last = -9;
		for (int32 i = 0; i < 120 * 6 && Clear < 1; ++i)
		{
			const double Now = i / 120.0;
			const bool bBend = FMath::Abs(T.Bend(P.S + 6)) > .3;
			FRVInput K;
			// A human hand: in, out or straight, by which way the car is running.
			Clear = bBend || P.S < At ? 0 : Clear + 1.0 / 120;
			const double Path = P.A + FMath::Atan2(P.Lat, FMath::Max(1.0, P.V)), Off = Wrap(Path - T.Angle(P.S + 3 + P.V * .25)) * Way + P.Side * .1 * Way;
			K.Steer = float(FMath::Abs(Off) < .06 && !bBend ? 0 : Off > -.05 ? Way : P.Skid ? 0 : -Way);
			K.Throttle = 1; K.Handbrake = bBend && P.S > At - 2 && !P.Impacts && Slid < .3;
			Step(P, K, 1.0 / 120);
			if (P.Impacts && HitAt <= 0 && Now - Last < .35) { HitAt = Now; HitS = P.S - At; HitSide = P.Side * -Way; }
			if (P.Skid) { Last = Now; Slid += 1.0 / 120; if (!bBend) After += 1.0 / 120; }
			Deep = FMath::Max(Deep, P.Slip); Least = FMath::Min(Least, P.V);
		}
		Lines[n] = FString::Printf(TEXT("hairpin,%.0f,%.2f,%.1f,%.2f,%.1f,%.1f,%.2f,bend %.2f,hit at %.2f s %.0f m side %.1f\n"), At, Slid, Deep * 57.3, After, Least * 3.6, P.V * 3.6, HitAt, T.Bend(At + 24), HitAt, HitS, HitSide);
	});
	// And the computer drivers, over the hardest five kilometres.
	ParallelFor(8, [&](int32 i)
	{
		const double From = 6000;
		FRVCarState P = Start(From, (i * 5) % Cars.Num(), Parts((i * 5) % Cars.Num()));
		FBot Bot0; Bot0.Skill = .3 + i * .1; Bot0.Flair = i % 4 / 3.0;
		double Slid = 0; int32 n = 0, Seen = 0; FString Where;
		for (; n < 120 * 600 && P.S < From + 5000; ++n)
		{
			const FRVInput K = Bot(Bot0, P, 1.0 / 120); Step(P, K, 1.0 / 120); if (P.Skid) Slid += 1.0 / 120;
			if (P.Impacts != Seen) { Seen = P.Impacts; if (Seen < 9) Where += FString::Printf(TEXT(" [%.0f m %.0f km/h side %.1f bend %.2f skid %d]"), P.S, P.V * 3.6, P.Side, T.Bend(P.S), P.Skid); P.Damage = 0; }
		}
		Lines[Pins.Num() + i] = FString::Printf(TEXT("bot,%s,%.2f,%.1f s,%.0f km/h,%d hits,%.1f s sideways,%s\n"), *Cars[P.Car].Id, Bot0.Skill, n / 120.0, 5000.0 / (n / 120.0) * 3.6, P.Impacts, Slid, *Where);
	});
	for (const FString& One : Lines) Out += One;
	FFileHelper::SaveStringToFile(Out, *File);
}

namespace
{
	// Every start of a free drive: ten seconds along the street must bring the car away without a knock.
	FString Arrivals()
	{
		const FRVTrack& T = FRVTrack::Get();
		FString Out; int32 Good = 0;
		const int32 Num = FRVTrack::Places().Num();
		for (int32 i = 0; i < Num; ++i)
		{
			FRVCarState P = RVDrive::Arrive(i, i * 2 % FRVFleet::Get().Cars.Num());
			const double From = P.S, X = P.X, Z = P.Z, Side0 = P.Side, Off = FVector2D::Distance(FVector2D(X, Z), FVector2D(FRVTrack::Places()[i].X, FRVTrack::Places()[i].Z));
			const bool bBack = FMath::Cos(P.A - T.Angle(P.S)) < 0;
			bool bOk = FMath::Abs(P.Side) < T.Half(P.S) && T.InTown(P.S) && Off < 130;
			double Jump = 0;
			for (int32 n = 0; n < 120 * 6; ++n)
			{
				const double Way = FMath::Cos(P.A - T.Angle(P.S)) >= 0 ? 0 : UE_DOUBLE_PI;
				FRVInput K;
				K.Steer = float(FMath::Clamp(-2 * (Wrap(T.Angle(P.S + (Way ? -7 : 7)) + Way - P.A) - (Way ? -1 : 1) * P.Side * .08), -1.0, 1.0));
				K.Throttle = P.V < 7 ? 1 : 0;
				const FVector2D Was(P.X, P.Z);
				RVDrive::Step(P, K, 1.0 / 120);
				Jump = FMath::Max(Jump, FVector2D::Distance(Was, FVector2D(P.X, P.Z)));
			}
			const double Gone = FVector2D::Distance(FVector2D(P.X, P.Z), FVector2D(X, Z));
			bOk &= P.Impacts == 0 && Gone > 14 && Jump < .3;
			Good += bOk;
			Out += FString::Printf(TEXT("place %-24s street %2d at %6.1f%s side %+.2f, %3.0f m from it, %3.0f m driven, %d knocks, jump %.2f  %s\n"), FRVTrack::Places()[i].Name, T.Which(From), From - T.Streets()[T.Which(From)].Base, bBack ? TEXT(" back") : TEXT("     "), Side0, Off, Gone, P.Impacts, Jump, bOk ? TEXT("ok") : TEXT("WRONG"));
		}
		return Out + FString::Printf(TEXT("places: %d of %d right\n"), Good, Num);
	}

	// Drives about the town at random, bumping into everything: the car must never leave the streets, jump or drop.
	FString Wander()
	{
		const FRVTrack& T = FRVTrack::Get();
		const int32 Num = T.Streets().Num();
		TArray<FString> Bad; Bad.SetNum(Num);
		TArray<int32> Changes; Changes.SetNumZeroed(Num);
		TArray<double> Far; Far.SetNumZeroed(Num);
		TArray<int32> Hits; Hits.SetNumZeroed(Num);
		ParallelFor(Num, [&](int32 k)
		{
			FRandomStream R(k * 31 + 5);
			const FRVTrack::FStreet& Q = T.Streets()[k];
			FRVCarState P = RVDrive::Start(Q.Base + FMath::Min(Q.Long, k ? 1e9 : T.Town) * .5 + (k ? 0 : T.bDown ? T.Length() - T.Town : 0), k % FRVFleet::Get().Cars.Num());
			double Want = 0, Until = 0, Still = 0, Back = 0; int32 Street = T.Which(P.S);
			for (int32 n = 0; n < 120 * 150 && !P.bFinished; ++n)
			{
				const double Now = n / 120.0;
				if (Now > Until) { Until = Now + R.FRandRange(1.5f, 6.f); Want = R.FRandRange(-1.f, 1.f); }
				FRVInput K;
				// Mostly along the street, sometimes straight at whatever is beside it.
				const double Way = FMath::Cos(P.A - T.Angle(P.S)) >= 0 ? 0 : UE_DOUBLE_PI;
				K.Steer = FMath::Abs(Want) > .55 ? float(Want) : float(FMath::Clamp(-2 * (Wrap(T.Angle(P.S + (Way ? -7 : 7)) + Way - P.A) - (Way ? -1 : 1) * P.Side * .08), -1.0, 1.0));
				Still = FMath::Abs(P.V) < .6 ? Still + 1 / 120.0 : 0;
				if (Still > 1) { Back = Now + 1.6; Still = 0; }
				K.Throttle = Now > Back && P.V < 15 ? 1 : 0; K.Brake = Now < Back ? 1 : 0;
				const FRVCarState Was = P;
				RVDrive::Step(P, K, 1.0 / 120);
				P.Damage = 0;
				const double Moved = FMath::Sqrt(FMath::Square(P.X - Was.X) + FMath::Square(P.Z - Was.Z)), Rose = FMath::Abs(P.Y - Was.Y);
				Far[k] += Moved;
				if (T.Which(P.S) != Street) { Street = T.Which(P.S); Changes[k]++; }
				bool bOn = false;
				FRVTrack::FHits Near; T.Around(P.X, P.Z, Near);
				for (const FRVTrack::FHit& H : Near) bOn |= FMath::Abs(H.Side) < T.Kerb(H.S) + .1;
				for (const FRVTrack::FCross& C : T.Crossings()) bOn |= FMath::Square(C.X - P.X) + FMath::Square(C.Z - P.Z) < FMath::Square(C.R + .1);
				if (!FMath::IsFinite(P.X + P.Y + P.V) || Moved > .75 || Rose > .09 || (!bOn && T.InTown(P.S)))
				{
					if (Bad[k].Len() < 260) Bad[k] += FString::Printf(TEXT(" [street %d s %.1f side %.1f at %.0f,%.0f: moved %.2f rose %.2f%s]"), T.Which(P.S), P.S - T.Streets()[T.Which(P.S)].Base, P.Side, P.X, P.Z, Moved, Rose, bOn ? TEXT("") : TEXT(" OFF"));
					if (!FMath::IsFinite(P.X)) break;
				}
			}
			Hits[k] = P.Impacts;
		});
		FString Out; int32 Worse = 0, Turns = 0, Knocks = 0; double Km = 0;
		for (int32 k = 0; k < Num; ++k) { Turns += Changes[k]; Km += Far[k] / 1000; Knocks += Hits[k]; if (!Bad[k].IsEmpty()) { ++Worse; Out += FString::Printf(TEXT("wander %d:%s\n"), k, *Bad[k]); } }
		Out += Arrivals();
		return Out + FString::Printf(TEXT("%s wander: %d drives, %.0f km, %d turns into other streets, %d knocks, %d drives with a fault\n"), *T.Key(), Num, Km, Turns, Knocks, Worse);
	}
}

void RVDrive::TraceRoads(const FString& File)
{
	FString Out;
	if(FParse::Param(FCommandLine::Get(),TEXT("rvregion")))
	{
		FRVTrack::Open(FRVTrack::TownGhat(),false,true);
		const auto& T=FRVTrack::Get();
		Out=FString::Printf(TEXT("Regional loop %.2f km, %d hubs, %d junctions\n"),T.Length()/1000.,T.Hubs.Num()+1,T.Crossings().Num());
		for (int32 Dir : {1,-1})
		{
			auto P=Start(Dir>0 ? T.Length()-4 : 4,0);
			if(Dir<0) P.A=Wrap(P.A+UE_DOUBLE_PI);
			P.V=12;
			for(int32 N=0;N<90;++N) Step(P,FRVInput(),1./120);
			Out+=FString::Printf(TEXT("Wrap %d: S=%.2f speed %.1f finished %d\n"),Dir,P.S,P.V,int32(P.bFinished));
		}
		Out+=Wander();
		FFileHelper::SaveStringToFile(Out,*File);
		return;
	}
	const TArray<FRVCarSpec>& Cars = FRVFleet::Get().Cars;
	for (int32 r = 0; r < FRVTrack::Ghats().Num() * 2; ++r)
	{
		if (FString Only; FParse::Value(FCommandLine::Get(), TEXT("rvroad="), Only) && Only != FRVTrack::Ghats()[r / 2].Key) continue;
		FRVTrack::Open(r / 2, r % 2 != 0);
		const FRVTrack& T = FRVTrack::Get();
		if (T.StreetsOpen()) Out += Wander();
		FString Lines[4];
		ParallelFor(4, [&](int32 i)
		{
			FBot Who; Who.Skill = .45 + i * .18; Who.Flair = i % 2 ? .7 : 0; Who.Lane = 1.4;
			FRVCarState P = Start(0, (r * 4 + i) % Cars.Num());
			int32 n = 0, Seen = 0; double Slid = 0, Stuck = 0; FString Where;
			for (; n < 120 * 1500 && !P.bFinished && Stuck < 20; ++n)
			{
				const FRVInput K = Bot(Who, P, 1.0 / 120); Step(P, K, 1.0 / 120);
				if (P.Skid) Slid += 1.0 / 120;
				Stuck = FMath::Abs(P.V) < 1 && n > 600 ? Stuck + 1.0 / 120 : 0;
				if (P.Impacts != Seen) { Seen = P.Impacts; P.Damage = 0; if (Seen < 7) Where += FString::Printf(TEXT(" %.0f(%.0f,%.1f)"), P.S, P.V * 3.6, P.Side); }
			}
			Lines[i] = FString::Printf(TEXT("%-18s %-9s skill %.2f flair %.1f  %s %5.1f s  %3.0f km/h  %2d hits  %4.1f s sideways %s\n"), *T.Key(), *Cars[P.Car].Id, Who.Skill, Who.Flair, P.bFinished ? TEXT("done ") : TEXT("STUCK"), n / 120.0, P.S / (n / 120.0) * 3.6, P.Impacts, Slid, *Where);
		});
		for (const FString& One : Lines) Out += One;
	}
	FFileHelper::SaveStringToFile(Out, *File);
}

// Looks down the road for the speed each bend allows, brakes in time for it, and flicks the car sideways
// where a hairpin and the driver's character call for it.
FRVInput RVDrive::Bot(FBot& B, const FRVCarState& P, double D)
{
	const FRVTrack& T = FRVTrack::Get();
	FRVInput K;
	const double Side = P.Side, V = P.V > 0 ? FMath::Sqrt(P.V * P.V + P.Lat * P.Lat) : 0;
	const double Hold = 13.65 * P.Tune.Grip * P.Tune.Corner * Spec(P).Hold * (1 - P.Wet * .32);
	double Limit = 99, Sharp = 0, Turning = 0;
	for (double Q = 0; Q < 10 + V * 3.2; Q += 5)
	{
		const double Bend = T.Bend(P.S + Q), Tight = FMath::Max(FMath::Abs(Bend) / 24, FMath::Abs(Wrap(T.Angle(P.S + Q + 4) - T.Angle(P.S + Q - 4))) / 8);
		const double Most = FMath::Sqrt(Hold * (.42 + .4 * B.Skill) / FMath::Max(Tight, .0012));
		Limit = FMath::Min(Limit, FMath::Sqrt(Most * Most + 2 * (6 + 5 * B.Skill) * FMath::Max(0.0, Q - 6)));
		if (Q < 14 + V * .5 && FMath::Abs(Bend) > Sharp) { Sharp = FMath::Abs(Bend); Turning = Bend; }
	}
	Limit = FMath::Min(Limit, B.Room);
	// Towards the inside of a bend, back to its own lane after it.
	const double Apex = FMath::Clamp(Turning * 3, -1.1, 1.1), Lane = FMath::Clamp(FMath::Lerp(B.Lane, Apex, Smoothstep(.2, .6, Sharp) * .85), -2.7, 2.7);
	const double Path = P.A + (P.Skid ? FMath::Atan2(P.Lat, FMath::Max(1.0, P.V)) : 0);
	const double Error = Wrap(T.Angle(P.S + 1.5 + V * .27) - Path) - (Side - Lane) * .1;
	K.Steer = float(FMath::Clamp(-Error * (2.6 + .4 * B.Skill), -1.0, 1.0));
	K.Throttle = V < Limit ? 1.f : 0.f;
	K.Brake = V > Limit + 1.4 ? float(FMath::Clamp((V - Limit) * .3, .3, 1.0)) : 0.f;
	B.Rest = FMath::Max(0.0, B.Rest - D);
	if (B.Drifting > 0)
	{
		B.Drifting -= D;
		K.Handbrake = B.Drifting > B.Flair * .9 + .7;
		K.Throttle = V < Limit + 2.5 ? 1.f : 0.f; K.Brake = 0;
		if (Sharp < .3 || V < 6.5 || FMath::Abs(Side) > 2.3) B.Drifting = 0;
	}
	else if (B.Rest <= 0 && B.Flair > .1 && Sharp > .62 && V > 9 && V < Limit + 2 && FMath::Abs(Side) < 2.4 && B.Room > 40 && FMath::Abs(K.Steer) > .3)
	{
		B.Drifting = .95 + B.Flair * .9; B.Rest = 5 + 9 * (1 - B.Flair);
	}
	return K;
}

void RVDrive::Crash(FRVCarState& P, double Closing, double Side, double End)
{
	const double Force = FMath::Min(1.0, Closing / 16);
	P.Cooldown = .55;
	P.ImpactForce = Force; P.Impacts++;
	const double Cost = CollisionCost(P, Closing);
	double& Dent = P.Dents[(Side > 0 ? 2 : 0) + (End > 0 ? 1 : 0)];
	Dent = FMath::Min(1.0, Dent + FMath::Pow(Force, 1.6) * .2 + Cost);
}
