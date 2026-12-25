#include "RVRadio.h"
#include "Async/Async.h"
#include "Async/ParallelFor.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Sound/SoundWaveProcedural.h"
#include <cmath>

namespace
{
	constexpr double Rate = FRVRadio::Rate;
	constexpr int32 Ring = 1 << 19, Mask = Ring - 1; // about twelve seconds; no voice is longer

	const int32 Minor[] = {0, 2, 3, 5, 7, 8, 10}, Dorian[] = {0, 2, 3, 5, 7, 9, 10}, Bhairavi[] = {0, 1, 3, 5, 7, 8, 10}, Khamaj[] = {0, 2, 4, 5, 7, 9, 10};
	enum class ETone : uint8 { Round, Sub, Saw, Pick, Deep808, Reese };
	enum class EHarmony : uint8 { Organ, Tine, Arp, Super, Strum, Drive, Bell };
	enum class ELead : uint8 { Pluck, Flute, Saw, Super, Bansuri, Drive, Bell };

	struct FStyle
	{
		const TCHAR* Name; const TCHAR* Kind;
		double Slow, Fast;
		const int32* Scale; const int32* Other;
		int32 Chords[4][4];
		const char *Kick, *Clap, *Snare, *Hat, *Shake, *Tabla, *Bass, *Stab;
		ETone Tone; EHarmony Keys; ELead Lead;
		double Pad, Swing;
		bool bSeventh, bBuild, bDrone, bRoll;
		const TCHAR* Words[7];
	};
	// x hits, o is a softer hit, sixteen to a bar.
	const FStyle Styles[] = {
		{TEXT("Valley Pulse"), TEXT("House"), 120, 126, Minor, nullptr, {{0,5,2,6},{0,3,5,4},{5,6,0,0},{0,2,3,5}}, "x...x...x...x...", "....x.......x...", nullptr, "..x...x...x...x.", "o.oo.o.oo.oo.o.o", nullptr, "..x..x..x.x...x.", "x..x..x....x..x.",
			ETone::Round, EHarmony::Organ, ELead::Pluck, .5, 0, false, false, false, false, {TEXT("Sunday Terrace"), TEXT("Open Roof"), TEXT("Harbour Lights"), TEXT("Second Sunrise"), TEXT("Glass Elevator"), TEXT("Move the Valley"), TEXT("Warm Concrete")}},
		{TEXT("Coast FM"), TEXT("Lo-fi"), 74, 86, Dorian, nullptr, {{1,4,0,5},{3,6,2,5},{0,3,1,4},{5,1,4,0}}, "x......x..x.....", nullptr, "....x.......x...", "x.x.x.x.x.x.x.xo", nullptr, nullptr, "x.....x...x.....", "x.........x.....",
			ETone::Sub, EHarmony::Tine, ELead::Flute, .35, .17, true, false, false, false, {TEXT("Rain on the Pier"), TEXT("Window Seat"), TEXT("Slow Ferry"), TEXT("Paper Boats"), TEXT("Coconut Shade"), TEXT("Last Local Train"), TEXT("Tea at Four")}},
		{TEXT("Night Run"), TEXT("Synthwave"), 98, 112, Minor, nullptr, {{0,5,2,6},{0,6,5,6},{5,6,0,2},{0,3,5,6}}, "x...x...x...x...", nullptr, "....x.......x...", "x.o.x.o.x.o.x.o.", nullptr, nullptr, "x.x.x.x.x.x.x.x.", nullptr,
			ETone::Saw, EHarmony::Arp, ELead::Saw, 1, 0, false, false, false, false, {TEXT("Neon Ghat"), TEXT("Tail Lights"), TEXT("Midnight Toll"), TEXT("Chrome Horizon"), TEXT("Redline Romance"), TEXT("Afterglow 88"), TEXT("No Speed Limit")}},
		{TEXT("Apex FM"), TEXT("EDM"), 126, 134, Minor, nullptr, {{5,6,0,2},{0,5,2,6},{0,2,6,5},{3,5,0,6}}, "x...x...x...x...", "....x.......x...", nullptr, "..x...x...x...x.", "x.xxx.xxx.xxx.xx", nullptr, "..xx..xx..xx..xx", "x..x..x...x..x..",
			ETone::Saw, EHarmony::Super, ELead::Super, .8, 0, false, true, false, false, {TEXT("Launch Control"), TEXT("Full Boost"), TEXT("Skyline Drop"), TEXT("Hands Off the Brake"), TEXT("Zero to Everything"), TEXT("Pulse Limiter"), TEXT("Top Gear Heart")}},
		{TEXT("Konkan Beats"), TEXT("Folk fusion"), 92, 108, Khamaj, Bhairavi, {{0,3,0,4},{0,6,3,0},{0,4,3,0},{0,1,0,6}}, "x.....x...x.....", nullptr, nullptr, "....o.......o...", "x.o.x.o.x.o.x.o.", "x.oxo.xox.oxo.xx", "x.....x...x...x.", nullptr,
			ETone::Round, EHarmony::Strum, ELead::Bansuri, .3, 0, false, false, true, false, {TEXT("Monsoon Mela"), TEXT("Red Earth"), TEXT("Amboli Rain"), TEXT("Palkhi Road"), TEXT("Mango Season"), TEXT("Sahyadri Morning"), TEXT("Dhol by the River")}},
		{TEXT("Redline Rock"), TEXT("Rock"), 126, 148, Minor, nullptr, {{0,5,2,6},{0,6,5,6},{0,2,3,5},{0,0,5,6}}, "x.....x.x.x.....", nullptr, "....x.......x...", "x.x.x.x.x.x.x.x.", nullptr, nullptr, "x.x.x.x.x.x.x.x.", "x.xx.xx.x.xx.xx.",
			ETone::Pick, EHarmony::Drive, ELead::Drive, 0, 0, false, false, false, false, {TEXT("Burn the Clutch"), TEXT("Gravel Teeth"), TEXT("Loud Pedal"), TEXT("Broken Barrier"), TEXT("Iron Valley"), TEXT("Run It Back"), TEXT("Smoke Signals")}},
		{TEXT("Bass District"), TEXT("Hip-hop"), 68, 78, Minor, nullptr, {{0,0,5,6},{0,3,0,5},{0,5,3,4},{0,1,0,6}}, "x.....x..x......", "........x.......", nullptr, "x.xxx.x.x.xxx.xx", nullptr, nullptr, "x.....x..x......", "x.......x.......",
			ETone::Deep808, EHarmony::Bell, ELead::Bell, .25, 0, false, false, false, true, {TEXT("Low Rider Lane"), TEXT("City Weight"), TEXT("Parking Lot Kings"), TEXT("Streetlight Sermon"), TEXT("Heavy Doors"), TEXT("Two Blocks Down"), TEXT("Cold Coffee")}},
		{TEXT("Tunnel Vision"), TEXT("Drum & bass"), 170, 176, Minor, nullptr, {{0,5,6,2},{0,0,5,6},{5,6,0,0},{0,2,5,3}}, "x.........x.....", nullptr, "....x.......x...", "x.xox.xox.xox.xo", "..o...o...o...o.", nullptr, "x..x..x...x..x..", "x...............",
			ETone::Reese, EHarmony::Tine, ELead::Pluck, .9, 0, false, false, false, false, {TEXT("Under the Ridge"), TEXT("Echo Portal"), TEXT("Fast Water"), TEXT("Night Shift"), TEXT("Pressure Drop"), TEXT("Forward Motion"), TEXT("Concrete River")}},
	};
	constexpr int32 NumStyles = UE_ARRAY_COUNT(Styles);

