#include "RVCarModel.h"
#include "RVMesh.h"
#include "ProceduralMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "RVPack.h"

using namespace RVPack;

struct FRVPackRef { const FFile& F; };

namespace
{
	struct FSection
	{
		TArray<FVector> V, N;
		TArray<int32> T;
		TArray<FVector2D> UV0, UV1;
		TArray<FColor> C;
	};

	void Commit(UProceduralMeshComponent* Mesh, int32 Section, FSection& S, UMaterialInterface* Mat)
	{
		Mesh->CreateMeshSection(Section, S.V, S.T, S.N, S.UV0, S.UV1, TArray<FVector2D>(), TArray<FVector2D>(), S.C, TArray<FProcMeshTangent>(), false);
		Mesh->SetMaterial(Section, Mat);
	}
}

FQuat FRVCarModel::TurnZ(double A)
{
	const double C = FMath::Cos(A), S = FMath::Sin(A);
	return FQuat(FMatrix(FVector(1, 0, 0), FVector(0, C, -S), FVector(0, S, C), FVector::ZeroVector));
}

double FRVCarModel::HeightAt(double Forward) const
{
	double Top = 0;
	for (const TCHAR* Part : {TEXT("body"), TEXT("lid")})
	{
		const TArray<FPiece>* List = Pieces.Find(Part);
		const FTransform* At = Spots.Find(Part);
		const FVector Off = At ? At->GetLocation() : FVector::ZeroVector;
		if (List) for (const FPiece& Q : *List) if (Q.Kind == TEXT("paint") && Q.When.Num() == 0)
			for (const FVector& V0 : Q.At.V) if (const FVector V = V0 + Off; FMath::Abs(V.Y) < 45 && FMath::Abs(V.X - Forward * 100) < 25) Top = FMath::Max(Top, V.Z / 100);
	}
	return Top;
}

void FRVCarModel::Collect(TArray<TObjectPtr<UObject>>& Out) const
{
	Out.Reset();
	for (UObject* O : Pictures) Out.Add(O);
	for (const auto& W : Worn) for (UObject* O : W.Value.Finishes) Out.Add(O);
}

void FRVCarModel::ReadParts(const FRVPackRef& Ref, UObject* Outer)
{
	const FFile& F = Ref.F;
	const int32 FirstImage = Images.Num();
	for (const TSharedPtr<FJsonValue>& I : F.Root->GetArrayField(TEXT("images")))
	{
		const TArrayView<const uint8> Png = F.Get<uint8>(I);
		UTexture2D* T = FImageUtils::ImportBufferAsTexture2D(TArray<uint8>(Png.GetData(), Png.Num()));
		if (T) Pictures.Add(T);
		Images.Add(T);
	}
	for (const auto& Part : F.Root->GetObjectField(TEXT("parts"))->Values)
	{
		TArray<FPiece>& List = Pieces.Add(FString(Part.Key));
		for (const TSharedPtr<FJsonValue>& SV : Part.Value->AsArray())
		{
			const FObj& S = SV->AsObject();
			FPiece& Q = List.AddDefaulted_GetRef();
			F.Shape(S, Q.At.V, Q.At.N);
			F.Corners(S, Q.T);
			const int32 Count = Q.At.V.Num();
			const TArrayView<const float> UV = F.Get<float>(S, TEXT("uv")), Col = F.Get<float>(S, TEXT("col"));
			if (UV.Num() >= Count * 2) for (int32 i = 0; i < Count; ++i) Q.UV.Add(FVector2D(UV[i * 2], UV[i * 2 + 1]));
			if (Col.Num() >= Count * 3) for (int32 i = 0; i < Count; ++i) Q.C.Add(FLinearColor(Col[i * 3], Col[i * 3 + 1], Col[i * 3 + 2]));
			Q.Kind = S->GetStringField(TEXT("kind"));
			Q.Lamp = S->GetStringField(TEXT("lamp"));
			S->TryGetStringField(TEXT("lens"), Q.Side);
			Q.Look = {Color3(S, TEXT("color")), Color3(S, TEXT("emit")), float(S->GetNumberField(TEXT("metal"))), float(S->GetNumberField(TEXT("rough")))};
			Q.Opacity = S->GetNumberField(TEXT("opacity"));
			Q.Image = int32(S->GetNumberField(TEXT("image")));
			S->TryGetNumberField(TEXT("grain"), Q.Grain);
			if (Q.Image >= 0) Q.Image += FirstImage;
			const FObj* Map;
			if (S->TryGetObjectField(TEXT("when"), Map)) for (const auto& W : (*Map)->Values)
			{
				uint32 Mask = 0;
				for (const auto& V : W.Value->AsArray()) Mask |= 1u << int32(V->AsNumber());
				Q.When.Add(FCString::Atoi(*FString(W.Key)), Mask);
			}
			if (S->TryGetObjectField(TEXT("tint"), Map)) for (const auto& W : (*Map)->Values)
			{
				TArray<FLook>& Looks = Q.Tints.Add(FCString::Atoi(*FString(W.Key)));
				for (const auto& V : W.Value->AsArray())
				{
					const FValues& A = V->AsArray();
					auto E = [&](int32 i) { return float(A[i]->AsNumber()); };
					Looks.Add({FLinearColor(E(0), E(1), E(2)), FLinearColor(E(3), E(4), E(5)), E(6), E(7)});
				}
			}
		}
	}
}

