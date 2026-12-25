// The player's own designs: shapes and words drawn onto one sheet per car, which the paint material lays over the body.
#include "RVTuning.h"
#include "RVFleet.h"
#include "CanvasItem.h"
#include "CanvasTypes.h"
#include "Engine/Canvas.h"
#include "Engine/Font.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Fonts/CompositeFont.h"
#include "Kismet/KismetRenderingLibrary.h"
#include "TextureResource.h"

namespace
{
	// The sheet: both sides and the top. The material uses the same numbers.
	constexpr double SheetWide = 1536, SideTall = 488, TopTall = 672, SheetTall = 2 * SideTall + TopTall;

	using FPoly = TArray<FVector2D>;
	// Shapes live in a square from -1 to 1: x towards the nose, y up. They are lists of triangles.
	struct FPen
	{
		TArray<FVector2D> T;
		void Tri(const FVector2D& A, const FVector2D& B, const FVector2D& C) { T.Append({A, B, C}); }
		void Quad(const FVector2D& A, const FVector2D& B, const FVector2D& C, const FVector2D& D) { Tri(A, B, C); Tri(A, C, D); }
		void Box(double X0, double Y0, double X1, double Y1) { Quad({X0, Y0}, {X1, Y0}, {X1, Y1}, {X0, Y1}); }
		// Round a middle point, for anything that can be seen whole from there.
		void Fan(const FVector2D& Mid, const FPoly& P) { for (int32 i = 0; i < P.Num(); ++i) Tri(Mid, P[i], P[(i + 1) % P.Num()]); }
		// A ribbon along a line; Wide gives half its width at 0..1.
		void Ribbon(TFunctionRef<FVector2D(double)> At, TFunctionRef<double(double)> Wide, int32 N)
		{
			FVector2D A0, B0;
			for (int32 i = 0; i <= N; ++i)
			{
				const double U = double(i) / N;
				const FVector2D P = At(U), D = (At(FMath::Min(1.0, U + .004)) - At(FMath::Max(0.0, U - .004))).GetSafeNormal(), Out = FVector2D(-D.Y, D.X) * Wide(U);
				if (i) Quad(A0, P + Out, P - Out, B0);
				A0 = P + Out; B0 = P - Out;
			}
		}
	};

	FPoly Round(const FVector2D& Mid, double R, int32 N) { FPoly P; for (int32 i = 0; i < N; ++i) { const double A = UE_TWO_PI * i / N; P.Add(Mid + FVector2D(FMath::Cos(A), FMath::Sin(A)) * R); } return P; }

	enum : int32 { None, Stripe, Twin, Speed, Block, Slashes, Disc, Ring, Star, Arrow, Bolt, Flames, Waves, Ghats, Sun, Palm, Chequers, Swoosh, Fish, Words };

