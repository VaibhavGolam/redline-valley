#include "RVHUD.h"
#include "RVCar.h"
#include "RVTrack.h"
#include "RVLegends.h"
#include "RVHazards.h"
#include "RVSettings.h"
#include "RVWorld.h"
#include "RVRival.h"
#include "RVTraffic.h"
#include "RVLoading.h"
#include "Engine/Canvas.h"
#include "CanvasItem.h"
#include "Engine/Texture2D.h"
#include "Engine/Font.h"
#include "Fonts/CompositeFont.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "ImageUtils.h"
#include "Misc/Paths.h"

namespace
{
	const FLinearColor Ink(.006f, .008f, .014f, .8f);
	const FLinearColor Cream(FColor(0xf7, 0xf4, 0xec));
	const FLinearColor Dim(FColor(0xc4, 0xc9, 0xcf));
	const FLinearColor Gold(FColor(0xff, 0xd2, 0x55));
	const FLinearColor Red(FColor(0xee, 0x2c, 0x40));

	FLinearColor Fade(FLinearColor C, float A) { C.A *= A; return C; }
	FString Fmt(double S)
	{
		const int64 Ms = FMath::RoundToInt64(FMath::Max(0.0, S) * 1000);
		return FString::Printf(TEXT("%lld:%05.2f"), Ms / 60000, (Ms % 60000) / 1000.0);
	}
}

