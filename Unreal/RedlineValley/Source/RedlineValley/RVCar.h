#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "RVDrive.h"
#include "RVCarModel.h"
#include "RVSynth.h"
#include "RVRadio.h"
#include "RVEffects.h"
#include "RVLink.h"
#include "RVStage.h"
#include "RVWheel.h"
#include "RVCity.h"
#include "RVSprint.h"
#include "RVCar.generated.h"

class UProceduralMeshComponent;
class UCameraComponent;
class UAudioComponent;
class USoundWaveProcedural;
class USpotLightComponent;
class UPointLightComponent;
class USceneCaptureComponent2D;
class UTextureRenderTarget2D;
class ARVWorld;
class ARVStudio;
class ARVRival;
class ARVTraffic;
class UFont;

UENUM()
enum class ERVScreen : uint8 { Title, Driving, Paused, Finished, Garage, Settings, Wardrobe, Lobby, Roads, Legends, Career, Roam };

enum class ERVRow : uint8 { Sprint, Retire, Start, Friends, Car, Garage, Driver, Settings, Quit, Resume, Restart, Menu, Option, Defaults, Back, Part, Look, Shuffle, Keep, Host, Join, Code, Ready, Leave, Nearby, Paste, Name, Road, Ghat, Board, Legend, Replay, Roam, Place,
	Mode, Network, DriftRace, CleanRace, Career, Daily, Contract, Condition, Info, NewCar, UsedCar, Repair, Service, FixAll, Grow, Sell, Special, Paintwork };
struct FRVMenuRow
{
	ERVRow Id;
	FString Label, Value;
	int32 Index = 0;      // which option, garage part or piece of clothing
	const TCHAR* Icon = nullptr;
	float Part = -1;      // 0..1 for a slider
	FString Help;
	bool bPlain = false;  // the value is only shown, not stepped through
	bool bSwatch = false;
	FLinearColor Swatch = FLinearColor::White;
};
// What the mouse can press, recorded by the HUD as it draws.
enum class ERVHit : uint8 { Row, Less, More, Slide, Tab, Accept, Cancel, Factory, Whole, Credit, Pin, ClearGPS, Travel };
// The people behind the game, and where to find them.
struct FRVCredit { const TCHAR* Role; const TCHAR* Name; const TCHAR* Link; };
extern const FRVCredit RVCredits[3];
struct FRVHit { FBox2D Area; ERVHit Kind; int32 Index = 0; };

// Somebody else in the race: a friend, or one of the ghat board.
struct FRVRacer
{
	int32 Id = 0;
	FString Name;
	FRVMoment At;
	double Time = 0;   // their finishing time, 0 while driving
	ARVRival* Car = nullptr;
	bool bGone = false; // left before the end
};
// The scene before a race against a legend, in seconds: the car, the driver, both cars.
namespace RVIntro { constexpr double Driver = 4.2, Both = 8.4, Long = 11.2; }
// A line of the race order, first place first.
struct FRVStanding { FString Name; double S = 0, Time = 0; bool bMe = false, bGone = false; };

// A drift in progress and the line shown when it is banked.
struct FRVScore
{
	double Points = 0, Chain = 1, Quiet = 9, Slide = 0, Clean = 0, Until = 0;
	int32 Side = 0, Flips = 0;
	FString Head, Tail;
	bool bGood = true;
};

