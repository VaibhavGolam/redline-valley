#include "RVLoading.h"
#include "Modules/ModuleManager.h"
#include "MoviePlayer.h"
#include "Fonts/CompositeFont.h"
#include "Brushes/SlateDynamicImageBrush.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/DrawElements.h"
#include "Rendering/SlateRenderer.h"
#include "Styling/CoreStyle.h"
#include "Widgets/SLeafWidget.h"
#include "ImageUtils.h"
#include "ImageCore.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include <atomic>

namespace
{
	std::atomic<float> Reached{.06f};
	std::atomic<const TCHAR*> Doing{TEXT("Starting the engine")};
	int32 Chosen = 0;
}

void FRVLoading::Reach(float Part, const TCHAR* What) { Reached = Part; Doing = What; }
float FRVLoading::Part() { return Reached; }
const TCHAR* FRVLoading::What() { return Doing; }
int32 FRVLoading::Picture() { return Chosen; }
const TArray<FString>& FRVLoading::Tips()
{
	static const TArray<FString> All = {
		TEXT("Tap Space with some steering to start a short drift. Let go and the tyres bite again."),
		TEXT("Manual gears: hold the left mouse button for the clutch and move the mouse like a gear lever."),
		TEXT("Buses take the whole lane in a hairpin. Give them room."),
		TEXT("C changes the camera. In the cockpit, hold the right mouse button to look around."),
		TEXT("Wet road: brake earlier. Fog comes at dusk and stays until the sun is up."),
		TEXT("Cows do not move for a horn. Slow down."),
		TEXT("Set the time to \"Day passes\" to climb from sunset into the night."),
	};
	return All;
}

// Backdrop, logo, the road being drawn on a map, a turning wheel and the bar. Everything is made
// beforehand: this paints on the loading thread, where no game objects may be touched.
class SRVLoading : public SLeafWidget
{
public:
	SLATE_BEGIN_ARGS(SRVLoading) {}
	SLATE_END_ARGS()