	void Draw(int32 Shape, FPen& G)
	{
		switch (Shape)
		{
		case Stripe: G.Box(-1, -.1, 1, .1); break;
		case Twin: G.Box(-1, .04, 1, .2); G.Box(-1, -.2, 1, -.04); break;
		case Speed:
		{
			static const double L[][3] = {{.42, -.35, .85}, {.14, -1, 1}, {-.14, -.7, .7}, {-.42, -.15, .95}};
			for (const auto& Q : L) G.Quad({Q[1], Q[0]}, {Q[2], Q[0] - .085}, {Q[2] + .05, Q[0] + .085}, {Q[1], Q[0] + .008});
			break;
		}
		case Block: G.Box(-1, -.5, 1, .5); break;
		case Slashes: for (int32 i = 0; i < 3; ++i) { const double X = -.72 + i * .52; G.Quad({X - .3, -.7}, {X, -.7}, {X + .5, .7}, {X + .2, .7}); } break;
		case Disc: G.Fan(FVector2D::ZeroVector, Round(FVector2D::ZeroVector, 1, 72)); break;
		case Ring: G.Ribbon([](double U) { return FVector2D(FMath::Cos(U * UE_TWO_PI), FMath::Sin(U * UE_TWO_PI)) * .9; }, [](double) { return .1; }, 72); break;
		case Star:
		{
			FPoly P;
			for (int32 i = 0; i < 10; ++i) { const double A = UE_HALF_PI + i * UE_PI / 5, R = i % 2 ? .4 : 1; P.Add({FMath::Cos(A) * R, FMath::Sin(A) * R}); }
			G.Fan(FVector2D::ZeroVector, P);
			break;
		}
		case Arrow: for (int32 i = 0; i < 3; ++i) { const double X = -.95 + i * .55; G.Quad({X, .6}, {X + .34, .6}, {X + .84, 0}, {X + .5, 0}); G.Quad({X, -.6}, {X + .5, 0}, {X + .84, 0}, {X + .34, -.6}); } break;
		case Bolt: G.Tri({.95, .62}, {-.16, .1}, {.12, -.12}); G.Tri({.12, -.12}, {-.16, .1}, {-.2, -.08}); G.Tri({-.95, -.62}, {.16, -.1}, {-.12, .12}); G.Tri({-.12, .12}, {.16, -.1}, {.2, .08}); break;
		case Flames:
		{
			// A solid front that licks back in tongues of different lengths.
			G.Fan({.7, 0}, [] { FPoly P; for (int32 i = 0; i <= 24; ++i) { const double A = -UE_HALF_PI + UE_PI * i / 24; P.Add({.55 + .45 * FMath::Cos(A), .6 * FMath::Sin(A)}); } return P; }());
			static const double L[][3] = {{.47, 1.05, .13}, {.24, 1.5, .13}, {0, 1.12, .125}, {-.24, 1.55, .13}, {-.47, .92, .13}};
			for (const auto& Q : L)
				G.Ribbon([&](double U) { return FVector2D(.58 - Q[1] * U, Q[0] * (1 + .25 * U) + .13 * FMath::Sin(U * 5.2 + Q[0] * 7) * U); }, [&](double U) { return Q[2] * (1 + .35 * FMath::Sin(U * 3.14)) * FMath::Pow(1 - U, .8); }, 22);
			break;
		}
		case Waves: for (int32 i = 0; i < 3; ++i) G.Ribbon([i](double U) { return FVector2D(-1 + 2 * U, .34 - i * .34 + .13 * FMath::Sin(U * 12.6 + i * .9)); }, [i](double U) { return (.085 - i * .018) * FMath::Sqrt(FMath::Sin(UE_PI * FMath::Clamp(U, .004, .996))); }, 60); break;
		case Ghats:
		{
			// The skyline of the Sahyadri: flat tops and steep steps.
			static const FVector2D Top[] = {{-1, -.42}, {-.86, -.2}, {-.74, -.14}, {-.62, .12}, {-.42, .16}, {-.34, -.02}, {-.2, .06}, {-.06, .5}, {.1, .56}, {.2, .22}, {.34, .14}, {.44, .32}, {.62, .34}, {.72, .02}, {.86, -.16}, {1, -.42}};
			for (int32 i = 0; i + 1 < UE_ARRAY_COUNT(Top); ++i) G.Quad({Top[i].X, -.5}, {Top[i + 1].X, -.5}, Top[i + 1], Top[i]);
			G.Box(-1, -.62, 1, -.56);
			break;
		}
		case Sun:
			G.Fan(FVector2D::ZeroVector, Round(FVector2D::ZeroVector, .5, 48));
			for (int32 i = 0; i < 12; ++i) { const double A = i * UE_PI / 6, W = .1; const double R = i % 2 ? .82 : 1; G.Tri({FMath::Cos(A - W) * .58, FMath::Sin(A - W) * .58}, {FMath::Cos(A + W) * .58, FMath::Sin(A + W) * .58}, {FMath::Cos(A) * R, FMath::Sin(A) * R}); }
			break;
		case Palm:
		{
			const FVector2D Crown(.12, .38);
			G.Ribbon([](double U) { return FVector2D(-.2 + .32 * U * U, -1 + 1.38 * U); }, [](double U) { return .075 - .035 * U; }, 16);
			for (int32 i = 0; i < 7; ++i)
			{
				const double A = -.35 + i * .64;
				G.Ribbon([&](double U) { return Crown + FVector2D(FMath::Cos(A) * .78 * U, FMath::Sin(A) * .55 * U - .42 * U * U); }, [](double U) { return .085 * FMath::Sin(UE_PI * FMath::Pow(FMath::Clamp(U, .001, .999), .6)); }, 14);
			}
			break;
		}
		case Chequers: for (int32 x = 0; x < 10; ++x) for (int32 y = 0; y < 4; ++y) if ((x + y) % 2) G.Box(-1 + x * .2, -.4 + y * .2, -.8 + x * .2, -.2 + y * .2); break;
		case Swoosh: G.Ribbon([](double U) { return FVector2D(-1 + 2 * U, -.35 + .9 * U * U * U); }, [](double U) { return .19 * FMath::Pow(FMath::Sin(UE_PI * FMath::Pow(FMath::Clamp(U, .001, .999), .62)), 1.2); }, 40); break;
		case Fish:
			G.Ribbon([](double U) { return FVector2D(1 - 1.62 * U, .04 * FMath::Sin(U * 5)); }, [](double U) { return .36 * FMath::Pow(FMath::Sin(UE_PI * FMath::Pow(FMath::Clamp(U, .001, .999), .72)), .8) + .035 * U; }, 40);
			G.Tri({-.52, .02}, {-1, .42}, {-.82, 0}); G.Tri({-.52, -.02}, {-.82, 0}, {-1, -.4});
			G.Tri({.3, .3}, {-.2, .3}, {-.12, .56});
			break;
		default: break;
		}
	}