// The player's car: runs the drive.mjs model at 120 Hz, owns the cameras, lights and sound,
// and drives the title screen / pause / finish flow.
UCLASS()
class REDLINEVALLEY_API ARVCar : public APawn
{
	GENERATED_BODY()

public:
	ARVCar();
	FRVStage Stage;
	FRVWheel USB;
	bool bReplay=false, bFrozen=false;
	int32 FilmView=0;
	double FilmTime=0;
	void Watch();
	void StopFilm();
	void FilmTick(float Dt);
	void UpdateGhost(float Dt);
	void UpdateMirrors(float Dt);
	void PanelDamage();
	void StartSolo();
	// Free roam: the town with no clock and no finish. Which place it began at, -1 when not roaming.
	FRVSprint Sprint, Chasers[2];
	FRVSprint& Runner(int32 I){return I ? Chasers[I-1] : Sprint;}
	int32 Opponents=3, SprintPlace=1, FrontRunner=0;
	double WinningTime=0;
	void PackTick(float Dt);
	bool bSprintPicker=false, bReturnTrip=false;
	int32 LocalDriver=-1,LocalTown=-1,Dressed=-1;
	void StartSprint(int32 Road,bool Down,int32 Driver);
	void StopSprint();
	void SprintTick(float Dt);
	void SprintOffer(int32& Road,bool& Down) const;
	void SprintFinish();
	bool bRacePicker = false, bNetwork = false;
	int32 Challenge = 0; // 1 drift, 2 clean sprint
	int32 DriftGoal() const;
	void Junction(bool bArrival, bool bReverse = false);
	int32 Roam = -1;
	static constexpr int32 PassDrive = 100;
	bool Roaming() const { return Roam >= 0; }
	void OpenRoam();
	FRVNavigator GPS;
	int32 NavTown=-1, NavSite=0, AtlasTown=-1;
	TArray<uint8> CityPCM;
	int32 SpeechAt=0, SpeechEnd=0, Chatter=0;
	float SpeechGain=0;
	double StreetWait=0, BellTime=8;
	void TownAudio(float Dt,bool bLive);
	FVector2D MapMid{}, MapCentre{};
	double MapScale=1;
	bool bGPSMap=false;
	void Navigate(double S, const FString& Label);
	void Travel(int32 Dest);
	void StartRoam(int32 Place);
	int32 NearestPlace(double& Metres) const;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	const FRVCarState& State() const { return P; }
	ERVScreen Screen = ERVScreen::Title;
	bool bInside = false;
	int32 ViewMode = 0; // RVOpt::ChaseNear and so on
	void SetView(int32 Mode);
	// Lists of rows: the menus, settings, garage, wardrobe and lobby all work the same way.
	TArray<FString> TabNames() const;
	int32 TabNow() const { return Screen == ERVScreen::Garage ? GarageTab : Screen == ERVScreen::Settings ? SettingsTab : Screen == ERVScreen::Wardrobe ? LookTab : Screen == ERVScreen::Career ? CareerTab : 0; }
	int32 RowNow() const { return Screen == ERVScreen::Garage ? GarageRow : MenuIndex; }
	TArray<FRVHit> Hits; // in pixels, filled by the HUD
	FVector2D Pointer() const { return MouseWas; }
	int32 SettingsTab = 0, LookTab = 0;
	int32 Option(int32 Id) const;
	void SetOption(int32 Id, int32 Value);
	void ApplyOptions();
	bool Changed() const; // in the garage: something is not fitted yet
	FString TimeName() const;
	FString GraphicsName() const;
	void SetGraphics(int32 Level, bool bSave = true); // 0 low, 1 medium, 2 high, 3 ultra
	FString LoadError;
	double FinishedAt = 0;
	double MenuTime = 0;
	const FRVDriver& Driving() const { return Hands; }
	bool bShowFps = false;
	float Fps = 0;
	bool bHideHud = false;
	int32 MenuIndex = 0;
	TArray<FRVMenuRow> MenuRows() const;
	// The garage and the player's money.
	FRVProfile Profile;
	FRVScore Score;
	int32 Earned = 0; // on this drive
	// Career (RVCarCareer.cpp).
	TArray<FRVPay> Slip;      // what this drive has paid
	int32 EarnedRep = 0, LevelUp = 0, CareerTab = 0;
	int32 CleanRun = 0, DriftSum = 0; // clean kilometres in a row and drift points of this drive
	bool Pays() const;
	bool bDeal = false;       // the car on show belongs to the dealer
	FRVWear DealWear;
	int32 GarageTab = 0, GarageRow = 0;
	int32 VinylLayer = 0;     // the one being changed
	bool bTyping = false;
	FRVBuild Draft; // what is being tried on
	const FRVCarSpec& Spec() const { return FRVFleet::Get().Car(CarIndex); }
	int32 CarNumber() const { return CarIndex; }
	TArray<int32> TabRows() const;
	// The direction the chase camera looks, for the map.
	double ViewHeading() const { return Heading; }
	// Racing a friend.
	FRVLink Link;
	bool Racing() const { return GoAt > 0; }
	// The ghat board (RVCarLegends.cpp).
	int32 Foe = -1;                 // who is being raced, -1 for nobody
	bool bClimbed = false;          // the last race took a place
	int32 PlaceBefore = 13;
	TArray<FRVRacer> Field;         // everybody else on the road
	TArray<FRVStanding> Standings() const;
	int32 Placed() const;           // the player's own place, 1 for the leader
	int32 WonGift = 0;              // the part this race brought, 0 for none
	// The scene before a race against a legend, and what they say on the way.
	double IntroAt = 0;
	bool InIntro() const { return IntroAt > 0 && Now() < IntroAt + RVIntro::Long; }
	const TCHAR* Taunted = nullptr; double TauntAt = -99;
	int32 Place() const;            // the player's own, 13 for a newcomer
	bool MayRace(int32 Legend) const;
	bool OnTitle() const { return Screen == ERVScreen::Title || Screen == ERVScreen::Lobby || Screen == ERVScreen::Roads || Screen == ERVScreen::Legends || Screen == ERVScreen::Career || (Screen == ERVScreen::Roam && RoamFrom == ERVScreen::Title) || (Screen == ERVScreen::Settings && Behind == ERVScreen::Title); }
	ARVTraffic* Traffic() const;
	double PitRest = 0; bool bInWater = false; // hazards
	int32 HazardSet = 1;
	double GoAt = 0, MyTime = 0, FriendTime = 0; // when the race starts, and both results
	double Now() const { return FPlatformTime::Seconds(); }
	bool bReady = false;
	// The loading curtain: it closes, the work is done behind it, and it opens again.
	void Through(const FString& Title, TFunction<void()> Do);
	// Another road: the old one is taken down and the new one built behind the curtain, then Do runs.
	bool bReverseSpawn = false;
	void OpenRoad(int32 Ghat, bool bDown, TFunction<void()> Do, bool bLoop = false);
	FString CoverStep;     // what is being done now, when it takes several steps
	float CoverPart = 0;
	int32 WantGhat = 0; bool bWantDown = false; // the choice on the road screen
	double BestHere() const;
	void Curtain(double& Closed, double& Opened) const; // both 0..1
	bool Covered() const { return CoverFrom >= 0 && (CoverDone < 0 || Now() < CoverDone + .5); }
	FString CoverText;
	int32 CoverPicture = 0;
	FRVMoment Friend;
	UPROPERTY() TObjectPtr<ARVRival> Rival;
	FString FriendName() const;
	FString LobbyText() const;
	FString TypedText() const { return Typed; }
	void PaintPlate(class UTextureRenderTarget2D* View, const FString& Text);
	FString Notice;
	double NoticeUntil = 0;

