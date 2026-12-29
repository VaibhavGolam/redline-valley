#include "RVSynth.h"
#include "RVDrive.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include <cmath>

namespace
{
	constexpr int32 Block = 32; // samples between filter updates
	double Decibels(double X) { return 20 * std::log10(FMath::Max(1e-9, X)); }
	double Gain(double Db) { return std::pow(10.0, Db / 20); }

	// The limiter's curve: threshold -7 dB, knee 6 dB, ratio 10.
	double Limited(double Db)
	{
		constexpr double Threshold = -7, Knee = 6, Ratio = 10;
		if (Db <= Threshold) return Db;
		const double Over = Db - Threshold;
		if (Over >= Knee) return Threshold + Knee * (1 + 1 / Ratio) / 2 + (Over - Knee) / Ratio;
		return Threshold + Over - (1 - 1 / Ratio) * Over * Over / (2 * Knee);
	}
}

void FRVSynth::FFilter::Tune(EKind Kind, double Hz, double Q, double Rate)
{
	const double W = 2 * UE_DOUBLE_PI * FMath::Clamp(Hz, 5.0, Rate * .49) / Rate, C = std::cos(W), S = std::sin(W);
	// Web Audio gives a low-pass Q in decibels and a band-pass Q as a plain number.
	const double Alpha = Kind == EKind::Low ? S / (2 * std::pow(10.0, Q / 20)) : S / (2 * Q), A0 = 1 + Alpha;
	if (Kind == EKind::Low) { B0 = B2 = (1 - C) / 2 / A0; B1 = (1 - C) / A0; }
	else { B0 = Alpha / A0; B1 = 0; B2 = -Alpha / A0; }
	A1 = -2 * C / A0;
	A2 = (1 - Alpha) / A0;
}

double FRVSynth::FFilter::Run(double X)
{
	const double Y = B0 * X + B1 * X1 + B2 * X2 - A1 * Y1 - A2 * Y2;
	X2 = X1; X1 = X; Y2 = Y1; Y1 = Y;
	return Y;
}

double FRVSynth::White()
{
	Seed ^= Seed << 13; Seed ^= Seed >> 17; Seed ^= Seed << 5;
	return double(Seed) / 2147483648.0 - 1;
}

// Pulse shapes: straight six, four, split six, and the six again with few harmonics for electric whine.
const TArray<float>& FRVSynth::Waves()
{
	static const TArray<float> All = []
	{
		TArray<float> W;
		W.SetNumZeroed(4 * NumLayers * Size);
		auto Shape = [](int32 L, double N)
		{
			switch (L)
			{
			case Exhaust: return 1 / (.55 + std::pow(N, 1.16));
			case Intake: return std::exp(-N * .175);
			case BodyTone: return std::exp(-N * .7);
			case Rasp: return std::exp(-N * .093);
			case Cam: return std::exp(-N * .103);
			default: return std::exp(-N * .86);
			}
		};
		static const double Phases[] = {.42, -1.8, 1.2, .9, -.32, 2.1};
		static const double Even[] = {1.22, .78, 1.14, .83, 1.12, .81}, Paired[] = {1.25, .75, 1.16, .78, 1.23, .85};
		double Peaks[NumLayers] = {};
		TArray<double> Sine;
		Sine.SetNumUninitialized(Size);
		for (int32 i = 0; i < Size; ++i) Sine[i] = std::sin(2 * UE_DOUBLE_PI * i / Size);
		for (int32 Kind = 0; Kind < 4; ++Kind) for (int32 L = 0; L < NumLayers; ++L)
		{
			const int32 Cylinders = Kind == 1 ? 4 : 6, Most = Kind == 3 ? 26 : 160;
			const bool bSplit = Kind == 2;
			TArray<double> Sum;
			Sum.SetNumZeroed(Size);
			for (int32 H = 2; H <= Most; ++H)
			{
				double Re = 0, Im = 0;
				for (int32 J = 0; J < Cylinders; ++J)
				{
					const double A = H * (J * 2 * UE_DOUBLE_PI / Cylinders + (bSplit ? .038 * (J % 2) : .007 * std::sin(J * 4.0))) + Phases[L] * std::sqrt(double(H));
					const double Level = (bSplit ? Paired : Even)[J] * Shape(L, double(H) / Cylinders) * (bSplit ? 1 + .84 * std::exp(-FMath::Square((H - 19) / 9.0)) : 1);
					Re += Level * std::cos(A); Im += Level * std::sin(A);
				}
				for (int32 i = 0; i < Size; ++i) Sum[i] += Re * Sine[(H * i + Size / 4) % Size] + Im * Sine[H * i % Size];
			}
			// The whine is as loud as the full six it is cut from.
			double Peak = 1e-9;
			for (const double V : Sum) Peak = FMath::Max(Peak, FMath::Abs(V));
			if (Kind == 0) Peaks[L] = Peak;
			if (Kind == 3) Peak = Peaks[L];
			float* To = &W[(Kind * NumLayers + L) * Size];
			for (int32 i = 0; i < Size; ++i) To[i] = float(Sum[i] / Peak);
		}
		return W;
	}();
	return All;
}