	const TArray<float>& SineTable()
	{
		static const TArray<float> Table = [] { TArray<float> T; T.SetNumUninitialized(4097); for (int32 i = 0; i <= 4096; ++i) T[i] = float(std::sin(2 * UE_DOUBLE_PI * i / 4096)); return T; }();
		return Table;
	}

	struct FBiquad
	{
		enum EType { Low, High, Band };
		float B0 = 1, B1 = 0, B2 = 0, A1 = 0, A2 = 0, Z1 = 0, Z2 = 0;
		void Set(EType Type, double Hz, double Q)
		{
			const double W = 2 * UE_DOUBLE_PI * FMath::Clamp(Hz, 20.0, Rate * .46) / Rate, C = std::cos(W), S = std::sin(W);
			const double Alpha = Type == Band ? S / (2 * Q) : S / (2 * std::pow(10.0, Q / 20)), A = 1 / (1 + Alpha);
			if (Type == Low) { B0 = B2 = float((1 - C) / 2 * A); B1 = float((1 - C) * A); }
			else if (Type == High) { B0 = B2 = float((1 + C) / 2 * A); B1 = float(-(1 + C) * A); }
			else { B0 = float(Alpha * A); B1 = 0; B2 = -B0; }
			A1 = float(-2 * C * A); A2 = float((1 - Alpha) * A);
		}
		float Run(float X) { const float Y = B0 * X + Z1; Z1 = B1 * X - A1 * Y + Z2; Z2 = B2 * X - A2 * Y; return Y; }
	};
	double Hz(double Note) { return 440 * std::pow(2.0, (Note - 69) / 12); }
}

// One station playing. Steps of a sixteenth add whole notes to the buses ahead of time; Make then
// mixes what can no longer change through echo, hall and compressor.
class FRVBand
{
public:
	enum class EWave : uint8 { Sine, Tri, Saw, Square, Noise };
	enum class EBus : uint8 { Duck, Main, Dirt };
	struct FOsc { EWave Wave; double From, To, Glide; float Level = 1; double Vibrato = 0; bool bLinear = false; };
	struct FVoice
	{
		EBus Bus = EBus::Duck;
		double Pan = 0, Attack = .006, Hold = .6, Release = .08, Send = 0, Echo = 0;
		bool bFilter = false; FBiquad::EType Type = FBiquad::Low; double Cut = 1000, CutTo = 0, CutTime = 0, Q = .9;
		TArray<FOsc, TInlineAllocator<8>> Osc;
		FVoice& Filter(FBiquad::EType T, double From, double To = 0, double Time = 0, double InQ = .9) { bFilter = true; Type = T; Cut = From; CutTo = To; CutTime = Time; Q = InQ; return *this; }
		FVoice& Add(EWave W, double Note, double Detune = 0, float Level = 1, double Bend = 0, double Vibrato = 0) { const double F = Hz(Note + Detune / 100); Osc.Add({W, Bend != 0 ? Hz(Note + Bend) : F, F, .05, Level, Vibrato}); return *this; }
		FVoice& Sweep(EWave W, double From, double To, double Time, float Level = 1, bool bLinear = false) { Osc.Add({W, From, To, Time, Level, 0, bLinear}); return *this; }
		FVoice& Hiss(float Level = 1) { Osc.Add({EWave::Noise, 0, 0, 1, Level}); return *this; }
	};