	UPROPERTY(VisibleAnywhere) TObjectPtr<USceneComponent> Root;
	UPROPERTY(VisibleAnywhere) TObjectPtr<USceneComponent> Shell;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Body;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> DoorMirrors;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Seats;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Shade; // the dark patch under the car
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Cabin;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Rim;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Gauges;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> NeedleSpeed;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> NeedleRpm;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Driver;     // the body, bent every frame
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> DriverHead;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Spray;      // thrown up by the wheels
	UPROPERTY(VisibleAnywhere) TObjectPtr<UProceduralMeshComponent> Screenwash; // drops on the windscreen
	UPROPERTY(VisibleAnywhere) TArray<TObjectPtr<UProceduralMeshComponent>> Wipers;
	UPROPERTY(VisibleAnywhere) TMap<FString, TObjectPtr<UProceduralMeshComponent>> Moving; // lid, pedals, engine and so on, by name
	// Four turning wheels, then the four hubs that only steer.
	UPROPERTY(VisibleAnywhere) TArray<TObjectPtr<UProceduralMeshComponent>> Wheels;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> ChaseCamera;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> CockpitCamera;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UAudioComponent> Audio;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UAudioComponent> RadioAudio;
	FRVRadio Radio;
	UPROPERTY() TObjectPtr<ARVEffects> Effects;
	void UpdateEffects(float Dt);
	double RadioShown = -99; // when the dial was last turned
	void TurnDial(int32 Step);
	UPROPERTY(VisibleAnywhere) TObjectPtr<USpotLightComponent> HeadLeft;
	UPROPERTY(VisibleAnywhere) TObjectPtr<USpotLightComponent> HeadRight;