void FRVSynth::Prepare()
{
	if (bReady) return;
	bReady = true;
	auto Voice = [](FVoice& V, EKind Kind, double Hz, double Q) { V.Kind = Kind; V.Q = Q; V.Cut.Now = V.Cut.To = Hz; };
	Voice(Layer[Exhaust].Voice, EKind::Low, 800, 1);
	Voice(Layer[Intake].Voice, EKind::Band, 950, .92);
	Voice(Layer[BodyTone].Voice, EKind::Low, 305, 1);
	Voice(Layer[Rasp].Voice, EKind::Band, 580, 1.68);
	Voice(Layer[Cam].Voice, EKind::Band, 1890, 1.38);
	Voice(Layer[Collector].Voice, EKind::Low, 264, .35);
	Voice(Hiss, EKind::Band, 2400, .8);
	Voice(Rumble, EKind::Low, 270, 1);
	Voice(Breath, EKind::Band, 1300, 1.36);
	Voice(Turbo, EKind::Band, 1300, 38);
	Voice(Second, EKind::Band, 1680, 53);
	CabinHz.Now = CabinHz.To = 7200;
}

void FRVSynth::Reset()
{
	Out.Set(0, .012);
	Boost = Previous = 0;
	bArmed = false;
	Gear = 1;
}

void FRVSynth::Burst(double Wait, double Level, double From, double End, double Length, double Q)
{
	if (Bursts.Num() > 24) return;
	FBurst& B = Bursts.AddDefaulted_GetRef();
	B.Wait = Wait; B.Peak = Level; B.From = From; B.End = End; B.Length = Length; B.Q = Q;
}

// A dull thud from the silencer with a sharp crack on top of it.
void FRVSynth::Pop(float Force)
{
	Prepare();
	Burst(0, 2.1 * Force, 230, 62, .13, .9);
	Burst(0, 1.15 * Force, 1500 + 500 * White(), 260, .06, .8);
	Burst(.004, .5 * Force, 3900, 1500, .03, .7);
}

