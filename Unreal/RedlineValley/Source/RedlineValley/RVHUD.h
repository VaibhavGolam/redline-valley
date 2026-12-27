#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "Fonts/SlateFontInfo.h"
#include "RVHUD.generated.h"

class UTexture2D;
enum class ERVHit : uint8;

// Title menu, driving display (speedometer, gear, map, stage), pause and finish screens.
// Everything scales from a 1080-line layout and uses real fonts, so text stays sharp.
UCLASS()
class REDLINEVALLEY_API ARVHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void BeginPlay() override;
	virtual void DrawHUD() override;

private:
	enum class EFace : uint8 { Heavy, Bold, Medium };
	enum class EAlign : uint8 { Left, Centre, Right };

	UPROPERTY() TMap<FString, TObjectPtr<UTexture2D>> Art;
	TSharedPtr<const FCompositeFont> Fonts[3];
	UPROPERTY() TObjectPtr<class UFont> Runtime; // tells the canvas to draw with scalable fonts
	TArray<TArray<FVector2D>> Lanes; // the side streets of a town
	TArray<FVector2D> Road; // the route for the map, every 12 m (game x, z)
	float U = 1; // UI scale

	FSlateFontInfo Font(EFace Face, float Pixels) const;
	FVector2D Measure(const FString& S, EFace Face, float Size) const;
	// Sizes and positions are in 1080-line units. Returns the width drawn.
	float Text(const FString& S, float X, float Y, float Size, const FLinearColor& Color, EFace Face = EFace::Bold, EAlign Align = EAlign::Left, bool bShadow = false);
	void Fill(float X, float Y, float W, float H, const FLinearColor& Color);
	void Rounded(float X, float Y, float W, float H, const FLinearColor& Color);
	void Picture(const TCHAR* Name, float X, float Y, float W, float H, const FLinearColor& Tint = FLinearColor::White, float Turn = 0);
	void Keys(const TArray<TPair<FString, FString>>& List, float CentreX, float Y);

	// A slanted bar: the ends keep their shape, the middle stretches.
	void Slab(float X, float Y, float W, float H, const FLinearColor& Color);
	// Text on as many lines as it needs. Returns the y below it.
	float Wrap(const FString& S, float X, float Y, float Wide, float Size, const FLinearColor& Color);
	void Press(float X, float Y, float W, float H, ERVHit Kind, int32 Index = 0); // the mouse can press here
	bool Under(float X, float Y, float W, float H) const; // the pointer is here
	float List(float X, float Y, float Wide, float Tall, bool bBig, int32 Most = 99); // the current rows, at most so many at a time; returns the y below them
	float Tabs(float X, float Y, float Wide);
	void Heading(const FString& Kicker, const FString& Title, float X, float Y);
	void Button(const FString& Label, const FString& Key, float X, float Y, float Wide, const FLinearColor& Color, ERVHit Kind);

	float W() const;
	float H() const;
	UPROPERTY() TObjectPtr<class ARVCar> Car;
	void DrawTitle();
	void DrawDriving();
	void DrawGauge();
	void DrawMap();
	void DrawGate(float X, float Y);
	void DrawFps(float X, float Y, float Wide);
	void DrawSide(const FString& Kicker, const FString& Title);
	void DrawSettings();
	void DrawGarage();
	void DrawRatios(float X, float Y, float Wide, float Tall, const struct FRVTune& T);
	void DrawWardrobe();
	void DrawLobby();
	void DrawRoads();
	void DrawRoam();
	void DrawPhone();
	void DrawLegends();
	int32 RoadSeen = 0;
	void DrawRace();
	void DrawHazard();
	void DrawIntro();
	void DrawPrize();
	void DrawResults();
	void DrawWarning(float X, float Y, float Size, const FLinearColor& Color);
	void DrawRadio();
	void DrawCurtain();
	void DrawCar(float X, float Y);
	void DrawCareer();
	void DrawSlip(float X, float Y); // what the drive has paid
	int32 ListTop = 0;
	void Coins(float Right, float Y);
	void Bar(const FString& Label, const FString& Value, float Part, float X, float Y, float Wide);
};