	FString Title;
	FRVBand(int32 InStyle, int32 Seed) : S(Styles[InStyle]), Noise(uint32(Seed) * 2654435761u + 1)
	{
		for (TArray<float>* B : {&DuckL, &DuckR, &MainL, &MainR, &Dirt, &Hall, &Delay}) B->SetNumZeroed(Ring);
		Dip.Init(1.f, Ring);
		static const int32 Lines[] = {1557, 1867, 2179, 2503, 2851, 3181, 3511, 3907};
		for (int32 i = 0; i < 8; ++i) Room[i].SetNumZeroed(Lines[i]);
		Cab.Set(FBiquad::Low, 3900, 0); Damp.Set(FBiquad::Low, 3600, 0);
		Write(Seed);
	}

	// The next piece of music, interleaved stereo.
	TArray<int16> Make(int32 Frames)
	{
		TArray<int16> Out;
		Out.SetNumUninitialized(Frames * 2);
		while (Now + 1 < 0 || Sure() < Mixed + Frames) Step();
		Mix(Out.GetData(), Frames);
		return Out;
	}

private:
	struct FNote { int32 At, Degree, Length; };
	struct FBar { int32 Part, I, N; };
	enum { Intro, Verse, Lift, Chorus, Break, Outro };
	const FStyle& S;
	uint32 Noise;
	const int32* Scale = nullptr;
	const int32 *VerseWay = nullptr, *ChorusWay = nullptr;
	TArray<FBar> Bars;
	TArray<FNote> Tunes[3];
	int32 Root = 40, At = 0;
	double Tempo = 100, Now = .1; // seconds, where the next step falls
	int64 Mixed = 0;
	TArray<float> DuckL, DuckR, MainL, MainR, Dirt, Hall, Delay, Dip, Room[8];
	int32 RoomAt[8] = {};
	float RoomLow[8] = {};
	FBiquad Cab, Damp;
	double Envelope = 0;
	float Boom[2] = {0, 0}, Air[2] = {0, 0};

	float White() { Noise ^= Noise << 13; Noise ^= Noise >> 17; Noise ^= Noise << 5; return float(int32(Noise)) * (1.f / 2147483648.f); }
	double Random() { return .5 + .5 * White(); }
	int64 Sure() const { return int64((Now - .02) * Rate); }

	void Write(int32 Seed)
	{
		FRandomStream R(Seed);
		auto Pick = [&](int32 Num) { return FMath::Min(Num - 1, int32(R.FRand() * Num)); };
		Scale = S.Other && R.FRand() < .4f ? S.Other : S.Scale;
		const int32 V = Pick(4), C = (V + 1 + Pick(3)) % 4;
		VerseWay = S.Chords[V]; ChorusWay = S.Chords[C];
		auto Idea = [&]
		{
			TArray<FNote> Line;
			int32 D = Pick(5), T = 0;
			static const int32 Longs[] = {2, 2, 3, 4, 4, 6}, Moves[] = {-2, -1, -1, 1, 1, 2, 3, -3};
			while (T < 32)
			{
				const int32 Long = Longs[Pick(6)];
				if (R.FRand() < .8f || Line.Num() == 0) Line.Add({T, D, FMath::Min(Long, 32 - T)});
				D = FMath::Clamp(D + Moves[Pick(8)], -2, 9);
				T += Long;
			}
			return Line;
		};
		Tunes[0] = Idea();
		Tunes[1] = Tunes[0];
		static const int32 Turns[] = {-1, 1, 2};
		for (int32 i = 0; i < Tunes[1].Num(); ++i) if (i > Tunes[1].Num() * .6) Tunes[1][i].Degree += Turns[Pick(3)];
		Tunes[2] = Idea();
		for (FNote& N : Tunes[2]) N.Degree += 3;
		static const int32 Plan[][2] = {{Intro, 4}, {Verse, 16}, {Lift, 4}, {Chorus, 16}, {Break, 8}, {Verse, 8}, {Lift, 4}, {Chorus, 16}, {Outro, 6}};
		Bars.Reset();
		for (const auto& P : Plan) for (int32 i = 0; i < P[1]; ++i) Bars.Add({P[0], i, P[1]});
		Root = 38 + Pick(9);
		Tempo = S.Slow + R.FRand() * (S.Fast - S.Slow);
		Title = S.Words[Pick(7)];
		At = 0;
	}