void FRVSynth::Aim(const FRVCarState& P, const FRVCarSpec& Shell, bool bInside, double Dt)
{
	// A swapped engine brings its own voice.
	const FRVCarSpec& Car = RVSwap::Engine(Shell, P.Tune.Swap);
	Prepare();
	static const double Tails[6][4] = {{580, 1, 1, 1}, {424, 1.2, 1.43, 1.26}, {685, 1.13, 1.12, 1.13}, {810, 1.43, 1.18, 1.55}, {1050, 1.56, .94, 1.72}, {352, .64, 1.15, .51}};
	const FString& Kind = Car.Voice;
	const bool bElectric = Kind == TEXT("electric"), bHatch = Kind == TEXT("hatch"), bSky = Kind == TEXT("skynix"), bSuv = Kind == TEXT("suv");
	const double Lift = bHatch ? P.Lift : 0;
	Profile = bElectric ? 3 : bHatch ? 1 : bSky ? 2 : 0;
	const FRVTune& Fit = P.Tune;
	const double* Tail = Tails[FMath::Clamp(Fit.Pipe, 0, 5)];
	const double Band = Tail[0], Bright = Tail[1], Bass = Tail[2], Burble = Tail[3], Stage = Fit.Motor / 3.0;
	const bool bKit = !bElectric && Fit.Turbo > 0, bTwins = Fit.Turbo == 2;
	if (!bKit) Boost = 0;
	const double Load = P.Gas, Rev = FMath::Min(1.0, P.Rpm / 6200);
	const bool bCut = P.Shift > .086 * Fit.Shift, bUp = Gear > 0 && P.Gear > Gear, bDown = P.Gear > 0 && P.Gear < Gear;
	if (bKit && Previous < .18 && Load >= .18) Burst(0, .13, 475, 1770, .29, 1.05);
	if (Load > .59) bArmed = true;
	if (bArmed && Load < .55)
	{
		bArmed = false;
		if (Boost > .05) { Burst(0, .66 * Boost, 3500, 680, .67, .92); Burst(.082, .12 * Boost, 2100, 790, .29, 1.4); }
		if (Rev > .43 && !bElectric)
		{
			Burst(.05, .29 * Burble, Band * .36, 73, .145, 1.3);
			if (Fit.Motor >= 2 || bSky) Burst(.104, .16 * Burble, 620 + Fit.Motor * 120, 125, .09, 1.7);
			Burst(.176, .11 * Burble, 163, 64, .125, 1.2);
		}
	}
	if ((bUp || bDown) && !bElectric)
	{
		Burst(0, .21, 160, 55, .135, 1.5);
		if (bUp && Fit.Motor > 1 && Rev > .48) Burst(.032, .15 * Burble * Stage, 750, 132, .09, 1.1);
		if (bUp && Boost > .05) Burst(0, .32 * Boost, 2600, 840, .265, 1);
	}
	Gear = P.Gear;
	Boost += (P.Boost - Boost) * (1 - std::exp(-Dt * 18));
	if (!bKit) Boost = 0;
	Previous = Load;
	const double Throttle = bCut ? (P.Shift < .16 && bDown ? .7 : .06) : Load;
	const double Rpm = P.Rpm * (bSuv ? .85 : 1) * Car.Pitch + (std::sin(Clock * 17) * 9 + std::sin(Clock * 31) * 6) * (1 - Rev);
	for (int32 i = 0; i < NumLayers; ++i) Layer[i].Hz.Set(i == Collector ? Rpm / 240 : Rpm / 120, .016);
	Irregular.Set(bSky ? 250 + 125 * Throttle : 120 + 60 * Stage);
	FVoice &Ex = Layer[Exhaust].Voice, &In = Layer[Intake].Voice, &Bo = Layer[BodyTone].Voice, &Ra = Layer[Rasp].Voice, &Ca = Layer[Cam].Voice, &Co = Layer[Collector].Voice;
	Co.Level.Set(bSky ? (.19 + .204 * Throttle + .093 * Rev) * Bass : 0, .027);
	Co.Cut.Set(170 + Rev * 134 + Throttle * 38);
	Breath.Cut.Set(490 + Rev * 880 + Stage * 215);
	Breath.Level.Set(bSky ? .055 + Throttle * (.18 + .18 * Rev + .14 * Stage) : .036 * Stage);
	PulseHz.Set(Rpm / (bHatch ? 30 : 20), .016);
	const double Bite = Rev * Throttle, Open = Stage * Throttle;
	const double Resonance = bSky ? 1.19 : bSuv ? .81 : Kind == TEXT("e30") ? 1.08 : 1;
	Ca.Cut.Set(bSky ? 1470 + Rev * 1280 : 1120 + Rev * 1080);
	Ca.Level.Set((Lift * .42 + (bSky ? .21 * std::pow(Rev, 1.6) : 0) + Stage * .13 * Rev) * Throttle, .015);
	Depth.Set(.055 + Throttle * (bSky ? .46 : .22));
	Ra.Cut.Set(Band * Resonance + Stage * 270 + Rev * (bSky ? 440 : 130));
	Ra.Level.Set((.065 + .26 * Throttle + .08 * Rev + .13 * Open) * std::sqrt(Bright) * (bSky ? .69 : 1), .016);
	Ex.Cut.Set((320 + Rev * 640 + Throttle * (680 + Rev * 1900) + Open * 1120) * Bright);
	Ex.Level.Set(((bCut ? .048 : .095) + .055 * Rev + Throttle * (.136 + .03 * Stage) + (1 - Throttle) * Rev * .045 * Burble) * (bSky ? .68 : 1), .019);
	Bo.Cut.Set((bSky ? 345 : 305) * Resonance + (Bass - 1) * 100);
	Bo.Level.Set(((bCut ? .063 : .117) + .061 * Throttle - .05 * Rev) * Bass);
	In.Cut.Set((480 + Rev * 830 + Throttle * 175 + Lift * 620 + Open * 400) * Resonance);
	In.Level.Set(.036 + Throttle * (bSky ? .104 : .21) + Bite * (.17 + Stage * .16), .023);
	Rumble.Level.Set(.17 + (bSky ? .49 : .23) * Throttle + .12 * Rev);
	Rumble.Cut.Set(225 + Rev * 420);
	Hiss.Level.Set(.007 + Throttle * (.027 + Boost * .097));
	const double Whistle = 710 + Boost * 1950 + Rev * 310;
	Turbo.Cut.Set(Whistle * (bTwins ? 1.15 : 1), bTwins ? .057 : .098);
	Turbo.Level.Set(Boost * .34, .048);
	Second.Cut.Set(Whistle * 1.39, .085);
	Second.Level.Set(bTwins ? Boost * .27 : 0, .055);
	const double TravelSpeed = FMath::Clamp(FMath::Abs(P.V)/48.,0.,1.35);
	RoadBed.Set(TravelSpeed * (bInside ? .052 : .094),.09);
	AirRush.Set(TravelSpeed * TravelSpeed * (bInside ? .028 : .095),.23);
	SprayHiss.Set(TravelSpeed * P.Wet * (bInside ? .028 : .085),.12);
	CabinHz.Set(bInside ? 1550 + Lift * 750 : 7200, .08);
	if (bElectric)
	{
		// Two gear whines over tyre noise in place of combustion.
		const double Speed = FMath::Abs(P.V);
		for (FLayer& L : Layer) L.Voice.Level.Set(0, .02);
		Rumble.Level.Set(.05 + .1 * Rev);
		Depth.Set(0);
		auto Whine = [&](FLayer& L, double Ratio, double Level)
		{
			L.Hz.Set(Speed * Ratio * 4 + 60, .03);
			L.Voice.Cut.Set(500 + Speed * 52);
			L.Voice.Level.Set((.1 + Level * Throttle) * FMath::Min(1.0, Speed / 6), .04);
		};
		Whine(Layer[Cam], 3.1, .2);
		Whine(Layer[BodyTone], 1.55, .16);
	}
	Out.Set((bInside ? .49 : .68) * (bSky ? .84 : 1), .04);
}

