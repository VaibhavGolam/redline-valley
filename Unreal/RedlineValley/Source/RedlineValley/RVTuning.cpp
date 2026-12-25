// Engine swaps, driven wheels, gears, differential and wheel alignment: the rows of the garage that set a car up.
#include "RVTuning.h"
#include "RVDrive.h"
#include "RVFleet.h"

const TArray<FRVSwap>& RVSwap::List()
{
	static const TArray<FRVSwap> All = {
		{TEXT("1.6 twin cam"), TEXT("hatch"), -1, 40000, TEXT("Small, light and happiest at the top: the second cam comes in at 4,900. The nose gets lighter.")},
		{TEXT("Straight six"), TEXT("skynix"), .7, 75000, TEXT("Smooth and even all the way up.")},
		{TEXT("Twin rotor"), TEXT("vortex"), -.6, 85000, TEXT("No pistons, hardly any weight, and it sings.")},
		{TEXT("Flat six"), TEXT("zenith"), .3, 130000, TEXT("Low in the car and strong at every speed.")},
		{TEXT("Big V8"), TEXT("thunder"), 1.6, 110000, TEXT("Torque from the bottom. It weighs on the front wheels, so the car turns in later.")},
		{TEXT("Twin-turbo V8"), TEXT("phantom"), 1, 200000, TEXT("Out of the Phantom GT: the strongest engine in the valley.")},
	};
	return All;
}

const FRVCarSpec& RVSwap::Engine(const FRVCarSpec& Car, int32 Swap)
{
	return List().IsValidIndex(Swap - 1) ? FRVFleet::Get().Car(FRVFleet::Get().Find(List()[Swap - 1].Donor)) : Car;
}

const FRVRowInfo& RVRow::Of(int32 Row)
{
	static const TArray<FRVRowInfo> All = []
	{
		TArray<FRVRowInfo> R;
		R.SetNum(RVPart::Num - RVPart::Swap);
		auto Put = [&](int32 At, const TCHAR* Title, int32 Lo, int32 Hi, const TCHAR* Focus, bool bSlide, const TCHAR* Help) { FRVRowInfo& I = R[At - RVPart::Swap]; I.Title = Title; I.Lo = Lo; I.Hi = Hi; I.Focus = Focus; I.bSlide = bSlide; I.Help = Help; };
		Put(RVPart::Swap, TEXT("Engine swap"), 0, RVSwap::List().Num(), TEXT("engine"), false, TEXT("Another car's engine, with its strength and its voice. Stages and turbos fit it as well."));
		Put(RVPart::Drive, TEXT("Driven wheels"), 0, 3, TEXT("trans"), false, TEXT(""));
		Put(RVPart::Final, TEXT("Final drive"), -5, 5, TEXT("trans"), true, TEXT("All gears together. Right is shorter: harder acceleration, less speed in each gear."));
		static const TCHAR* Gears[] = {TEXT("First"), TEXT("Second"), TEXT("Third"), TEXT("Fourth"), TEXT("Fifth"), TEXT("Sixth")};
		for (int32 g = 0; g < 6; ++g) Put(RVPart::Gear1 + g, Gears[g], -5, 5, TEXT("trans"), true, TEXT(""));
		Put(RVPart::PowerLock, TEXT("Differential, power"), -3, 7, TEXT("back"), true, TEXT("How firmly the driven wheels are tied together on the accelerator. More: better drive out of a bend and longer slides, but the car runs a little wide."));
		Put(RVPart::CoastLock, TEXT("Differential, coast"), -2, 8, TEXT("back"), true, TEXT("The same with the foot off. More: steady under braking. Less: the nose tucks in when you lift."));
		Put(RVPart::Camber, TEXT("Camber"), -2, 6, TEXT("front"), true, TEXT("How far the wheels lean in at the top. Around -2.5 grips best in bends; more than that costs braking and wears the tyres."));
		Put(RVPart::ToeFront, TEXT("Front toe"), -6, 6, TEXT("front"), true, TEXT("Minus points the front wheels outwards: quick to turn in. Plus points them inwards: calm on the straight."));
		Put(RVPart::ToeRear, TEXT("Rear toe"), -6, 6, TEXT("back"), true, TEXT("Plus keeps the tail in line. Minus lets it come round easily."));
		Put(RVPart::Layer, TEXT("Layer"), 0, RVVinyl::Layers - 1, TEXT("side"), false, TEXT("Six layers. A higher one lies on top of the ones before it."));
		Put(RVPart::Shape, TEXT("Shape"), 0, RVVinyl::Shapes().Num() - 1, TEXT("side"), false, TEXT("What this layer shows. None empties it."));
		Put(RVPart::Place, TEXT("Where"), 0, 3, TEXT("side"), false, TEXT("On both sides, on one of them, or over the bonnet, roof and boot."));
		Put(RVPart::Along, TEXT("Along the car"), -16, 16, TEXT("side"), true, TEXT("Left moves it to the tail, right to the nose."));
		Put(RVPart::Height, TEXT("Height"), -8, 8, TEXT("side"), true, TEXT("Up and down the side, or across the roof."));
		Put(RVPart::Size, TEXT("Size"), 0, 12, TEXT("side"), true, TEXT("Words shrink by themselves until they fit the car."));
		Put(RVPart::Stretch, TEXT("Stretch"), -8, 8, TEXT("side"), true, TEXT("Longer or shorter, with the same height."));
		Put(RVPart::Turn, TEXT("Turn"), -12, 12, TEXT("side"), true, TEXT("In steps of fifteen degrees. Both sides mirror each other."));
		Put(RVPart::Ink, TEXT("Colour"), 0, RVVinyl::Inks().Num() - 1, TEXT("side"), false, TEXT("The colour of this layer."));
		Put(RVPart::Words, TEXT("Words"), 0, 0, TEXT("side"), false, TEXT("Press Enter to type a name or a race number, up to 12 letters."));
		return R;
	}();
	return All[FMath::Clamp(Row - RVPart::Swap, 0, All.Num() - 1)];
}