	void Play(double T, double Len, double Vol, const FVoice& V)
	{
		const int64 First = FMath::Max<int64>(Mixed, int64(T * Rate));
		const int32 Num = FMath::Min(int32((Len + V.Release) * Rate), Ring / 2);
		const float* Table = SineTable().GetData();
		FBiquad F;
		double Phase[8] = {}, Freq[8] = {};
		for (int32 k = 0; k < V.Osc.Num(); ++k) Phase[k] = 0;
		const float PanL = V.Pan == 0 ? 1.f : float(std::cos((V.Pan + 1) * UE_DOUBLE_PI / 4)), PanR = V.Pan == 0 ? 1.f : float(std::sin((V.Pan + 1) * UE_DOUBLE_PI / 4));
		const double Tau = FMath::Max(.02, Len * .4), Off = V.Release * .35;
		const double AtLen = Len <= V.Attack ? Vol * Len / V.Attack : Vol * V.Hold + Vol * (1 - V.Hold) * std::exp(-(Len - V.Attack) / Tau);
		constexpr int32 Block = 32;
		auto Level = [&](double Q) { return Q < Len ? (Q < V.Attack ? Vol * Q / V.Attack : Vol * V.Hold + Vol * (1 - V.Hold) * std::exp(-(Q - V.Attack) / Tau)) : AtLen * std::exp(-(Q - Len) / Off) * FMath::Min(1.0, (Num / Rate - Q) / .004); };
		double Gain = Level(0);
		for (int32 i = 0; i < Num; i += Block)
		{
			const int32 End = FMath::Min(Num, i + Block);
			const double Q = i / Rate, Next = FMath::Max(0.0, Level(End / Rate)), Ramp = (Next - Gain) / (End - i);
			if (V.bFilter && (i == 0 || (V.CutTo > 0 && Q < V.CutTime + .01))) F.Set(V.Type, V.CutTo > 0 ? V.Cut * std::pow(V.CutTo / V.Cut, FMath::Min(1.0, Q / FMath::Max(.001, V.CutTime))) : V.Cut, V.Q);
			for (int32 k = 0; k < V.Osc.Num(); ++k)
			{
				const FOsc& O = V.Osc[k];
				const double Part = FMath::Min(1.0, Q / O.Glide);
				double H = O.From == O.To ? O.To : O.bLinear ? FMath::Lerp(O.From, O.To, Part) : O.From * std::pow(O.To / O.From, Part);
				if (O.Vibrato > 0) H *= std::pow(2.0, O.Vibrato * FMath::Min(1.0, Q / .4) * std::sin(2 * UE_DOUBLE_PI * 5.3 * Q) / 1200);
				Freq[k] = H / Rate;
			}
			for (int32 j = i; j < End; ++j)
			{
				float X = 0;
				for (int32 k = 0; k < V.Osc.Num(); ++k)
				{
					const FOsc& O = V.Osc[k];
					if (O.Wave == EWave::Noise) { X += White() * O.Level; continue; }
					double& P = Phase[k];
					const double D = Freq[k];
					P += D; if (P >= 1) P -= 1;
					// A saw with its jump rounded off, so high notes do not whistle.
					auto Edge = [D](double A) { if (A < D) { const double B = A / D; return B + B - B * B - 1; } if (A > 1 - D) { const double B = (A - 1) / D; return B * B + B + B + 1; } return 0.0; };
					switch (O.Wave)
					{
					case EWave::Sine: { const double A = P * 4096; const int32 N = int32(A); X += (Table[N] + (Table[N + 1] - Table[N]) * float(A - N)) * O.Level; break; }
					case EWave::Tri: X += float(4 * FMath::Abs(P - .5) - 1) * O.Level; break;
					case EWave::Saw: X += float(2 * P - 1 - Edge(P)) * O.Level * .62f; break;
					default: { double H = P + .5; if (H >= 1) H -= 1; X += float((P < .5 ? 1 : -1) + Edge(P) - Edge(H)) * O.Level * .7f; }
					}
				}
				if (V.bFilter) X = F.Run(X);
				Gain += Ramp;
				X *= float(Gain);
				const int32 To = int32((First + j) & Mask);
				if (V.Bus == EBus::Dirt) Dirt[To] += X;
				else if (V.Bus == EBus::Main) { MainL[To] += X * PanL; MainR[To] += X * PanR; }
				else { DuckL[To] += X * PanL; DuckR[To] += X * PanR; }
				if (V.Send > 0) Hall[To] += X * float(V.Send);
				if (V.Echo > 0) Delay[To] += X * float(V.Echo);
			}
			Gain = Next;
		}
	}