bool FRVCarModel::Load(const FString& Style, UObject* Outer, const FRVCarParts& Parts, FString& OutError)
{
	Wheels.Reset(); Images.Reset(); Pictures.Reset(); Dials.Reset(); Pieces.Reset(); Worn.Reset(); Spots.Reset(); Tips.Reset();
	for (TArray<FTransform>& R : Rotors) R.Reset();
	FFile F;
	if (!F.Open(Style, OutError)) return false;
	const FObj& Root = F.Root;
	CabinOffset = RVPack::ToUE(Point(Root->GetArrayField(TEXT("cabinOffset"))));
	RimAt = Placed(Root->GetArrayField(TEXT("rimAt")));
	GaugesAt = Placed(Root->GetArrayField(TEXT("gaugesAt")));
	const FValues& NeedleList = Root->GetArrayField(TEXT("needleAt"));
	for (int32 i = 0; i < 2 && i < NeedleList.Num(); ++i) NeedleAt[i] = Placed(NeedleList[i]->AsArray());
	for (const TSharedPtr<FJsonValue>& W : Root->GetArrayField(TEXT("wheels")))
	{
		const FObj& O = W->AsObject();
		const double X = O->GetNumberField(TEXT("x"));
		Wheels.Add({ToUE(X, O->GetNumberField(TEXT("y")), O->GetNumberField(TEXT("z"))), X > 0});
	}
	for (const auto& D : Root->GetObjectField(TEXT("dials"))->Values)
	{
		const TArrayView<const uint8> Png = F.Get<uint8>(D.Value);
		UTexture2D* T = FImageUtils::ImportBufferAsTexture2D(TArray<uint8>(Png.GetData(), Png.Num()));
		if (T) Pictures.Add(T);
		Dials.Add(FString(D.Key), T);
	}
	const FObj& Where = Root->GetObjectField(TEXT("spots"));
	for (const auto& S : Where->Values) if (S.Value->AsArray().Num() == 16) Spots.Add(FString(S.Key), Placed(S.Value->AsArray()));
	LidOpen = Root->GetNumberField(TEXT("open"));
	WorksFile = Root->GetStringField(TEXT("works"));
	// Both seats: the full cockpit, and the plain one behind the windows.
	const FObj& Seat = Root->GetObjectField(TEXT("seat"));
	Inside = FRVSeat();
	Inside.Wheel = Point(Root->GetArrayField(TEXT("cabWheel")));
	auto Off = [&](const TCHAR* Name) { const FValues& A = Where->GetArrayField(Name); return FVector(A[12]->AsNumber(), A[13]->AsNumber(), A[14]->AsNumber()); };
	Inside.Stick = Off(TEXT("stick")); Inside.Handbrake = Off(TEXT("handbrake"));
	Outside = FRVSeat();
	Outside.bCabin = false;
	Outside.Hip = Point(Seat->GetArrayField(TEXT("hip"))); Outside.Wheel = Point(Seat->GetArrayField(TEXT("wheel")));
	Outside.Lean = Seat->GetNumberField(TEXT("lean")); Outside.Curl = Outside.Lean * .45; Outside.Floor = Seat->GetNumberField(TEXT("low"));
	Outside.Elbow = .55; Outside.Tilt = .36; Outside.Radius = .172;
	ReadParts({F}, Outer);
	return true;
}