bool RVRow::IsVinyl(int32 Row) { return Row >= RVPart::Layer && Row <= RVPart::Words; }

namespace
{
	int32* Field(FRVVinyl& V, int32 Row)
	{
		switch (Row)
		{
		case RVPart::Shape: return &V.Shape;
		case RVPart::Place: return &V.Place;
		case RVPart::Along: return &V.Along;
		case RVPart::Height: return &V.Height;
		case RVPart::Size: return &V.Size;
		case RVPart::Stretch: return &V.Stretch;
		case RVPart::Turn: return &V.Turn;
		case RVPart::Ink: return &V.Ink;
		default: return nullptr;
		}
	}
	int32* Field(FRVBuild& B, int32 Row, int32 Layer)
	{
		if (Row >= 0 && Row < RVPart::Plate) return &B.Part[Row];
		if (Row == RVPart::Gift) return &B.Gift;
		if (Row == RVPart::Livery) return &B.Livery;
		if (Row >= RVPart::Swap && Row <= RVPart::ToeRear) return &B.More[Row - RVPart::Swap];
		return Layer >= 0 && Layer < RVVinyl::Layers ? Field(B.Vinyl[Layer], Row) : nullptr;
	}
}

int32 RVRow::Get(const FRVBuild& B, int32 Row, int32 Layer)
{
	if (Row == RVPart::Layer) return Layer;
	const int32* At = Field(const_cast<FRVBuild&>(B), Row, Layer);
	return At ? *At : 0;
}

void RVRow::Set(FRVBuild& B, int32 Row, int32 Value, int32 Layer)
{
	if (Row < RVPart::Swap) return;
	if (int32* At = Field(B, Row, Layer)) *At = FMath::Clamp(Value, Of(Row).Lo, Of(Row).Hi);
}

FString RVRow::Text(const FRVBuild& B, int32 Row, int32 Layer, int32 Car)
{
	const FRVCarSpec& C = FRVFleet::Get().Car(Car);
	const int32 V = Get(B, Row, Layer);
	static const TCHAR* Wheels[] = {TEXT(""), TEXT("Front"), TEXT("Rear"), TEXT("All four")};
	static const TCHAR* Places[] = {TEXT("Both sides"), TEXT("Left side"), TEXT("Right side"), TEXT("Top")};
	switch (Row)
	{
	case RVPart::Swap: return RVSwap::List().IsValidIndex(V - 1) ? FString(RVSwap::List()[V - 1].Name) : FString(TEXT("Its own"));
	case RVPart::Drive: return V ? FString(Wheels[FMath::Clamp(V, 0, 3)]) : FString::Printf(TEXT("%s, factory"), Wheels[FMath::Clamp(C.Drive, 1, 3)]);
	case RVPart::Final: return FString::Printf(TEXT("%.2f"), RVDrive::FinalDrive(FRVTune(B)));
	case RVPart::PowerLock: return FString::Printf(TEXT("%d%%"), 30 + 10 * V);
	case RVPart::CoastLock: return FString::Printf(TEXT("%d%%"), 20 + 10 * V);
	case RVPart::Camber: return FString::Printf(TEXT("%.1f\u00B0"), -1 - .5 * V);
	case RVPart::ToeFront: return V ? FString::Printf(TEXT("%+.2f\u00B0"), .05 * V) : FString(TEXT("0\u00B0"));
	case RVPart::ToeRear: { const int32 T = V + 2; return T ? FString::Printf(TEXT("%+.2f\u00B0"), .05 * T) : FString(TEXT("0\u00B0")); }
	case RVPart::Layer: return FString::Printf(TEXT("%d  \u00B7  %s"), Layer + 1, *RVVinyl::Shapes()[Get(B, RVPart::Shape, Layer)]);
	case RVPart::Shape: return RVVinyl::Shapes()[V];
	case RVPart::Place: return Places[FMath::Clamp(V, 0, 3)];
	case RVPart::Ink: return RVVinyl::Inks()[V].Name;
	case RVPart::Turn: return FString::Printf(TEXT("%d\u00B0"), V * 15);
	case RVPart::Words: return Layer >= 0 && Layer < RVVinyl::Layers ? B.Vinyl[Layer].Words : FString();
	case RVPart::Size: return FString::FromInt(V + 1);
	default: break;
	}
	if (Row >= RVPart::Gear1 && Row <= RVPart::Gear6)
	{
		const FRVTune T(B);
		return FString::Printf(TEXT("%.2f"), RVDrive::Geared(Car, T, Row - RVPart::Gear1 + 1) * UE_TWO_PI * C.Wheel / 60 / RVDrive::FinalDrive(T));
	}
	return V > 0 ? FString::Printf(TEXT("+%d"), V) : FString::FromInt(V);
}