	enum class EDrum : uint8 { Kick, Deep, Snare, Clap, Hat, Open, Shake, Tabla, Ge };
	void Drum(EDrum Kind, double T, double V, double Pan = 0)
	{
		FVoice X;
		X.Bus = EBus::Main; X.Pan = Pan;
		switch (Kind)
		{
		case EDrum::Kick: case EDrum::Deep:
		{
			const bool bDeep = Kind == EDrum::Deep;
			X.Hold = .5; X.Attack = .002; X.Release = .12;
			X.Sweep(EWave::Sine, 155, bDeep ? 41 : 47, .085);
			Play(T, bDeep ? .3 : .16, V * .95, X);
			// Kicks push the pads and bass down for a moment.
			const int64 From = FMath::Max<int64>(Mixed, int64(T * Rate));
			for (int32 i = 0; i < int32(.2 * Rate); ++i) { float& D = Dip[int32((From + i) & Mask)]; const float Want = float(.42 + .58 * i / (.2 * Rate)); D = i < 160 ? FMath::Lerp(D, FMath::Min(D, Want), i / 160.f) : Want; }
			FVoice C; C.Bus = EBus::Main; C.Release = .01;
			C.Filter(FBiquad::High, 2600).Hiss();
			Play(T, .008, V * .2, C);
			break;
		}
		case EDrum::Snare:
		{
			X.Hold = .35; X.Release = .13; X.Send = .35;
			X.Filter(FBiquad::High, 1300).Hiss();
			Play(T, .05, V * .46, X);
			FVoice B; B.Bus = EBus::Main; B.Release = .07;
			B.Sweep(EWave::Tri, 248, 172, .06);
			Play(T, .045, V * .42, B);
			break;
		}
		case EDrum::Clap:
			for (const double D : {0.0, .011, .024})
			{
				FVoice C; C.Bus = EBus::Main; C.Release = D == .024 ? .14 : .015; C.Send = D == .024 ? .4 : 0;
				C.Filter(FBiquad::Band, 1500, 0, 0, 1.1).Hiss();
				Play(T + D, D > 0 ? .05 : .008, V * .36, C);
			}
			break;
		case EDrum::Hat: case EDrum::Open:
			X.Attack = .002; X.Release = Kind == EDrum::Open ? .13 : .035;
			X.Filter(FBiquad::High, 7600).Hiss();
			Play(T, Kind == EDrum::Open ? .13 : .022, V * .17, X);
			break;
		case EDrum::Shake:
			X.Attack = .014; X.Release = .04;
			X.Filter(FBiquad::Band, 6200, 0, 0, 1.4).Hiss();
			Play(T, .03, V * .07, X);
			break;
		case EDrum::Tabla:
		{
			// High ringing right hand; the left hand bends up from below.
			X.Pan = .2; X.Hold = .3; X.Release = .16; X.Send = .18;
			X.Add(EWave::Sine, 67).Add(EWave::Sine, 79.3, 0, .42f).Add(EWave::Sine, 86, 0, .2f);
			Play(T, .1, V * .3, X);
			FVoice C; C.Bus = EBus::Main; C.Release = .012;
			C.Filter(FBiquad::Band, 2500).Hiss();
			Play(T, .006, V * .18, C);
			break;
		}
		case EDrum::Ge:
			X.Pan = -.2; X.Hold = .55; X.Release = .16;
			X.Sweep(EWave::Sine, 74, 112, .17, 1, true);
			Play(T, .2, V * .55, X);
			break;
		}
	}

	void Bass(double T, double N, double Len, double V)
	{
		FVoice X;
		N -= 12;
		switch (S.Tone)
		{
		case ETone::Deep808: X.Hold = .7; X.Release = .2; X.Add(EWave::Sine, N, 0, 1, 9).Add(EWave::Tri, N, 0, .2f, 9); Play(T, Len, V * .62, X); break;
		case ETone::Sub: X.Hold = .75; X.Release = .09; X.Filter(FBiquad::Low, 700).Add(EWave::Sine, N).Add(EWave::Tri, N, 0, .45f); Play(T, Len, V * .5, X); break;
		case ETone::Reese: X.Hold = .9; X.Filter(FBiquad::Low, 260, 820, Len, 2.2).Add(EWave::Saw, N, -14).Add(EWave::Saw, N, 13).Add(EWave::Sine, N, 0, 1.1f); Play(T, Len, V * .3, X); break;
		case ETone::Pick: X.Filter(FBiquad::Low, 1500, 480, .12).Add(EWave::Saw, N).Add(EWave::Square, N, 5, .35f); Play(T, Len, V * .34, X); break;
		case ETone::Saw: X.Filter(FBiquad::Low, 1350, 240, .14, 3).Add(EWave::Saw, N).Add(EWave::Sine, N, 0, .8f); Play(T, Len * .8, V * .34, X); break;
		default: X.Filter(FBiquad::Low, 900, 300, .12, 2).Add(EWave::Tri, N).Add(EWave::Square, N, 0, .2f); Play(T, Len * .8, V * .44, X);
		}
	}

	void Chord(EHarmony Keys, double T, const TArray<double>& Notes, double Len, double V)
	{
		if (Keys == EHarmony::Drive)
		{
			FVoice X; X.Bus = EBus::Dirt; X.Hold = .8; X.Release = .05;
			for (const double N : {Notes[0], Notes[0] + 7, Notes[0] + 12}) X.Add(EWave::Saw, N, -6, .4f).Add(EWave::Saw, N, 7, .4f);
			Play(T, Len, V * .34, X);
			return;
		}
		for (int32 i = 0; i < Notes.Num(); ++i)
		{
			const double N = Notes[i];
			FVoice X;
			X.Pan = (double(i) / FMath::Max(1, Notes.Num() - 1) - .5) * .7;
			if (Keys == EHarmony::Organ) { X.Send = .18; X.Echo = .16; X.Filter(FBiquad::Low, 2600, 700, .16).Add(EWave::Square, N, 0, .5f).Add(EWave::Sine, N + 12); Play(T, FMath::Min(Len, .16), V * .13, X); }
			else if (Keys == EHarmony::Tine) { X.Hold = .25; X.Release = .4; X.Send = .3; X.Add(EWave::Sine, N).Add(EWave::Sine, N + 12, 0, .3f).Add(EWave::Sine, N + 31, 0, .06f); Play(T + i * .012, Len, V * .13, X); }
			else if (Keys == EHarmony::Super) { X.Release = .14; X.Send = .25; X.Filter(FBiquad::Low, 6400, 2200, .25); for (const double D : {-17.0, -6.0, 5.0, 16.0}) X.Add(EWave::Saw, N + 12, D); Play(T, FMath::Min(Len, .24), V * .068, X); }
			else if (Keys == EHarmony::Strum) { X.Hold = .2; X.Release = .3; X.Send = .22; X.Filter(FBiquad::Low, 4200, 900, .25).Add(EWave::Saw, N + 12, 0, .6f).Add(EWave::Tri, N + 12); Play(T + i * .02, .3, V * .12, X); }
			else if (Keys == EHarmony::Bell) { X.Hold = .2; X.Release = .6; X.Send = .4; X.Echo = .12; X.Add(EWave::Sine, N + 12).Add(EWave::Sine, N + 31, 0, .32f).Add(EWave::Sine, N + 43.1, 0, .12f); Play(T, .5, V * .1, X); }
		}
	}