void FRVSynth::Generate(float* To, int32 Count, float Rate, float Volume, bool bHorn, float Skid)
{
	Prepare();
	const float* Shapes = &Waves()[Profile * NumLayers * Size];
	FVoice* Airy[] = {&Hiss, &Rumble, &Breath, &Turbo, &Second};
	const double Step = 1.0 / Rate, Attack = 1 - std::exp(-Step / .002), Release = 1 - std::exp(-Step / .105);
	static const double Makeup = std::pow(1 / Gain(Limited(0)), .6);
	for (int32 From = 0; From < Count; From += Block)
	{
		const int32 Num = FMath::Min(Block, Count - From);
		auto Glide = [&](FGlide& G) { G.Now += (G.To - G.Now) * (1 - std::exp(-Num * Step / G.Time)); return G.Now; };
		double Ramp[NumLayers + 5];
		int32 Index = 0;
		auto Ready = [&](FVoice& V)
		{
			Glide(V.Cut);
			V.Filter.Tune(V.Kind, V.Cut.Now, V.Q, Rate);
			Ramp[Index++] = (Glide(V.Level) - V.Shown) / Num;
		};
		for (FLayer& L : Layer) { Glide(L.Hz); Ready(L.Voice); }
		for (FVoice* V : Airy) Ready(*V);
		Flutter.Tune(EKind::Low, 39, 1, Rate);
		Cabin.Tune(EKind::Low, Glide(CabinHz), -3, Rate);
		Glide(Irregular); Glide(PulseHz); Glide(Depth);
		const double RollingGain=Glide(RoadBed), WindGain=Glide(AirRush), WetGain=Glide(SprayHiss);
		const double OutWas = Out.Now, OutRamp = (Glide(Out) - OutWas) / Num;
		for (FBurst& B : Bursts) if (B.Wait <= 0) B.Filter.Tune(EKind::Band, B.From * std::pow(B.End / B.From, FMath::Min(1.0, B.Age / B.Length)), B.Q, Rate);
		for (int32 i = 0; i < Num; ++i)
		{
			const double Air = White(), Bend = std::exp2(Flutter.Run(Air) * Irregular.Now / 1200);
			double X = 0;
			Index = 0;
			for (int32 k = 0; k < NumLayers; ++k)
			{
				FLayer& L = Layer[k];
				L.Phase += L.Hz.Now * Bend * Step;
				L.Phase -= std::floor(L.Phase);
				const double At = L.Phase * Size;
				const int32 A = int32(At) & (Size - 1);
				const double F = At - std::floor(At);
				const float* W = Shapes + k * Size;
				L.Voice.Shown += Ramp[Index++];
				X += L.Voice.Filter.Run(W[A] + (W[(A + 1) & (Size - 1)] - W[A]) * F) * L.Voice.Shown;
			}
			PulsePhase += PulseHz.Now * Step;
			PulsePhase -= std::floor(PulsePhase);
			for (FVoice* V : Airy)
			{
				V->Shown += Ramp[Index++];
				X += V->Filter.Run(Air) * (V->Shown + (V == &Rumble ? Depth.Now * std::sin(2 * UE_DOUBLE_PI * PulsePhase) : 0));
			}
			for (FBurst& B : Bursts)
			{
				if (B.Wait > 0) { B.Wait -= Step; if (B.Wait <= 0) B.Filter.Tune(EKind::Band, B.From, B.Q, Rate); continue; }
				B.Age += Step;
				if (B.Age > B.Length || B.Peak <= 0) continue;
				const double E = B.Age < .012 ? B.Peak * B.Age / .012 : B.Peak * std::pow(.0001 / B.Peak, (B.Age - .012) / (B.Length - .012));
				X += B.Filter.Run(White()) * E;
			}
			X = Cabin.Run(X) * (OutWas + OutRamp * (i + 1));
			const double Level = FMath::Abs(X);
			Envelope += (Level - Envelope) * (Level > Envelope ? Attack : Release);
			double Y = X * Makeup * Volume * Mix.Engine;
			if (Envelope > .44) { const double Db = Decibels(Envelope); Y *= Gain(Limited(Db) - Db); }

			// Two-tone horn.
			if (bHorn)
			{
				HornPhase += Step;
				const double H = std::sin(2 * UE_DOUBLE_PI * 415 * HornPhase) + .8 * std::sin(2 * UE_DOUBLE_PI * 520 * HornPhase);
				Y += .22 * Mix.Effects * FMath::Clamp(H * 1.6, -1.0, 1.0);
			}
			if (const double Long = TootHz < 300 ? .5 : .26; TootAt < Long)
			{
				TootAt += Step; TootPhase += Step;
				auto Tone = [&](double F) { const double Q = TootPhase * F; return 4 * FMath::Abs(Q - std::floor(Q + .5)) - 1; };
				Y += .3 * Mix.Effects * Volume * TootLevel * FMath::Min(1.0, FMath::Min(TootAt / .015, (Long - TootAt) / .04)) * (Tone(TootHz) + .8 * Tone(TootHz * 1.217));
			}
			PassNow += (PassTo - PassNow) * .00012;
			if (PassNow > .002)
			{
				const double Low = .022 + .05 * (1 - PassTone);
				PassLow += Low * (White() - PassLow);
				PassPhase += Step * (52 + 60 * (1 - PassTone)); PassPhase -= std::floor(PassPhase);
				const double Beat = PassPhase < .5 ? PassPhase * 4 - 1 : 3 - PassPhase * 4;
				Y += Volume * Mix.Engine * PassNow * (PassLow * 1.9 + .085 * Beat * (1 + .6 * PassTone));
			}
			// Tyre scrub while sliding.
			Noise += .07 * (White() - Noise);
			Scrub += .25 * (White() - Scrub);
			Y += Skid * Mix.Tyres * .16 * (Scrub - .6 * Noise);
			// Reuse filtered bands so extra layers do not advance the sound random stream.
			Y += Volume * (Mix.Tyres*(RollingGain*Noise + WetGain*(Scrub-.38*Noise)) + Mix.Weather*WindGain*Noise);
			// Soft saturation retains transients under full throttle.
			Y += Volume * Mix.Engine * .018 * X / (1 + X*X);
			// Barrier thump.
			if (Thump > .001)
			{
				ThumpNoise += .02 * (White() - ThumpNoise);
				Y += Mix.Effects * Thump * (ThumpNoise * 4.0 + .35 * std::sin(2 * UE_DOUBLE_PI * 55 * Thump));
				Thump *= .99975;
			}
			// The gear lever meeting its gate: a short wooden knock.
			if (Click > .001)
			{
				ClickPhase += Step;
				Y += Mix.Effects * Click * (.16 * std::sin(2 * UE_DOUBLE_PI * 310 * ClickPhase) + .1 * White());
				Click *= .9982;
			}
			// Rain: a broad hiss outside, a dull drumming with single drops on the roof inside.
			RainLevel += (Mix.Rain * Mix.Weather - RainLevel) * .00004;
			if (RainLevel > .001)
			{
				const double W = White();
				RainCut += ((Mix.bRoof ? .17 : .5) - RainCut) * .0002;
				RainLow += RainCut * (W - RainLow);
				Y += Volume * RainLevel * (Mix.bRoof ? .115 : .105) * RainLow;
				if (Mix.bRoof)
				{
					if (FMath::Abs(White()) < .0016 * RainLevel) { Drops = .5 + .5 * FMath::Abs(White()); DropTone = 420 + 900 * FMath::Abs(White()); DropPhase = 0; }
					DropPhase += Step;
					Y += Volume * RainLevel * .06 * Drops * std::sin(2 * UE_DOUBLE_PI * DropTone * DropPhase);
					Drops *= .9965;
				}
			}
			// Falling water close by.
			FallsLevel += (Mix.Falls * Mix.Weather - FallsLevel) * .00006;
			if (FallsLevel > .001)
			{
				const double W = White();
				FallsLow += .16 * (W - FallsLow); FallsSlow += .02 * (W - FallsSlow);
				Y += Volume * FallsLevel * (.17 * FallsLow + .5 * FallsSlow + .012 * W);
			}
			// Thunder rolls: very low noise that swells and breaks up.
			if (Rumbling > .001)
			{
				Rolling += Step;
				// A close strike tears first: a burst of sharp snaps that runs down into the roll.
				if (Crack > .004)
				{
					if (FMath::Abs(White()) < .0016 + .004 * Crack) Snap = FMath::Max(Snap, Crack * (.35 + .65 * FMath::Abs(White())));
					CrackNoise += .42 * (White() - CrackNoise);
					Y += Mix.Weather * Volume * Snap * CrackNoise * .95;
					Snap *= .9986; Crack *= .99991;
				}
				if (FMath::Abs(White()) < .00009) SwellTo = .25 + 1.1 * FMath::Abs(White());
				Swell += .00022 * (SwellTo - Swell);
				RumbleSlow += .0021 * (White() - RumbleSlow);
				RumbleNoise += .006 * (White() - RumbleNoise);
				Y += Mix.Weather * Volume * Rumbling * (RumbleNoise * 5 + RumbleSlow * 9) * FMath::Min(1.0, Rolling * 5) * Swell;
				Rumbling *= .99998;
			}
			else Rolling = 0;
			// Clean up to .8, then rounded off so nothing clips.
			const double Size1 = FMath::Abs(Y);
			To[From + i] = float(Size1 <= .8 ? Y : FMath::Sign(Y) * (.8 + .2 * std::tanh((Size1 - .8) / .2)));
		}
		Clock += Num * Step;
		Bursts.RemoveAll([](const FBurst& B) { return B.Age > B.Length; });
	}
}