	UPROPERTY(VisibleAnywhere) TObjectPtr<UPointLightComponent> CabinLight;
	UPROPERTY(VisibleAnywhere) TArray<TObjectPtr<USceneCaptureComponent2D>> Mirrors; // centre, driver's side
	UPROPERTY() TArray<TObjectPtr<UTextureRenderTarget2D>> MirrorViews;

private:
	UPROPERTY() TObjectPtr<ARVRival> GhostCar;
	double MirrorDue[2]={}, MirrorCost=.012;
	int32 MirrorPreset=-1;
	FRVCarState BeforeFilm;
	int32 SavedView=0;
	double DentSeen[4]={};
	TArray<TArray<FVector>> FactoryBody;
	int32 Drives = 0, TestTraffic = -1, TestHazards = -1;
	void PlaceHazards(int32 Set, bool bOrder = false);
	void UpdateTraffic(float Dt);
	TFunction<void()> CoverDo;
	TArray<TPair<FString, TFunction<void()>>> CoverMore;
	int32 CoverSteps = 0;
	void OpenRoads();
	static FRVMoment Moment(const FRVCarState& P);
	void NeedRival();
	void PaintRivalPlates();
	ARVRival* Other(int32 Slot);
	void HideOthers();
	void IntroView();
	void EndIntro();
	void Taunt(int32 Kind);
	void UpdateTaunts(float Dt);
	bool bIntroOn = false, bLeading = false;
	double TauntNext = 0, TauntWas[9] = {}, TailFor = 0, FoePit = 0;
	int32 TauntHits = 0;
	UPROPERTY() TArray<TObjectPtr<ARVRival>> Cars; // the other cars; the first is Rival too
	int32 WornCard[5] = {0, 0, 0, 0, 0};
	FVector2D GridSpot(int32 Slot, int32 Num) const; // metres past the line, and across the road
	FVector2D MySpot = FVector2D(0, 2.15);
	void OpenLegends();
	void ShowLegend(float Dt);
	void RaceLegend(int32 I);
	void StartLegend(int32 I, bool bIntro = false);
	void LeaveLegend();
	void UpdateLegend(float Dt);
	void JudgeLegend();
	int32 ShownLegend = -1, LegendWas = -1;
	double LegendSince = 0, FoeAcc = 0, FoeStill = 0, FoeBase = 1;
	bool bLegendShown = false;
	FRVCarState FoeP;
	RVDrive::FBot Bot;
	void Touch(FRVCarState& Me, const FRVCarSpec& A, const FRVMoment& Them, const FRVCarSpec& B, double Dt, double& Closing) const;
	ERVScreen RoadsFrom = ERVScreen::Title, RoamFrom = ERVScreen::Title;
	int32 RoamRow = 0; // the row that was marked last
	double CoverFrom = -1, CoverDone = -1;
	int32 CoverFrames = 0;
	FString MenuTest; // testing: -rvmenus=<folder> goes through the menus and pictures the curtain
	int32 MenuStep = 0;
	int32 Graphics = 2;
	ERVScreen Behind = ERVScreen::Title; // where the settings were opened from
	FVector2D MouseWas = FVector2D(-1, -1);
	bool bCursor = false, bSliding = false;
	int32 SlideRow = -1;
	TArray<FIntPoint> Sizes; // screen sizes to choose from
	TArray<FString> OptionChoices(int32 Id) const;
	void MouseKeys(class APlayerController* PC);
	void TypeKeys(class APlayerController* PC);
	void PickTab(int32 I);
	void PickRow(int32 I);
	void StepPart(int32 Row, int32 Step);
	void SetPart(int32 Row, int32 Value);
	void OpenSettings();
	void CloseSettings();
	void OpenWardrobe();
	void WardrobeView(float Dt);
	void ShuffleLook();
	void StepLook(int32 Id, int32 Step);
	TMap<FString, int32> LookBefore;
	TArray<double> LookPose;
	void CloseWardrobe(bool bKeep);
	void OpenLobby();
	void LeaveLobby();
	void LobbyRow(const FRVMenuRow& Row, int32 Step);
	void UpdateLink(float Dt);
	void StartRace();
	void MeetFriend(double Dt);
	int32 RaceSeen = 0;
	double RaceFrom = 0; // when the cars were put on the line
	double TouchedAt = 0;
	FRVSynth FieldSynth[5];
	struct FLinkBot;
	TArray<TSharedPtr<FLinkBot>> LinkBots; // test drivers who join over the real network
	void LinkTests();
	FString LinkSeen;
	void Back();
	void Resume();
	void FitPart(int32 Row);
	int32 FirstLevel() const;
	float BaseScale() const;
	void ReadScreen();
	void ApplyScreen();
	int32 WantMode = 1, BehindRow = 0;
	FIntPoint WantSize = FIntPoint(1920, 1080);
	double ScreenChangeAt = 0;
	bool bOrbiting = false;
	FBox2D SlideBox;
	float DrawScale = 80, SlowFor = 0, FastFor = 0;
	bool bSteady = true;
	void HoldFrameRate(float DeltaSeconds);
	FRVCarState P;
	FRVCarModel Model;
	FRVDriver Hands;
	FVector SpringAngle=FVector::ZeroVector, SpringRate=FVector::ZeroVector;
	struct FGridAI { FRVCarState State; RVDrive::FBot Mind; double Acc=0, Still=0, Pit=0; };
	FGridAI OnlineAI[2];
	void DriveRivals(double Seconds,float Dt);
	FRVFigure Person;
	UPROPERTY() TArray<TObjectPtr<UObject>> PersonKept;
	void DressDriver();
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SprayMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> DropsMat;
	double DropWay = 1, DropFlow = 0, WipePhase = 0, WipeStill = 0;
	void BuildRainParts();
	void UpdateRain(float Dt);
	int32 TestCredit = -1; // clicks this credit once, in tests
	bool bGlance = false, bTestGlance = false, bTestHands = false, bTestFit = false; // the tests hold a movement half-way
	double Glance = 0, FreeYaw = 0, FreePitch = 0; // looking down at the pedals, or around with the mouse
	FVector2D FreeWas = FVector2D(-1, -1);
	FRVSynth Synth;
	UPROPERTY() TObjectPtr<USoundWaveProcedural> Wave;
	UPROPERTY() TObjectPtr<USoundWaveProcedural> RadioWave;
	double RadioLevel = 0;
	double FxTime = 0;
	bool bTestFire = false;
	double TestPool = 0, TestAir = 0;
	FVector TestSee = FVector::ZeroVector; // x, z and how far off
	float FallsNear = 0;
	FString SongSeen;
	void UpdateRadio(float Dt);
	UPROPERTY() TArray<TObjectPtr<UObject>> Kept; // the model's textures and materials
	TWeakObjectPtr<ARVWorld> World;
	double Acc = 0, Heading = 0, Shake = 0, FpsTime = 0;
	// Camera feel, eased like main.mjs.
	double LookTurn = 0, Rush = 0, Lean = 0, KickView = 0, Nod = 0, Bank = 0;
	FString ShownGear;
	int32 FpsFrames = 0, SeenImpacts = 0;
	UPROPERTY() TObjectPtr<class UNiagaraSystem> ImpactFX;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> HotDiscs;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> RotorGlow;
	int32 TurnSignal = 0;
	float Grime = 0, GrimeShown = -1, LastHeat = -1;
	double SparkAfter = 0;

public:
	bool bWantManual = false;
	double BonnetHeight = 1;

private:

	int32 CarIndex = 0;
	FRVTune Tune;
	FRVBuild Worn; // what the model shows
	UPROPERTY() TObjectPtr<ARVStudio> Studio;
	UPROPERTY() TObjectPtr<UTextureRenderTarget2D> PlateView;
	UPROPERTY() TObjectPtr<UFont> PlateFont;
	TSharedPtr<const struct FCompositeFont> PlateFace;
	UPROPERTY() TObjectPtr<UTextureRenderTarget2D> VinylView;
	int32 PlateDraws = 0;
	bool bLiveLens = false, bWholeCar = false, bSlide = false;
	FString View, Typed;
	TArray<double> From, To, Pose;
	double Swing = 1, Orbit = 0, RevRpm = 910, RevGas = 0;

	static double TitleS();
	static double WideFov(double VerticalDeg);
	FRVCarParts PartList() const;
	void LoadCar(int32 Index, const FRVBuild* With = nullptr);
	void DressCar(const FRVBuild& Build);
	FColor* BeamColour(const FRVBuild& Build) const;
	void DrawPlate();
	void PickCar(int32 Step);
	int32 ActiveRow() const;
	void OpenGarage();
	void CloseGarage(bool bFit);
	void Look();
	void GarageView(float Dt);
	void PoseWheel(int32 I);
	double Pulse() const;
	void OpenWorks();
	void WorksVisuals(float Dt, bool bShow);
	double Fit = 1, RotorTurn = 0; // the swap of a part, 0..1
	bool bSwapping = false;
	int32 FitRow = -1;
	int32 Earn(double Amount, const FString& Label);
	void Gain(int32 Rep);
	void Work(RVCareer::EGoal Goal, double Amount);
	void JudgeDaily(bool bOver);
	void Wound();
	void OpenBooks();
	void BookDrive();
	void PayFinish(bool bRecord);
	void SwitchMode();
	static TArray<FString> CareerTabs();
	void OpenCareer(int32 Tab = 0);
	void LeaveCareer();
	void ShowOwn();
	void ShowDeal();
	bool Sure(const FString& Key, const FString& Question);
	bool Afford(int32 Price);
	TArray<FRVMenuRow> CareerRows() const;
	void ChooseCareer(const FRVMenuRow& Row, int32 Step);
	bool bBooksOpen = false, bTestPay = false;
	double BookFrom = 0, StartDamage = 0, DealSince = 0, SureUntil = 0;
	FString DealSeen, DealWant, SureOf;
	void UpdateScore(double Dt, bool bCrash);
	void SetUp();
	void ChooseMenu(int32 Step = 0);
	void Finish();
	void SnapCamera();
	void StartDrive();
	void ToTitle();
	void Message(const FString& Text);
	FRVInput ReadInput(class APlayerController* PC) const;
	void HandleKeys(class APlayerController* PC);
	void UpdateVisuals(float Dt);
	void UpdateCamera(float Dt);
	void UpdateAudio(float Dt);
	void Shift(int32 Gear);
	void MoveLever(bool bClutch, double Dx, double Dy); // the mouse on the gear lever, in gate widths
	void LeverTest();

	// Testing from the command line: -auto drives itself, -shot= saves a picture, -bench= writes frame times.
	bool bAuto = false;
	double StartS = 0, RunTime = 0, ShotAt = 0, BenchFrom = 0, BenchFor = 0;
	FString ShotFile, BenchFile;
	bool bShotTaken = false;
	TArray<float> Frames;
	int32 BenchBlocks=0, BenchEmpty=0;
	float LastEngineVolume=-1;
	// -tour=file: one line per picture, "name metres chase|inside|title|paused|finish time-of-day seconds [console command]".
	TArray<FString> Tour;
	int32 TourAt = -1;
	double TourUntil = 0, TourSpeed = 0; // "speed=25" drives on by itself from that speed
	FString TourFolder;
	bool RunTour(float DeltaSeconds);
	void ReadTestFlags();
	void RunTests(float DeltaSeconds);
};