	// Cuts a triangle to the panel it belongs to, so nothing runs onto the next one.
	void Clip(TArray<FCanvasUVTri>& Out, const FVector2D (&T)[3], const FBox2D& Room, const FLinearColor& Ink)
	{
		FPoly P(T, 3);
		for (int32 Edge = 0; Edge < 4 && P.Num() >= 3; ++Edge)
		{
			auto In = [&](const FVector2D& V) { return Edge == 0 ? V.X - Room.Min.X : Edge == 1 ? Room.Max.X - V.X : Edge == 2 ? V.Y - Room.Min.Y : Room.Max.Y - V.Y; };
			FPoly Q;
			for (int32 i = 0; i < P.Num(); ++i)
			{
				const FVector2D &A = P[i], &B = P[(i + 1) % P.Num()];
				const double a = In(A), b = In(B);
				if (a >= 0) Q.Add(A);
				if ((a >= 0) != (b >= 0)) Q.Add(A + (B - A) * (a / (a - b)));
			}
			P = MoveTemp(Q);
		}
		for (int32 i = 1; i + 1 < P.Num(); ++i)
		{
			FCanvasUVTri U;
			U.V0_Pos = P[0]; U.V1_Pos = P[i]; U.V2_Pos = P[i + 1];
			U.V0_Color = U.V1_Color = U.V2_Color = Ink;
			Out.Add(U);
		}
	}
}

const TArray<FString>& RVVinyl::Shapes()
{
	static const TArray<FString> All = {TEXT("None"), TEXT("Stripe"), TEXT("Twin stripes"), TEXT("Speed lines"), TEXT("Block"), TEXT("Slashes"), TEXT("Disc"), TEXT("Ring"), TEXT("Star"), TEXT("Chevrons"), TEXT("Lightning"), TEXT("Flames"),
		TEXT("Waves"), TEXT("Ghat skyline"), TEXT("Sun"), TEXT("Palm"), TEXT("Chequers"), TEXT("Swoosh"), TEXT("Fish"), TEXT("Words")};
	return All;
}

int32 RVVinyl::WordsShape() { return Words; }

const TArray<RVVinyl::FInk>& RVVinyl::Inks()
{
	static const TArray<FInk> All = {{TEXT("White"), 0xf6f5f0}, {TEXT("Black"), 0x0b0c0e}, {TEXT("Cream"), 0xefdfb8}, {TEXT("Silver"), 0xaeb4ba}, {TEXT("Graphite"), 0x3b4046}, {TEXT("Red"), 0xd3202a}, {TEXT("Maroon"), 0x6e1220}, {TEXT("Orange"), 0xee6a1c}, {TEXT("Saffron"), 0xf79a24},
		{TEXT("Yellow"), 0xf6d02c}, {TEXT("Gold"), 0xb98a35}, {TEXT("Lime"), 0x9fd32e}, {TEXT("Green"), 0x1f8a46}, {TEXT("Forest"), 0x12432c}, {TEXT("Teal"), 0x12908c}, {TEXT("Sky"), 0x58b7e6}, {TEXT("Blue"), 0x1f5fd0}, {TEXT("Navy"), 0x12234d}, {TEXT("Violet"), 0x6a3fb5}, {TEXT("Pink"), 0xea5c9c}};
	return All;
}

UTextureRenderTarget2D* RVVinyl::Sheet(UObject* Owner, bool bLarge)
{
	UTextureRenderTarget2D* V = NewObject<UTextureRenderTarget2D>(Owner);
	V->ClearColor = FLinearColor(0, 0, 0, 0);
	V->RenderTargetFormat = RTF_RGBA8_SRGB;
	V->bAutoGenerateMips = true;
	V->AddressX = V->AddressY = TA_Clamp;
	V->InitAutoFormat(uint32(bLarge ? SheetWide : SheetWide / 2), uint32(bLarge ? SheetTall : SheetTall / 2));
	return V;
}

