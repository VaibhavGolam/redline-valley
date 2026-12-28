#include "RVCar.h"
#include "RVSettings.h"
#include "RVTrack.h"
#include "RVTraffic.h"
#include "RVRival.h"
#include "RVMesh.h"
#include "Camera/CameraComponent.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"
#include "Engine/World.h"

// The list of places, from the title or from a pause.
void ARVCar::OpenRoam()
{
	AtlasTown=-1;
	bGPSMap = Roaming() && Screen == ERVScreen::Driving;
	RoamFrom = bGPSMap || Screen == ERVScreen::Paused ? ERVScreen::Paused : ERVScreen::Title;
	Screen = ERVScreen::Roam;
	NoticeUntil = 0;
	MenuIndex = Roaming() && FRVTrack::Get().bRegion ? RVCity::NearestTown(P.S) : Roam >= 0 && Roam != PassDrive ? Roam : RoamRow;
}

void ARVCar::Navigate(double S, const FString& Label)
{
	if(!Roaming() || S < 0) return;
	GPS.Set(S,Label);
	GPS.Update(P,0);
	Screen=ERVScreen::Driving;
	MenuIndex=0;
}

void ARVCar::Travel(int32 Dest)
{
	if (FRVTrack::Get().Town > 0 && !FRVTrack::Get().bDown) Through(FRVTrack::Places()[Dest].Name, [this, Dest] { StartRoam(Dest); });
	else OpenRoad(FRVTrack::TownGhat(), false, [this, Dest] { StartRoam(Dest); });
}

void ARVCar::StartRoam(int32 Place)
{
	double S = 0; bool bBack = false;
	if (!FRVTrack::Get().Beside(Place, S, bBack)) { ToTitle(); return; }
	Roam = RoamRow = Place;
	StartS = S;
	StartDrive();
	Message(FRVTrack::Places()[Place].Name);
}

int32 ARVCar::NearestPlace(double& Metres) const
{
	int32 At = 0; Metres = 1e9;
	const TArray<FRVPlace>& All = FRVTrack::Places();
	for (int32 i = 0; i < All.Num(); ++i) if (const double D = FVector2D::Distance(FVector2D(P.X, P.Z), FVector2D(All[i].X, All[i].Z)); D < Metres) { Metres = D; At = i; }
	return At;
}

int32 ARVCar::DriftGoal() const
{
	return 100 * FMath::Max(1, FMath::RoundToInt(FRVTrack::Get().Length() / 500.));
}

void ARVCar::StartSolo()
{
	if (Roam == PassDrive) { StartDrive(); return; }
	if (Roaming()) { StartRoam(Roam); return; }
	StartS=Challenge ? 0 : FMath::Clamp(1000.*Option(RVOpt::PracticeKm),0.,FMath::Max(0.,FRVTrack::Get().Length()-300));
	StartDrive();
}

void ARVCar::EndPlay(const EEndPlayReason::Type Reason)
{
	BookDrive();
	USB.Close();
	if(GhostCar) GhostCar->Destroy();
	Super::EndPlay(Reason);
}

void ARVCar::UpdateGhost(float Dt)
{
	if(Screen!=ERVScreen::Driving || Racing() || !Option(RVOpt::Ghost) || !Stage.Best.Num() || P.Time>Stage.Best.Last().M.T)
	{
		if(GhostCar && !GhostCar->IsHidden()) GhostCar->SetActorHiddenInGame(true);
		return;
	}
	if(!GhostCar)
	{
		GhostCar=GetWorld()->SpawnActor<ARVRival>();
		if(!GhostCar) return;
		FRVCard Card;
		Card.Car=FRVFleet::Get().Car(Stage.BestCar).Id;
		Card.Build=Profile.BuildOf(Card.Car);
		Card.Look=Profile.Look;
		GhostCar->Wear(Card);
		GhostCar->Reach=0;
		GhostCar->SetActorEnableCollision(false);
		auto* Ice=RVMaterials::Make(RVMaterials::Glass(),GhostCar,FLinearColor(.015f,.4f,.64f),0,.32f,FLinearColor(.02f,.42f,.7f));
		Ice->SetScalarParameterValue(TEXT("Opacity"),.145f);
		TInlineComponentArray<UProceduralMeshComponent*> Parts(GhostCar.Get());
		for(auto* Part:Parts)
		{
			Part->SetCastShadow(false);
			Part->SetHiddenInSceneCapture(true);
			for(int32 I=0;I<Part->GetNumMaterials();++I) Part->SetMaterial(I,Ice);
		}
	}
	const FRVMoment M=FRVStage::Sample(Stage.Best,P.Time).M;
	const double Gap=FMath::Abs(P.S-M.S);
	if(Gap>210 || (Gap<3.9 && FMath::Square(P.X-M.X)+FMath::Square(P.Z-M.Z)<15.2))
	{
		if(!GhostCar->IsHidden()) GhostCar->SetActorHiddenInGame(true);
		return;
	}
	GhostCar->Show(M,Dt,nullptr,GetActorLocation());
}