void FRVSynth::Test(const FString& Folder)
{
	const FRVFleet& F = FRVFleet::Get();
	struct FCase { const TCHAR* Car; double Rpm, Gas, Speed, Boost; int32 Motor, Turbo, Pipe; bool bInside; };
	// The same list as in Unreal/tools/check-sound.mjs.
	const FCase Cases[] = {{TEXT("sedan"), 900, .05, 0, 0, 0, 0, 0, false}, {TEXT("sedan"), 4500, 1, 25, 0, 0, 0, 0, false}, {TEXT("hatch"), 5500, 1, 25, 0, 0, 0, 0, false},
		{TEXT("suv"), 3000, .6, 15, 0, 0, 0, 0, false}, {TEXT("skynix"), 6000, 1, 30, 0, 0, 0, 0, false}, {TEXT("e30"), 3500, 1, 20, .8, 2, 2, 3, false},
		{TEXT("bijli"), 4000, 1, 25, 0, 0, 0, 0, false}, {TEXT("vayu"), 5000, 1, 40, 0, 0, 0, 0, true}};
	for (int32 i = 0; i < UE_ARRAY_COUNT(Cases); ++i)
	{
		const FCase& C = Cases[i];
		FRVCarState P;
		P.Car = F.Find(C.Car); P.Rpm = C.Rpm; P.Gas = C.Gas; P.V = C.Speed; P.Boost = C.Boost; P.Gear = 1;
		P.Tune.Motor = C.Motor; P.Tune.Turbo = C.Turbo; P.Tune.Pipe = C.Pipe;
		FRVSynth One;
		TArray<float> Sound;
		Sound.SetNumZeroed(48000 * 3);
		for (int32 At = 0; At < Sound.Num(); At += 480) { One.Aim(P, F.Car(P.Car), C.bInside, .01); One.Generate(&Sound[At], 480, 48000, 1, false, 0); }
		FFileHelper::SaveArrayToFile(TArrayView64<const uint8>(reinterpret_cast<const uint8*>(Sound.GetData()), Sound.Num() * 4), *(Folder / FString::Printf(TEXT("%d.f32"), i)));
	}
	// The same tuned engine with a second of fire from its pipes in the middle.
	{
		const FCase& C = Cases[5];
		FRVCarState P;
		P.Car = F.Find(C.Car); P.Rpm = C.Rpm; P.Gas = .1; P.V = C.Speed; P.Boost = 0; P.Gear = 2;
		P.Tune.Motor = 3; P.Tune.Turbo = 2; P.Tune.Pipe = 4;
		FRVSynth One;
		TArray<float> Sound;
		Sound.SetNumZeroed(48000 * 3);
		for (int32 At = 0, k = 0; At < Sound.Num(); At += 480, ++k) { One.Aim(P, F.Car(P.Car), false, .01); if (k >= 100 && k < 200 && k % 11 == 0) One.Pop(1.1f); One.Generate(&Sound[At], 480, 48000, 1, false, 0); }
		FFileHelper::SaveArrayToFile(TArrayView64<const uint8>(reinterpret_cast<const uint8*>(Sound.GetData()), Sound.Num() * 4), *(Folder / TEXT("pops.f32")));
	}
}