FString RVRow::Help(const FRVBuild& B, int32 Row, int32 Layer, int32 Car)
{
	const int32 V = Get(B, Row, Layer);
	if (Row == RVPart::Swap && RVSwap::List().IsValidIndex(V - 1)) return RVSwap::List()[V - 1].Help;
	if (Row == RVPart::Drive)
	{
		static const TCHAR* About[] = {TEXT(""), TEXT("The front wheels pull. Safe and tidy; full power makes the car run wide, and slides end sooner."),
			TEXT("The rear wheels push. The tail follows your right foot: made for drifting."), TEXT("All four drive. The best launch and the most grip in rain, a little less playful.")};
		return About[RVDrive::Layout(Car, FRVTune(B))];
	}
	if (Row >= RVPart::Gear1 && Row <= RVPart::Gear6)
	{
		const FRVTune T(B);
		const int32 G = Row - RVPart::Gear1 + 1;
		return FString::Printf(TEXT("%s at %.0f km/h. Left is longer, right is shorter. A gear always stays between its neighbours."),
			G < RVDrive::Gears(Car) ? TEXT("Changes up") : TEXT("Runs out of revs"), (G < RVDrive::Gears(Car) ? RVDrive::ShiftAt(Car, T) : 6490) / RVDrive::Geared(Car, T, G) * 3.6);
	}
	return Of(Row).Help;
}

int32 RVRow::Key(const FRVBuild& B, int32 Row)
{
	auto Any = [&](int32 From, int32 To) { for (int32 i = From; i <= To; ++i) if (B.More[i - RVPart::Swap]) return true; return false; };
	if (Row >= 0 && Row < RVPart::Plate) return B.Part[Row] ? Row * 100 + B.Part[Row] : 0;
	if (Row == RVPart::Swap || Row == RVPart::Drive) { const int32 V = Get(B, Row); return V ? Row * 100 + V : 0; }
	if (Row >= RVPart::Final && Row <= RVPart::Gear6) return Any(RVPart::Final, RVPart::Gear6) ? RVPart::Final * 100 + 1 : 0;
	if (Row == RVPart::PowerLock || Row == RVPart::CoastLock) return Any(RVPart::PowerLock, RVPart::CoastLock) ? RVPart::PowerLock * 100 + 1 : 0;
	if (Row >= RVPart::Camber && Row <= RVPart::ToeRear) return Any(RVPart::Camber, RVPart::ToeRear) ? RVPart::Camber * 100 + 1 : 0;
	if (IsVinyl(Row)) { const int32 N = B.Vinyls(); return N ? RVPart::Layer * 100 + N : 0; }
	return 0;
}

TArray<int32> RVRow::Paid(const FRVBuild& B)
{
	TArray<int32> All;
	for (int32 i = 0; i < RVPart::Plate; ++i) if (B.Part[i]) All.Add(i * 100 + B.Part[i]);
	for (const int32 Row : {int32(RVPart::Swap), int32(RVPart::Drive), int32(RVPart::Final), int32(RVPart::PowerLock), int32(RVPart::Camber)}) if (const int32 K = Key(B, Row)) All.Add(K);
	// Every layer is paid for once; which of the six it is does not matter.
	for (int32 n = 1; n <= B.Vinyls(); ++n) All.Add(RVPart::Layer * 100 + n);
	return All;
}

int32 RVRow::Price(int32 Row, int32 Choice)
{
	switch (Row)
	{
	case RVPart::Swap: return RVSwap::List().IsValidIndex(Choice - 1) ? RVSwap::List()[Choice - 1].Price : 0;
	case RVPart::Drive: return Choice == 3 ? 90000 : Choice ? 60000 : 0;
	case RVPart::Final: return 12000;
	case RVPart::PowerLock: return 15000;
	case RVPart::Camber: return 3000;
	case RVPart::Layer: return 1000;
	default: return 0;
	}
}

int32 RVRow::Garage(int32 Row, int32 Choice)
{
	switch (Row)
	{
	case RVPart::Swap: return Choice >= 4 ? 2 : 1;
	case RVPart::Drive: return Choice == 3 ? 2 : 1;
	case RVPart::Final: case RVPart::PowerLock: return 1;
	default: return 0;
	}
}