bool FRVCarModel::LoadWorks(UObject* Outer)
{
	if (WorksFile.IsEmpty() || Pieces.Contains(TEXT("well"))) return false;
	FFile F;
	FString Error;
	if (!F.Open(WorksFile, Error)) { UE_LOG(LogTemp, Warning, TEXT("Redline: %s"), *Error); return false; }
	for (const auto& R : F.Root->GetArrayField(TEXT("rotors")))
	{
		const int32 V = int32(R->AsObject()->GetNumberField(TEXT("when")));
		if (V >= 0 && V < 3) for (const auto& A : R->AsObject()->GetArrayField(TEXT("at"))) Rotors[V].Add(Placed(A->AsArray()));
	}
	ReadParts({F}, Outer);
	return true;
}

void FRVCarModel::Dress(const FRVBuild& Build, UObject* Outer, const FRVCarParts& Parts, UTexture* Plate)
{
	FWorn* Dressing = nullptr;
	auto Make = [&](UMaterialInterface* Parent, const FLinearColor& Tint, float Metal, float Rough, const FLinearColor& Emit)
	{
		UMaterialInstanceDynamic* M = RVMaterials::Make(Parent, Outer, Tint, Metal, Rough, Emit);
		Dressing->Finishes.Add(M);
		return M;
	};
	auto Fitted = [&](const FPiece& Q)
	{
		for (const auto& W : Q.When) if (W.Key < RVPart::Plate && !(W.Value >> Build.Part[W.Key] & 1)) return false;
		return true;
	};
	auto Finish = [&](const FPiece& Q)
	{
		if (Build.Gift && Q.Tints.Contains(RVPart::RimTint) && RVGift::List().IsValidIndex(Build.Gift - 1))
		{
			const FRVGift& G = RVGift::List()[Build.Gift - 1];
			FLook L = Q.Look;
			L.Color = FLinearColor(FColor(uint8(G.Colour >> 16), uint8(G.Colour >> 8), uint8(G.Colour))); L.Metal = G.Metal; L.Rough = G.Rough;
			return L;
		}
		for (const auto& W : Q.Tints)
		{
			const int32 V = W.Key < RVPart::Plate ? Build.Part[W.Key] : 0;
			if (V && W.Value.IsValidIndex(V)) return W.Value[V];
		}
		return Q.Look;
	};
	auto Append = [&](FSection& Out, const FPiece& Q, const FLook& Look)
	{
		const int32 Base = Out.V.Num(), Count = Q.At.V.Num();
		Out.V.Append(Q.At.V);
		Out.N.Append(Q.At.N);
		Out.T.Reserve(Out.T.Num() + Q.T.Num());
		for (const int32 I : Q.T) Out.T.Add(Base + I);
		const FVector2D Shine(Look.Metal, FMath::Max(.08f, Look.Rough));
		const FColor Same = Look.Color.ToFColor(true);
		for (int32 i = 0; i < Count; ++i)
		{
			Out.C.Add(Q.C.Num() ? (Look.Color * Q.C[i]).ToFColor(true) : Same);
			Out.UV0.Add(Q.UV.Num() ? Q.UV[i] : FVector2D(Q.Grain, 0));
			Out.UV1.Add(Shine);
		}
	};

	// Plain parts share one section; paint, glass, lamps and pictures keep their own.
	auto Assemble = [&](const TCHAR* Part, UProceduralMeshComponent* Mesh)
	{
		const TArray<FPiece>* List = Pieces.Find(Part);
		if (Mesh && !List) Mesh->ClearAllMeshSections();
		if (!Mesh || !List) return;
		const FString Name(Part);
		// Nothing this part shows has changed: leave it as it is.
		if (Worn.Contains(Name))
		{
			auto Moved = [&](int32 Row) { return (Row == RVPart::RimTint && Build.Gift != Last.Gift) || (Row < RVPart::Plate && Build.Part[Row] != Last.Part[Row]); };
			bool bTouched = false;
			for (const FPiece& Q : *List) { for (const auto& W : Q.When) bTouched |= Moved(W.Key); for (const auto& W : Q.Tints) bTouched |= Moved(W.Key); }
			if (!bTouched) return;
		}
		Dressing = &Worn.Add(Name, FWorn());
		if (Name == TEXT("gauges")) Dial = nullptr;
		if (Name == TEXT("cabin")) Lens[0] = nullptr;
		if (Name == TEXT("mirrors")) { PlainLens = Lens[1] = nullptr; SideLens = -1; }
		Mesh->ClearAllMeshSections();
		FSection Plain;
		TMap<FString, TPair<UMaterialInstanceDynamic*, FSection>> Own; // pieces with the same finish are joined
		int32 Section = 0;
		bool bGrain = false;
		for (const FPiece& Q : *List)
		{
			if (!Fitted(Q)) continue;
			const FLook Look = Finish(Q);
			const bool bLive = Q.Kind == TEXT("mirror") && (Q.Side == TEXT("centre") ? Name == TEXT("cabin") : Q.Side == TEXT("right"));
			const bool bOwn = Q.Kind == TEXT("paint") || Q.Kind == TEXT("glass") || Q.Kind == TEXT("picture") || Q.Kind == TEXT("mirror") || Q.Kind == TEXT("plate") || Q.Kind == TEXT("glow");
			if (!bOwn && Q.Lamp.IsEmpty()) { Append(Plain, Q, Look); bGrain |= Q.Grain > 0; continue; }

			const bool bLeftLamp=Q.Lamp==TEXT("head") && Q.At.V.Num() && Q.At.V[0].Y<0;
			const FString Key = FString::Printf(TEXT("%s|%s|%d|%.3f|%s|%s|%.2f|%.2f|%d|%d"), *Q.Kind, *Q.Lamp, Q.Image, Q.Opacity, *Look.Color.ToString(), *Look.Emit.ToString(), Look.Metal, Look.Rough, bLive, bLeftLamp);
			TPair<UMaterialInstanceDynamic*, FSection>& One = Own.FindOrAdd(Key);
			Append(One.Value, Q, Look);
			if (One.Key) continue;
			UMaterialInstanceDynamic* Mat;
			if (Q.Kind == TEXT("picture"))
			{
				Mat = Make(RVMaterials::Picture(), Look.Color, 0, FMath::Max(.05f, Look.Rough), FLinearColor::Black);
				if (Images.IsValidIndex(Q.Image) && Images[Q.Image]) Mat->SetTextureParameterValue(TEXT("Map"), Images[Q.Image]);
				if (Name == TEXT("gauges")) { Dial = Mat; Mat->SetScalarParameterValue(TEXT("Glow"), .5f); }
				else if (Name == TEXT("cabin")) Mat->SetScalarParameterValue(TEXT("Glow"), .5f);
			}
			else if (Q.Kind == TEXT("plate"))
			{
				Mat = Make(RVMaterials::Picture(), FLinearColor(.8f, .8f, .8f), 0, .45f, FLinearColor::Black);
				if (Plate) Mat->SetTextureParameterValue(TEXT("Map"), Plate);
			}
			else if (Q.Kind == TEXT("glass"))
			{
				Mat = Make(RVMaterials::Glass(), Look.Color, 0, .05f, FLinearColor::Black);
				Mat->SetScalarParameterValue(TEXT("Opacity"), FMath::Clamp(Q.Opacity * 1.08f, .08f, .8f));
			}
			else if (Q.Kind == TEXT("glow")) Mat = Make(RVMaterials::Surface(), Look.Color, 0, Look.Rough, Look.Emit);
			else if (Q.Kind == TEXT("paint")) Mat = Make(RVMaterials::Paint(), Look.Color * .84f, FMath::Clamp(Look.Metal, .19f, .53f), FMath::Clamp(Look.Rough, .16f, .29f), FLinearColor::Black);
			else if (Q.Kind == TEXT("mirror"))
			{
				Mat = Make(RVMaterials::Surface(), FLinearColor(.8f, .82f, .85f), 1, .05f, FLinearColor::Black);
				if (bLive)
				{
					// Almost no colour of its own, just the picture's light.
					UMaterialInstanceDynamic* Live = Make(RVMaterials::Picture(), FLinearColor(.02f, .02f, .02f), 0, .3f, FLinearColor::Black);
					Live->SetScalarParameterValue(TEXT("Glow"), 45.f);
					if (Q.Side == TEXT("centre")) { Lens[0] = Live; Mat = Live; }
					else
					{
						Lens[1] = Live;
						PlainLens = Mat;
						FBox Box(ForceInit);
						for (const FVector& V : Q.At.V) Box += V;
						SideLensAt = Box.GetCenter();
					}
				}
			}
			else Mat = Make(RVMaterials::Surface(), Look.Color, Look.Metal, FMath::Max(.05f, Look.Rough), FLinearColor::Black);
			if (Q.Lamp == TEXT("brake")) { Dressing->Brake.Add(Mat); Dressing->BrakeBase.Add(Look.Emit); }
			if (Q.Lamp == TEXT("head")) { Dressing->Head.Add(Mat); Dressing->HeadBase.Add(Look.Emit); Dressing->Left.Add(bLeftLamp); }
			One.Key = Mat;
		}
		for (auto& E : Own)
		{
			// These finishes take their colour from the material, not the points.
			E.Value.Value.C.Reset(); E.Value.Value.UV1.Reset();
			if (PlainLens && E.Value.Key == PlainLens) SideLens = Section;
			Commit(Mesh, Section++, E.Value.Value, E.Value.Key);
		}
		if (Plain.V.Num()) Commit(Mesh, Section, Plain, Make(bGrain ? RVMaterials::Get(TEXT("M_RV_Cabin")) : RVMaterials::Surface(), FLinearColor::White, 0, 0, FLinearColor::Black));
	};
	Assemble(TEXT("body"), Parts.Body);
	Assemble(TEXT("mirrors"), Parts.Mirrors);
	Assemble(TEXT("cabin"), Parts.Cabin);
	Assemble(TEXT("seats"), Parts.Seats);
	Assemble(TEXT("rim"), Parts.Rim);
	Assemble(TEXT("gauges"), Parts.Gauges);
	for (int32 i = 0; i < Parts.Wheels.Num(); ++i) Assemble(*FString::Printf(TEXT("wheel%d"), i), Parts.Wheels[i]);
	for (const auto& N : Parts.Named) Assemble(*N.Key, N.Value);
	const TArray<FPiece>* Pointer = Pieces.Find(TEXT("needle"));
	if (Pointer && Pointer->Num() && !Worn.Contains(TEXT("needle")))
	{
		Dressing = &Worn.Add(TEXT("needle"), FWorn());
		for (UProceduralMeshComponent* N : Parts.Needles)
		{
			if (!N) continue;
			FSection S;
			Append(S, (*Pointer)[0], (*Pointer)[0].Look);
			S.C.Reset(); S.UV1.Reset();
			Commit(N, 0, S, Make(RVMaterials::Surface(), FLinearColor(1, .13f, .02f), 0, .5f, FLinearColor(1.6f, .2f, .03f)));
		}
	}
	BrakeLamps.Reset(); BrakeBase.Reset(); HeadLamps.Reset(); HeadBase.Reset(); HeadOnLeft.Reset();
	for (const auto& W : Worn)
	{
		BrakeLamps.Append(W.Value.Brake); BrakeBase.Append(W.Value.BrakeBase);
		HeadLamps.Append(W.Value.Head); HeadBase.Append(W.Value.HeadBase); HeadOnLeft.Append(W.Value.Left);
	}
	if (Tips.Num() == 0 || Last.Part[RVPart::Pipes] != Build.Part[RVPart::Pipes]) FindTips(Build);
	Last = Build;
}