	void Pad(double T, const TArray<double>& Notes, double Len, double V)
	{
		for (int32 i = 0; i < Notes.Num(); ++i)
		{
			FVoice X;
			X.Pan = i % 2 ? .55 : -.55; X.Attack = FMath::Min(.6, Len * .3); X.Hold = 1; X.Release = .6; X.Send = .4;
			X.Filter(FBiquad::Low, 500, 1900, Len, .7).Add(EWave::Saw, Notes[i], -9).Add(EWave::Saw, Notes[i], 8);
			Play(T, Len, V * .052, X);
		}
	}

	void Sing(ELead Kind, double T, double N, double Len, double V)
	{
		FVoice X;
		switch (Kind)
		{
		case ELead::Flute: case ELead::Bansuri:
		{
			const double Bend = Kind == ELead::Bansuri ? -1 : 0;
			X.Attack = .05; X.Hold = .85; X.Release = .12; X.Send = .5; X.Echo = .12;
			X.Add(EWave::Sine, N + 12, 0, 1, Bend, 16).Add(EWave::Tri, N + 12, 0, .2f, Bend, 16).Hiss(.02f);
			Play(T, Len, V * .2, X);
			break;
		}
		case ELead::Saw: X.Attack = .02; X.Hold = .8; X.Release = .16; X.Send = .35; X.Echo = .3; X.Filter(FBiquad::Low, 3800, 1700, Len).Add(EWave::Saw, N + 12, -7, 1, 0, 9).Add(EWave::Saw, N + 12, 7, 1, 0, 9).Add(EWave::Square, N, 0, .3f); Play(T, Len, V * .11, X); break;
		case ELead::Super: X.Hold = .8; X.Release = .12; X.Send = .35; X.Echo = .2; X.Filter(FBiquad::Low, 7500, 3200, Len); for (const double D : {-19.0, -7.0, 6.0, 18.0}) X.Add(EWave::Saw, N + 12, D); Play(T, Len * .9, V * .075, X); break;
		case ELead::Drive: X.Bus = EBus::Dirt; X.Hold = .85; X.Add(EWave::Saw, N + 12, 0, .7f, 0, 14); Play(T, Len, V * .3, X); break;
		case ELead::Bell: X.Hold = .25; X.Release = .6; X.Send = .4; X.Echo = .25; X.Add(EWave::Sine, N + 12).Add(EWave::Sine, N + 31, 0, .3f); Play(T, .3, V * .14, X); break;
		default: X.Hold = .25; X.Release = .2; X.Send = .25; X.Echo = .3; X.Filter(FBiquad::Low, 4800, 700, .2, 2).Add(EWave::Saw, N + 12, 0, .7f).Add(EWave::Tri, N + 12); Play(T, FMath::Min(Len, .3), V * .17, X);
		}
	}