void ARVHUD::BeginPlay()
{
	Super::BeginPlay();
	const FString Folder = FPaths::ProjectContentDir() / TEXT("Data/UI");
	for (const TCHAR* Name : {TEXT("tach"), TEXT("tachtop"), TEXT("slab"), TEXT("rise"), TEXT("dot"), TEXT("i-drive"), TEXT("i-road"), TEXT("i-rival"), TEXT("i-radio"), TEXT("i-friends"), TEXT("i-car"), TEXT("i-garage"), TEXT("i-driver"), TEXT("i-settings"), TEXT("i-quit"), TEXT("i-time"), TEXT("i-rain"), TEXT("panel"), TEXT("fade"), TEXT("map"), TEXT("ring"), TEXT("arrow"), TEXT("Redline-Valley-Logo")})
		if (UTexture2D* T = FImageUtils::ImportFileAsTexture2D(Folder / Name + TEXT(".png"))) Art.Add(Name, T);
	for (int32 i = 0; i < FRVLoading::Pictures; ++i)
		if (UTexture2D* T = FImageUtils::ImportFileAsTexture2D(Folder / FString::Printf(TEXT("load%d.jpg"), i))) Art.Add(FString::Printf(TEXT("load%d"), i), T);
	Runtime = NewObject<UFont>(this);
	Runtime->FontCacheType = EFontCacheType::Runtime;
	const TCHAR* Files[] = {TEXT("Roboto-BlackItalic.ttf"), TEXT("Roboto-Bold.ttf"), TEXT("Roboto-Medium.ttf")};
	for (int32 i = 0; i < 3; ++i)
	{
		TSharedRef<FStandaloneCompositeFont> F = MakeShared<FStandaloneCompositeFont>(NAME_None, FPaths::ConvertRelativePathToFull(Folder / Files[i]), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		// Only the medium weight has the rupee sign; the others borrow it.
		F->FallbackTypeface.Typeface.AppendFont(NAME_None, FPaths::ConvertRelativePathToFull(Folder / Files[2]), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		Fonts[i] = F;
	}
}

FSlateFontInfo ARVHUD::Font(EFace Face, float Pixels) const
{
	// Slate sizes are points at 96 dpi.
	return FSlateFontInfo(Fonts[int32(Face)], FMath::Max(6.f, Pixels * U * .75f));
}

FVector2D ARVHUD::Measure(const FString& S, EFace Face, float Size) const
{
	if (!FSlateApplication::IsInitialized()) return FVector2D(S.Len() * Size * .5f, Size);
	return FVector2D(FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(S, Font(Face, Size))) / U;
}

float ARVHUD::Text(const FString& S, float X, float Y, float Size, const FLinearColor& Color, EFace Face, EAlign Align, bool bShadow)
{
	const FVector2D Box = Measure(S, Face, Size);
	if (Align == EAlign::Centre) X -= Box.X / 2;
	if (Align == EAlign::Right) X -= Box.X;
	FCanvasTextItem Item(FVector2D(X * U, Y * U), FText::FromString(S), Font(Face, Size), Color);
	Item.Font = Runtime;
	Item.BlendMode = SE_BLEND_Translucent;
	if (bShadow) Item.EnableShadow(FLinearColor(0, 0, 0, .75f * Color.A), FVector2D(FMath::Max(1.f, Size * .05f * U)));
	Canvas->DrawItem(Item);
	return Box.X;
}

float ARVHUD::W() const { return Canvas->ClipX / U; }
float ARVHUD::H() const { return Canvas->ClipY / U; }

void ARVHUD::Fill(float X, float Y, float BoxW, float H, const FLinearColor& Color) { DrawRect(Color, X * U, Y * U, BoxW * U, H * U); }

void ARVHUD::Picture(const TCHAR* Name, float X, float Y, float BoxW, float H, const FLinearColor& Tint, float Turn)
{
	if (const TObjectPtr<UTexture2D>* T = Art.Find(Name))
		Canvas->K2_DrawTexture(*T, FVector2D(X, Y) * U, FVector2D(BoxW, H) * U, FVector2D(.002, .002), FVector2D(.996, .996), Tint, BLEND_Translucent, Turn);
}

void ARVHUD::Rounded(float X, float Y, float BoxW, float H, const FLinearColor& Color)
{
	// The corners of a rounded picture, stretched only in the middle.
	const TObjectPtr<UTexture2D>* T = Art.Find(TEXT("panel"));
	if (!T) { Fill(X, Y, BoxW, H, Color); return; }
	const float R = FMath::Min(9.f, FMath::Min(BoxW, H) / 2), C = 32.f / 256;
	const float Xs[] = {X, X + R, X + BoxW - R, X + BoxW}, Ys[] = {Y, Y + R, Y + H - R, Y + H};
	const float Us[] = {0, C, 1 - C, 1};
	for (int32 i = 0; i < 3; ++i)
		for (int32 j = 0; j < 3; ++j)
			Canvas->K2_DrawTexture(*T, FVector2D(Xs[i], Ys[j]) * U, FVector2D(Xs[i + 1] - Xs[i], Ys[j + 1] - Ys[j]) * U,
				FVector2D(Us[i], Us[j]), FVector2D(Us[i + 1] - Us[i], Us[j + 1] - Us[j]), Color, BLEND_Translucent);
}

void ARVHUD::Keys(const TArray<TPair<FString, FString>>& List, float CentreX, float Y)
{
	// "W S|Drive": key caps, then what they do.
	constexpr float Size = 17, Cap = 30, Gap = 7;
	auto CapWidth = [&](const FString& K) { return FMath::Max(Cap, float(Measure(K, EFace::Bold, Size).X) + 16); };
	float Total = 0;
	TArray<TArray<FString>> Caps;
	for (const auto& P : List)
	{
		TArray<FString> K;
		P.Key.ParseIntoArray(K, TEXT(" "));
		for (const FString& C : K) Total += CapWidth(C) + Gap;
		Total += Measure(P.Value, EFace::Bold, Size).X + 22;
		Caps.Add(K);
	}
	Total -= 22;
	float X = CentreX - Total / 2;
	Rounded(X - 18, Y, Total + 36, Cap + 20, Ink);
	for (int32 i = 0; i < List.Num(); ++i)
	{
		for (const FString& C : Caps[i])
		{
			const float CW = CapWidth(C);
			Rounded(X, Y + 10, CW, Cap, Cream);
			Text(C, X + CW / 2, Y + 14, Size, FLinearColor(.01f, .012f, .02f), EFace::Bold, EAlign::Centre);
			X += CW + Gap;
		}
		X += Text(List[i].Value, X, Y + 14, Size, Cream) + 22;
	}
}

void ARVHUD::Slab(float X, float Y, float BoxW, float BoxH, const FLinearColor& Color)
{
	const TObjectPtr<UTexture2D>* T = Art.Find(TEXT("slab"));
	if (!T) { Fill(X, Y, BoxW, BoxH, Color); return; }
	const float C = FMath::Min(BoxH * .375f, BoxW / 2), Xs[] = {X, X + C, X + BoxW - C, X + BoxW}, Us[] = {0, .125f, .875f, 1};
	for (int32 i = 0; i < 3; ++i)
		Canvas->K2_DrawTexture(*T, FVector2D(Xs[i], Y) * U, FVector2D(Xs[i + 1] - Xs[i], BoxH) * U, FVector2D(Us[i], 0), FVector2D(Us[i + 1] - Us[i], 1), Color, BLEND_Translucent);
}

float ARVHUD::Wrap(const FString& S, float X, float Y, float Wide, float Size, const FLinearColor& Color)
{
	TArray<FString> Words;
	S.ParseIntoArray(Words, TEXT(" "));
	FString Line;
	for (int32 i = 0; i <= Words.Num(); ++i)
	{
		const FString Longer = i < Words.Num() ? (Line.IsEmpty() ? Words[i] : Line + TEXT(" ") + Words[i]) : FString();
		if (i == Words.Num() || Measure(Longer, EFace::Medium, Size).X > Wide)
		{
			if (!Line.IsEmpty()) { Text(Line, X, Y, Size, Color, EFace::Medium, EAlign::Left, true); Y += Size * 1.42f; }
			Line = i < Words.Num() ? Words[i] : FString();
		}
		else Line = Longer;
	}
	return Y;
}

void ARVHUD::Press(float X, float Y, float BoxW, float BoxH, ERVHit Kind, int32 Index)
{
	Car->Hits.Add({FBox2D(FVector2D(X, Y) * U, FVector2D(X + BoxW, Y + BoxH) * U), Kind, Index});
}

bool ARVHUD::Under(float X, float Y, float BoxW, float BoxH) const
{
	return FBox2D(FVector2D(X, Y) * U, FVector2D(X + BoxW, Y + BoxH) * U).IsInside(Car->Pointer());
}

void ARVHUD::Heading(const FString& Kicker, const FString& Title, float X, float Y)
{
	Slab(X - 4, Y + 6, 34, 66, Red);
	Text(Kicker, X + 44, Y, 20, Gold, EFace::Bold, EAlign::Left, true);
	Text(Title, X + 42, Y + 22, 48, Cream, EFace::Heavy, EAlign::Left, true);
}

float ARVHUD::Tabs(float X, float Y, float Wide)
{
	const TArray<FString> Names = Car->TabNames();
	if (Names.Num() == 0) return Y;
	const float Each = (Wide + 10.f * (Names.Num() - 1)) / Names.Num();
	// One size for all, small enough for the longest.
	float TS = 21;
	for (const FString& N : Names) TS = FMath::Min(TS, 21.f * (Each - 24) / FMath::Max(1.f, float(Measure(N, EFace::Heavy, 21).X)));
	for (int32 i = 0; i < Names.Num(); ++i)
	{
		const float TX = X + i * (Each - 10);
		const bool bOn = i == Car->TabNow(), bHover = !bOn && Under(TX, Y, Each, 46);
		Slab(TX, Y, Each, 46, bOn ? Cream : bHover ? FLinearColor(.09f, .105f, .14f, .92f) : FLinearColor(.018f, .023f, .035f, .9f));
		Text(Names[i], TX + Each / 2, Y + 9 + (21 - TS) * .6f, TS, bOn ? FLinearColor(.012f, .014f, .022f) : Cream, EFace::Heavy, EAlign::Centre);
		Press(TX, Y, Each, 46, ERVHit::Tab, i);
	}
	return Y + 62;
}

float ARVHUD::List(float X, float Y, float Wide, float Tall, bool bBig, int32 Most)
{
	const TArray<FRVMenuRow> Rows = Car->MenuRows();
	const int32 On = Car->RowNow();
	const float Box = Tall - 6, Size = bBig ? 29 : 21, TY = (Box - Size * 1.22f) / 2;
	// A long list moves only as far as it must to keep the choice in sight.
	ListTop = Rows.Num() <= Most ? 0 : FMath::Clamp(ListTop, FMath::Max(0, On - Most + 1), FMath::Min(On, Rows.Num() - Most));
	const int32 End = FMath::Min(Rows.Num(), ListTop + Most);
	if (Rows.Num() > Most)
	{
		const float Track = Most * Tall - 6;
		Fill(X + Wide + 8, Y, 4, Track, FLinearColor(.12f, .13f, .16f, .9f));
		Fill(X + Wide + 8, Y + Track * ListTop / Rows.Num(), 4, Track * Most / Rows.Num(), Gold);
	}
	for (int32 i = ListTop; i < End; ++i, Y += Tall)
	{
		const FRVMenuRow& R = Rows[i];
		const bool bOn = i == On;
		if (bOn) Slab(X, Y, Wide, Box, Red);
		else if (!bBig) Slab(X, Y, Wide, Box, FLinearColor(.014f, .018f, .029f, .78f));
		Press(X, Y, Wide, Box, ERVHit::Row, i);
		float TX = X + 30;
		if (R.Icon) { Picture(R.Icon, TX - 2, Y + Box / 2 - 16, 32, 32, bOn ? Cream : Fade(Cream, .72f)); TX += 48; }
		Text(R.Label, TX, Y + TY, Size, bOn ? Cream : Fade(Cream, .9f), EFace::Heavy, EAlign::Left, !bOn);
		if (R.Value.IsEmpty()) continue;
		const FLinearColor Shown = bOn ? Cream : Gold;
		const float Right = X + Wide - 28;
		if (R.Part >= 0)
		{
			// A slider: the line can be dragged, the number stands beside it.
			const float Long = Wide * .34f, SX = Right - 104 - Long, MY = Y + Box / 2;
			Text(R.Value, Right, Y + TY, Size, Shown, EFace::Bold, EAlign::Right);
			Fill(SX, MY - 2.5f, Long, 5, bOn ? FLinearColor(.25f, .01f, .02f, .9f) : FLinearColor(.12f, .13f, .16f, .9f));
			Fill(SX, MY - 2.5f, Long * R.Part, 5, bOn ? Cream : Gold);
			Picture(TEXT("dot"), SX + Long * R.Part - 9, MY - 9, 18, 18, Cream);
			Press(SX, Y, Long, Box, ERVHit::Slide, i);
			continue;
		}
		if (R.bPlain && R.bSwatch) Rounded(Right - Measure(R.Value, EFace::Bold, Size).X - 46, Y + Box / 2 - 11, 32, 22, R.Swatch);
		if (R.bPlain) { Text(R.Value, Right, Y + TY + (bBig ? 3 : 0), bBig ? Size - 6 : Size, Shown, EFace::Bold, EAlign::Right, !bOn); continue; }
		if (R.Id == ERVRow::Part && (R.Index == RVPart::Plate || R.Index == RVPart::Words))
		{
			const bool bBlink = bOn && Car->bTyping && FMath::Fmod(GetWorld()->GetRealTimeSeconds(), 1.0) < .55;
			Text(R.Value + (bBlink ? TEXT("_") : TEXT("")), Right, Y + TY, Size, Shown, EFace::Bold, EAlign::Right);
			continue;
		}
		const float Arrow = bBig ? 34 : 28, VW = bBig ? 226 : Wide * .43f, Mid = Right - VW / 2;
		const FString V = R.Value;
		float VS = Size - (bBig ? 5 : 1);
		const float Room = VW - Arrow * 2 - (R.bSwatch ? 40 : 0), Need = Measure(V, EFace::Bold, VS).X;
		if (Need > Room) VS *= Room / Need;
		const float Shift = R.bSwatch ? 20 : 0;
		Text(V, Mid + Shift, Y + (Box - VS * 1.22f) / 2, VS, Shown, EFace::Bold, EAlign::Centre, !bOn);
		if (R.bSwatch) Rounded(Mid - FMath::Min(Need, Room) / 2 - 24, Y + Box / 2 - 11, 32, 22, R.Swatch);
		for (int32 s = 0; s < 2; ++s)
		{
			const float AX = s ? Right - Arrow : Right - VW;
			Text(s ? TEXT("\u203A") : TEXT("\u2039"), AX + Arrow / 2, Y + TY - 5, Size + 6, Under(AX - 6, Y, Arrow + 12, Box) ? Cream : Fade(Shown, .8f), EFace::Bold, EAlign::Centre);
			Press(AX - 6, Y, Arrow + 12, Box, s ? ERVHit::More : ERVHit::Less, i);
		}
	}
	if (Rows.IsValidIndex(On)) Y = Wrap(Rows[On].Help, X + 6, Y + 14, Wide - 12, 19, Dim);
	return Y;
}

void ARVHUD::Button(const FString& Label, const FString& Key, float X, float Y, float Wide, const FLinearColor& Color, ERVHit Kind)
{
	const bool bHover = Under(X, Y, Wide, 52);
	Slab(X, Y, Wide, 52, bHover ? FMath::Lerp(Color, Cream, .18f) : Color);
	const float KW = Measure(Key, EFace::Bold, 15).X + 14, TW = Measure(Label, EFace::Heavy, 21).X;
	const float SX = X + (Wide - KW - 10 - TW) / 2;
	Rounded(SX, Y + 14, KW, 24, FLinearColor(1, 1, 1, .16f));
	Text(Key, SX + KW / 2, Y + 16, 15, Cream, EFace::Bold, EAlign::Centre);
	Text(Label, SX + KW + 10, Y + 13, 21, Cream, EFace::Heavy);
	Press(X, Y, Wide, 52, Kind);
}

void ARVHUD::DrawHUD()
{
	Super::DrawHUD();
	if (!Canvas) return;
	Car = Cast<ARVCar>(GetOwningPawn());
	if (!Car) return;
	Car->Hits.Reset();
	if (const FRVTrack& T = FRVTrack::Get(); T.Serial != RoadSeen)
	{
		RoadSeen = T.Serial;
		Road.Reset();
		if (T.IsValid()) for (double S = 0; S <= T.Length(); S += 12) Road.Add(T.At(S));
	Lanes.Reset();
	for (int32 k = 1; k < T.Streets().Num(); ++k) { TArray<FVector2D>& Q = Lanes.AddDefaulted_GetRef(); const FRVTrack::FStreet& E = T.Streets()[k]; const int32 N = FMath::Max(1, FMath::CeilToInt32(E.Long / 14)); for (int32 i = 0; i <= N; ++i) Q.Add(T.At(E.Base + E.Long * i / N)); }
	if (T.Lake.Num()) { TArray<FVector2D>& Q = Lanes.AddDefaulted_GetRef(); Q = T.Lake; Q.Add(FVector2D(T.Lake[0])); } // the last one is the shore
	}
	if (Car->bHideHud) return;
	const float Base = FMath::Max(.45f, FMath::Min(Canvas->ClipY / 1080.f, Canvas->ClipX / 1500.f));
	U = Base;
	const ERVScreen S = Car->Screen;
	if(Car->bReplay)
	{
		const TCHAR* Angles[]={TEXT("CHASE"),TEXT("ROADSIDE"),TEXT("ORBIT")};
		const float MaxWidth=FMath::Min(1080.f,W()-80), X=(W()-MaxWidth)*.5f,Y=H()-116;
		Rounded(X,Y,MaxWidth,85,Fade(Ink,.86f));
		Text(FString::Printf(TEXT("%s   /   %s"),Car->bFrozen?TEXT("PAUSED"):TEXT("REPLAY"),Angles[Car->FilmView]),X+24,Y+14,21,Gold,EFace::Heavy);
		Text(Fmt(Car->FilmTime)+TEXT("   /   ")+Fmt(Car->Stage.Tape.Last().M.T),X+24,Y+44,18,Cream,EFace::Bold);
		Text(TEXT("C  Camera       Space  Pause       Left / Right  5s       Home  Start       Esc  Exit"),X+MaxWidth-24,Y+28,18,Cream,EFace::Bold,EAlign::Right);
		Fill(X,Y+81,MaxWidth*Car->FilmTime/FMath::Max(.01,Car->Stage.Tape.Last().M.T),4,Red);
		return;
	}
	if (S == ERVScreen::Driving && Car->InIntro()) { DrawIntro(); DrawCurtain(); return; }
	const float Sized = Base * Car->Option(RVOpt::HudSize) / 100.f;
	if (S == ERVScreen::Driving || S == ERVScreen::Paused || S == ERVScreen::Finished) { U = Sized; DrawDriving(); U = Base; }
	switch (S)
	{
	case ERVScreen::Title: DrawTitle(); break;
	case ERVScreen::Garage: DrawGarage(); break;
	case ERVScreen::Wardrobe: DrawWardrobe(); break;
	case ERVScreen::Settings: DrawSettings(); break;
	case ERVScreen::Lobby: DrawLobby(); break;
	case ERVScreen::Career: DrawCareer(); break;
	case ERVScreen::Roads: DrawRoads(); break;
	case ERVScreen::Roam: DrawRoam(); break;
	case ERVScreen::Legends: DrawLegends(); break;
	case ERVScreen::Paused: if(Car->Sprint.Active) DrawSide(FString(TEXT("Town sprint  /  "))+Car->Sprint.Route.Destination,TEXT("Paused")); else if (Car->Roaming()) DrawSide(FString(TEXT("Free roam  /  ")) + (FRVTrack::Get().bRegion ? FRVTrack::Get().RegionLabel(Car->State().S,Car->State().A) : FString(FRVTrack::Get().Info().Name)), TEXT("Paused")); else DrawSide(FString(FRVTrack::Get().Info().Name) + TEXT("   ") + Fmt(Car->State().Time), TEXT("Paused")); break;
	case ERVScreen::Finished:
	{
		const double T = Car->State().Time, Best = Car->BestHere();
		if (Car->Racing() && Car->Foe < 0)
		{
			static const TCHAR* Ends[] = {TEXT("st"), TEXT("nd"), TEXT("rd"), TEXT("th"), TEXT("th"), TEXT("th")};
			const int32 At = FMath::Clamp(Car->Placed(), 1, 6), Num = Car->Field.Num() + 1;
			DrawSide(FString::Printf(TEXT("%s   \u00B7   %d players"), *Fmt(Car->MyTime), Num), At == 1 ? FString(TEXT("You won")) : FString::Printf(TEXT("%d%s place"), At, Ends[At - 1]));
			DrawResults();
			DrawSlip(W() - 1200, H() * .27f);
			break;
		}
		if (Car->Racing())
		{
			const double F = Car->FriendTime, Gap = FMath::Abs(F - Car->MyTime);
			const bool bWon = F <= 0 || Car->MyTime <= F;
			if (Car->bClimbed)
			{
				const int32 At = Car->Place();
				DrawSide(FString::Printf(TEXT("%s beaten  \u00B7  %s  against  %s"), *Car->FriendName(), *Fmt(Car->MyTime), F > 0 ? *Fmt(F) : TEXT("still driving")), At == 1 ? FString(TEXT("You lead the board")) : FString::Printf(TEXT("You are now number %d"), At));
			}
			else DrawSide(F <= 0 ? FString::Printf(TEXT("%s is still driving   \u00B7   you took %s"), *Car->FriendName(), *Fmt(T)) : FString::Printf(TEXT("By %.2f seconds   \u00B7   %s  against  %s"), Gap, *Fmt(Car->MyTime), *Fmt(F)), bWon ? TEXT("You won") : TEXT("Second"));
			DrawPrize();
			DrawSlip(W() - 1200, H() * .27f);
			break;
		}
		if (Car->Challenge)
		{
			const bool Drift = Car->Challenge == 1;
			const double Adjusted = T + Car->State().Impacts * 5.;
			const bool Won = Drift ? Car->DriftSum >= Car->DriftGoal() : Adjusted <= FRVTrack::Get().Length()/20.;
			DrawSide(Drift ? FString::Printf(TEXT("Drift attack   %d / %d"), Car->DriftSum, Car->DriftGoal()) :
				FString::Printf(TEXT("Clean sprint   %s   /   target %s"), *Fmt(Adjusted), *Fmt(FRVTrack::Get().Length()/20.)),
				Won ? TEXT("Target beaten") : TEXT("Target missed"));
		}
		else DrawSide(Car->Stage.bPractice ? FString(TEXT("Practice complete")) : Best > 0 && FMath::IsNearlyEqual(Best, T, 1e-6) ? FString(TEXT("New best time")) : Best > 0 ? TEXT("Finish   \u00B7   best ") + Fmt(Best) : FString(TEXT("Finish")), Fmt(T));
		DrawSlip(W() - 550, H() * .27f);
		break;
	}
	default: break;
	}

	const double Now = GetWorld()->GetRealTimeSeconds();
	if (!Car->Notice.IsEmpty() && Now < Car->NoticeUntil)
	{
		const float A = FMath::Clamp(float(Car->NoticeUntil - Now) * 3, 0.f, 1.f), TW = Measure(Car->Notice, EFace::Heavy, 25).X;
		Slab(W() / 2 - TW / 2 - 38, 168, TW + 76, 52, Fade(Ink, A));
		Text(Car->Notice, W() / 2, 178, 25, Fade(Cream, A), EFace::Heavy, EAlign::Centre);
	}
	if (!Car->LoadError.IsEmpty()) Text(TEXT("Data missing: ") + Car->LoadError, 24, H() - 60, 20, Red);
	if (Car->bShowFps && S != ERVScreen::Driving && S != ERVScreen::Paused && S != ERVScreen::Finished) DrawFps(W() - 164, 74, 124);
	DrawCurtain();
}

// The same look as the screen at the start: backdrop, name, turning wheel. It slides in and out on a slant.
void ARVHUD::DrawCurtain()
{
	double Closed, Opened;
	Car->Curtain(Closed, Opened);
	if (Closed <= 0 || Opened >= 1) return;
	const double T = Car->Now();
	const float Wide = W(), Tall = H(), Lean = Tall * .22f;
	const float Right = (Wide + Lean) * float(1 - FMath::Pow(1 - Closed, 3)), Left = (Wide + Lean) * float(FMath::Pow(Opened, 2.2));
	const TObjectPtr<UTexture2D>* Back = Art.Find(FString::Printf(TEXT("load%d"), Car->CoverPicture));
	// Slanted strips of the backdrop, cut to what is behind the edge.
	const float Zoom = FMath::Max(Wide / 1600, Tall / 900) * 1.05f, PW = 1600 * Zoom, PH = 900 * Zoom, PX = (Wide - PW) / 2, PY = (Tall - PH) / 2;
	auto Corner = [&](float X, float Y) { return FVector2D(X, Y) * U; };
	auto Tex = [&](float X, float Y) { return FVector2D((X - PX) / PW, (Y - PY) / PH); };
	const float LT = FMath::Max(0.f, Left), RT = Right, LB = FMath::Max(0.f, Left - (Left > 0 ? Lean : 0)), RB = Right - (Right < Wide + Lean ? Lean : 0);
	auto Slant = [&](float X0, float X1, float Y0, float Y1, const FLinearColor& C, UTexture2D* Map)
	{
		// Two triangles; the top is X, the bottom leans back.
		const FVector2D P[4] = {FVector2D(X0, 0), FVector2D(X1, 0), FVector2D(Y1, Tall), FVector2D(Y0, Tall)};
		for (const FIntVector& I : {FIntVector(0, 1, 2), FIntVector(0, 2, 3)})
		{
			FCanvasTriangleItem Item(Corner(P[I.X].X, P[I.X].Y), Corner(P[I.Y].X, P[I.Y].Y), Corner(P[I.Z].X, P[I.Z].Y), Tex(P[I.X].X, P[I.X].Y), Tex(P[I.Y].X, P[I.Y].Y), Tex(P[I.Z].X, P[I.Z].Y), Map ? Map->GetResource() : Canvas->DefaultTexture->GetResource());
			Item.SetColor(C);
			Item.BlendMode = C.A < 1 ? SE_BLEND_Translucent : SE_BLEND_Opaque;
			Canvas->DrawItem(Item);
		}
	};
	Slant(LT, RT, LB, RB, FLinearColor(.36f, .37f, .39f), Back ? Back->Get() : nullptr);
	const float Edge = 26;
	if (Right < Wide + Lean - 1) Slant(RT, RT + Edge, RB, RB + Edge, Red, nullptr);
	if (Opened > 0) Slant(Left - Edge, Left, Left - Lean - Edge, Left - Lean, Red, nullptr);
	const float A = float(FMath::Clamp((Closed - .75) * 4, 0.0, 1.0) * (1 - FMath::Clamp(Opened * 5, 0.0, 1.0)));
	if (A <= 0) return;
	Picture(TEXT("fade"), 0, 0, 1100, Tall, FLinearColor(.003f, .005f, .01f, .82f * A));
	Picture(TEXT("Redline-Valley-Logo"), 90, 86, 470, 235, FLinearColor(1, 1, 1, A));
	const FVector2D C(118, Tall - 128);
	const double Turn = T * 7;
	auto Ring = [&](float R, float Thick, const FLinearColor& Col) { for (int32 i = 0; i < 30; ++i) { const double B = 2 * PI * i / 30, D = 2 * PI * (i + 1) / 30; Canvas->K2_DrawLine((C + FVector2D(FMath::Cos(B), FMath::Sin(B)) * R) * U, (C + FVector2D(FMath::Cos(D), FMath::Sin(D)) * R) * U, Thick * U, Fade(Col, A)); } };
	Ring(27, 10, FLinearColor(.03f, .032f, .036f)); Ring(20, 2.5f, Cream); Ring(4.5f, 4, Cream);
	for (int32 i = 0; i < 5; ++i) for (const double Side : {-.13, .13}) { const double B = Turn + 2 * PI * i / 5; Canvas->K2_DrawLine((C + FVector2D(FMath::Cos(B), FMath::Sin(B)) * 6) * U, (C + FVector2D(FMath::Cos(B + Side), FMath::Sin(B + Side)) * 19) * U, 2.6f * U, Fade(Cream, A)); }
	Text(Car->CoverText, 168, Tall - 160, 34, Fade(Cream, A), EFace::Heavy);
	const TArray<FString>& Tips = FRVLoading::Tips();
	if (!Car->CoverStep.IsEmpty())
	{
		Fill(168, Tall - 74, 420, 5, FLinearColor(1, 1, 1, .2f * A));
		Fill(168, Tall - 74, 420 * Car->CoverPart, 5, Fade(Red, A));
		Text(Car->CoverStep, 604, Tall - 84, 18, Fade(Cream, A));
	}
	Text(Tips[(Car->CoverPicture * 3 + 1) % Tips.Num()], 168, Tall - 112, 20, Fade(Dim, A));
}

void ARVHUD::DrawFps(float X, float Y, float Wide)
{
	const float N = Car->Fps;
	Slab(X, Y, Wide, 38, Ink);
	Text(FString::Printf(TEXT("%.0f"), N), X + Wide / 2 + 2, Y + 7, 21, N >= 58 ? FLinearColor(FColor(0x7c, 0xe0, 0x8b)) : N >= 45 ? Gold : FLinearColor(1.f, .3f, .28f), EFace::Heavy, EAlign::Right);
	Text(TEXT("FPS"), X + Wide / 2 + 9, Y + 12, 14, Dim, EFace::Bold);
}

const FRVCredit RVCredits[3] = {
	{TEXT("Original concept"), TEXT("Rishikesh"), TEXT("https://steamcommunity.com/id/nix2398/")},
	{TEXT("Production & resources"), TEXT("Shubham Tople"), TEXT("https://steamcommunity.com/id/noobs2prottv/")},
	{TEXT("Development"), TEXT("Vaibhav"), TEXT("https://steamcommunity.com/id/Soldierplay/")}};

void ARVHUD::DrawTitle()
{
	const float X = 78, Wide = 500;
	Picture(TEXT("fade"), 0, 0, 900, H(), FLinearColor(.004f, .006f, .012f, .9f));
	Picture(TEXT("rise"), 0, H() - 300, W(), 300, FLinearColor(.004f, .006f, .012f, .75f));
	float Y = H() * .055f;
	if (const TObjectPtr<UTexture2D>* Logo = Art.Find(TEXT("Redline-Valley-Logo")))
	{
		const float LW = 390, LH = LW * (*Logo)->GetSizeY() / FMath::Max(1, (*Logo)->GetSizeX());
		Picture(TEXT("Redline-Valley-Logo"), X, Y, LW, LH);
		Y += LH + 24;
	}
	else { Text(TEXT("REDLINE VALLEY"), X, Y, 64, Cream, EFace::Heavy); Y += 100; }
	const FRVTrack& Here = FRVTrack::Get();
	const FRVGhat& G = Here.Info();
	const double Best = Car->BestHere();
	Text((Car->bRacePicker ? FString(TEXT("RACES  /  ")) : FString()) + FString(G.Name) + TEXT("  \u00B7  ") + Here.Way(), X + 30, Y, 27, Cream, EFace::Heavy, EAlign::Left, true);
	Text(FString::Printf(TEXT("%.2f km   \u00B7   %d m to %d m"), G.Km, FMath::RoundToInt32(Here.Height(0)), FMath::RoundToInt32(Here.Height(Here.Length()))) + (Best > 0 ? TEXT("   \u00B7   best ") + Fmt(Best) : FString()), X + 30, Y + 34, 18, Gold, EFace::Bold, EAlign::Left, true);
	List(X, Y + 72, Wide, Car->MenuRows().Num() > 10 ? 47 : 51, true);
	static const FString Version = TEXT("0.22.0");
	Text(TEXT("V") + Version + TEXT("   /   GHAT RACING"),W()-46,72,16,Dim,EFace::Heavy,EAlign::Right,true);
	Coins(W() - 40, 104);

	DrawCar(W() - 520, H() - 330);
	// The light and the weather outside.
	float R = W() - 46;
	R -= Text(RVSettings::Text(RVOpt::Weather, Car->Option(RVOpt::Weather)), R, 30, 20, Cream, EFace::Bold, EAlign::Right, true) + 38;
	Picture(TEXT("i-rain"), R, 28, 30, 30, Gold);
	R -= 30;
	R -= Text(Car->TimeName(), R, 30, 20, Cream, EFace::Bold, EAlign::Right, true) + 38;
	Picture(TEXT("i-time"), R, 28, 30, 30, Gold);

	// Who made it. A click opens their page.
	float CX = X + 26;
	for (int32 i = 0; i < 3; ++i)
	{
		const FRVCredit& K = RVCredits[i];
		const float Box = FMath::Max(Measure(K.Name, EFace::Heavy, 23).X, Measure(K.Role, EFace::Bold, 15).X) + 78, Top = H() - 118;
		const bool bHover = Under(CX, Top, Box, 62);
		Rounded(CX, Top, Box, 62, bHover ? FLinearColor(.42f, .012f, .03f, .92f) : FLinearColor(.012f, .016f, .026f, .82f));
		Text(K.Role, CX + 18, Top + 8, 15, bHover ? Cream : Gold, EFace::Bold);
		Text(K.Name, CX + 18, Top + 26, 23, Cream, EFace::Heavy);
		Text(TEXT("\u203A"), CX + Box - 26, Top + 12, 30, bHover ? Cream : Gold, EFace::Bold, EAlign::Centre);
		if (bHover) Fill(CX + 18, Top + 54, Measure(K.Name, EFace::Heavy, 23).X, 2, Cream);
		Press(CX, Top, Box, 62, ERVHit::Credit, i);
		CX += Box + 12;
	}
	Text(TEXT("\u00A9 OpenStreetMap contributors  \u00B7  Terrain: SRTM via AWS  \u00B7  Plants and textures: Poly Haven (CC0)"), X + 30, H() - 42, 14, Fade(Dim, .8f), EFace::Medium, EAlign::Left, true);
}

// The car on show: its name and what it is like.
void ARVHUD::DrawCar(float X, float Y)
{
	const FRVCarSpec& C = Car->Spec();
	const float Wide = 470;
	Rounded(X - 26, Y - 12, Wide + 52, 212, FLinearColor(.006f, .008f, .014f, .74f));
	Text(FString::Printf(TEXT("%d / %d"), Car->CarNumber() + 1, FRVFleet::Get().Cars.Num()), X + Wide, Y + 20, 20, Gold, EFace::Bold, EAlign::Right, true);
	Text(C.Name, X, Y, 46, Cream, EFace::Heavy, EAlign::Left, true);
	static const TCHAR* Names[] = {TEXT("Speed"), TEXT("Launch"), TEXT("Grip")};
	for (int32 i = 0; i < 3; ++i)
	{
		const float BY = Y + 74 + i * 38;
		Text(Names[i], X, BY, 19, Dim, EFace::Bold, EAlign::Left, true);
		const double On = C.Ratings[i];
		for (int32 k = 0; k < 10; ++k)
		{
			const float Part = FMath::Clamp(float(On - k), 0.f, 1.f);
			Slab(X + 96 + k * 31, BY + 5, 30, 16, FLinearColor(.1f, .11f, .14f, .8f));
			if (Part > .05f) Slab(X + 96 + k * 31, BY + 5, FMath::Max(12.f, 30 * Part), 16, i == 0 ? Red : i == 1 ? Gold : Cream);
		}
		Text(FString::Printf(TEXT("%.1f"), On), X + Wide, BY, 19, Cream, EFace::Bold, EAlign::Right, true);
	}
}

void ARVHUD::DrawGauge()
{
	const FRVCarState& P = Car->State();
	const float D = 380, X = W() - D - 26, Y = H() - D - 4, CX = X + D / 2, CY = Y + D / 2;
	Picture(TEXT("tach"), X, Y, D, D);
	const bool bMph = Car->Option(RVOpt::Units) == 1;
	const double Speed = FMath::Abs(P.V) * (bMph ? 2.23694 : 3.6);
	// Engine speed fills the ring; it flashes near the limiter.
	const float Rev = FMath::Clamp(float(P.Rpm / 8000), 0.f, 1.f), R0 = D * 298 / 768, R1 = D * 332 / 768;
	const bool bHot = P.Rpm > 6200;
	TArray<FCanvasUVTri> Tris;
	const int32 N = FMath::Max(1, FMath::CeilToInt(Rev * 96));
	auto Pt = [&](float F, float R) { const float A = FMath::DegreesToRadians(140 + 260 * F); return FVector2D(CX + FMath::Cos(A) * R, CY + FMath::Sin(A) * R) * U; };
	for (int32 i = 0; i < N; ++i)
	{
		const float A = Rev * i / N, B = Rev * (i + 1) / N;
		FLinearColor Lit = FMath::Lerp(FLinearColor(FColor(0xff, 0xd2, 0x55)), FLinearColor(1.f, .02f, .05f), FMath::Clamp(A * 1.35f - .12f, 0.f, 1.f));
		if (bHot && FMath::Fmod(GetWorld()->GetRealTimeSeconds(), .12) < .06) Lit = FLinearColor(1.f, .35f, .3f);
		auto Tri = [&](const FVector2D& P0, const FVector2D& P1, const FVector2D& P2)
		{
			FCanvasUVTri T; T.V0_Pos = P0; T.V1_Pos = P1; T.V2_Pos = P2; T.V0_Color = T.V1_Color = T.V2_Color = Lit; Tris.Add(T);
		};
		Tri(Pt(A, R0), Pt(A, R1), Pt(B, R1));
		Tri(Pt(A, R0), Pt(B, R1), Pt(B, R0));
	}
	Canvas->K2_DrawTriangle(nullptr, Tris);
	Picture(TEXT("tachtop"), X, Y, D, D);
	Slab(CX - 40, CY - 88, 80, 44, bHot ? Cream : Red);
	Text(RVDrive::Label(P), CX - 1, CY - 86, 33, bHot ? Red : Cream, EFace::Heavy, EAlign::Centre);
	Text(FString::Printf(TEXT("%d"), int32(FMath::RoundToInt(Speed))), CX - 5, CY - 48, 94, Cream, EFace::Heavy, EAlign::Centre, true);
	Text(bMph ? TEXT("MPH") : TEXT("KM/H"), CX, CY + 60, 18, Gold, EFace::Bold, EAlign::Centre);
	Text(P.bManual ? TEXT("Manual") : TEXT("Automatic"), CX, CY + 96, 17, Dim, EFace::Medium, EAlign::Centre);
	if (P.bManual) DrawGate(X - 176, H() - 214);
	if (P.Damage > 0)
	{
		Slab(CX - 100, Y - 34, 200, 36, Ink);
		Text(FString::Printf(TEXT("Damage  %d%%"), int32(FMath::CeilToInt(P.Damage * 100))), CX, Y - 28, 18, FLinearColor(1.f, .3f, .28f), EFace::Bold, EAlign::Centre);
	}
}

// The gear gate. It brightens while the clutch is down, and the knob goes where the mouse takes it.
void ARVHUD::DrawGate(float X, float Y)
{
	const FRVCarState& P = Car->State();
	const FRVDriver::FLever& L = Car->Driving().Stick;
	const bool bOn = L.bHeld || P.bClutch;
	const float CX = X + 75, CY = Y + 78, DX = 44, DY = 42, On = bOn ? 1.f : .55f;
	Rounded(X, Y, 150, 180, FLinearColor(.006f, .008f, .014f, bOn ? .86f : .6f));
	const FLinearColor Lane = Fade(bOn ? Cream : Dim, On);
	Fill(CX - DX - 2.5f, CY - 2.5f, DX * 2 + 5, 5, Lane);
	for (int32 i = -1; i <= 1; ++i) Fill(CX + i * DX - 2.5f, CY - DY + 6, 5, DY * 2 - 12, Lane);
	for (int32 g = 0; g <= 5; ++g)
	{
		const int32 Column = g == 0 ? 1 : (g - 1) / 2 - 1;
		const bool bHere = P.Gear == g;
		Text(g ? FString::FromInt(g) : FString(TEXT("R")), CX + Column * DX, g % 2 ? CY - DY - 24 : CY + DY - 4, 19, bHere ? Gold : Fade(Cream, On), EFace::Heavy, EAlign::Centre);
	}
	double KX = L.X, KY = L.Y;
	if (!L.bHeld && P.Gear >= 0) { KX = P.Gear == 0 ? 1 : (P.Gear - 1) / 2 - 1; KY = P.Gear % 2 ? 1 : -1; }
	else if (!L.bHeld) KX = KY = 0;
	const float PX = CX + float(KX) * DX + float(L.Grind) * 3 * FMath::Sin(float(L.Grind) * 50), PY = CY - float(KY) * (DY - 10);
	Picture(TEXT("dot"), PX - 14, PY - 14, 28, 28, FLinearColor(.01f, .012f, .02f));
	Picture(TEXT("dot"), PX - 11, PY - 11, 22, 22, L.Grind > .1 ? Cream : Red);
	Text(TEXT("CLUTCH"), CX, Y + 152, 14, bOn ? Gold : Dim, EFace::Bold, EAlign::Centre);
}

void ARVHUD::DrawMap()
{
	const FRVCarState& P = Car->State();
	const FRVTrack& T = FRVTrack::Get();
	const float D = 272, CX = 36 + D / 2, CY = H() - 34 - D / 2, R = D * .462f;
	Picture(TEXT("map"), CX - D / 2, CY - D / 2, D, D);
	// Heading up, 330 m to the rim. The road is clipped to the disc.
	const double Heading = Car->ViewHeading(), C = FMath::Cos(Heading), S = FMath::Sin(Heading), Scale = R / 330;
	auto On = [&](const FVector2D& Q) { const double X = Q.X - P.X, Z = Q.Y - P.Z; return FVector2D(-(X * C - Z * S), -(X * S + Z * C)) * Scale; };
	auto Lay = [&](const TArray<FVector2D>& Line, int32 I0, int32 I1, float Thick, const FLinearColor& Col)
	{
		for (int32 i = I0; i < I1; ++i)
		{
			FVector2D A = On(Line[i]), B = On(Line[i + 1 < Line.Num() ? i + 1 : i]);
			if (A.Size() > R && B.Size() > R) continue;
			for (int32 k = 0; k < 2; ++k)
			{
				if (A.Size() > R) { double Lo = 0, Hi = 1; for (int32 j = 0; j < 8; ++j) { const double M = (Lo + Hi) / 2; ((A + (B - A) * M).Size() > R ? Lo : Hi) = M; } A = A + (B - A) * Hi; }
				Swap(A, B);
			}
			Canvas->K2_DrawLine((FVector2D(CX, CY) + A) * U, (FVector2D(CX, CY) + B) * U, Thick * U, Col);
		}
	};
	auto Draw = [&](double From, double To, float Thick, const FLinearColor& Col) { Lay(Road, FMath::Clamp(int32(From / 12), 0, Road.Num() - 1), FMath::Clamp(int32(To / 12) + 1, 0, Road.Num() - 1), Thick, Col); };
	if (Road.Num() > 1)
	{
		if (T.InTown(P.S) || T.Out(P.Main) < T.Town + 400)
		{
			const int32 Num = Lanes.Num() - (T.Lake.Num() ? 1 : 0);
			if (Lanes.Num() > Num) Lay(Lanes[Num], 0, Lanes[Num].Num() - 1, 5, FLinearColor(.09f, .36f, .56f));
			if (T.StreetsOpen()) for (int32 Pass = 0; Pass < 2; ++Pass) for (int32 k = 0; k < Num; ++k) Lay(Lanes[k], 0, Lanes[k].Num() - 1, Pass ? 4 : 7.5f, Pass ? FLinearColor(.42f, .43f, .4f) : FLinearColor(.02f, .03f, .03f, .9f));
		}
		const int32 District=T.District(P.S);
		const double Focus=District>=0 ? T.Hubs[District].Centre : P.Main;
		const double From=T.bRegion ? Focus-2500 : 0, To=T.bRegion ? Focus+2500 : T.Length();
		if (T.bRegion && (From<0 || To>T.Length()))
		{
			Draw(From<0 ? T.Length()-700 : 0,From<0 ? T.Length() : 700,6.5f,Cream);
		}
		Draw(From, To, 11, FLinearColor(.02f, .03f, .03f, .9f));
		Draw(From, To, 6.5f, Cream);
		if (!Car->Roaming()) Draw(P.Main, P.Main + 700, 6.5f, FLinearColor(FColor(0xff, 0x52, 0x5f)));
	}
	if (Car->Roaming() && Car->GPS.Active())
	{
		const auto& Route=Car->GPS.Line;
		Lay(Route,0,Route.Num()-1,10,FLinearColor(.005f,.035f,.07f));
		Lay(Route,0,Route.Num()-1,6,FLinearColor(.025f,.86f,1.f));
		if(Route.Num())
		{
			const FVector2D End=On(Route.Last());
			if(End.Size()<R-8) Picture(TEXT("dot"),CX+End.X-10,CY+End.Y-10,20,20,FLinearColor(.025f,.86f,1.f));
		}
	}
	Picture(TEXT("ring"), CX - D / 2, CY - D / 2, D, D);
	if (Car->Roaming() && FRVTrack::Get().Town > 0) for (const FRVPlace& Q : FRVTrack::Places())
	{
		const FVector2D F = On(FVector2D(Q.X, Q.Z));
		if (F.Size() > R - 10) continue;
		Picture(TEXT("dot"), CX + F.X - 9, CY + F.Y - 9, 18, 18, FLinearColor(.01f, .012f, .02f));
		Picture(TEXT("dot"), CX + F.X - 6.5f, CY + F.Y - 6.5f, 13, 13, Gold);
	}
	for (const FRVHazard& Z : RVHazards::All())
	{
		if (!RVHazards::IsLive(Z)) continue;
		const FVector2D F = On(FRVTrack::Get().At(Z.S));
		if (F.Size() > R - 12) continue;
		DrawWarning(CX + F.X, CY + F.Y, 22, Gold);
	}
	if(Car->Sprint.Active) for(int32 Slot=0;Slot<Car->Opponents;++Slot)
	{
		const auto& Duel=Car->Runner(Slot); if(Duel.OpponentTime) continue;
		const auto F=On(T.At(Duel.Route.At(Duel.Distance)));
		if(F.Size()<R-10)
		{
			Picture(TEXT("dot"),CX+F.X-12,CY+F.Y-12,24,24,Ink);
			Picture(TEXT("dot"),CX+F.X-9,CY+F.Y-9,18,18,Red);
		}
	}
	if (Car->Racing()) for (const FRVRacer& Q : Car->Field)
	{
		if (Q.bGone || Q.At.T <= 0) continue;
		FVector2D F = On(FVector2D(Q.At.X, Q.At.Z));
		if (F.Size() > R - 8) F *= (R - 8) / F.Size();
		Picture(TEXT("dot"), CX + F.X - 11, CY + F.Y - 11, 22, 22, FLinearColor(.01f, .012f, .02f));
		Picture(TEXT("dot"), CX + F.X - 8, CY + F.Y - 8, 16, 16, Gold);
	}
	if (Car->Traffic())
	{
		TArray<FVector2D> Others;
		Car->Traffic()->Dots(Others);
		for (const FVector2D& O : Others)
		{
			const FVector2D F = On(O);
			if (F.Size() > R - 6) continue;
			Picture(TEXT("dot"), CX + F.X - 6.5f, CY + F.Y - 6.5f, 13, 13, FLinearColor(.01f, .012f, .02f));
			Picture(TEXT("dot"), CX + F.X - 4.5f, CY + F.Y - 4.5f, 9, 9, FLinearColor(.25f, .62f, .9f));
		}
	}
	Picture(TEXT("arrow"), CX - 20, CY - 22, 40, 40);
	// North is game +z.
	const FVector2D North = FVector2D(S, -C) * (R - 1);
	Rounded(CX + North.X - 13, CY + North.Y - 13, 26, 26, FLinearColor(.005f, .007f, .012f));
	Text(TEXT("N"), CX + North.X, CY + North.Y - 10, 16, Cream, EFace::Bold, EAlign::Centre);
	if (Car->bShowFps) DrawFps(CX - 62, CY - D / 2 - 50, 124);
}

void ARVHUD::DrawDriving()
{
	const FRVCarState& P = Car->State();
	const FRVTrack& T = FRVTrack::Get();
	const bool bNow = Car->Screen == ERVScreen::Driving;
	// Stage, clock and how much of the climb is done.
	Picture(TEXT("fade"), 0, 30, 620, 124, FLinearColor(.004f, .006f, .012f, .82f));
	const bool bRoam = Car->Roaming();
	const auto& Race=Car->Sprint;
	if(bRoam && T.bRegion && bNow)
	{
		const float Centre=W()*.5f;
		if(Race.Active)
		{
			const double Done=Race.Route.Progress(P.S);
			const auto& Leader=Car->Runner(Car->FrontRunner);
			const double Gap=Done-Leader.Distance;
			const FString Who=RVSprint::Driver(Leader.Driver).Name;
			Rounded(Centre-245,27,490,101,Ink);
			Text(FString::Printf(TEXT("P%d/%d    %s"),Car->SprintPlace,Car->Opponents+1,*Who),Centre-224,38,25,Cream,EFace::Heavy);
			Text(Fmt(FMath::Max(0.,Race.Clock)),Centre+224,38,25,Gold,EFace::Heavy,EAlign::Right);
			const bool Wrong=FMath::Cos(P.A-T.Angle(P.S))*Race.Route.Sign<-.35;
			Text(Wrong ? FString(TEXT("WRONG WAY")) : Car->WinningTime>0 ? FString(TEXT("Leader finished")) : FString::Printf(TEXT("%s   /   %.0f m"), Gap>=0?TEXT("Ahead"):TEXT("Behind"),FMath::Abs(Gap)),Centre-224,75,20,Wrong?Red:Cream,EFace::Bold);
			Text(FString::Printf(TEXT("%.1f km left"),FMath::Max(0.,Race.Route.Length-Done)/1000),Centre+224,75,20,Cream,EFace::Bold,EAlign::Right);
			Fill(Centre-222,108,444,5,Dim);
			Fill(Centre-222,108,444*FMath::Clamp(Done/Race.Route.Length,0.,1.),5,Gold);
			for(int32 Slot=0;Slot<Car->Opponents;++Slot) Fill(Centre-222+444*Car->Runner(Slot).Distance/Race.Route.Length,103,5,15,Red);
			if(Race.Clock<.8)
			{
				Rounded(Centre-86,H()*.31,172,118,Ink);
				Text(Race.Clock<0 ? FString::FromInt(FMath::Min(3,FMath::CeilToInt(-Race.Clock))) : FString(TEXT("GO")),Centre,H()*.31+5,82,Gold,EFace::Heavy,EAlign::Centre);
			}
			else if(Race.Route.Length-Done<200)
			{
				const auto AtLine=T.At(Race.Route.At(Race.Route.Length));
				const FVector Flag=Canvas->Project(RV::ToUE(AtLine.X,T.Height(Race.Route.At(Race.Route.Length))+4.2,AtLine.Y));
				if(Flag.Z>0 && !Wrong)
				{
					const float FX=FMath::Clamp(float(Flag.X/U),115.f,W()-115.f);
					const float FY=FMath::Clamp(float(Flag.Y/U),H()*.30f,H()*.60f);
					Rounded(FX-96,FY-40,192,62,Ink);
					Text(FString::Printf(TEXT("FINISH  %.0f m"),Race.Route.Length-Done),FX,FY-34,23,Cream,EFace::Heavy,EAlign::Centre);
					for(int32 K=0;K<32;++K) Fill(FX-96+12*(K%16),FY+6+8*(K/16),12,8,(K+K/16)%2 ? Cream : Ink);
				}
			}
		}
		else if(Race.Result>0)
		{
			Rounded(Centre-306,32,612,144,Ink);
			Text(Race.Won?TEXT("VICTORY"):Car->SprintPlace==2?TEXT("SECOND PLACE"):Car->SprintPlace==3?TEXT("THIRD PLACE"):TEXT("FOURTH PLACE"),Centre,39,40,Race.Won?Gold:Cream,EFace::Heavy,EAlign::Centre);
			Text(Fmt(Race.Time)+TEXT("   /   ")+Race.Route.Destination+(!Race.Won ? FString::Printf(TEXT("   /   +%.2f s"),Race.Time-Car->WinningTime) : FString(Race.Record?TEXT("   /   Personal best"):TEXT(""))),Centre,96,23,Cream,EFace::Bold,EAlign::Centre);
			Text(TEXT("J   Rematch      /      Keep driving for free roam"),Centre,136,18,Gold,EFace::Bold,EAlign::Centre);
		}
		else if(Car->LocalTown>=0 && Car->LocalDriver>=0)
		{
			int32 Offered=0; bool Down=false; Car->SprintOffer(Offered,Down);
			const auto Run=RVSprint::Course(Offered,Down);
			const auto& Driver=RVSprint::Driver(Car->LocalDriver);
			Rounded(W()-456,110,414,112,Ink);
			Fill(W()-456,120,5,92,Red);
			Text(FString(Driver.Name)+TEXT("   /   ")+Driver.Style,W()-434,120,20,Gold,EFace::Heavy);
			Text(Run.Destination+FString::Printf(TEXT("   %.1f km"),Run.Length/1000),W()-434,151,24,Cream,EFace::Heavy);
			Text(FString::Printf(TEXT("J  Race    K  Rival    L  Route    O  %d AI"),Car->Opponents),W()-434,190,18,Cream,EFace::Bold);
		}
	}
	if(bRoam && Car->GPS.Active())
	{
		const auto& Nav=Car->GPS;
		const FLinearColor Aqua(.04f,.86f,1);
		Rounded(36,28,446,118,FLinearColor(.004f,.011f,.02f,.94f));
		Fill(36,42,6,90,Aqua);
		Text(Nav.Turn,60,39,38,Cream,EFace::Heavy);
		Text(Nav.Next>999 ? FString::Printf(TEXT("%.1f km"),Nav.Next/1000) : FString::Printf(TEXT("%.0f m"),Nav.Next),460,44,31,Aqua,EFace::Heavy,EAlign::Right);
		Text(Nav.Name,60,91,Nav.Name.Len()>16?17:21,Gold,EFace::Bold);
		if(Race.Active) Text(TEXT("R  Restart     J  Retire"),44,153,18,Cream,EFace::Bold,EAlign::Left,true);
		else if(T.bRegion) Text(TEXT("G  Town    [ ]  Stop    Del  Clear    F6  Map"),44,153,18,Cream,EFace::Bold,EAlign::Left,true);
		Text(FString::Printf(TEXT("%.2f km   %d min"),Nav.Left/1000,FMath::Max(1,FMath::CeilToInt32(Nav.Seconds/60))),460,92,19,Cream,EFace::Bold,EAlign::Right);
	}
	else if (bRoam && T.bRegion && (!T.InTown(P.S) || T.District(P.S)>=0))
	{
		Text(T.RegionLabel(P.S,P.A),44,32,32,Cream,EFace::Heavy,EAlign::Left,true);
		Text(TEXT("G  Town    [ ]  Stop    F6  Map    Tab  Roads"),46,92,20,Gold,EFace::Bold,EAlign::Left,true);
	}
	else if (bRoam && !T.InTown(P.S))
	{
		Text(T.Info().Name, 44, 32, 38, Cream, EFace::Heavy, EAlign::Left, true);
		Text(FString::Printf(TEXT("To %s   /   %.1f km   /   Tab  Roads"), T.bDown ? T.Info().Foot : T.Info().Top, (T.Length() - P.Main) / 1000.), 46, 92, 20, Gold, EFace::Bold, EAlign::Left, true);
	}
	else if (bRoam)
	{
		double Off = 0;
		const FString Name = FRVTrack::Places()[Car->NearestPlace(Off)].Name;
		Text(TEXT("Free roam"), 44, 32, 46, Cream, EFace::Heavy, EAlign::Left, true);
		Text(TEXT("G  Town   [ ]  Stop   F6  Map"), 280, 53, 21, Gold, EFace::Heavy, EAlign::Left, true);
		const float Wide = Text(Name, 46, 92, 21, Gold, EFace::Heavy, EAlign::Left, true);
		Text(Off < 60 ? FString(TEXT("here")) : Off < 1000 ? FString::Printf(TEXT("%d m away"), int32(FMath::RoundToInt(Off / 10)) * 10) : FString::Printf(TEXT("%.1f km away"), Off / 1000), 62 + Wide, 94, 19, Cream, EFace::Bold, EAlign::Left, true);
	}
	else Text(Fmt(P.Time), 44, 30, 50, Cream, EFace::Heavy, EAlign::Left, true);
	if (Car->Challenge)
	{
		const FString Goal = Car->Challenge == 1 ? FString::Printf(TEXT("Drift   %d / %d"), Car->DriftSum, Car->DriftGoal()) :
			FString::Printf(TEXT("Target %s   +%ds"), *Fmt(T.Length()/20.), P.Impacts*5);
		Text(Goal, 262, 54, 20, Gold, EFace::Bold, EAlign::Left, true);
	}
	else if (!bRoam && Car->BestHere() > 0) Text(TEXT("best ") + Fmt(Car->BestHere()), 250, 56, 19, Dim, EFace::Bold, EAlign::Left, true);
	const double Long = FMath::Max(1.0, T.Length()), Done = FMath::Clamp(P.Main / Long, 0.0, 1.0);
	if (!bRoam)
	{
	const float NameWide = Text(T.Info().Name, 46, 92, 21, Gold, EFace::Heavy, EAlign::Left, true);
	Text(FString::Printf(TEXT("%.1f km left   %.0f m   %+.0f%%"), FMath::Max(0.0, Long - P.Main) / 1000, P.Y, T.IsValid() ? T.Grade(P.S) * 100 : 0), 62 + NameWide, 94, 19, Cream, EFace::Bold, EAlign::Left, true);
	Fill(46, 128, 400, 5, FLinearColor(1, 1, 1, .2f));
	Fill(46, 128, 400 * Done, 5, Red);
	Picture(TEXT("dot"), 46 + 400 * Done - 8, 122.5f, 16, 16, Cream);
	}
	if (bNow || Car->Screen == ERVScreen::Finished) DrawGauge();
	if (bNow) DrawMap();
	if(bNow)
	{
		const FRVStage& Run=Car->Stage;
		const bool bSolo=!Car->Racing() && !bRoam;
		const float Y=bRoam && Car->GPS.Active() && T.bRegion ? 185 : 150;
		const FString Compound=RVSettings::Text(RVOpt::Compound,P.Compound);
		const FLinearColor Alert(1.f,.24f,.14f), Cool(.29f,.83f,.95f);
		const FLinearColor RubberHeat = P.TyreC>121 ? Alert : P.TyreC>105 ? Gold : Cool;
		const FLinearColor WearTint = P.Wear>=.9 ? Alert : P.Wear>.75 ? Gold : Cool;
		const FLinearColor DiscHeat = P.Fade>.05 ? Alert : Cool;
		Rounded(42,Y,516,bSolo?126:62,Fade(Ink,.9f));
		auto Metric = [&](float X, int32 Icon, const TCHAR* Label, const FString& Value, FLinearColor Hue)
		{
			if (Icon) Fill(X-1,Y+12,1,37,Fade(Cream,.22f));
			const float CX=X+21, CY=Y+30;
			auto Stroke = [&](float A,float B,float C,float D,float Thick=2.f)
			{
				Canvas->K2_DrawLine(FVector2D(CX+A,CY+B)*U,FVector2D(CX+C,CY+D)*U,Thick*U,Hue);
			};
			auto Ring = [&](float R, float Offset)
			{
				Picture(TEXT("dot"),CX-R,CY+Offset-R,R*2,R*2,Hue);
				Picture(TEXT("dot"),CX-R+2,CY+Offset-R+2,R*2-4,R*2-4,Ink);
			};
			if (Icon==0)
			{
				Ring(11,0); Ring(5,0);
				for(int32 J=0;J<6;++J)
				{
					const float A=J*UE_PI/3;
					Stroke(5*FMath::Cos(A),5*FMath::Sin(A),10*FMath::Cos(A),10*FMath::Sin(A));
				}
			}
			else if (Icon==1)
			{
				Ring(5,6); Stroke(0,7,0,-10,3); Stroke(0,-10,4,-10);
				Stroke(4,-5,8,-5); Stroke(4,0,7,0);
			}
			else if (Icon==2)
			{
				Stroke(-8,-10,-8,10); Stroke(8,-10,8,10);
				for(int32 J=-8;J<=7;J+=6){ Stroke(-7,J,0,J+4); Stroke(0,J+4,7,J); }
			}
			else
			{
				Ring(10,0); Ring(4,0); Stroke(6,-8,10,-4,5); Stroke(10,-5,10,4,5);
			}
			Text(Label,X+40,Y+8,14,Fade(Cream,.83f),EFace::Bold);
			Text(Value,X+40,Y+26,21,Icon && Hue!=Cool ? Hue : Cream,EFace::Bold);
		};
		Metric(42,0,TEXT("COMPOUND"),Compound,Gold);
		Metric(175,1,TEXT("TYRE TEMP"),FString::Printf(TEXT("%.0f\u00B0C"),P.TyreC),RubberHeat);
		Metric(302,2,TEXT("TYRE WEAR"),FString::Printf(TEXT("%.0f%%"),P.Wear*100),WearTint);
		Fill(342,Y+52,72,3,Fade(Cream,.22f));
		if(P.Wear>0) Fill(342,Y+52,72*P.Wear,3,WearTint);
		Metric(429,3,P.Fade>.05 ? TEXT("BRAKE FADE") : TEXT("BRAKE TEMP"),FString::Printf(TEXT("%.0f\u00B0C"),P.DiscC),DiscHeat);
		if(bSolo)
		{
			const bool bDelta=Run.Best.Num()>0;
			FString Head=FString::Printf(TEXT("%s  S%d / 3"),Run.bPractice?TEXT("PRACTICE"):TEXT("STAGE"),FMath::Min(3,Run.Sector+1));
			if(bDelta) Head+=FString::Printf(TEXT("       PB  %+.2fs"),Run.Delta);
			if(Car->Option(RVOpt::Wheel)) Head+=Car->USB.Connected()?(Car->USB.HasForce()?TEXT("   WHEEL + FFB"):TEXT("   WHEEL")):TEXT("   NO WHEEL");
			Text(Head,56,Y+64,18,bDelta && Run.Delta>0?FLinearColor(1.f,.34f,.24f):Gold,EFace::Heavy);
			FString Line=TEXT("Finish straight");
			if(P.Time<Run.BannerEnd) Line=Run.Banner;
			else if(Run.Gate<3)
			{
				const auto& G=Run.Gates[Run.Gate];
				if(G.Entered<0) Line=FString::Printf(TEXT("%s    /    %.0f m"),FRVStage::Name(Run.Gate),FMath::Max(0.,G.Begin-P.Main));
				else if(Run.Gate==1) Line=FString::Printf(TEXT("DRIFT    %.0f pts   x%.1f     /    %.0f m"),G.Value,G.Chain,G.End-P.Main);
				else Line=FString::Printf(TEXT("AVERAGE   %.1f km/h     /    %.0f m"),G.Value,G.End-P.Main);
			}
			if(Run.bSaveError) Line=TEXT("Could not write stage records");
			Text(Line,56,Y+92,17,Cream,EFace::Bold);
			for(int32 I=0;I<3;++I)
			{
				const float X=46+400*Run.Gates[I].Begin/Long;
				Fill(X,124,FMath::Max(3.f,float(400*(Run.Gates[I].End-Run.Gates[I].Begin)/Long)),3,Gold);
			}
		}
	}
	if (Car->Racing()) DrawRace();
	DrawRadio();
	Coins(W() - 40, 36);
	if (!bNow) return;
	DrawHazard();
	const FRVScore& Sc = Car->Score;
	const float Top = H() * ((Race.Active||Race.Result>0)?.22f:.16f);
	if (Sc.Points > 0)
	{
		Text(FString::Printf(TEXT("%d"), int32(Sc.Points)), W() / 2, Top, 56, Cream, EFace::Heavy, EAlign::Centre, true);
		const FString Chain = FString::Printf(TEXT("\u00D7%.1f"), Sc.Chain);
		Slab(W() / 2 - 44, Top + 68, 88, 38, Red);
		Text(Chain, W() / 2 - 1, Top + 72, 24, Cream, EFace::Heavy, EAlign::Centre);
		// How long is left to link the next slide.
		const float Left = FMath::Clamp(1 - float(Sc.Quiet / 1.7), 0.f, 1.f);
		Fill(W() / 2 - 110, Top + 114, 220, 4, FLinearColor(1, 1, 1, .2f));
		Fill(W() / 2 - 110, Top + 114, 220 * Left, 4, Gold);
		if (Sc.Quiet <= 0) Text(FString::Printf(TEXT("%d\u00B0"), int32(FMath::RoundToInt(FMath::RadiansToDegrees(P.Slip)))), W() / 2 + 60, Top + 75, 21, Gold, EFace::Heavy, EAlign::Left, true);
	}
	else if (GetWorld()->GetRealTimeSeconds() < Sc.Until)
	{
		Text(Sc.Head, W() / 2, Top, 40, Sc.bGood ? Cream : Red, EFace::Heavy, EAlign::Centre, true);
		Text(Sc.Tail, W() / 2, Top + 50, 25, Gold, EFace::Bold, EAlign::Centre, true);
	}
	else if (P.Burn > .5) Text(TEXT("BURNOUT"), W() / 2, H() * .7f, 38, Gold, EFace::Heavy, EAlign::Centre, true);
	// A short reminder at the start of each drive.
	if (P.Time < 9 && Car->Option(RVOpt::Hints)) Keys({{TEXT("W S"), TEXT("Drive")}, {TEXT("A D"), TEXT("Steer")}, {TEXT("Space"), TEXT("Drift")}, {TEXT("C"), TEXT("Camera")}, {TEXT("Esc"), TEXT("Pause")}}, W() / 2, H() - 84);
}

void ARVHUD::Coins(float Right, float Y)
{
	if (!FRVProfile::bShop) return; // no money until the shop opens
	const FString S = RV::Money(Car->Profile.Coins);
	const float TW = Measure(S, EFace::Heavy, 27).X;
	Slab(Right - TW - 60, Y, TW + 60, 48, Ink);
	Text(S, Right - 30, Y + 8, 27, Gold, EFace::Heavy, EAlign::Right);
	if ((Car->Screen == ERVScreen::Driving || Car->Screen == ERVScreen::Paused || Car->Screen == ERVScreen::Finished) && Car->Earned > 0) Text(TEXT("+") + RV::Money(Car->Earned) + TEXT(" this drive"), Right - 4, Y + 54, 17, Cream, EFace::Bold, EAlign::Right, true);
}

void ARVHUD::Bar(const FString& Label, const FString& Value, float Part, float X, float Y, float Wide)
{
	Text(Label, X, Y, 17, Dim, EFace::Medium);
	Text(Value, X + Wide, Y, 17, Cream, EFace::Bold, EAlign::Right);
	Fill(X, Y + 27, Wide, 5, FLinearColor(.12f, .13f, .16f, .9f));
	Fill(X, Y + 27, Wide * FMath::Clamp(Part, 0.f, 1.f), 5, Red);
}

// Pause and finish: the menu comes in from the left, the road stays in view.
void ARVHUD::DrawSide(const FString& Kicker, const FString& Title)
{
	const float X = 78, Wide = 460;
	Fill(0, 0, W(), H(), FLinearColor(0, 0, 0, .3f));
	Picture(TEXT("fade"), 0, 0, 980, H(), FLinearColor(.004f, .006f, .012f, .95f));
	Heading(Kicker, Title, X, H() * .27f);
	List(X, H() * .27f + 112, Wide, 62, true);
	if(!Car->Racing() && !Car->Roaming() && Car->Stage.Length>0)
	{
		const FRVStage& Run=Car->Stage;
		const float SX=622,SY=H()*.27f;
		Rounded(SX,SY,485,386,Fade(Ink,.88f));
		Text(Run.bPractice?TEXT("PRACTICE   /   UNRANKED"):Run.bNewGhost?TEXT("NEW PERSONAL GHOST"):TEXT("SECTOR SPLITS"),SX+22,SY+17,23,Gold,EFace::Heavy);
		for(int32 I=0;I<3;++I)
		{
			const float RY=SY+62+32*I;
			Text(FString::Printf(TEXT("S%d"),I+1),SX+22,RY,18,Dim,EFace::Bold);
			Text(Run.Split[I]>0?Fmt(Run.Split[I]):FString(TEXT("--")),SX+110,RY,18,Cream,EFace::Heavy);
			if(Run.SectorBest[I]>0 && (!Run.bPractice || Run.Start<=Run.Length*I/3.)) Text(TEXT("PB  ")+Fmt(Run.SectorBest[I]),SX+455,RY,18,Dim,EFace::Bold,EAlign::Right);
		}
		Fill(SX+22,SY+168,440,1,Dim);
		Text(TEXT("LOCAL BESTS    /    TOP 3"),SX+22,SY+184,20,Gold,EFace::Heavy);
		for(int32 I=0;I<3;++I)
		{
			const float RY=SY+225+36*I;
			Text(FRVStage::Name(I),SX+22,RY,16,Cream,EFace::Heavy);
			for(int32 J=0;J<3;++J)
			{
				const float V=Run.Gates[I].Top[J];
				Text(V>0?FString::Printf(TEXT("%.0f"),V):FString(TEXT("--")),SX+287+J*83,RY,18,J?Dim:Gold,EFace::Bold,EAlign::Right);
			}
		}
		Text(Run.bSaveError?TEXT("Could not save records"):Run.bFull?TEXT("Replay limited to one hour"):TEXT("Speed in km/h    /    Drift in points"),SX+22,SY+342,17,Dim,EFace::Medium);
		if(W()<1640) return;
	}
	if (Car->Screen != ERVScreen::Paused) return;
	static const TCHAR* Help[][2] = {{TEXT("W S A D"), TEXT("Drive, brake, steer")}, {TEXT("Space"), TEXT("Handbrake, drift")}, {TEXT("W + S"), TEXT("Burnout at rest")}, {TEXT("C"), TEXT("Next camera")},
		{TEXT("M"), TEXT("Manual or automatic")}, {TEXT("Click"), TEXT("Clutch; mouse moves lever")}, {TEXT("R"), TEXT("Restart")}, {TEXT("Z X"), TEXT("Radio station")}, {TEXT("B"), TEXT("Next song")}, {TEXT("T"), TEXT("Time of day")}, {TEXT("H"), TEXT("Horn")}, {TEXT("F3"), TEXT("FPS counter")}};
	const float KX = W() - 470, KY = H() - 60 - UE_ARRAY_COUNT(Help) * 40;
	Rounded(KX - 26, KY - 22, 450, UE_ARRAY_COUNT(Help) * 40 + 36, FLinearColor(.006f, .008f, .014f, .72f));
	for (int32 i = 0; i < UE_ARRAY_COUNT(Help); ++i)
	{
		const float HY = KY + i * 40, CW = FMath::Max(34.f, float(Measure(Help[i][0], EFace::Bold, 17).X) + 18);
		Rounded(KX, HY, CW, 30, Cream);
		Text(Help[i][0], KX + CW / 2, HY + 4, 17, FLinearColor(.01f, .012f, .02f), EFace::Bold, EAlign::Centre);
		Text(Help[i][1], KX + 118, HY + 3, 19, Cream, EFace::Medium);
	}
}

// What the radio plays, for a few seconds after the dial is turned or a song begins.
void ARVHUD::DrawRadio()
{
	const double Since = Car->Now() - Car->RadioShown;
	if (Since > 5.5 || Car->Screen != ERVScreen::Driving) return;
	const float A = float(FMath::Clamp(Since * 5, 0.0, 1.0) * FMath::Clamp((5.5 - Since) * 2, 0.0, 1.0)), Wide = 400;
	const float X = W() - Wide - 40 + (1 - A) * 40, Y = Car->Roaming() && Car->LocalTown>=0 && !Car->Sprint.Active ? 238 : 100;
	const int32 On = Car->Radio.Station();
	Slab(X, Y, Wide, 84, Fade(Ink, A));
	Picture(TEXT("i-radio"), X + 28, Y + 20, 44, 44, Fade(On < 0 ? Dim : Gold, A));
	Text(On < 0 ? FString(TEXT("Radio off")) : FRVRadio::Stations()[On], X + 92, Y + 14, 25, Fade(Cream, A), EFace::Heavy);
	Text(On < 0 ? FString(TEXT("X or Z to turn it on")) : Car->Radio.Song() + TEXT("  \u00B7  ") + FRVRadio::Kind(On), X + 92, Y + 47, 17, Fade(Dim, A), EFace::Medium);
}

void ARVHUD::DrawSettings()
{
	const float X = 78, Wide = 720;
	Picture(TEXT("fade"), 0, 0, 1180, H(), FLinearColor(.004f, .006f, .012f, .96f));
	Heading(TEXT("Redline Valley"), TEXT("Settings"), X, 54);
	List(X, Tabs(X, 156, Wide), Wide, 56, false);
	Keys({{TEXT("Q E"), TEXT("Page")}, {TEXT("W S"), TEXT("Choose")}, {TEXT("A D"), TEXT("Change")}}, X + 400, H() - 82);
	Button(TEXT("Back"), TEXT("Esc"), X, H() - 83, 170, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Cancel);
}

// A race: the count down, the order, names over the other cars, and what a legend has to say.
void ARVHUD::DrawRace()
{
	const double Left = Car->GoAt - Car->Now();
	const bool bNow = Car->Screen == ERVScreen::Driving;
	if (bNow && Left > 0)
	{
		const bool bCount = Left <= 3;
		Text(bCount ? FString::Printf(TEXT("%d"), int32(FMath::CeilToInt(Left))) : FString(TEXT("Get ready")), W() / 2, H() * .24f, bCount ? 170 + 60 * FMath::Frac(float(Left)) : 64, Cream, EFace::Heavy, EAlign::Centre, true);
	}
	else if (bNow && Left > -1) Text(TEXT("GO"), W() / 2, H() * .24f, 190, Fade(Gold, float(1 + Left)), EFace::Heavy, EAlign::Centre, true);

	float Y = 222; // below the tyre and brake line
	if (bNow && Left <= 0 && Car->Field.Num())
	{
		const TArray<FRVStanding> All = Car->Standings();
		const int32 Mine = FMath::Max(0, All.IndexOfByPredicate([](const FRVStanding& A) { return A.bMe; }));
		static const TCHAR* Ends[] = {TEXT("st"), TEXT("nd"), TEXT("rd"), TEXT("th"), TEXT("th"), TEXT("th")};
		const bool bFirst = Mine == 0;
		Slab(44, Y, 84, 50, bFirst ? Gold : FLinearColor(.05f, .06f, .085f, .95f));
		Text(FString::Printf(TEXT("%d%s"), Mine + 1, Ends[FMath::Min(Mine, 5)]), 85, Y + 7, 28, bFirst ? FLinearColor(.012f, .014f, .022f) : Cream, EFace::Heavy, EAlign::Centre);
		auto Apart = [&](const FRVStanding& A)
		{
			const double Gap = Car->State().S - A.S;
			return A.bGone ? FString(TEXT("left")) : A.Time > 0 ? FString(TEXT("finished")) : FString::Printf(TEXT("%.0f m %s"), FMath::Abs(Gap), Gap >= 0 ? TEXT("behind") : TEXT("ahead"));
		};
		if (All.Num() == 2)
		{
			const FRVStanding& A = All[1 - Mine];
			Text(A.Name + TEXT("  ") + Apart(A), 142, Y + 13, 21, Cream, EFace::Bold, EAlign::Left, true);
			Y += 64;
		}
		else
		{
			Text(FString::Printf(TEXT("of %d"), All.Num()), 142, Y + 13, 21, Cream, EFace::Bold, EAlign::Left, true);
			Y += 60;
			for (int32 i = 0; i < All.Num(); ++i, Y += 34)
			{
				const FRVStanding& A = All[i];
				Slab(44, Y, 330, 32, A.bMe ? FLinearColor(.42f, .012f, .03f, .9f) : Fade(Ink, .85f));
				const FLinearColor Lit = A.bGone ? Fade(Dim, .6f) : A.bMe ? Cream : Dim;
				Text(FString::Printf(TEXT("%d"), i + 1), 66, Y + 4, 18, A.bMe ? Cream : Gold, EFace::Heavy);
				Text(A.Name, 90, Y + 4, 18, Lit, EFace::Bold);
				if (!A.bMe) Text(Apart(A), 356, Y + 6, 15, Lit, EFace::Medium, EAlign::Right);
			}
			Y += 10;
		}
	}
	// A legend talks over the radio.
	if (const double Since = Car->Now() - Car->TauntAt; bNow && Car->Taunted && Car->Foe >= 0 && Since < 5)
	{
		const float A = float(FMath::Clamp(Since * 6, 0.0, 1.0) * FMath::Clamp((5 - Since) * 3, 0.0, 1.0));
		const FString Line = FString::Printf(TEXT("\u201C%s\u201D"), Car->Taunted);
		const float Wide = FMath::Max(Measure(Line, EFace::Medium, 21).X, 150.0) + 64;
		Slab(44, Y, Wide, 70, Fade(Ink, A));
		Fill(62, Y + 14, 4, 42, Fade(Red, A));
		Text(RVLegends::List()[Car->Foe].Nick, 78, Y + 9, 16, Fade(Gold, A), EFace::Bold);
		Text(Line, 78, Y + 31, 21, Fade(Cream, A), EFace::Medium);
	}
	const APlayerCameraManager* Lens = GetOwningPlayerController() ? GetOwningPlayerController()->PlayerCameraManager.Get() : nullptr;
	TArray<const FRVRacer*> Shown;
	TArray<FBox2D> Used;
	if (Lens && bNow && (Left <= 0 || Car->Field.Num() == 1)) for (const FRVRacer& Q : Car->Field) if (Q.Car) Shown.Add(&Q);
	Shown.Sort([&](const FRVRacer& A, const FRVRacer& B) { return FVector::DistSquared(A.Car->GetActorLocation(), Lens->GetCameraLocation()) < FVector::DistSquared(B.Car->GetActorLocation(), Lens->GetCameraLocation()); });
	for (const FRVRacer* Tag : Shown)
	{
		const FRVRacer& Q = *Tag;
		if (!Q.Car || Q.bGone || Q.Car->IsHidden() || Q.At.T <= 0) continue;
		const FVector Over = Q.Car->GetActorLocation() + FVector(0, 0, 190 + Q.Car->Spec().Lift * 100);
		const FVector At = Canvas->Project(Over);
		const float Far = FVector::Dist(Over, Lens->GetCameraLocation()) / 100;
		if (At.Z <= 0 || Far > 500) continue;
		const float Size = FMath::Clamp(26 - Far * .05f, 16.f, 25.f), TW = Measure(Q.Name, EFace::Heavy, Size).X, X = At.X / U, TY = At.Y / U;
		const FBox2D Box(FVector2D(X - TW / 2 - 14, TY - Size - 14), FVector2D(X + TW / 2 + 14, TY));
		if (Used.ContainsByPredicate([&](const FBox2D& B) { return B.Intersect(Box); })) continue;
		Used.Add(Box);
		Slab(X - TW / 2 - 16, TY - Size - 14, TW + 32, Size + 14, Fade(Ink, .85f));
		Text(Q.Name, X, TY - Size - 9, Size, Gold, EFace::Heavy, EAlign::Centre);
	}
}

// The road sign with an exclamation mark.
void ARVHUD::DrawWarning(float X, float Y, float Size, const FLinearColor& Color)
{
	const FLinearColor Dark(.012f, .014f, .022f, Color.A);
	auto Three = [&](float R, const FLinearColor& C)
	{
		FCanvasUVTri T;
		T.V0_Pos = FVector2D(X, Y - R) * U; T.V1_Pos = FVector2D(X + R * .98f, Y + R * .72f) * U; T.V2_Pos = FVector2D(X - R * .98f, Y + R * .72f) * U;
		T.V0_Color = T.V1_Color = T.V2_Color = C;
		TArray<FCanvasUVTri> One = {T};
		Canvas->K2_DrawTriangle(nullptr, One);
	};
	Three(Size * .62f, Dark);
	Three(Size * .5f, Color);
	Fill(X - Size * .045f, Y - Size * .2f, Size * .09f, Size * .3f, Dark);
	Fill(X - Size * .045f, Y + Size * .16f, Size * .09f, Size * .09f, Dark);
}

// Trouble ahead, in time to change lanes.
void ARVHUD::DrawHazard()
{
	const FRVCarState& P = Car->State();
	const FRVHazard* Z = RVHazards::Next(P.S, 1, FMath::Clamp(P.V * 6, 90.0, 200.0), false);
	if (!Z) return;
	const double Far = Z->S - Z->Half - P.S;
	const FString Name = Z->Name(), Tail = Z->Advice() + (Far > 15 ? FString::Printf(TEXT("  \u00B7  %d m"), int32(FMath::RoundToInt(Far / 10)) * 10) : FString());
	const float TW = FMath::Max(Measure(Name, EFace::Heavy, 26).X, Measure(Tail, EFace::Bold, 19).X), Wide = TW + 128, X = W() / 2 - Wide / 2;
	Slab(X, 62, Wide, 74, Ink);
	DrawWarning(X + 58, 101, 50, Far < 60 && FMath::Fmod(Car->Now(), .5) < .2 ? Cream : Gold);
	Text(Name, X + 98, 70, 26, Cream, EFace::Heavy);
	Text(Tail, X + 98, 102, 19, Gold, EFace::Bold);
}

// Before a race against a legend: a wide picture, who it is, what they say, and what is at stake.
void ARVHUD::DrawIntro()
{
	const double T = Car->Now() - Car->IntroAt;
	const FRVLegend& L = RVLegends::List()[FMath::Clamp(Car->Foe, 0, RVLegends::List().Num() - 1)];
	const float Band = H() * .115f * float(FMath::Clamp(T * 2.5, 0.0, 1.0));
	const double A0 = RVIntro::Driver, A1 = RVIntro::Both;
	auto Show = [&](double From, double To) { return float(FMath::Clamp((T - From) * 3, 0.0, 1.0) * FMath::Clamp((To - T) * 4, 0.0, 1.0)); };
	if (T < A0)
	{
		const float A = Show(1, A0), X = 110 - 40 * (1 - A), Y = H() - H() * .115f - 210;
		const FString Number = FString::Printf(TEXT("%d"), Car->Foe + 1);
		Picture(TEXT("rise"), 0, H() - 560, W(), 560, FLinearColor(.004f, .006f, .012f, .7f * A));
		const float NW = Text(Number, X, Y, 150, Fade(Red, A), EFace::Heavy, EAlign::Left, true);
		Text(FString::Printf(TEXT("\u201C%s\u201D"), L.Nick), X + NW + 34, Y + 22, 28, Fade(Gold, A), EFace::Bold, EAlign::Left, true);
		Text(L.Name, X + NW + 32, Y + 56, 68, Fade(Cream, A), EFace::Heavy, EAlign::Left, true);
		Text(FRVFleet::Get().Car(FRVFleet::Get().Find(L.Car)).Name + TEXT("   \u00B7   ") + L.Style, X + NW + 36, Y + 142, 22, Fade(Cream, A), EFace::Medium, EAlign::Left, true);
	}
	else if (T < A1)
	{
		// The words come one letter after another.
		const FString Says(L.Says);
		const int32 Num = FMath::Clamp(int32((T - A0 - .35) * 34), 0, Says.Len());
		const float A = Show(A0, A1), Y = H() - H() * .115f - 104;
		Picture(TEXT("rise"), 0, H() - 460, W(), 460, FLinearColor(.004f, .006f, .012f, .75f * A));
		const float TW = Measure(Says, EFace::Medium, 34).X;
		Text(Says.Left(Num), W() / 2 - TW / 2, Y, 34, Fade(Cream, A), EFace::Medium, EAlign::Left, true);
		Text(L.Name, W() / 2, Y - 42, 22, Fade(Gold, A), EFace::Heavy, EAlign::Centre, true);
	}
	else
	{
		const float A = Show(A1, RVIntro::Long + .2), Y = H() - H() * .115f - 150;
		Picture(TEXT("rise"), 0, H() - 520, W(), 520, FLinearColor(.004f, .006f, .012f, .75f * A));
		const FRVGift& G = RVGift::List()[FMath::Clamp(Car->Foe, 0, RVGift::List().Num() - 1)];
		const bool bHave = Car->Profile.HasGift(Car->Foe + 1);
		Text(FString(FRVTrack::Get().Info().Name) + TEXT(", ") + FRVTrack::Get().Way().ToLower(), W() / 2, Y, 24, Fade(Gold, A), EFace::Bold, EAlign::Centre, true);
		Text(TEXT("First one there takes it"), W() / 2, Y + 30, 50, Fade(Cream, A), EFace::Heavy, EAlign::Centre, true);
		Text(bHave ? FString(TEXT("You have beaten them before")) : FString::Printf(TEXT("Win and take: %s"), G.Name), W() / 2, Y + 94, 24, Fade(Cream, A), EFace::Medium, EAlign::Centre, true);
	}
	Fill(0, 0, W(), Band, FLinearColor::Black);
	Fill(0, H() - Band, W(), Band, FLinearColor::Black);
	const float KY = H() - Band / 2 - 17;
	Rounded(W() - 214, KY, 74, 32, Fade(Cream, .85f));
	Text(TEXT("Enter"), W() - 177, KY + 5, 17, FLinearColor(.01f, .012f, .02f), EFace::Bold, EAlign::Centre);
	Text(TEXT("Skip"), W() - 126, KY + 4, 19, Cream, EFace::Bold);
}

// After a race against a legend: their last word, and the part they leave behind.
void ARVHUD::DrawPrize()
{
	const FRVLegend& L = RVLegends::List()[FMath::Clamp(Car->Foe, 0, RVLegends::List().Num() - 1)];
	const bool bWon = Car->FriendTime <= 0 || Car->MyTime <= Car->FriendTime;
	const float Wide = 640, X = W() - Wide - 70;
	float Y = H() * .27f;
	Rounded(X, Y, Wide, 150, FLinearColor(.006f, .008f, .014f, .82f));
	Fill(X + 28, Y + 28, 5, 94, Red);
	Text(L.Name, X + 52, Y + 22, 22, Gold, EFace::Heavy);
	Wrap(FString::Printf(TEXT("\u201C%s\u201D"), L.Lines[bWon ? RVTaunt::Lose : RVTaunt::Win]), X + 52, Y + 58, Wide - 90, 24, Cream);
	if (Car->WonGift <= 0) return;
	const FRVGift& G = RVGift::List()[Car->WonGift - 1];
	Y += 170;
	Rounded(X, Y, Wide, 178, FLinearColor(.006f, .008f, .014f, .82f));
	Picture(TEXT("dot"), X + 30, Y + 42, 84, 84, FLinearColor(.02f, .022f, .03f));
	Picture(TEXT("dot"), X + 38, Y + 50, 68, 68, FLinearColor(FColor(uint8(G.Colour >> 16), uint8(G.Colour >> 8), uint8(G.Colour))));
	Picture(TEXT("i-garage"), X + 54, Y + 66, 36, 36, Cream);
	Text(TEXT("You won a part"), X + 140, Y + 22, 19, Gold, EFace::Bold);
	Text(G.Name, X + 138, Y + 46, 32, Cream, EFace::Heavy);
	Text(G.Does, X + 140, Y + 92, 21, Cream, EFace::Medium);
	Text(TEXT("Fit it in the garage: Power, Special part"), X + 140, Y + 128, 18, Dim, EFace::Medium);
}

// Everybody's place and time.
void ARVHUD::DrawResults()
{
	const TArray<FRVStanding> All = Car->Standings();
	const float Wide = 640, X = W() - Wide - 70, Y = H() * .27f;
	Rounded(X, Y, Wide, 86 + All.Num() * 58, FLinearColor(.006f, .008f, .014f, .82f));
	Text(TEXT("Results"), X + 32, Y + 20, 30, Cream, EFace::Heavy);
	const double Best = All.Num() ? All[0].Time : 0;
	for (int32 i = 0; i < All.Num(); ++i)
	{
		const FRVStanding& A = All[i];
		const float RY = Y + 72 + i * 58;
		Slab(X + 20, RY, Wide - 40, 52, A.bMe ? Red : FLinearColor(.03f, .037f, .055f, .9f));
		Text(FString::Printf(TEXT("%d"), i + 1), X + 58, RY + 9, 27, A.bMe ? Cream : Gold, EFace::Heavy, EAlign::Centre);
		Text(A.Name, X + 92, RY + 11, 24, Cream, EFace::Heavy);
		if (A.Time > 0 && i) Text(FString::Printf(TEXT("+%.2f"), A.Time - Best), X + Wide - 180, RY + 14, 19, A.bMe ? Cream : Dim, EFace::Medium, EAlign::Right);
		Text(A.Time > 0 ? Fmt(A.Time) : A.bGone ? FString(TEXT("Left")) : FString(TEXT("Driving")), X + Wide - 50, RY + 11, 23, A.Time > 0 ? Cream : Dim, EFace::Bold, EAlign::Right);
	}
}

// Choosing a ghat: the list, and the road drawn as a map with its climb underneath.
void ARVHUD::DrawRoads()
{
	const float X = 78, Wide = 640;
	Picture(TEXT("fade"), 0, 0, 1300, H(), FLinearColor(.004f, .006f, .012f, .97f));
	Fill(0, 0, W(), H(), FLinearColor(.004f, .006f, .012f, .45f));
	Heading(Car->bSprintPicker?TEXT("Races   /   Town to town"):Car->bNetwork ? TEXT("Free roam   /   Linked towns") : TEXT("Races   /   Western Ghats"), Car->bSprintPicker ? TEXT("Town sprints") : Car->bNetwork ? TEXT("Ghat network") : TEXT("Choose a road"), X, 54);
	List(X, 160, Wide, 66, true);
	Keys({{TEXT("W S"), TEXT("Road")}, {TEXT("A D"), TEXT("Direction")}}, X + (Car->bNetwork ? 770 : 520), H() - 82);
	if (Car->bNetwork) Button(TEXT("Start in town"),TEXT("F"),X+368,H()-83,244,Ink,ERVHit::Travel);
	Button(Car->bSprintPicker ? TEXT("Race") : Car->bNetwork ? TEXT("Drive") : TEXT("Select"), TEXT("Enter"), X, H() - 83, 200, Red, ERVHit::Accept);
	Button(TEXT("Back"), TEXT("Esc"), X + 206, H() - 83, 150, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Cancel);

	const int32 On = FMath::Clamp(Car->MenuIndex, 0, FRVTrack::Ghats().Num() - 1);
	const FRVGhat& G = FRVTrack::Ghats()[On];
	const auto Course=RVSprint::Course(On,Car->bWantDown);
	const TArray<FVector>& Line = Car->bSprintPicker?RVSprint::Preview(On):FRVTrack::Shape(On);
	const float PX = X + Wide + 60, PW = FMath::Min(860.f, W() - PX - 60), PY = 160, PH = H() - PY - 110, MapH = PH - 330;
	Rounded(PX, PY, PW, PH, FLinearColor(.006f, .008f, .014f, .8f));
	Text(G.Name, PX + 34, PY + 22, 40, Cream, EFace::Heavy);
	Text(G.Code, PX + PW - 34, PY + 36, 19, Gold, EFace::Bold, EAlign::Right);
	Wrap(Car->bSprintPicker ? FString(Car->bWantDown?G.Top:G.Foot)+TEXT("   >   ")+Course.Destination+TEXT("     /     ")+RVSprint::Driver(Course.From).Name+FString::Printf(TEXT("   /   O   %d rival%s"),Car->Opponents,Car->Opponents==1?TEXT(""):TEXT("s")) : Car->bNetwork ? FString(Car->bWantDown ? G.Top : G.Foot) + TEXT("   >   ") + (Car->bWantDown ? G.Foot : G.Top) : FString(G.About), PX + 36, PY + 76, PW - 70, 20, Dim);
	if (Line.Num() > 2)
	{
		FVector2D Lo(1e9, 1e9), Hi(-1e9, -1e9);
		double Low = 1e9, High = -1e9;
		for (const FVector& Q : Line) { Lo = FVector2D::Min(Lo, FVector2D(Q.X, Q.Y)); Hi = FVector2D::Max(Hi, FVector2D(Q.X, Q.Y)); Low = FMath::Min(Low, Q.Z); High = FMath::Max(High, Q.Z); }
		// North up. A road that runs north to south is laid on its side to fill the frame.
		const FVector2D Size = Hi - Lo, Mid = (Lo + Hi) / 2;
		const bool bTurn = Size.Y > Size.X;
		const double Scale = FMath::Min((PW - 120) / FMath::Max(1.0, bTurn ? Size.Y : Size.X), (MapH - 60) / FMath::Max(1.0, bTurn ? Size.X : Size.Y));
		auto At = [&](const FVector& Q) { const FVector2D D = FVector2D(Q.X, Q.Y) - Mid; return FVector2D(PX + PW / 2, PY + 120 + MapH / 2) + (bTurn ? FVector2D(D.Y, -D.X) : FVector2D(-D.X, -D.Y)) * Scale; };
		for (int32 Pass = 0; Pass < 2; ++Pass)
			for (int32 i = 0; i + 1 < Line.Num(); ++i)
				Canvas->K2_DrawLine(At(Line[i]) * U, At(Line[i + 1]) * U, (Pass ? 4.5f : 9.f) * U, Pass ? Cream : FLinearColor(.02f, .03f, .03f, .9f));
		const FVector2D Start = At(Car->bWantDown ? Line.Last() : Line[0]), End = At(Car->bWantDown ? Line[0] : Line.Last());
		const FString From = Car->bWantDown ? G.Top : G.Foot, To = Car->bWantDown ? G.Foot : G.Top;
		for (int32 i = 0; i < 2; ++i)
		{
			const FVector2D C = i ? End : Start;
			Picture(TEXT("dot"), C.X - 13, C.Y - 13, 26, 26, FLinearColor(.01f, .012f, .02f));
			Picture(TEXT("dot"), C.X - 9, C.Y - 9, 18, 18, i ? Red : Gold);
			const bool bLeft = C.X > PX + PW * .6f;
			Text(i ? To : From, C.X + (bLeft ? -20 : 20), C.Y - 12, 20, i ? Cream : Gold, EFace::Bold, bLeft ? EAlign::Right : EAlign::Left, true);
		}
		// The climb, in the direction of travel.
		const float CX = PX + 36, CW = PW - 72, CY = PY + PH - 120, CH = 86;
		for (int32 i = 0; i < 160; ++i)
		{
			const int32 k = FMath::Clamp(int32((i + .5f) / 160 * Line.Num()), 0, Line.Num() - 1);
			const float Part = float((Line[Car->bWantDown ? Line.Num() - 1 - k : k].Z - Low) / FMath::Max(1.0, High - Low));
			Fill(CX + CW * i / 160, CY + CH - 6 - (CH - 6) * Part, CW / 160 + .6f, 6 + (CH - 6) * Part, FMath::Lerp(FLinearColor(.16f, .02f, .035f, .9f), Red, Part));
		}
		const double Best = Car->Profile.Best(Car->bSprintPicker ? Course.Key : FRVTrack::KeyOf(On, Car->bWantDown));
		const TPair<FString, FString> Facts[] = {{TEXT("Length"), FString::Printf(TEXT("%.2f km"), Car->bSprintPicker?Course.Length/1000.:G.Km)}, {TEXT("Lowest"), FString::Printf(TEXT("%.0f m"), Low)}, {TEXT("Highest"), FString::Printf(TEXT("%.0f m"), High)}, {TEXT("Your best"), Best > 0 ? Fmt(Best) : FString(TEXT("Not driven"))}};
		for (int32 i = 0; i < 4; ++i)
		{
			const float FX = CX + CW * i / 4;
			Text(Facts[i].Key, FX, CY - 84, 17, Dim, EFace::Medium);
			Text(Facts[i].Value, FX, CY - 60, 25, Cream, EFace::Heavy);
		}
	}
}

// Free roam: the places of the town, and its map.
void ARVHUD::DrawRoam()
{
	const float X = 78, Wide = 520;
	Picture(TEXT("fade"), 0, 0, 1300, H(), FLinearColor(.004f, .006f, .012f, .97f));
	Fill(0, 0, W(), H(), FLinearColor(.004f, .006f, .012f, .45f));
	const auto& Region=FRVTrack::Get();
	const bool Regional=Region.bRegion && Car->Roaming();
	Heading(Regional ? TEXT("Regional GPS   /   Click a road or choose a destination") : Car->Roaming() ? TEXT("GPS   /   Choose a place or click a road") : TEXT("Free roam   \u00B7   no clock, no finish"), Regional ? TEXT("Konkan") : TEXT("Sawantwadi"), X, 54);
	const TArray<FRVPlace>& All = FRVTrack::Places();
	List(X, 160, Wide, 62, false);
	Button(Car->Roaming()?TEXT("Route"):TEXT("Go there"), TEXT("Enter"), X, H() - 83, 200, Red, ERVHit::Accept);
	if (Car->Roaming())
	{
		Button(Regional && Car->AtlasTown!=0 ? (Car->AtlasTown<0 ? TEXT("Town map") : TEXT("Region")) : TEXT("Fast travel"),TEXT("F"),X+366,H()-83,216,Ink,ERVHit::Travel);
		if(Car->GPS.Active()) Button(TEXT("Clear GPS"),TEXT("Del"),X+594,H()-83,218,Ink,ERVHit::ClearGPS);
	}
	Button(TEXT("Back"), TEXT("Esc"), X + 206, H() - 83, 150, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Cancel);

	const int32 On = FMath::Clamp(Car->MenuIndex, 0, All.Num() - 1);
	const float PX = X + Wide + 60, PW = FMath::Min(1080.f, W() - PX - 60), PY = 160, PH = H() - PY - 110;
	Rounded(PX, PY, PW, PH, FLinearColor(.006f, .008f, .014f, .84f));
	if(Regional && Car->AtlasTown>0)
	{
		const auto& Hub=Region.Hubs[Car->AtlasTown-1];
		Text(Hub.Name,PX+28,PY+18,32,Gold,EFace::Heavy);
		Text(TEXT("F6   Region     [ ]   Towns     Click a street"),PX+PW-24,PY+28,18,Cream,EFace::Bold,EAlign::Right);
		const float Top=PY+86, Tall=PH-105;
		const auto Mid=Region.At(Hub.Centre);
		const double Scale=FMath::Min(PW-40,Tall)/1120.;
		auto Pixel=[&](FVector2D Q){return FVector2D(PX+PW*.5,Top+Tall*.5)-(Q-Mid)*Scale;};
		Car->MapMid=Mid; Car->MapScale=Scale*U; Car->MapCentre=Pixel(Mid)*U;
		Press(PX,Top,PW,Tall,ERVHit::Pin);
		auto Trace=[&](double S,double D,float Width,FLinearColor Tint)
		{
			auto A=Pixel(Region.At(S));
			for(double X=6;X<D+6;X+=6)
			{
				const auto B=Pixel(Region.At(S+FMath::Min(X,D)));
				Canvas->K2_DrawLine(A*U,B*U,Width*U,Tint); A=B;
			}
		};
		for(int32 K=Hub.First;K<Hub.First+14;++K)
		{
			const auto& St=Region.Streets()[K];
			Trace(St.Base,St.Long,5,FLinearColor(.43f,.49f,.55f));
		}
		for(const auto& St:Region.Streets()) if(St.Access==Car->AtlasTown-1) Trace(St.Base,St.Long,5,Gold);
		Trace(Hub.Centre-500,1000,8,Cream);
		const auto& Trail=Car->GPS.Line;
		for(int32 J=1;J<Trail.Num();++J) if((Trail[J]-Mid).Size()<510)
			Canvas->K2_DrawLine(Pixel(Trail[J-1])*U,Pixel(Trail[J])*U,5*U,FLinearColor(.025f,.86f,1.f));
		const auto Site=RVCity::Destinations(Car->AtlasTown)[1];
		const auto Pin=Pixel(Region.At(Site.S));
		Picture(TEXT("dot"),Pin.X-8,Pin.Y-8,16,16,Gold);
		Text(Site.Name,Pin.X,Pin.Y-34,20,Gold,EFace::Heavy,EAlign::Centre,true);
		const auto& Driver=Car->State();
		if(Region.District(Driver.S)==Car->AtlasTown-1)
		{
			const auto Here=Pixel({Driver.X,Driver.Z});
			Picture(TEXT("arrow"),Here.X-14,Here.Y-14,28,28,Red,-float(FMath::RadiansToDegrees(Driver.A)));
		}
		return;
	}
	if(Regional && Car->AtlasTown<0)
	{
		Text(TEXT("F6   Zoom in      [ ]   Browse towns      Click a road to set GPS"),PX+24,PY+24,19,Gold,EFace::Bold);
		const float Top=PY+80, Tall=PH-112;
		FVector2D Lo(1e9,1e9),Hi(-1e9,-1e9);
		for(double M=0;M<Region.Length();M+=100) { const auto Q=Region.At(M); Lo=FVector2D::Min(Lo,Q); Hi=FVector2D::Max(Hi,Q); }
		const double Scale=FMath::Min((PW-140.)/(Hi.X-Lo.X),(Tall-52.)/(Hi.Y-Lo.Y));
		const auto Mid=(Lo+Hi)*.5;
		auto Pixel=[&](FVector2D Q){return FVector2D(PX+PW*.5,Top+Tall*.5)-(Q-Mid)*Scale;};
		Car->MapMid=Mid; Car->MapScale=Scale*U; Car->MapCentre=Pixel(Mid)*U;
		Press(PX,Top,PW,Tall,ERVHit::Pin);
		FVector2D Last=Pixel(Region.At(0));
		for(double S=28;S<Region.Length()+28;S+=28)
		{
			const auto B=Pixel(Region.At(FMath::Min(S,Region.Length())));
			Canvas->K2_DrawLine(Last*U,B*U,3*U,Cream); Last=B;
		}
		const auto& Trail=Car->GPS.Line;
		for(int32 J=1;J<Trail.Num();++J) Canvas->K2_DrawLine(Pixel(Trail[J-1])*U,Pixel(Trail[J])*U,5*U,FLinearColor(.025f,.86f,1.f));
		for(const auto& L:Region.Legs)
		{
			if(L.Index==Region.TownGhat()) continue;
			const auto Pos=Pixel(Region.At((L.Start+L.End)*.5));
			Text(Region.Ghats()[L.Index].Name,Pos.X,Pos.Y+(Pos.Y<Top+Tall*.5?17:-39),16,Cream,EFace::Bold,EAlign::Centre,true);
		}
		for(int32 I=0;I<=Region.Hubs.Num();++I)
		{
			const auto Pos=Pixel(Region.At(I?Region.Hubs[I-1].Centre:1100.));
			Picture(TEXT("dot"),Pos.X-7,Pos.Y-7,14,14,I==Car->MenuIndex?Red:Gold);
			Text(I?Region.Hubs[I-1].Name:FString(TEXT("Sawantwadi")),Pos.X+(I==0?-32:0),Pos.Y+(I==0?12:-30),21,Gold,EFace::Heavy,EAlign::Centre,true);
		}
		const auto& Driver=Car->State();
		const auto Here=Pixel({Driver.X,Driver.Z});
		Picture(TEXT("arrow"),Here.X-14,Here.Y-14,28,28,Red,-float(FMath::RadiansToDegrees(Driver.A)));
		return;
	}
	Text(All[On].Name, PX + 34, PY + 22, 40, Cream, EFace::Heavy);
	Wrap(Regional ? TEXT("F6   Region     [ ]   Towns     Click a street") : All[On].About, PX + 36, PY + 76, PW - 70, 20, Dim);
	const TArray<TArray<FVector2D>>& Lines = FRVTrack::Plan();
	if (Lines.Num() < 3) return;
	FVector2D Lo(1e9, 1e9), Hi(-1e9, -1e9);
	for (const TArray<FVector2D>& L : Lines) for (const FVector2D& Q : L) { Lo = FVector2D::Min(Lo, Q); Hi = FVector2D::Max(Hi, Q); }
	// North up, east to the right: game x grows to the west.
	const float Top = PY + 122, Tall = PH - 150;
	const double Scale = FMath::Min((PW - 90) / (Hi.X - Lo.X), Tall / (Hi.Y - Lo.Y));
	const FVector2D Mid = (Lo + Hi) / 2;
	auto At = [&](const FVector2D& Q) { return FVector2D(PX + PW / 2, Top + Tall / 2) - (Q - Mid) * Scale; };
	auto Lay = [&](const TArray<FVector2D>& L, float Thick, const FLinearColor& C) { for (int32 i = 0; i + 1 < L.Num(); ++i) Canvas->K2_DrawLine(At(L[i]) * U, At(L[i + 1]) * U, Thick * U, C); };
	{
		// The water, row by row between its shores.
		const TArray<FVector2D>& Lake = Lines.Last();
		TArray<FVector2D> Shore;
		double Y0 = 1e9, Y1 = -1e9;
		for (const FVector2D& Q : Lake) { Shore.Add(At(Q)); Y0 = FMath::Min(Y0, Shore.Last().Y); Y1 = FMath::Max(Y1, Shore.Last().Y); }
		for (double Y = Y0; Y < Y1; Y += 2)
		{
			TArray<double, TInlineAllocator<8>> Cut;
			for (int32 i = 0; i + 1 < Shore.Num(); ++i) if ((Shore[i].Y > Y) != (Shore[i + 1].Y > Y)) Cut.Add(Shore[i].X + (Shore[i + 1].X - Shore[i].X) * (Y - Shore[i].Y) / (Shore[i + 1].Y - Shore[i].Y));
			Cut.Sort();
			for (int32 i = 0; i + 1 < Cut.Num(); i += 2) Fill(float(Cut[i]), float(Y - 1), float(Cut[i + 1] - Cut[i]), 2.1f, FLinearColor(.03f, .13f, .21f));
		}
		Lay(Lake, 3, FLinearColor(.09f, .36f, .56f));
	}
	for (int32 k = 1; k + 1 < Lines.Num(); ++k) Lay(Lines[k], 3.2f, FLinearColor(.36f, .37f, .36f));
	Lay(Lines[0], 9, FLinearColor(.02f, .03f, .03f));
	Lay(Lines[0], 5, Cream);
	if (Car->Roaming())
	{
		Car->MapMid=Mid; Car->MapScale=Scale*U; Car->MapCentre=At(Mid)*U;
		Press(PX,Top,PW,Tall,ERVHit::Pin);
		if(Car->GPS.Active())
		{
			for(int32 I=1;I<Car->GPS.Line.Num();++I)
			{
				const FVector2D A=At(Car->GPS.Line[I-1]), B=At(Car->GPS.Line[I]);
				if(A.X>PX && A.X<PX+PW && A.Y>Top && A.Y<Top+Tall) Canvas->K2_DrawLine(A*U,B*U,6*U,FLinearColor(.025f,.86f,1.f));
			}
		}
	}
	for (int32 Pass = 0; Pass < 2; ++Pass) for (int32 i = 0; i < All.Num(); ++i)
	{
		if ((i == On) != (Pass == 1)) continue;
		const FVector2D C = At(FVector2D(All[i].X, All[i].Z));
		const float R = i == On ? 13 : 8;
		Picture(TEXT("dot"), C.X - R - 4, C.Y - R - 4, 2 * R + 8, 2 * R + 8, FLinearColor(.01f, .012f, .02f));
		Picture(TEXT("dot"), C.X - R, C.Y - R, 2 * R, 2 * R, i == On ? Red : Gold);
		Press(C.X - 16, C.Y - 16, 32, 32, ERVHit::Row, i);
		if (i != On) continue;
		const float TW = Measure(All[i].Name, EFace::Heavy, 21).X;
		const bool bLeft = C.X + TW + 60 > PX + PW;
		Slab(bLeft ? C.X - TW - 58 : C.X + 18, C.Y - 19, TW + 40, 38, Ink);
		Text(All[i].Name, bLeft ? C.X - 38 : C.X + 38, C.Y - 13, 21, Cream, EFace::Heavy, bLeft ? EAlign::Right : EAlign::Left);
	}
	if (Car->Roaming())
	{
		// Where the car is now.
		const FRVCarState& P = Car->State();
		const FVector2D C = At(FVector2D(P.X, P.Z));
		if (C.X > PX + 20 && C.X < PX + PW - 20 && C.Y > PY + 100 && C.Y < PY + PH - 14) Picture(TEXT("arrow"), C.X - 15, C.Y - 15, 30, 30, FLinearColor::White, -float(FMath::RadiansToDegrees(P.A)));
	}
}

// The ghat board: who holds which place, and what they bring to the race.
void ARVHUD::DrawLegends()
{
	const float X = 78, Wide = 520;
	Picture(TEXT("fade"), 0, 0, 900, H(), FLinearColor(.004f, .006f, .012f, .96f));
	Picture(TEXT("rise"), 0, H() - 460, W(), 460, FLinearColor(.004f, .006f, .012f, .85f));
	const int32 Place = Car->Place(), Num = RVLegends::List().Num();
	Heading(Place > Num ? FString(TEXT("Nobody up here knows you yet")) : Place == 1 ? FString(TEXT("Everyone is chasing you")) : FString::Printf(TEXT("You hold place %d"), Place), TEXT("Ghat Legends"), X, 54);
	List(X, 156, Wide, 58, false);
	Button(TEXT("Race"), TEXT("Enter"), X, H() - 83, 170, Red, ERVHit::Accept);
	Button(TEXT("Back"), TEXT("Esc"), X + 176, H() - 83, 150, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Cancel);
	Wrap(TEXT("Beat a legend on their home road and you take their place. You can challenge up to three places above your own."), X + 4, 156 + 58 * Num + 14, Wide, 18, Dim);

	const int32 On = FMath::Clamp(Car->MenuIndex, 0, Num - 1);
	const FRVLegend& L = RVLegends::List()[On];
	const FRVFleet& F = FRVFleet::Get();
	const int32 C = F.Find(L.Car);
	const float PW = FMath::Min(1000.f, W() - X - Wide - 120), PX = W() - PW - 60, PY = H() - 420;
	// The place, large, then the name.
	const float NW = Measure(FString::Printf(TEXT("%d"), On + 1), EFace::Heavy, 120).X;
	Text(FString::Printf(TEXT("%d"), On + 1), PX, PY - 30, 120, Red, EFace::Heavy, EAlign::Left, true);
	Text(FString::Printf(TEXT("\u201C%s\u201D"), L.Nick), PX + NW + 30, PY - 14, 24, Gold, EFace::Bold, EAlign::Left, true);
	Text(L.Name, PX + NW + 28, PY + 16, 54, Cream, EFace::Heavy, EAlign::Left, true);
	Text(L.Says, PX + 4, PY + 108, 22, Cream, EFace::Medium, EAlign::Left, true);
	Rounded(PX, PY + 152, PW, 190, FLinearColor(.006f, .008f, .014f, .82f));
	int32 G = 0; bool bDown = false;
	FRVTrack::Read(L.Road, G, bDown);
	const FRVCard Card = RVLegends::Card(L);
	FString Parts;
	for (const int32 R : {int32(RVPart::Motor), int32(RVPart::Turbo), int32(RVPart::Box), int32(RVPart::Brakes)})
		if (Card.Build.Part[R]) { FString Name = F.Labels(C, R)[Card.Build.Part[R]]; FString Head, Tail; if (Name.Split(TEXT(" \u00B7 "), &Head, &Tail)) Name = Tail + (R == RVPart::Motor ? TEXT(" engine") : R == RVPart::Box ? TEXT(" gearbox") : TEXT("")); Parts += (Parts.IsEmpty() ? TEXT("") : TEXT(", ")) + Name; }
	const double Mine = Car->Profile.RivalTimes.FindRef(L.Key);
	const TPair<FString, FString> Facts[] = {{TEXT("Car"), F.Car(C).Name}, {TEXT("Home road"), FString(FRVTrack::Ghats()[G].Name) + (FRVTrack::Ghats()[G].Second ? TEXT("") : bDown ? TEXT(", downhill") : TEXT(", uphill"))}, {TEXT("Style"), L.Style}, {TEXT("Under the bonnet"), Parts}, {Car->Profile.HasGift(On + 1) ? TEXT("You won") : TEXT("Win and take"), FString(RVGift::List()[On].Name) + TEXT("  \u00B7  ") + RVGift::List()[On].Does}};
	static const float Cols[] = {0, .24f, .6f, 0, .42f}, Wides[] = {.24f, .36f, .4f, .42f, .58f};
	for (int32 i = 0; i < 5; ++i)
	{
		const float FX = PX + 28 + Cols[i] * (PW - 40), FY = PY + 170 + (i / 3) * 82, Room = Wides[i] * (PW - 40) - 26;
		Text(Facts[i].Key, FX, FY, 16, Dim, EFace::Medium);
		float Size = 23;
		const float Need = Measure(Facts[i].Value, EFace::Bold, Size).X;
		if (Need > Room) Size *= Room / Need;
		Text(Facts[i].Value, FX, FY + 24, Size, Cream, EFace::Bold);
	}
	if (Mine > 0) Text(TEXT("Beaten in ") + Fmt(Mine), PX + PW, PY + 30, 24, Gold, EFace::Heavy, EAlign::Right, true);
	else if (!Car->MayRace(On)) Text(TEXT("Locked"), PX + PW, PY + 30, 24, Dim, EFace::Heavy, EAlign::Right, true);
}

void ARVHUD::DrawLobby()
{
	const float X = 78, Wide = 560;
	Picture(TEXT("fade"), 0, 0, 1060, H(), FLinearColor(.004f, .006f, .012f, .95f));
	Picture(TEXT("rise"), 0, H() - 300, W(), 300, FLinearColor(.004f, .006f, .012f, .75f));
	Heading(FString(FRVTrack::Get().Info().Name) + TEXT(", ") + FRVTrack::Get().Way().ToLower(), TEXT("Race friends"), X, 70);
	float Y = Wrap(Car->LobbyText(), X + 6, 182, 640, 21, Cream) + 18;
	if ((Car->Link.IsHost() ? Car->Link.HasRoom() : !Car->Link.IsUp()) && (Car->Link.Mode() == FRVLink::EMode::Host || Car->Link.Mode() == FRVLink::EMode::Join) && (Car->Link.KnowsInternet() || Car->Link.Waited(Car->Now()) > 5))
	{
		Rounded(X, Y, 660, 66, FLinearColor(.02f, .026f, .04f, .95f));
		const FString Code = Car->Link.Code();
		float Size = 25;
		const float Need = Measure(Code, EFace::Bold, Size).X;
		if (Need > 620) Size *= 620 / Need;
		Text(Code, X + 330, Y + 33 - Size * .62f, Size, Gold, EFace::Bold, EAlign::Centre);
		Y += 84;
	}
	List(X, Y, Wide, Car->MenuRows().Num() > 8 ? 54 : 62, true);
	DrawCar(W() - 520, H() - 330);
	if (!Car->Link.IsUp()) return;
	// Who is here, the host first.
	const TArray<FRVLink::FMate>& All = Car->Link.Others();
	const float FX = W() - 546, High = 54, FY = H() - 356 - High * (All.Num() + 1) - 58;
	Rounded(FX, FY, 522, 58 + High * (All.Num() + 1) + 6, FLinearColor(.006f, .008f, .014f, .8f));
	Text(FString::Printf(TEXT("Players   %d of %d"), All.Num() + 1, FRVLink::Most), FX + 26, FY + 16, 22, Gold, EFace::Heavy);
	int32 Line = 0;
	for (int32 Id = 0; Id < FRVLink::Most; ++Id)
	{
		const bool bMe = Id == Car->Link.Me();
		const FRVLink::FMate* M = bMe ? nullptr : Car->Link.Find(Id);
		if (!bMe && !M) continue;
		const float RY = FY + 54 + High * Line++;
		const bool bOk = bMe ? Car->bReady : M->Card.bReady;
		Slab(FX + 14, RY, 494, High - 5, bMe ? FLinearColor(.16f, .02f, .03f, .9f) : FLinearColor(.03f, .037f, .055f, .9f));
		const float NW = Text(bMe ? (Car->Profile.Name.IsEmpty() ? FString(TEXT("You")) : Car->Profile.Name) : Car->Link.NameOf(Id), FX + 40, RY + 4, 21, Cream, EFace::Heavy);
		if (Id == 0) Text(TEXT("host"), FX + 50 + NW, RY + 9, 15, Gold, EFace::Bold);
		Text(bMe ? Car->Spec().Name : FRVFleet::Get().Car(FRVFleet::Get().Find(M->Card.Car)).Name, FX + 40, RY + 28, 14, Dim, EFace::Medium);
		if (M && (Id == 0 || Car->Link.IsHost())) Text(FString::Printf(TEXT("%d ms"), int32(FMath::RoundToInt(M->Trip * 1000))), FX + 348, RY + 15, 15, Dim, EFace::Bold, EAlign::Right);
		Slab(FX + 366, RY + 6, 126, High - 17, bOk ? FLinearColor(FColor(0x2f, 0x9e, 0x52)) : FLinearColor(.09f, .105f, .14f, .95f));
		Text(bOk ? TEXT("Ready") : TEXT("Not ready"), FX + 429, RY + 13, 17, Cream, EFace::Heavy, EAlign::Centre);
	}
}

void ARVHUD::DrawWardrobe()
{
	const float X = 60, Wide = 620, BY = H() - 160;
	Picture(TEXT("fade"), 0, 0, 960, H(), FLinearColor(.004f, .006f, .012f, .92f));
	Heading(TEXT("Your driver"), TEXT("Wardrobe"), X, 48);
	List(X, Tabs(X, 148, Wide), Wide, 56, false);
	const FLinearColor Quiet(.05f, .06f, .085f, .95f);
	Button(TEXT("Keep this look"), TEXT("Enter"), X, BY, 300, Red, ERVHit::Accept);
	Button(TEXT("Undo"), TEXT("Esc"), X + 294, BY, 160, Quiet, ERVHit::Cancel);
	Button(TEXT("Shuffle"), TEXT("F"), X + 448, BY, 172, Quiet, ERVHit::Factory);
	Keys({{TEXT("Q E"), TEXT("Section")}, {TEXT("W S"), TEXT("Choose")}, {TEXT("A D"), TEXT("Change")}, {TEXT("Mouse"), TEXT("Turn around")}}, W() / 2, H() - 84);
}

// Engine speed over road speed, gear by gear: the factory's in grey, the new ones in gold.
void ARVHUD::DrawRatios(float X, float Y, float Wide, float Tall, const FRVTune& T)
{
	const int32 C = Car->CarNumber(), Num = RVDrive::Gears(C);
	const double Fastest = 260;
	Fill(X, Y, Wide, Tall, FLinearColor(.014f, .018f, .029f, .78f));
	auto At = [&](double Kmh, double Rpm) { return FVector2D(X + 12 + (Wide - 24) * FMath::Min(1.0, Kmh / Fastest), Y + Tall - 24 - (Tall - 34) * FMath::Min(1.0, Rpm / 7000)) * U; };
	auto Line = [&](const FVector2D& A, const FVector2D& B, const FLinearColor& Hue, float Thick) { Canvas->K2_DrawLine(A, B, Thick * U, Hue); };
	for (int32 k = 0; k <= 200; k += 50) { Line(At(k, 0), At(k, 7000), FLinearColor(1, 1, 1, .06f), 1); Text(FString::FromInt(k), At(k, 0).X / U + 4, Y + Tall - 21, 14, Dim, EFace::Medium); }
	Text(TEXT("km/h"), X + Wide - 12, Y + Tall - 21, 14, Dim, EFace::Medium, EAlign::Right);
	for (int32 Pass = T.bGears ? 0 : 1; Pass < 2; ++Pass)
	{
		const FRVTune Plain;
		const FRVTune& Q = Pass ? T : Plain;
		const FLinearColor Hue = Pass ? Gold : FLinearColor(.36f, .38f, .42f, .8f);
		double From = 0;
		for (int32 g = 1; g <= Num; ++g)
		{
			const double R = RVDrive::Geared(C, Q, g) / 3.6, To = FMath::Min(Fastest, (g < Num ? RVDrive::ShiftAt(C, T) : 6490) / R);
			Line(At(From, From * R), At(To, To * R), Hue, Pass ? 3 : 2);
			if (g < Num) Line(At(To, To * R), At(To, To * RVDrive::Geared(C, Q, g + 1) / 3.6), Fade(Hue, .4f), 1.5f);
			From = To;
		}
	}
}

void ARVHUD::DrawGarage(){
	const FRVCarSpec& C = Car->Spec();
	const float X = 60, Wide = 620;
	Picture(TEXT("fade"), 0, 0, 960, H(), FLinearColor(.004f, .006f, .012f, .92f));
	Heading(TEXT("Garage"), C.Name, X, 48);
	Coins(W() - 40, 52);
	List(X, Tabs(X, 148, Wide), Wide, 56, false);

	const FRVTune T(Car->Draft);
	const struct { const TCHAR* Name; double Gain, Most; bool bLess; } Stats[] = {
		{TEXT("Torque"), T.Power * (1 + T.Boost) * RVDrive::Strength(Car->CarNumber(), T) - 1, .55, false}, {TEXT("Shift time"), 1 - T.Shift, .56, true}, {TEXT("Grip"), T.Grip * T.Corner - 1, .09, false}, {TEXT("Braking"), T.Stop * T.Bite - 1, .23, false}};
	const float SY = H() - 268;
	const TArray<FRVTab>& Tabs0 = FRVFleet::Get().Tabs;
	const TArray<int32> Now = Tabs0.IsValidIndex(Car->GarageTab) ? Tabs0[Car->GarageTab].Rows : TArray<int32>();
	const bool bVinyl = Now.Contains(int32(RVPart::Layer)), bGears = Now.Contains(int32(RVPart::Final));
	if (bGears) DrawRatios(X, SY - 40, Wide, 124, T);
	else if (!bVinyl) for (int32 i = 0; i < 4; ++i)
	{
		const int32 Pc = FMath::RoundToInt(Stats[i].Gain * 100);
		Bar(Stats[i].Name, Pc ? FString::Printf(TEXT("%s%d%%"), Stats[i].bLess != (Pc < 0) ? TEXT("\u2212") : TEXT("+"), FMath::Abs(Pc)) : FString(TEXT("Stock")), float(.12 + Stats[i].Gain / Stats[i].Most * .88), X + (i % 2) * (Wide / 2 + 10), SY + (i / 2) * 48, Wide / 2 - 10);
	}
	const int32 Price = Car->Profile.Quote(C.Id, Car->Draft);
	const bool bShort = Price > Car->Profile.Coins, bNew = Car->Changed();
	const FString Why = Price ? Car->Profile.Blocked(Car->Draft) : FString();
	const FString Fit = !Why.IsEmpty() ? FString(TEXT("Bigger garage")) : bShort ? RV::Money(Price - Car->Profile.Coins) + TEXT(" short") : Price ? TEXT("Fit for ") + RV::Money(Price) : bNew ? FString(TEXT("Fit parts")) : FString(TEXT("Done"));
	const float BY = H() - 160;
	Button(Fit, TEXT("Enter"), X, BY, 300, bShort || !Why.IsEmpty() ? FLinearColor(.16f, .02f, .03f, .95f) : bNew ? Red : FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Accept);
	Button(TEXT("Leave"), TEXT("Esc"), X + 294, BY, 160, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Cancel);
	Button(TEXT("Factory"), TEXT("F"), X + 448, BY, 172, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Factory);
	if (Car->bTyping) Keys({{TEXT("A-Z 0-9"), TEXT("Type")}, {TEXT("Enter"), TEXT("Done")}}, W() / 2, H() - 84);
	else Keys({{TEXT("Q E"), TEXT("Section")}, {TEXT("W S"), TEXT("Part")}, {TEXT("A D"), TEXT("Change")}, {TEXT("C"), TEXT("Whole car")}, {TEXT("Space"), TEXT("Rev engine")}, {TEXT("Mouse"), TEXT("Look around")}}, W() / 2, H() - 84);
}
// The Career screen: lists on the left, the driver's standing at the top right, the car in question on the road.
void ARVHUD::DrawCareer()
{
	const float X = 78, Wide = 760;
	Picture(TEXT("fade"), 0, 0, 1240, H(), FLinearColor(.004f, .006f, .012f, .96f));
	Heading(RVCareer::Title(Car->Profile.Level()), TEXT("Career"), X, 54);
	const float Top = Tabs(X, 156, Wide), Room = H() - 100 - Top - 110;
	List(X, Top, Wide, 48, false, FMath::Max(4, int32(Room / 48)));
	Button(TEXT("Choose"), TEXT("Enter"), X, H() - 83, 200, Red, ERVHit::Accept);
	Button(TEXT("Back"), TEXT("Esc"), X + 206, H() - 83, 150, FLinearColor(.05f, .06f, .085f, .95f), ERVHit::Cancel);
	Keys({{TEXT("Q E"), TEXT("Page")}, {TEXT("W S"), TEXT("Choose")}}, X + 545, H() - 82);

	const FRVCareer& Life = Car->Profile.Career;
	const int32 Level = Car->Profile.Level();
	const float CW = 470, CX = W() - 520, CY = 54;
	Rounded(CX - 26, CY - 12, CW + 52, 190, FLinearColor(.006f, .008f, .014f, .8f));
	Text(RV::Money(Car->Profile.Coins), CX, CY, 46, Gold, EFace::Heavy, EAlign::Left, true);
	const RVCareer::FGarage& G = RVCareer::Garages()[Life.Garage];
	Text(FString::Printf(TEXT("%s   %d / %d cars"), G.Name, Car->Profile.Garaged(), G.Slots), CX, CY + 58, 18, Dim, EFace::Bold);
	Text(FString::Printf(TEXT("Driver level %d"), Level), CX, CY + 98, 23, Cream, EFace::Heavy);
	const int32 From = RVCareer::RepFor(Level), To = RVCareer::RepFor(Level + 1);
	const bool bTop = Level >= RVCareer::Levels;
	Text(bTop ? FString(TEXT("Highest level")) : FString::Printf(TEXT("%d of %d reputation"), Life.Rep - From, To - From), CX + CW, CY + 102, 17, Dim, EFace::Bold, EAlign::Right);
	Fill(CX, CY + 138, CW, 8, FLinearColor(.12f, .13f, .16f, .9f));
	Fill(CX, CY + 138, CW * (bTop ? 1.f : FMath::Clamp(float(Life.Rep - From) / (To - From), 0.f, 1.f)), 8, Red);
	if (Car->TabNow() == 4) return;
	DrawCar(CX, H() - 330);
	// The state of the car on show.
	const FRVWear Wear = Car->bDeal ? Car->DealWear : Life.Wear.FindRef(Car->Spec().Id);
	Rounded(CX - 26, H() - 400, CW + 52, 50, FLinearColor(.006f, .008f, .014f, .74f));
	Text(FString::Printf(TEXT("Body  %d%%"), FMath::RoundToInt32(100 - Wear.Body * 100)), CX, H() - 390, 21, Wear.Body > .3 ? Gold : Cream, EFace::Bold);
	Text(FString::Printf(TEXT("Engine  %d%%"), FMath::RoundToInt32(100 - Wear.Engine * 100)), CX + 150, H() - 390, 21, Wear.Engine > .25 ? Gold : Cream, EFace::Bold);
	Text(RV::Money(int32(Wear.Km)).Mid(1) + TEXT(" km"), CX + CW, H() - 390, 21, Dim, EFace::Bold, EAlign::Right);
}

void ARVHUD::DrawSlip(float X, float Y)
{
	if (!FRVProfile::bShop || Car->Slip.Num() == 0) return;
	const int32 Num = Car->Slip.Num(), Level = Car->Profile.Level();
	const float Wide = 480, Line = FMath::Min(34.f, (H() - Y - 190) / FMath::Max(1, Num));
	Rounded(X, Y, Wide, 62 + Num * Line + 116, FLinearColor(.006f, .008f, .014f, .88f));
	Text(TEXT("This drive"), X + 26, Y + 16, 25, Cream, EFace::Heavy);
	Text(TEXT("+") + RV::Money(Car->Earned), X + Wide - 26, Y + 16, 25, Gold, EFace::Heavy, EAlign::Right);
	Y += 60;
	for (const FRVPay& L : Car->Slip)
	{
		Text(L.Times > 1 ? FString::Printf(TEXT("%s  \u00D7%d"), *L.Label, L.Times) : L.Label, X + 26, Y, FMath::Min(19.f, Line * .6f), Dim, EFace::Bold);
		Text(RV::Money(L.Amount), X + Wide - 26, Y, FMath::Min(19.f, Line * .6f), Cream, EFace::Bold, EAlign::Right);
		Y += Line;
	}
	Fill(X + 26, Y + 6, Wide - 52, 1, Dim);
	const int32 From = RVCareer::RepFor(Level), To = RVCareer::RepFor(Level + 1), Rep = Car->Profile.Career.Rep;
	Text(Car->LevelUp ? FString::Printf(TEXT("Driver level %d reached"), Level) : FString::Printf(TEXT("Driver level %d"), Level), X + 26, Y + 20, 21, Car->LevelUp ? Gold : Cream, EFace::Heavy);
	Text(FString::Printf(TEXT("+%d reputation"), Car->EarnedRep), X + Wide - 26, Y + 22, 18, Dim, EFace::Bold, EAlign::Right);
	Fill(X + 26, Y + 58, Wide - 52, 7, FLinearColor(.12f, .13f, .16f, .9f));
	Fill(X + 26, Y + 58, (Wide - 52) * (Level >= RVCareer::Levels ? 1.f : FMath::Clamp(float(Rep - From) / (To - From), 0.f, 1.f)), 7, Red);
	const FRVWear Wear = Car->Profile.Career.Wear.FindRef(Car->Spec().Id);
	Text(FString::Printf(TEXT("Car: body %d%%, engine %d%%"), FMath::RoundToInt32(100 - Wear.Body * 100), FMath::RoundToInt32(100 - Wear.Engine * 100)), X + 26, Y + 78, 17, Wear.Body > .3 || Wear.Engine > .25 ? Gold : Dim, EFace::Medium);
}