// The kit draws every pipe end as a few round sheets, one inside the other. Sheets that share a centre are one pipe.
void FRVCarModel::FindTips(const FRVBuild& Build)
{
	Tips.Reset();
	const TArray<FPiece>* List = Pieces.Find(TEXT("body"));
	if (!List) return;
	struct FSheet { FVector Mid = FVector::ZeroVector; double Back = 1e9; int32 Num = 0; };
	TArray<FSheet> Found;
	for (const FPiece& Q : *List)
	{
		const uint32* Mask = Q.When.Find(RVPart::Pipes);
		if (!Mask || !(*Mask >> Build.Part[RVPart::Pipes] & 1)) continue;
		TArray<int32> Up;
		for (int32 i = 0; i < Q.At.V.Num(); ++i) Up.Add(i);
		auto Head = [&](int32 i) { while (Up[i] != i) i = Up[i] = Up[Up[i]]; return i; };
		for (int32 i = 0; i + 2 < Q.T.Num(); i += 3) { Up[Head(Q.T[i])] = Head(Q.T[i + 1]); Up[Head(Q.T[i + 1])] = Head(Q.T[i + 2]); }
		TMap<int32, FBox> Boxes;
		for (int32 i = 0; i < Q.At.V.Num(); ++i) Boxes.FindOrAdd(Head(i), FBox(ForceInit)) += Q.At.V[i];
		for (const auto& B : Boxes)
		{
			const FVector Mid = B.Value.GetCenter(), Size = B.Value.GetSize();
			if (Mid.X > -60 && FMath::Abs(Mid.Y) < 60) continue; // not at the tail or along a side
			if (Size.Y > 45 || Size.Z > 30 || FMath::Max(Size.Y, Size.Z) < 3) continue;
			FSheet* One = Found.FindByPredicate([&](const FSheet& S) { return FMath::Abs(S.Mid.Y - Mid.Y) < 3.2 && FMath::Abs(S.Mid.Z - Mid.Z) < 3.2; });
			if (!One) { One = &Found.AddDefaulted_GetRef(); One->Mid = Mid; }
			One->Back = FMath::Min(One->Back, B.Value.Min.X); ++One->Num;
		}
	}
	for (const FSheet& S : Found) if (S.Num >= 3) Tips.Add(FVector(S.Back, S.Mid.Y, S.Mid.Z));
	// Pipes that stand up behind a cab: the kit draws them as one long tube each side.
	if (Tips.Num() == 0) for (const FPiece& Q : *List)
	{
		const uint32* Mask = Q.When.Find(RVPart::Pipes);
		if (!Mask || !(*Mask >> Build.Part[RVPart::Pipes] & 1)) continue;
		for (const double Side : {1.0, -1.0})
		{
			FVector High(0, 0, 0);
			for (const FVector& V : Q.At.V) if (V.Y * Side > 20 && V.Z > FMath::Max(100.0, High.Z)) High = V;
			if (High.Z > 100 && !Tips.ContainsByPredicate([&](const FVector& T) { return T.Y * Side > 0; })) Tips.Add(High);
		}
	}
	if (Tips.Num() > 6) Tips.SetNum(6);
}