	// Plays one sixteenth of the song; the next song follows after the last.
	void Step()
	{
		const double Unit = 15 / Tempo;
		if (At >= Bars.Num() * 16) { Now += 1.6; Write(int32(Noise & 0x7fffffff)); return; }
		const FBar& B = Bars[At / 16];
		const int32 K = At % 16, I = B.I;
		const bool bBig = B.Part == Chorus, bThin = B.Part == Intro || B.Part == Outro, bCalm = B.Part == Break, bLift = B.Part == Lift, bLast = I == B.N - 1;
		const double T = Now + (S.Swing > 0 && K % 2 ? Unit * S.Swing : 0) + Random() * .003;
		auto Tone = [&](int32 D) { const int32 Up = FMath::FloorToInt(D / 7.0); return double(Root + Scale[D - Up * 7] + 12 * Up); };
		const int32 Here = (bBig ? ChorusWay : VerseWay)[I % 4];
		TArray<double> Notes;
		for (const int32 Q : {0, 2, 4, 6}) { if (Q == 6 && !S.bSeventh && !bBig) break; double V = Tone(Here + Q) + 12; while (V > Root + 25) V -= 12; Notes.Add(V); }
		Notes.Sort();
		auto Hit = [&](const char* Line, double V) { return !Line ? 0.0 : Line[K] == 'x' ? V : Line[K] == 'o' ? V * .5 : 0.0; };
		auto On = [&](const char* Line, double V) { const double Q = Hit(Line, V); return Q > 0 ? Q * (.9 + Random() * .14) : 0.0; };
		auto Long = [&](const char* Line, int32 Most) { int32 N = 1; while (N < Most && K + N < 16 && Line[K + N] == '.') ++N; return N; };
		double Q;
		// Drums
		if (!bCalm && !(bThin && I < 2) && !(bLift && S.bBuild && I > 1) && !(bLast && K > 11 && !bThin) && (Q = On(S.Kick, 1)) > 0) Drum(S.Tone == ETone::Deep808 ? EDrum::Deep : EDrum::Kick, T, Q);
		if (!bThin && !bCalm) { if ((Q = On(S.Snare, .95)) > 0) Drum(EDrum::Snare, T, Q); if ((Q = On(S.Clap, .95)) > 0) Drum(EDrum::Clap, T, Q); }
		if (B.Part != Intro || I > 1)
		{
			if ((Q = On(S.Hat, bBig ? 1 : .8)) > 0) Drum(EDrum::Hat, T, Q, K % 4 ? .25 : -.2);
			if (bBig && K % 4 == 2 && FCStringAnsi::Strcmp(S.Kick, "x...x...x...x...") == 0) Drum(EDrum::Open, T, .8, .1);
		}
		if ((bBig || (B.Part == Verse && I > 7)) && (Q = On(S.Shake, 1)) > 0) Drum(EDrum::Shake, T, Q, -.35);
		if (S.Tabla && !bThin && (Q = On(S.Tabla, 1)) > 0) { Drum(EDrum::Tabla, T, Q); if (K % 8 == 0 || K == 6 || K == 14) Drum(EDrum::Ge, T, Q); }
		if (S.bRoll && !bThin && !bCalm && K == 14 && I % 2) for (int32 j = 0; j < 4; ++j) Drum(EDrum::Hat, T + j * Unit / 2, .6 + .1 * j);
		if (bLift && S.bBuild && (bLast || (K % 2 == 0 && I > 0))) Drum(EDrum::Snare, T, .25 + .6 * (I * 16 + K) / (B.N * 16));
		else if (bLast && !bThin && K > 11) Drum(EDrum::Snare, T, .4 + .13 * (K - 11));
		// Bass follows the chord, with a step up now and then.
		if (!bCalm && !(bThin && I < 2) && (Q = Hit(S.Bass, 1)) > 0) Bass(T, Tone(Here) + (K > 11 && I % 4 == 3 ? 7 : 0), Unit * Long(S.Bass, 6), Q);
		// Harmony
		if (K == 0 && S.Pad > 0 && (bBig || bCalm || bLift || B.Part == Intro || S.Pad > .6)) Pad(T, Notes, Unit * 16, S.Pad * (bBig ? 1 : .8));
		if (S.bDrone && K % 8 == 0) { Sing(ELead::Pluck, T, Root, Unit * 6, .25); Sing(ELead::Pluck, T + .084, Root + 7, Unit * 6, .175); Sing(ELead::Pluck, T + .144, Root + 12, Unit * 6, .2); }
		if (S.Keys == EHarmony::Arp)
		{
			static const int32 Walk[] = {0, 1, 2, 1, 3, 2, 1, 2};
			if (!bThin || I > 1) Sing(ELead::Pluck, T, Notes[Walk[K % 8] % Notes.Num()] + (K > 7 ? 12 : 0), Unit * 1.4, bBig ? .62 : .45);
		}
		else if (S.Keys == EHarmony::Strum) { if ("x..x..x.x..x.xx."[K] == 'x' && !bThin) Chord(EHarmony::Strum, T, Notes, Unit * 2, .9); }
		else if (!(B.Part == Verse && S.Keys == EHarmony::Super) && !(bThin && S.Keys == EHarmony::Drive && I < 2) && (Q = Hit(S.Stab, 1)) > 0) Chord(S.Keys, T, Notes, Unit * Long(S.Stab, 8), Q * (bBig ? 1 : .8));
		// Tune: the same idea returns, rises in the chorus and rests in between.
		if (bBig || (bCalm && I > 3) || (B.Part == Verse && I > 3 && I % 8 < 6) || bLift)
			for (const FNote& N : bBig ? Tunes[2] : Tunes[(I / 2) % 2])
				if (N.At == (I % 2) * 16 + K) Sing(S.Lead, T, Tone(N.Degree) + 12, Unit * N.Length * .92, bBig ? 1 : .72);
		Now += Unit;
		++At;
	}