	void Construct(const FArguments&)
	{
		Began = FPlatformTime::Seconds();
		const FString Folder = FPaths::ConvertRelativePathToFull(FPaths::ProjectContentDir() / TEXT("Data/UI"));
		Back = Load(Folder / FString::Printf(TEXT("load%d.jpg"), Chosen));
		Logo = Load(Folder / TEXT("Redline-Valley-Logo.png"));
		const TCHAR* Files[] = {TEXT("Roboto-BlackItalic.ttf"), TEXT("Roboto-Bold.ttf")};
		for (int32 i = 0; i < 2; ++i) Fonts[i] = MakeShared<FStandaloneCompositeFont>(NAME_None, Folder / Files[i], EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		TArray<FString> Lines;
		FFileHelper::LoadFileToStringArray(Lines, *(Folder / TEXT("route.txt")));
		for (const FString& Line : Lines) { FString A, B; if (Line.Split(TEXT(" "), &A, &B)) Route.Add(FVector2f(FCString::Atof(*A), FCString::Atof(*B))); }
		TipFrom = int32(FDateTime::Now().GetTicks() / ETimespan::TicksPerSecond % FRVLoading::Tips().Num());
	}

	virtual FVector2D ComputeDesiredSize(float) const override { return FVector2D(1920, 1080); }

	virtual int32 OnPaint(const FPaintArgs&, const FGeometry& G, const FSlateRect&, FSlateWindowElementList& Out, int32 Layer, const FWidgetStyle&, bool) const override
	{
		const FVector2f Size = FVector2f(G.GetLocalSize());
		const double Now = FPlatformTime::Seconds() - Began;
		const float U = Size.Y / 1080, Dt = float(FMath::Clamp(Now - Was, 0.0, .1));
		Was = Now;
		// The bar glides, and creeps on a little between two reports.
		const float Goal = FRVLoading::Part();
		Shown += (FMath::Min(Goal + .035f * (1 - FMath::Exp(-float(Now) * .4f)), 1.f) - Shown) * (1 - FMath::Exp(-Dt * 2.6f));
		const float In = FMath::Clamp(float(Now) * 2.2f, 0.f, 1.f);
		const FSlateBrush* White = FCoreStyle::Get().GetBrush("WhiteBrush");
		auto Box = [&](float X, float Y, float W, float H, const FSlateBrush* Brush, const FLinearColor& C, int32 Above = 0) { FSlateDrawElement::MakeBox(Out, Layer + Above, G.ToPaintGeometry(FVector2f(W, H), FSlateLayoutTransform(FVector2f(X, Y))), Brush, ESlateDrawEffect::None, C); };
		auto Write = [&](const FString& S, float X, float Y, float Pixels, int32 Face, const FLinearColor& C) { FSlateDrawElement::MakeText(Out, Layer + 5, G.ToPaintGeometry(Size, FSlateLayoutTransform(FVector2f(X, Y))), S, FSlateFontInfo(Fonts[Face], Pixels * U * .75f), ESlateDrawEffect::None, C); };
		auto Line = [&](TArray<FVector2f>&& P, float Thick, const FLinearColor& C, int32 Above) { if (P.Num() > 1) FSlateDrawElement::MakeLines(Out, Layer + Above, G.ToPaintGeometry(), MoveTemp(P), ESlateDrawEffect::None, C, true, Thick * U); };

		Box(0, 0, Size.X, Size.Y, White, FLinearColor(.004f, .006f, .01f));
		if (Back)
		{
			// Fills the screen whatever its shape, drifting slowly closer.
			const float Zoom = FMath::Max(Size.X / 1600, Size.Y / 900) * (1.03f + .05f * (1 - FMath::Exp(-float(Now) * .06f)));
			const float W = 1600 * Zoom, H = 900 * Zoom;
			Box((Size.X - W) / 2, (Size.Y - H) / 2, W, H, Back.Get(), FLinearColor(In, In, In), 1);
		}
		TArray<FSlateGradientStop> Stops;
		Stops.Add(FSlateGradientStop(FVector2f(0, 0), FLinearColor(.003f, .005f, .01f, .93f)));
		Stops.Add(FSlateGradientStop(FVector2f(Size.X * .42f, 0), FLinearColor(.003f, .005f, .01f, .62f)));
		Stops.Add(FSlateGradientStop(FVector2f(Size.X, 0), FLinearColor(.003f, .005f, .01f, .18f)));
		FSlateDrawElement::MakeGradient(Out, Layer + 2, G.ToPaintGeometry(), Stops, Orient_Vertical);

		const FLinearColor Cream(FColor(0xf7, 0xf4, 0xec)), Dim(FColor(0xc4, 0xc9, 0xcf)), Gold(FColor(0xff, 0xd2, 0x55)), Red(FColor(0xee, 0x2c, 0x40));
		if (Logo) { const float W = 470 * U, H = W * Logo->ImageSize.Y / FMath::Max(1.f, float(Logo->ImageSize.X)); Box(90 * U - 30 * U * (1 - In), 86 * U, W, H, Logo.Get(), FLinearColor(1, 1, 1, In), 4); }

		// The climb, drawn as far as the loading has come, with a dot driving at its end.
		if (Route.Num() > 2)
		{
			const float Wide = 470 * U, X0 = 100 * U, Y0 = 440 * U;
			auto At = [&](int32 i) { return FVector2f(X0 + Route[i].X * Wide, Y0 + Route[i].Y * Wide); };
			TArray<FVector2f> All, Done;
			const float End = Shown * (Route.Num() - 1);
			for (int32 i = 0; i < Route.Num(); ++i) { All.Add(At(i)); if (i <= End) Done.Add(At(i)); }
			const int32 K = FMath::Min(int32(End), Route.Num() - 2);
			const FVector2f Tip = FMath::Lerp(At(K), At(K + 1), End - K);
			Done.Add(Tip);
			TArray<FVector2f> Under = All;
			Line(MoveTemp(Under), 9, FLinearColor(0, 0, 0, .5f), 3);
			Line(MoveTemp(All), 4, FLinearColor(1, 1, 1, .34f), 3);
			Line(MoveTemp(Done), 6, Red, 4);
			const float Beat = .5f + .5f * FMath::Sin(float(Now) * 6);
			for (const float R : {5.f, 11.f + 5 * Beat}) { TArray<FVector2f> Ring; for (int32 i = 0; i <= 24; ++i) { const float A = 2 * PI * i / 24; Ring.Add(Tip + FVector2f(FMath::Cos(A), FMath::Sin(A)) * R * U); } Line(MoveTemp(Ring), R < 6 ? 5 : 2, Gold, 5); }
		}

		// A wheel that turns, faster at first.
		{
			const FVector2f C(118 * U, Size.Y - 128 * U);
			const float Turn = float(Now) * 5.2f;
			auto Ring = [&](float R, float Thick, const FLinearColor& Col) { TArray<FVector2f> P; for (int32 i = 0; i <= 36; ++i) { const float A = 2 * PI * i / 36; P.Add(C + FVector2f(FMath::Cos(A), FMath::Sin(A)) * R * U); } Line(MoveTemp(P), Thick, Col, 4); };
			Ring(27, 10, FLinearColor(.03f, .032f, .036f)); Ring(20, 2.5f, Cream); Ring(4.5f, 4, Cream);
			for (int32 i = 0; i < 5; ++i) for (const float Side : {-.13f, .13f}) { const float A = Turn + 2 * PI * i / 5; Line({C + FVector2f(FMath::Cos(A), FMath::Sin(A)) * 6 * U, C + FVector2f(FMath::Cos(A + Side), FMath::Sin(A + Side)) * 19 * U}, 2.6f, Cream, 4); }
			for (int32 i = 0; i < 14; ++i) { const float A = Turn + 2 * PI * i / 14; Line({C + FVector2f(FMath::Cos(A), FMath::Sin(A)) * 28 * U, C + FVector2f(FMath::Cos(A + .1f), FMath::Sin(A + .1f)) * 32 * U}, 2, FLinearColor(.12f, .125f, .13f), 5); }
		}
		Write(FRVLoading::What(), 168 * U, Size.Y - 160 * U, 27, 0, Cream);
		const float Bar = FMath::Min(760 * U, Size.X - 260 * U);
		Box(168 * U, Size.Y - 116 * U, Bar, 6 * U, White, FLinearColor(1, 1, 1, .2f), 4);
		Box(168 * U, Size.Y - 116 * U, Bar * Shown, 6 * U, White, Red, 5);
		Write(FString::Printf(TEXT("%d%%"), FMath::RoundToInt(Shown * 100)), 168 * U + Bar + 16 * U, Size.Y - 128 * U, 20, 1, Gold);
		const TArray<FString>& Tips = FRVLoading::Tips();
		const float Turned = float(Now) / 5.5f, Part = FMath::Frac(Turned);
		Write(Tips[(TipFrom + int32(Turned)) % Tips.Num()], 168 * U, Size.Y - 92 * U, 20, 1, FLinearColor(Dim.R, Dim.G, Dim.B, FMath::Clamp(FMath::Min(Part, 1 - Part) * 14, 0.f, 1.f)));
		return Layer + 6;
	}

private:
	double Began = 0;
	mutable double Was = 0;
	mutable float Shown = 0;
	int32 TipFrom = 0;
	TSharedPtr<FSlateDynamicImageBrush> Back, Logo;
	TSharedPtr<const FCompositeFont> Fonts[2];
	TArray<FVector2f> Route;

	static TSharedPtr<FSlateDynamicImageBrush> Load(const FString& File)
	{
		FImage Image;
		if (!FImageUtils::LoadImage(*File, Image)) return nullptr;
		Image.ChangeFormat(ERawImageFormat::BGRA8, EGammaSpace::sRGB);
		return FSlateDynamicImageBrush::CreateWithImageData(FName(*File), FVector2D(Image.SizeX, Image.SizeY), TArray<uint8>(Image.RawData));
	}
};

class FRedlineLoadingModule : public IModuleInterface
{
public:
	virtual void StartupModule() override
	{
		if (IsRunningCommandlet() || IsRunningDedicatedServer() || GIsEditor || !FSlateApplication::IsInitialized() || !FApp::CanEverRender() || !IsMoviePlayerEnabled()) return;
		Chosen = int32(FDateTime::Now().GetTicks() / ETimespan::TicksPerSecond % FRVLoading::Pictures);
		FParse::Value(FCommandLine::Get(), TEXT("loadpicture="), Chosen);
		Chosen = FMath::Clamp(Chosen, 0, FRVLoading::Pictures - 1);
		FLoadingScreenAttributes Screen;
		Screen.bAutoCompleteWhenLoadingCompletes = true;
		Screen.bMoviesAreSkippable = false;
		Screen.MinimumLoadingScreenDisplayTime = 0;
		Screen.WidgetLoadingScreen = SNew(SRVLoading);
		GetMoviePlayer()->SetupLoadingScreen(Screen);
	}
};
IMPLEMENT_MODULE(FRedlineLoadingModule, RedlineLoading)