void RVVinyl::Paint(UObject* World, UTextureRenderTarget2D* Onto, const FRVBuild& Build, const FVector& Body, UFont* Font, const TSharedPtr<const FCompositeFont>& Face)
{
	if (!Onto) return;
	UKismetRenderingLibrary::ClearRenderTarget2D(World, Onto, FLinearColor(0, 0, 0, 0));
	UCanvas* Canvas = nullptr;
	FVector2D Full;
	FDrawToRenderTargetContext Context;
	UKismetRenderingLibrary::BeginDrawCanvasToRenderTarget(World, Onto, Canvas, Full, Context);
	if (!Canvas || !Canvas->Canvas) return;
	Canvas->Canvas->SetWriteDestinationAlpha(true);
	const double K = Full.X / SheetWide, Wide = Full.X;
	for (const FRVVinyl& V : Build.Vinyl)
	{
		if (!V.Shape || (V.Shape == Words && V.Words.IsEmpty())) continue;
		const FLinearColor Ink = RVLivery::Colour(Inks()[FMath::Clamp(V.Ink, 0, Inks().Num() - 1)].Hex);
		const double R = 8 * FMath::Pow(1.25, V.Size), Long = FMath::Pow(1.16, V.Stretch), Turn = FMath::DegreesToRadians(V.Turn * 15.0), C = FMath::Cos(Turn), S = FMath::Sin(Turn);
		for (int32 Panel = 0; Panel < 3; ++Panel)
		{
			const bool bTop = Panel == 2;
			if (V.Place == 3 ? !bTop : bTop || (V.Place == 1 && Panel == 1) || (V.Place == 2 && Panel == 0)) continue;
			const double Y0 = Panel * SideTall * K, Tall = (bTop ? TopTall : SideTall) * K;
			const double Kx = Wide / (2 * Body.X), Ky = Tall / (bTop ? 2 * Body.Y : Body.Z);
			// On the left side the nose is on the left of the sheet, so that words read the right way round.
			const double Way = Panel == 0 ? -1 : 1;
			const FVector2D Mid(Wide / 2 + Way * V.Along / 16.0 * Body.X * .95 * Kx, Y0 + Tall * ((bTop ? .5 : .54) - V.Height * .055));
			const FBox2D Room(FVector2D(0, Y0), FVector2D(Wide, Y0 + Tall));
			auto Put = [&](double X, double Y) { const double A = X * C - Y * S, B = X * S + Y * C; return FVector2D(A * Kx * Way, -B * Ky); };
			if (V.Shape != Words)
			{
				FPen G;
				Draw(V.Shape, G);
				TArray<FCanvasUVTri> Tris;
				for (int32 i = 0; i + 2 < G.T.Num(); i += 3)
				{
					FVector2D T[3];
					for (int32 j = 0; j < 3; ++j) T[j] = Mid + Put(G.T[i + j].X * R * Long, G.T[i + j].Y * R);
					Clip(Tris, T, Room, Ink);
				}
				if (Tris.Num() == 0) continue;
				FCanvasTriangleItem Item(Tris, GWhiteTexture);
				Item.BlendMode = SE_BLEND_AlphaBlend;
				Canvas->DrawItem(Item);
				continue;
			}
			// Words: written once at a fixed size, then laid down by the canvas's own transform.
			constexpr float Points = 96;
			FCanvasTextItem Item(FVector2D::ZeroVector, FText::FromString(V.Words), FSlateFontInfo(Face, Points), Ink);
			Item.Font = Font;
			Item.bCentreX = Item.bCentreY = true;
			const double HalfWide = V.Words.Len() * Points * .42, HalfTall = Points * .62;
			double Scale = R * .62 / HalfTall;
			// The way one step to the right and one step down on the paper go on the sheet.
			auto Step = [&](double X, double Y) { return bTop ? Put(Y, X * Long) : Way < 0 ? Put(-X * Long, -Y) : Put(X * Long, -Y); };
			const FVector2D A = Step(1, 0), B = Step(0, 1);
			const FVector2D Half(FMath::Abs(A.X) * HalfWide + FMath::Abs(B.X) * HalfTall, FMath::Abs(A.Y) * HalfWide + FMath::Abs(B.Y) * HalfTall);
			const double Free = FMath::Min(FMath::Min(Mid.X, Wide - Mid.X) / FMath::Max(1e-3, Half.X), FMath::Min(Mid.Y - Y0, Y0 + Tall - Mid.Y) / FMath::Max(1e-3, Half.Y));
			Scale = FMath::Min(Scale, Free);
			if (Scale <= 0) continue;
			Canvas->Canvas->PushRelativeTransform(FMatrix(FPlane(A.X * Scale, A.Y * Scale, 0, 0), FPlane(B.X * Scale, B.Y * Scale, 0, 0), FPlane(0, 0, 1, 0), FPlane(Mid.X, Mid.Y, 0, 1)));
			Canvas->DrawItem(Item);
			Canvas->Canvas->PopTransform();
		}
	}
	UKismetRenderingLibrary::EndDrawCanvasToRenderTarget(World, Context);
	Onto->UpdateResourceImmediate(false); // the smaller copies, for further away
}