void ARVCar::Watch()
{
	if(Racing() || Stage.Tape.Num()<3 || bReplay) return;
	BeforeFilm=P; SavedView=ViewMode;
	FilmTime=Screen==ERVScreen::Paused ? FMath::Max(0.,Stage.Tape.Last().M.T-15) : 0;
	bReplay=true; bFrozen=false; FilmView=0;
	SetView(RVOpt::ChaseNear);
	if(GhostCar) GhostCar->SetActorHiddenInGame(true);
	if(Traffic()) Traffic()->SetActorHiddenInGame(true);
	SnapCamera();
}

void ARVCar::StopFilm()
{
	P=BeforeFilm; bReplay=false;
	SetView(SavedView);
	if(Traffic()) Traffic()->SetActorHiddenInGame(false);
	Hands.Reset(); SnapCamera();
}

void ARVCar::FilmTick(float Dt)
{
	const double End=Stage.Tape.Last().M.T;
	if(!bFrozen) FilmTime+=Dt;
	if(FilmTime>End) FilmTime=0;
	FRVStage::Pose(FRVStage::Sample(Stage.Tape,FilmTime),P);
	Heading=P.A;
	UpdateVisuals(Dt);
	ChaseCamera->SetActive(true); CockpitCamera->SetActive(false);
	const FVector Aim=GetActorLocation()+FVector(0,0,84);
	FVector Eye;
	if(FilmView==1)
	{
		const double Anchor=FMath::Min(End,FMath::FloorToDouble(FilmTime/3.)*3.+1.65);
		const FRVMoment M=FRVStage::Sample(Stage.Tape,Anchor).M;
		const FRVTrack& T=FRVTrack::Get();
		const FVector2D C=T.At(M.S);
		const double Angle=T.Angle(M.S);
		Eye=RV::ToUE(C.X+4.1*FMath::Cos(Angle),M.Y+2.46,C.Y-4.1*FMath::Sin(Angle));
	}
	else
	{
		const double Angle=P.A+(FilmView==2?.53*FilmTime:UE_PI+.23*FMath::Sin(.7*FilmTime));
		// Lift the orbit and tighten its radius where the eye would cross a roadside wall.
		const FRVTrack& Route=FRVTrack::Get();
		const double RoadAngle=Route.Angle(P.S);
		const FVector2D Mid=Route.At(P.S);
		const double Across=(P.X-Mid.X)*FMath::Cos(RoadAngle)-(P.Z-Mid.Y)*FMath::Sin(RoadAngle);
		const double Offset=Across+6.9*FMath::Sin(Angle-RoadAngle);
		const double Guard=FilmView==2?RV::Smoothstep(3.2,8.2,FMath::Abs(Offset)):0.;
		const double Distance=FilmView==2?6.9-1.54*Guard:7.9;
		const double Height=FilmView==2?2.9+2.85*Guard:1.76;
		Eye=RV::ToUE(P.X+Distance*FMath::Sin(Angle),P.Y+Height+Distance*P.Slope*FMath::Cos(Angle-P.A),P.Z+Distance*FMath::Cos(Angle));
	}
	ChaseCamera->SetWorldLocationAndRotation(Eye,(Aim-Eye).Rotation());
	ChaseCamera->SetFieldOfView(FilmView==1?float(FMath::Clamp(89000./FVector::Distance(Eye,Aim),31.,102.)):68.f);
	UpdateRain(bFrozen?0:Dt); UpdateAudio(Dt);
}