	void Mix(int16* Out, int32 Frames)
	{
		const int32 Echo = FMath::Clamp(int32(FMath::Min(1.3, 45 / Tempo) * Rate), 1, Ring / 4);
		auto Squeeze = [](double Db) { constexpr double Th = -15, Knee = 14, Ratio = 3.4; const double O = Db - Th; return O <= 0 ? Db : O >= Knee ? Th + Knee * (1 + 1 / Ratio) / 2 + (O - Knee) / Ratio : Th + O - (1 - 1 / Ratio) * O * O / (2 * Knee); };
		static const double Makeup = std::pow(10.0, -Squeeze(0) * .6 / 20);
		const double Attack = 1 - std::exp(-1 / (.006 * Rate)), Release = 1 - std::exp(-1 / (.16 * Rate));
		double Gain = 1;
		for (int32 i = 0; i < Frames; ++i, ++Mixed)
		{
			const int32 N = int32(Mixed & Mask);
			const float Amp = Cab.Run(std::tanh(FMath::Clamp(Dirt[N], -1.f, 1.f) * 7) * .72f) * .34f;
			// Echo: what went in one delay ago comes back darker and goes round again.
			const float Back = Damp.Run(Delay[int32((Mixed - Echo) & Mask)]);
			Delay[N] += Back * .34f;
			// The hall: eight delays feeding each other.
			const float In = (Hall[N] + Amp) * .35f;
			float Line[8], Sum = 0;
			for (int32 k = 0; k < 8; ++k) { RoomLow[k] += .55f * (Room[k][RoomAt[k]] - RoomLow[k]); Line[k] = RoomLow[k]; Sum += Line[k]; }
			for (int32 k = 0; k < 8; ++k) { Room[k][RoomAt[k]] = In + (Line[k] - Sum * .25f) * .8f; if (++RoomAt[k] == Room[k].Num()) RoomAt[k] = 0; }
			const float WetL = (Line[0] + Line[2] - Line[4] + Line[6]) * .3f, WetR = (Line[1] - Line[3] + Line[5] + Line[7]) * .3f;
			float L = MainL[N] + DuckL[N] * Dip[N] + Amp + Back * .5f + WetL, R = MainR[N] + DuckR[N] * Dip[N] + Amp + Back * .5f + WetR;
			// The oldest samples are cleared for the next time round, except the echo's own memory.
			MainL[N] = MainR[N] = DuckL[N] = DuckR[N] = Dirt[N] = Hall[N] = 0; Dip[N] = 1;
			Delay[int32((Mixed + Ring / 2) & Mask)] *= Mixed < Ring / 2 ? 1.f : 0.f;
			// Less boom, more air, and a wider picture: car speakers in a game full of engine noise.
			for (int32 k = 0; k < 2; ++k)
			{
				float& X = k ? R : L;
				Boom[k] += .021f * (X - Boom[k]); Air[k] += .36f * (X - Air[k]);
				X = X - .42f * Boom[k] + .85f * (X - Air[k]);
			}
			const float Wide = (L - R) * .38f;
			L += Wide; R -= Wide;
			const double Peak = FMath::Max(FMath::Abs(L), FMath::Abs(R));
			Envelope += (Peak - Envelope) * (Peak > Envelope ? Attack : Release);
			if (i % 16 == 0) { const double Db = 20 * std::log10(FMath::Max(1e-5, Envelope)); Gain = std::pow(10.0, (Squeeze(Db) - Db) / 20) * Makeup * .82; }
			for (float* X : {&L, &R}) { *X *= float(Gain); const float A = FMath::Abs(*X); if (A > .75f) *X = FMath::Sign(*X) * (.75f + .24f * std::tanh((A - .75f) / .24f)); }
			Out[i * 2] = int16(L * 32000); Out[i * 2 + 1] = int16(R * 32000);
		}
	}
};

const TArray<FString>& FRVRadio::Stations()
{
	static const TArray<FString> Names = [] { TArray<FString> N; for (const FStyle& S : Styles) N.Add(S.Name); return N; }();
	return Names;
}

FString FRVRadio::Kind(int32 I) { return I >= 0 && I < NumStyles ? Styles[I].Kind : TEXT(""); }

FRVRadio::FRVRadio() {}
FRVRadio::~FRVRadio() { if (Making.IsValid()) Making.Wait(); }

void FRVRadio::Tune(int32 I)
{
	I = I >= 0 && I < NumStyles ? I : -1;
	if (I == On) return;
	On = I;
	Skip();
}

void FRVRadio::Skip()
{
	// A piece still being made belongs to the old song and is dropped by Feed.
	Band.Reset();
	if (On >= 0) Band = MakeShared<FRVBand>(On, int32(FPlatformTime::Cycles() & 0x7fffffff));
	Title = Band ? Band->Title : FString();
	bFresh = true;
}

void FRVRadio::Feed(USoundWaveProcedural* Wave)
{
	if (!Wave) return;
	constexpr int32 Piece = Rate / 2;
	if (Making.IsValid())
	{
		if (!Making.IsReady()) return;
		const TArray<int16> Got = Making.Get();
		Making.Reset();
		if (!bFresh && Band) { Wave->QueueAudio(reinterpret_cast<const uint8*>(Got.GetData()), Got.Num() * 2); Title = Band->Title; }
	}
	if (bFresh) { Wave->ResetAudio(); bFresh = false; }
	if (Band && Wave->GetAvailableAudioByteCount() < Rate * 4 * 2)
		Making = Async(EAsyncExecution::ThreadPool, [Band = Band] { return Band->Make(Piece); });
}

void FRVRadio::Test(const FString& Folder)
{
	SineTable();
	ParallelFor(NumStyles, [&](int32 i)
	{
		const double T0 = FPlatformTime::Seconds();
		FRVBand One(i, 1234 + i);
		TArray<int16> Sound;
		for (int32 k = 0; k < 180; ++k) Sound.Append(One.Make(Rate / 2));
		const double Took = FPlatformTime::Seconds() - T0;
		TArray<uint8> File;
		const uint32 Bytes = Sound.Num() * 2;
		auto Put = [&](uint32 V, int32 N) { for (int32 b = 0; b < N; ++b) File.Add(uint8(V >> (8 * b))); };
		File.Append(reinterpret_cast<const uint8*>("RIFF"), 4); Put(36 + Bytes, 4); File.Append(reinterpret_cast<const uint8*>("WAVEfmt "), 8);
		Put(16, 4); Put(1, 2); Put(2, 2); Put(Rate, 4); Put(Rate * 4, 4); Put(4, 2); Put(16, 2); File.Append(reinterpret_cast<const uint8*>("data"), 4); Put(Bytes, 4);
		File.Append(reinterpret_cast<const uint8*>(Sound.GetData()), Bytes);
		FFileHelper::SaveArrayToFile(File, *(Folder / FString::Printf(TEXT("%d.wav"), i)));
		UE_LOG(LogTemp, Display, TEXT("Redline: radio %s, \"%s\": 90 s made in %.2f s"), Styles[i].Name, *One.Title, Took);
	});
}
