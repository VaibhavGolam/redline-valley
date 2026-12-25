// "-rvpeople=<poses.json> -rvpeopleout=<file>": bends the driver figure into the asked poses and writes the shapes
// down for Unreal/tools/export-traffic.mjs. Only used while building the game's data.
#include "GameFramework/Actor.h"
#include "RVDriver.h"
#include "RVPack.h"
#include "ProceduralMeshComponent.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

bool RVDumpPeople(AActor* Owner)
{
	FString From, To, Text;
	if (!FParse::Value(FCommandLine::Get(), TEXT("rvpeople="), From) || !FParse::Value(FCommandLine::Get(), TEXT("rvpeopleout="), To)) return false;
	TSharedPtr<FJsonObject> Root;
	if (!FFileHelper::LoadFileToString(Text, *From) || !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Root)) { UE_LOG(LogTemp, Error, TEXT("Redline: cannot read %s"), *From); return false; }
	UProceduralMeshComponent* Body = NewObject<UProceduralMeshComponent>(Owner);
	UProceduralMeshComponent* Head = NewObject<UProceduralMeshComponent>(Owner);
	Body->RegisterComponent(); Head->RegisterComponent();
	TArray<uint8> Out;
	auto Put = [&](const void* Data, int64 Size) { Out.Append(static_cast<const uint8*>(Data), Size); };
	auto Int = [&](int32 V) { Put(&V, 4); };
	int32 Count = 0;
	for (const auto& E : Root->Values)
	{
		const RVPack::FObj& O = E.Value->AsObject();
		TMap<FString, int32> Look;
		for (const auto& L : O->GetObjectField(TEXT("look"))->Values) Look.Add(FString(L.Key), int32(L.Value->AsNumber()));
		FRVPose Pose;
		auto Num = [&](const RVPack::FObj& From2, const TCHAR* Name, double Or) { double V = Or; From2->TryGetNumberField(Name, V); return V; };
		const RVPack::FObj* Seat;
		if (O->TryGetObjectField(TEXT("seat"), Seat))
		{
			FRVSeat S;
			S.bCabin = false;
			S.Hip = RVPack::Point((*Seat)->GetArrayField(TEXT("hip"))); S.Wheel = RVPack::Point((*Seat)->GetArrayField(TEXT("wheel")));
			S.Lean = Num(*Seat, TEXT("lean"), 0); S.Curl = S.Lean * .45; S.Floor = Num(*Seat, TEXT("low"), .3);
			S.Elbow = .55; S.Tilt = .36; S.Radius = .172;
			Pose = FRVDriver().PoseIn(S);
		}
		else
		{
			Pose.Hip = RVPack::Point(O->GetArrayField(TEXT("hip")));
			Pose.Lean = Num(O, TEXT("lean"), 0); Pose.Curl = Num(O, TEXT("curl"), 0); Pose.Knee = Num(O, TEXT("knee"), .12); Pose.Yaw = Num(O, TEXT("yaw"), 0); Pose.Nod = Num(O, TEXT("nod"), 0);
			Pose.bHands = Pose.bFeet = true;
			for (int32 i = 0; i < 2; ++i)
			{
				Pose.Foot[i] = RVPack::Point(O->GetArrayField(TEXT("feet"))[i]->AsArray());
				Pose.FootPitch[i] = O->GetArrayField(TEXT("pitch"))[i]->AsNumber();
				const RVPack::FObj& H = O->GetArrayField(TEXT("hands"))[i]->AsObject();
				Pose.Hand[i].At = RVPack::Point(H->GetArrayField(TEXT("at")));
				Pose.Hand[i].Turn = FRVFigure::Clasp(i ? -1 : 1, RVPack::Point(H->GetArrayField(TEXT("thumb"))), RVPack::Point(H->GetArrayField(TEXT("fingers"))), RVPack::Point(H->GetArrayField(TEXT("palm"))));
				Pose.Hand[i].Open = Num(H, TEXT("open"), 0);
			}
		}
		FRVFigure Figure;
		Figure.Wear(Look, Owner, Body, Head);
		Figure.Pose(Pose, true);

		TArray<FVector3f> V, N;
		TArray<FColor> C;
		TArray<FVector2f> Shine;
		TArray<uint32> T;
		auto Web = [](const FVector& P, double K) { return FVector3f(-P.Y * K, P.Z * K, P.X * K); };
		for (UProceduralMeshComponent* M : {Body, Head})
		{
			const FTransform At = M == Head ? Head->GetRelativeTransform() : FTransform::Identity;
			for (int32 s = 0; s < 4; ++s) // no open palms, lashes or lenses
			{
				if (M == Body && s == 2) continue;
				const FProcMeshSection* S = M->GetProcMeshSection(s);
				if (!S) continue;
				const uint32 Base = V.Num();
				for (const FProcMeshVertex& P : S->ProcVertexBuffer) { V.Add(Web(At.TransformPosition(P.Position), .01)); N.Add(Web(At.TransformVectorNoScale(P.Normal), 1)); C.Add(P.Color); Shine.Add(FVector2f(P.UV1)); }
				for (const uint32 I : S->ProcIndexBuffer) T.Add(Base + I);
			}
		}
		const FTCHARToUTF8 Name(*FString(E.Key));
		Int(Name.Length()); Put(Name.Get(), Name.Length());
		// Between the eyes, for a helmet.
		const FVector3f Eye = Web(Head->GetRelativeTransform().TransformPosition(FVector(4, 0, 12)), .01);
		Put(&Eye, 12);
		Int(V.Num()); Int(T.Num());
		Put(V.GetData(), V.Num() * 12); Put(N.GetData(), N.Num() * 12);
		for (const FColor& K : C) { const uint8 B[4] = {K.R, K.G, K.B, 255}; Put(B, 4); }
		Put(Shine.GetData(), Shine.Num() * 8); Put(T.GetData(), T.Num() * 4);
		++Count;
	}
	FFileHelper::SaveArrayToFile(Out, *To);
	UE_LOG(LogTemp, Display, TEXT("Redline: %d people written"), Count);
	FPlatformMisc::RequestExit(false);
	return true;
}