void ARVCar::UpdateMirrors(float Dt)
{
	if(!bInside || !Option(RVOpt::Mirrors) || Screen!=ERVScreen::Driving || MirrorViews.Num()!=2) return;
	const int32 Preset=Option(RVOpt::MirrorDetail);
	if(Preset!=MirrorPreset)
	{
		MirrorPreset=Preset;
		const int32 Widths[]={320,480,704};
		for(int32 I=0;I<2;++I)
		{
			const int32 Width=I?Widths[Preset]/2:Widths[Preset];
			MirrorViews[I]->ResizeTarget(Width,Widths[Preset]/4);
			auto* Cam=Mirrors[I].Get();
			Cam->MaxViewDistanceOverride=Preset==0?12500.f:Preset==1?24500.f:55000.f;
			Cam->LODDistanceFactor=Preset==0?5.f:Preset==1?3.5f:2.5f;
			Cam->ShowFlags.SetDynamicShadows(Preset==2);
			Cam->ShowFlags.SetVolumetricFog(false);
			Cam->ShowFlags.SetTranslucency(Preset>0);
			MirrorDue[I]=0;
		}
	}
	MirrorCost=RV::Follow(MirrorCost,Dt,3,Dt);
	const double Hz[]={FMath::Clamp(.23/FMath::Max(.001,MirrorCost),9.,24.),12.,24.,40.};
	const double Rate=Hz[Option(RVOpt::MirrorRate)];
	const double Time=Now();
	// Start the door mirror halfway between centre captures. Keep the
	// phase when a frame is late instead of catching up in bursts.
	if(MirrorDue[0]==0 && MirrorDue[1]==0)
	{
		MirrorDue[0]=Time;
		MirrorDue[1]=Time+.5/Rate;
	}
	const int32 Index=MirrorDue[0]<=MirrorDue[1]?0:1;
	if(Time>=MirrorDue[Index])
	{
		Mirrors[Index]->CaptureSceneDeferred();
		const double Period=(Index?2.:1.)/Rate;
		MirrorDue[Index]+=Period;
		if(MirrorDue[Index]<Time+Period*.5) MirrorDue[Index]=Time+Period;
		MirrorDue[1-Index]=FMath::Max(MirrorDue[1-Index],Time+.32/Rate);
	}
}

void ARVCar::PanelDamage()
{
	bool bDirty=false, bBent=false;
	for(int32 I=0;I<4;++I)
	{
		bDirty|=DentSeen[I]!=P.Dents[I];
		bBent|=P.Dents[I]>.001;
		DentSeen[I]=P.Dents[I];
	}
	if(!bDirty || (!bBent && FactoryBody.IsEmpty())) return;
	// Derive each corner from its factory vertices. Undoing a hit in a replay cannot compound damage.
	FactoryBody.SetNum(Body->GetNumSections());
	for(int32 I=0;I<Body->GetNumSections();++I)
	{
		FProcMeshSection* Section=Body->GetProcMeshSection(I);
		if(!Section || !Section->ProcVertexBuffer.Num()) continue;
		if(auto* Mat=Cast<UMaterialInstanceDynamic>(Body->GetMaterial(I)))
		{
			if(Mat->Parent==RVMaterials::Paint())
			{
				Mat->SetVectorParameterValue(TEXT("RightDamage"),FLinearColor(P.Dents[0],P.Dents[1],0));
				Mat->SetVectorParameterValue(TEXT("LeftDamage"),FLinearColor(P.Dents[2],P.Dents[3],0));
			}
		}
		TArray<FVector>& Original=FactoryBody[I];
		if(!Original.Num()) for(const auto& V:Section->ProcVertexBuffer) Original.Add(V.Position);
		TArray<FVector> Changed=Original;
		for(FVector& V:Changed)
		{
			const double Right=RV::Smoothstep(-60,60,V.Y);
			const int32 End=V.X>0?1:0;
			const double Impact=FMath::Lerp(P.Dents[End+2],P.Dents[End],Right)*RV::Smoothstep(.28,1,FMath::Abs(V.X)/(Spec().Length*100))*(1-RV::Smoothstep(73,113,V.Z));
			V.X-=FMath::Sign(V.X)*Impact*(10+2.5*FMath::Sin(V.Z*.19));
			V.Y*=1-.054*Impact;
			V.Z+=Impact*(2.7*FMath::Sin(V.Y*.13)-1.7);
		}
		Body->UpdateMeshSection(I,Changed,TArray<FVector>(),TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>());
	}
}
