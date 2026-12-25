#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

// Reads the .rvc files made by Unreal/tools/export-vehicles.mjs: a JSON header, then raw arrays.
namespace RVPack
{
	using FObj = TSharedPtr<FJsonObject>;
	using FValues = TArray<TSharedPtr<FJsonValue>>;

	// three.js space (+x left, +y up, +z forward, metres) to Unreal (cm).
	inline FVector ToUE(double X, double Y, double Z) { return FVector(Z * 100.0, -X * 100.0, Y * 100.0); }
	inline FVector ToUE(const FVector& P) { return ToUE(P.X, P.Y, P.Z); }
	// The same turn in Unreal's axes. The two spaces mirror each other, so the axis flips.
	inline FQuat ToUE(const FQuat& Q) { return FQuat(-Q.Z, Q.X, -Q.Y, Q.W); }

	inline FLinearColor Color3(const FObj& O, const TCHAR* Field)
	{
		const FValues& A = O->GetArrayField(Field);
		return A.Num() >= 3 ? FLinearColor(A[0]->AsNumber(), A[1]->AsNumber(), A[2]->AsNumber()) : FLinearColor::Black;
	}
	inline FVector Point(const FValues& A) { return A.Num() >= 3 ? FVector(A[0]->AsNumber(), A[1]->AsNumber(), A[2]->AsNumber()) : FVector::ZeroVector; }

	struct FFile
	{
		TArray<uint8> Bytes;
		const uint8* Data = nullptr;
		int64 Size = 0;
		FObj Root;

		bool Open(const FString& Name, FString& OutError)
		{
			const FString Path = FPaths::ProjectContentDir() / TEXT("Data/Cars") / (Name + TEXT(".rvc"));
			if (!FFileHelper::LoadFileToArray(Bytes, *Path) || Bytes.Num() < 8 || FMemory::Memcmp(Bytes.GetData(), "RVC2", 4) != 0) { OutError = TEXT("Missing ") + Path; return false; }
			int32 Head = 0;
			FMemory::Memcpy(&Head, Bytes.GetData() + 4, 4);
			if (Head > 0 && 8 + int64(Head) <= Bytes.Num())
			{
				const FUTF8ToTCHAR Text(reinterpret_cast<const ANSICHAR*>(Bytes.GetData() + 8), Head);
				FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(Text.Length(), Text.Get())), Root);
			}
			if (!Root.IsValid()) { OutError = TEXT("Could not read ") + Path; return false; }
			Data = Bytes.GetData() + 8 + Head;
			Size = Bytes.Num() - 8 - Head;
			return true;
		}
		template <typename T>
		TArrayView<const T> Get(const TSharedPtr<FJsonValue>& Ref) const
		{
			const FValues& A = Ref->AsArray();
			if (A.Num() < 2) return {};
			const int64 At = int64(A[0]->AsNumber()), Num = int64(A[1]->AsNumber());
			if (At < 0 || Num < 0 || At + Num > Size) return {};
			return TArrayView<const T>(reinterpret_cast<const T*>(Data + At), int32(Num / sizeof(T)));
		}
		template <typename T>
		TArrayView<const T> Get(const FObj& O, const TCHAR* Field) const { return O->HasField(Field) ? Get<T>(O->TryGetField(Field)) : TArrayView<const T>(); }

		// Points are 16-bit steps inside a box, normals two numbers on an unfolded octahedron.
		void Shape(const FObj& O, TArray<FVector>& V, TArray<FVector>& N) const
		{
			const TArrayView<const uint16> P = Get<uint16>(O, TEXT("pos"));
			const TArrayView<const int16> Q = Get<int16>(O, TEXT("nrm"));
			const FVector L = Point(O->GetArrayField(TEXT("lo"))), S = Point(O->GetArrayField(TEXT("size"))) / 65535;
			const int32 Count = FMath::Min(P.Num() / 3, Q.Num() / 2);
			V.SetNumUninitialized(Count);
			N.SetNumUninitialized(Count);
			for (int32 i = 0; i < Count; ++i)
			{
				V[i] = ToUE(L.X + S.X * P[i * 3], L.Y + S.Y * P[i * 3 + 1], L.Z + S.Z * P[i * 3 + 2]);
				double X = Q[i * 2] / 32767.0, Y = Q[i * 2 + 1] / 32767.0;
				const double Z = 1 - FMath::Abs(X) - FMath::Abs(Y);
				if (Z < 0)
				{
					const double A = (1 - FMath::Abs(Y)) * (X < 0 ? -1 : 1), B = (1 - FMath::Abs(X)) * (Y < 0 ? -1 : 1);
					X = A; Y = B;
				}
				N[i] = FVector(Z, -X, Y).GetSafeNormal();
			}
		}
		void Corners(const FObj& O, TArray<int32>& T) const
		{
			if (O->GetBoolField(TEXT("wide"))) { for (const uint32 I : Get<uint32>(O, TEXT("idx"))) T.Add(int32(I)); }
			else { const TArrayView<const uint16> I = Get<uint16>(O, TEXT("idx")); T.Reserve(I.Num()); for (const uint16 K : I) T.Add(K); }
		}
	};

	// A three.js matrix (column major) as an Unreal transform, in converted axes.
	inline FTransform Placed(const FValues& A)
	{
		auto E = [&](int32 i) { return A[i]->AsNumber(); };
		auto Dir = [&](int32 c, double S) { return FVector(E(c * 4 + 2) * S, -E(c * 4) * S, E(c * 4 + 1) * S); };
		return FTransform(FMatrix(Dir(2, 1), Dir(0, -1), Dir(1, 1), ToUE(E(12), E(13), E(14))));
	}
}
