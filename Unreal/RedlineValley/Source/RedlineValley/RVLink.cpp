#include "RVLink.h"
#include "RVFigure.h"
#include "RVTrack.h"
#include "Async/Async.h"
#include "Sockets.h"
#include "SocketSubsystem.h"
#include "IPAddress.h"

namespace
{
	constexpr uint16 Magic = 0x5652; // "RV"
	constexpr uint8 Version = 8;
	constexpr uint16 FirstPort = 7787;
	constexpr uint8 Nobody = 255;
	constexpr double Patience = 10; // seconds of silence before somebody counts as gone
	enum : uint8 { Find, Hello, State, Probe, Reply, Start, Bye, Full, Robots };
	const TCHAR* Letters = TEXT("ABCDEFGHJKLMNPQRSTUVWXYZ23456789"); // no I, O, 0 or 1

	// Everything that arrives is treated as if a stranger wrote it: each read checks the length.
	struct FReader
	{
		const uint8* P; int32 Left; bool bBad = false;
		template <typename T> T Get() { T V{}; if (Left < int32(sizeof(T))) { bBad = true; Left = 0; return V; } FMemory::Memcpy(&V, P, sizeof(T)); P += sizeof(T); Left -= sizeof(T); return V; }
		float Real(float Lo, float Hi) { const float V = Get<float>(); if (!FMath::IsFinite(V)) { bBad = true; return 0; } return FMath::Clamp(V, Lo, Hi); }
		FString Words(int32 Most)
		{
			const int32 N = Get<uint8>();
			FString S;
			if (N > Left) { bBad = true; return S; }
			for (int32 i = 0; i < N; ++i) { const TCHAR C = TCHAR(P[i]); if (i < Most && C >= 32 && C < 127) S.AppendChar(C); }
			P += N; Left -= N;
			return S;
		}
	};
	struct FWriter
	{
		TArray<uint8> B;
		FWriter(uint8 Kind, uint16 Token, uint16 Key) { Put(Magic); Put(Version); Put(Kind); Put(Token); Put(Key); }
		template <typename T> void Put(const T& V) { B.Append(reinterpret_cast<const uint8*>(&V), sizeof(T)); }
		void Words(const FString& S) { const int32 N = FMath::Min(40, S.Len()); Put(uint8(N)); for (int32 i = 0; i < N; ++i) Put(uint8(S[i] < 127 ? S[i] : '?')); }
	};
	bool ReadCard(FReader& R, FRVCard& C, uint32& Sum)
	{
		C.bReady = R.Get<uint8>() != 0;
		C.Road = R.Get<uint8>();
		C.Name = R.Words(14); C.Car = R.Words(12); C.Build.Plate = RV::CleanPlate(R.Words(12));
		const uint8* Dress = R.P;
		const FRVFleet& F = FRVFleet::Get();
		C.Car = F.Car(F.Find(C.Car)).Id;
		for (int32 i = 0; i < RVPart::Plate; ++i) { const int32 V = R.Get<uint8>(), Top = F.Options.IsValidIndex(i) ? F.Options[i].Num() : 0; C.Build.Part[i] = V < Top ? V : 0; }
		{ const int32 V = R.Get<uint8>(); C.Build.Gift = V <= RVGift::List().Num() ? V : 0; }
		{ const int32 V = R.Get<uint8>(); C.Build.Livery = V <= RVLivery::List().Num() ? V : 0; }
		// Set keeps every number inside its row's limits.
		for (int32 Row = RVPart::Swap; Row < RVPart::Layer; ++Row) RVRow::Set(C.Build, Row, R.Get<int8>());
		const int32 Layers = FMath::Min<int32>(R.Get<uint8>(), RVVinyl::Layers);
		for (int32 k = 0; k < Layers; ++k)
		{
			for (int32 Row = RVPart::Shape; Row <= RVPart::Ink; ++Row) RVRow::Set(C.Build, Row, R.Get<int8>(), k);
			C.Build.Vinyl[k].Words = RV::CleanPlate(R.Words(12));
		}
		for (int32 i = 0; i < RVLook::Num; ++i) { const FRVLookRow& L = RVLook::List()[i]; const int32 V = R.Get<uint8>(); C.Look.Add(L.Key, V < L.Names.Num() ? V : L.Default); }
		if (R.bBad) return false;
		Sum = FCrc::MemCrc32(Dress, int32(R.P - Dress), GetTypeHash(C.Car + C.Build.Plate));
		return true;
	}
	void WriteMoment(FWriter& W, const FRVMoment& M)
	{
		W.Put(M.T);
		for (const float V : {M.X, M.Y, M.Z, M.A, M.V, M.Lat, M.Steer, M.Pitch, M.Roll, M.Slope, M.Rpm, M.Gas, M.Brake, M.S, M.Slip, M.Boost, M.Finished}) W.Put(V);
		W.Put(int8(M.Gear)); W.Put(int8(M.Skid)); W.Put(uint8(M.bHandbrake));
	}
	bool ReadMoment(FReader& R, FRVMoment& M)
	{
		M.T = R.Get<double>();
		M.X = R.Real(-60000, 60000); M.Y = R.Real(-500, 3000); M.Z = R.Real(-60000, 60000); M.A = R.Real(-1000, 1000);
		M.V = R.Real(-60, 120); M.Lat = R.Real(-60, 60); M.Steer = R.Real(-2, 2); M.Pitch = R.Real(-1, 1); M.Roll = R.Real(-1, 1); M.Slope = R.Real(-1, 1);
		M.Rpm = R.Real(0, 12000); M.Gas = R.Real(0, 1); M.Brake = R.Real(0, 1); M.S = R.Real(-100, 60000); M.Slip = R.Real(0, 4); M.Boost = R.Real(0, 2); M.Finished = R.Real(0, 36000);
		M.Gear = FMath::Clamp<int32>(R.Get<int8>(), -1, 6); M.Skid = FMath::Clamp<int32>(R.Get<int8>(), -1, 1); M.bHandbrake = R.Get<uint8>() != 0;
		return !R.bBad && FMath::IsFinite(M.T);
	}
	uint32 IpOf(const FInternetAddr& A) { uint32 Ip = 0; A.GetIp(Ip); return Ip; }
}

bool FRVLink::Open()
{
	Close();
	ISocketSubsystem* Net = ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);
	if (!Net) return false;
	Socket = Net->CreateSocket(NAME_DGram, TEXT("Redline"), FNetworkProtocolTypes::IPv4);
	if (!Socket) return false;
	Socket->SetNonBlocking(true);
	Socket->SetBroadcast(true);
	int32 Size = 0;
	Socket->SetReceiveBufferSize(1 << 17, Size);
	const TSharedRef<FInternetAddr> Mine = Net->CreateInternetAddr(FNetworkProtocolTypes::IPv4);
	Mine->SetAnyAddress();
	bool bBound = false;
	// The usual door first; any other when another copy of the game has it.
	for (int32 i = 0; i < 5 && !bBound; ++i) { Mine->SetPort(i < 4 ? FirstPort + i : 0); bBound = Socket->Bind(*Mine); }
	if (!bBound) { Close(); return false; }
	Port = uint16(Socket->GetPortNo());
	Home.Reset();
	TArray<TSharedPtr<FInternetAddr>> All;
	Net->GetLocalAdapterAddresses(All);
	for (const TSharedPtr<FInternetAddr>& A : All)
	{
		if (!A.IsValid() || A->GetProtocolType() != FNetworkProtocolTypes::IPv4) continue;
		const uint32 Ip = IpOf(*A);
		if (Ip == 0 || Ip >> 24 == 127 || Ip >> 16 == 0xA9FE || Home.Num() >= 4) continue;
		Home.AddUnique({Ip, Port});
	}
	// Ask in the background: looking a name up can take seconds.
	Finding = Async(EAsyncExecution::ThreadPool, []()
	{
		TArray<FPlace> Found;
		ISocketSubsystem* Sys = ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM);
		const TPair<const TCHAR*, uint16> Names[] = {{TEXT("stun.l.google.com"), 19302}, {TEXT("stun.cloudflare.com"), 3478}};
		for (const auto& N : Names)
			for (const FAddressInfoResultData& R : Sys->GetAddressInfo(N.Key, nullptr, EAddressInfoFlags::Default, FNetworkProtocolTypes::IPv4).Results)
				if (R.Address->GetProtocolType() == FNetworkProtocolTypes::IPv4) { Found.AddUnique({IpOf(*R.Address), N.Value}); break; }
		return Found;
	});
	for (uint8& Q : Query) Q = uint8(FMath::Rand());
	Token = uint16(FPlatformTime::Cycles() * 2654435761u >> 16);
	MyKey = uint16(FMath::Rand() ^ (Port * 40503u));
	OpenedAt = FPlatformTime::Seconds();
	return true;
}

void FRVLink::Close()
{
	if (Socket)
	{
		const TArray<uint8> Last = FWriter(Bye, Token, MyKey).B;
		for (int32 i = 0; i < 3; ++i)
		{
			if (IsHost()) { for (const FMate& M : Mates) SendTo(M.Place, Last); }
			else if (bUp) SendTo(Peer, Last);
		}
		Socket->Close();
		if (ISocketSubsystem* Net = ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM)) Net->DestroySocket(Socket);
		Socket = nullptr;
	}
	Now_ = EMode::Off;
	bUp = false; bRoom = true;
	MyId = 0;
	Peer = Mapped = FPlace();
	Mates.Reset(); Knock.Reset(); Mirrors.Reset(); Grid.Reset(); Refused.Empty();
	Race = 0; RaceAt = 0;
	NextHello = NextPing = NextAsk = NextGo = SentAt = 0;
}

FString FRVLink::NameOf(int32 Id) const
{
	const FMate* M = Find(Id);
	return M && !M->Card.Name.IsEmpty() ? M->Card.Name : FString::Printf(TEXT("Player %d"), Id + 1);
}

bool FRVLink::Host() { if (!Open()) return false; Now_ = EMode::Host; return true; }

bool FRVLink::Nearby()
{
	if (!Open()) return false;
	Now_ = EMode::Nearby;
	return true;
}

bool FRVLink::Join(const FString& Text)
{
	uint16 T = 0;
	TArray<FPlace> To;
	if (!Decode(Text, T, To) || !Open()) return false;
	Now_ = EMode::Join;
	Token = T;
	Knock = To;
	return true;
}

bool FRVLink::AddReply(const FString& Text)
{
	uint16 T = 0;
	TArray<FPlace> To;
	if (!Decode(Text, T, To) || T != Token) return false;
	for (const FPlace& P : To) Knock.AddUnique(P);
	NextHello = 0;
	return true;
}

// A code: token, own port, internet address and port, then the addresses at home, and a check at the end.
FString FRVLink::Code() const
{
	TArray<uint8> B;
	auto Put = [&](uint64 V, int32 N) { for (int32 i = N - 1; i >= 0; --i) B.Add(uint8(V >> (i * 8))); };
	Put(Token, 2); Put(Port, 2); Put(Mapped.Ip, 4); Put(Mapped.Port, 2);
	for (int32 i = 0; i < Home.Num() && i < 3; ++i) Put(Home[i].Ip, 4);
	uint32 Sum = 7;
	for (const uint8 V : B) Sum = Sum * 31 + V;
	Put(Sum & 0xFFFF, 2);
	FString Out;
	uint32 Bits = 0;
	int32 Have = 0;
	for (int32 i = 0; i < B.Num() || Have > 0;)
	{
		if (Have < 5) { if (i < B.Num()) { Bits = Bits << 8 | B[i++]; Have += 8; } else { Bits <<= 5 - Have; Have = 5; } }
		Out.AppendChar(Letters[Bits >> (Have - 5) & 31]);
		Have -= 5; Bits &= (1u << Have) - 1;
	}
	FString Spaced;
	for (int32 i = 0; i < Out.Len(); ++i) { if (i && i % 5 == 0) Spaced += TEXT("-"); Spaced.AppendChar(Out[i]); }
	return Spaced;
}

bool FRVLink::Decode(const FString& Text, uint16& OutToken, TArray<FPlace>& Out) const
{
	TArray<uint8> B;
	uint32 Bits = 0;
	int32 Have = 0;
	if (Text.Len() > 200) return false;
	for (const TCHAR C0 : Text)
	{
		const TCHAR C = FChar::ToUpper(C0);
		int32 V = -1;
		for (int32 i = 0; i < 32; ++i) if (Letters[i] == C) V = i;
		if (V < 0) { if (FChar::IsAlnum(C)) return false; continue; }
		Bits = Bits << 5 | uint32(V); Have += 5;
		if (Have >= 8) { B.Add(uint8(Bits >> (Have - 8))); Have -= 8; Bits &= (1u << Have) - 1; }
	}
	if (B.Num() < 12 || (B.Num() - 12) % 4 != 0 || B.Num() > 24) return false;
	auto Get = [&](int32 At, int32 N) { uint32 V = 0; for (int32 i = 0; i < N; ++i) V = V << 8 | B[At + i]; return V; };
	uint32 Sum = 7;
	for (int32 i = 0; i < B.Num() - 2; ++i) Sum = Sum * 31 + B[i];
	if (Get(B.Num() - 2, 2) != (Sum & 0xFFFF)) return false;
	OutToken = uint16(Get(0, 2));
	const uint16 Own = uint16(Get(2, 2));
	for (int32 At = 10; At + 4 <= B.Num() - 2; At += 4) Out.AddUnique({Get(At, 4), Own});
	if (Get(8, 2)) Out.AddUnique({Get(4, 4), uint16(Get(8, 2))});
	return Out.Num() > 0;
}

void FRVLink::SendTo(const FPlace& To, const TArray<uint8>& Bytes)
{
	if (!Socket || !To.Port) return;
	const TSharedRef<FInternetAddr> A = ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM)->CreateInternetAddr(FNetworkProtocolTypes::IPv4);
	A->SetIp(To.Ip); A->SetPort(To.Port);
	int32 Sent = 0;
	Socket->SendTo(Bytes.GetData(), Bytes.Num(), Sent, *A);
}

// Who: whose card this is. You: the number the host gave the one it is sent to.
TArray<uint8> FRVLink::Greeting(int32 Who, int32 You, const FRVCard& Card) const
{
	FWriter W(Hello, Token, MyKey);
	uint8 Here = 1;
	for (const FMate& M : Mates) Here |= uint8(1 << M.Id);
	W.Put(uint8(Who)); W.Put(uint8(You)); W.Put(Here); W.Put(uint8(Requested)); W.Put(uint8(Density));
	W.Put(uint8(Card.bReady));
	W.Put(uint8(Card.Road));
	W.Words(Card.Name); W.Words(Card.Car); W.Words(Card.Build.Plate);
	for (const int32 V : Card.Build.Part) W.Put(uint8(V));
	W.Put(uint8(Card.Build.Gift)); W.Put(uint8(Card.Build.Livery));
	for (const int32 V : Card.Build.More) W.Put(int8(V));
	const int32 Layers = Card.Build.Vinyls() ? RVVinyl::Layers : 0;
	W.Put(uint8(Layers));
	for (int32 k = 0; k < Layers; ++k)
	{
		for (int32 Row = RVPart::Shape; Row <= RVPart::Ink; ++Row) W.Put(int8(RVRow::Get(Card.Build, Row, k)));
		W.Words(Card.Build.Vinyl[k].Words);
	}
	for (int32 i = 0; i < RVLook::Num; ++i) W.Put(uint8(RVLook::Value(Card.Look, i)));
	return W.B;
}

FString FRVLink::Check()
{
	FRandomStream R(77);
	const FRVFleet& F = FRVFleet::Get();
	FRVLink L;
	for (int32 n = 0; n < 300; ++n)
	{
		FRVCard C;
		C.Name = TEXT("Asha"); C.Car = F.Cars[R.RandHelper(F.Cars.Num())].Id; C.Build.Plate = TEXT("MH 07 RV"); C.Road = R.RandHelper(16);
		for (int32 i = 0; i < RVPart::Plate; ++i) C.Build.Part[i] = R.RandHelper(FMath::Max(1, F.Options[i].Num()));
		C.Build.Gift = R.RandHelper(17); C.Build.Livery = R.RandHelper(11);
		for (int32 Row = RVPart::Swap; Row < RVPart::Layer; ++Row) RVRow::Set(C.Build, Row, R.RandRange(RVRow::Of(Row).Lo, RVRow::Of(Row).Hi));
		if (n % 3) for (int32 k = 0; k < RVVinyl::Layers; ++k)
		{
			for (int32 Row = RVPart::Shape; Row <= RVPart::Ink; ++Row) RVRow::Set(C.Build, Row, R.RandRange(RVRow::Of(Row).Lo, RVRow::Of(Row).Hi), k);
			if (C.Build.Vinyl[k].Shape == 0) C.Build.Vinyl[k] = FRVVinyl(); else C.Build.Vinyl[k].Words = TEXT("GHAT KING 21");
		}
		const TArray<uint8> B = L.Greeting(0, 1, C);
		constexpr int32 Head = 13; // the fixed start of a greeting: mark, version, kind, two keys, who, you, here
		if (B.Num() > 1200) return FString::Printf(TEXT("%d bytes is too long"), B.Num());
		FRVCard Got; uint32 Sum = 0, Again = 0;
		FReader Q{B.GetData() + Head, B.Num() - Head};
		if (!ReadCard(Q, Got, Sum) || Q.Left != 0) return TEXT("not read to the end");
		if (!(Got.Build == C.Build) || Got.Car != C.Car || Got.Name != C.Name || Got.Road != C.Road) return FString::Printf(TEXT("card %d came out different"), n);
		// Cut short anywhere, it is refused. With noise in it, what comes out is still within the limits.
		FRVCard Cut; FReader Short{B.GetData() + Head, R.RandHelper(B.Num() - Head)};
		if (ReadCard(Short, Cut, Again)) return TEXT("half a card was taken");
		TArray<uint8> Bad = B;
		for (int32 i = 0; i < 12; ++i) Bad[Head + R.RandHelper(Bad.Num() - Head)] = uint8(R.RandHelper(256));
		FRVCard Odd; FReader Noise{Bad.GetData() + Head, Bad.Num() - Head};
		ReadCard(Noise, Odd, Again);
		for (int32 Row = RVPart::Swap; Row <= RVPart::Ink; ++Row) if (Row != RVPart::Layer) for (int32 k = 0; k < RVVinyl::Layers; ++k) { const int32 V = RVRow::Get(Odd.Build, Row, k); if (V < RVRow::Of(Row).Lo || V > RVRow::Of(Row).Hi) return TEXT("a number beyond its limits"); }
	}
	return FString();
}

void FRVLink::Tick(double Now, const FRVCard& Mine, bool bOpen)
{
	if (!Socket) return;
	bRoom = bOpen;
	if (Finding.IsValid() && Finding.IsReady()) { Mirrors = Finding.Get(); Finding.Reset(); }
	// Ask for our internet address until it is known, then now and then so the router keeps the door open.
	if ((IsHost() || !bUp) && Now_ != EMode::Nearby && Mirrors.Num() && Now > NextAsk)
	{
		NextAsk = Now + (Mapped.Port ? 15 : .8);
		TArray<uint8> Q = {0, 1, 0, 0, 0x21, 0x12, 0xA4, 0x42};
		Q.Append(Query, 12);
		for (const FPlace& M : Mirrors) SendTo(M, Q);
	}
	if (Now > NextHello)
	{
		NextHello = Now + (IsUp() ? .4 : .25);
		if (IsHost())
		{
			for (const FMate& To : Mates)
			{
				SendTo(To.Place, Greeting(0, To.Id, Mine));
				for (const FMate& M : Mates) if (M.Id != To.Id) SendTo(To.Place, Greeting(M.Id, To.Id, M.Card));
			}
			if (bOpen && HasRoom())
			{
				const TArray<uint8> Call = Greeting(0, Nobody, Mine);
				for (const FPlace& P : Knock) if (!Mates.ContainsByPredicate([&](const FMate& M) { return M.Place == P; })) SendTo(P, Call);
			}
		}
		else if (Now_ == EMode::Nearby && !bUp && Knock.Num() == 0)
		{
			const TArray<uint8> F = FWriter(uint8(::Find), 0, MyKey).B;
			for (uint16 P = FirstPort; P < FirstPort + 4; ++P)
			{
				if (P != Port) SendTo({0x7F000001, P}, F);
				SendTo({0xFFFFFFFF, P}, F);
				// Broadcast on each network by itself as well: Windows sends the general one out of only one.
				for (const FPlace& H : Home) SendTo({H.Ip | 0xFF, P}, F);
			}
		}
		else
		{
			const TArray<uint8> Mail = Greeting(Nobody, MyId, Mine);
			if (bUp) SendTo(Peer, Mail);
			else for (const FPlace& P : Knock) SendTo(P, Mail);
		}
	}
	if (IsUp() && Now > NextPing)
	{
		NextPing = Now + .5;
		FWriter W(Probe, Token, MyKey);
		W.Put(Now);
		if (IsHost()) { for (const FMate& M : Mates) SendTo(M.Place, W.B); } else SendTo(Peer, W.B);
	}
	if (IsHost() && RaceAt > Now && Now > NextGo)
	{
		NextGo = Now + .1;
		FWriter W(Start, Token, MyKey);
		W.Put(Race); W.Put(float(RaceAt - Now)); W.Put(uint8(RaceTime)); W.Put(uint8(RaceSky)); W.Put(uint8(RaceHazards));
		W.Put(uint8(RaceAI)); W.Put(uint8(RaceTraffic)); W.Put(RaceAt); W.Put(uint8(Grid.Num()));
		for (const int32 Id : Grid) W.Put(uint8(Id));
		for (const FMate& M : Mates) SendTo(M.Place, W.B);
	}
	uint8 Data[1500];
	const TSharedRef<FInternetAddr> From = ISocketSubsystem::Get(PLATFORM_SOCKETSUBSYSTEM)->CreateInternetAddr(FNetworkProtocolTypes::IPv4);
	int32 Num = 0;
	for (int32 Guard = 0; Guard < 400 && Socket && Socket->RecvFrom(Data, sizeof(Data), Num, *From); ++Guard)
		if (Num > 0) Read(Now, {IpOf(*From), uint16(From->GetPort())}, Data, Num);
	if (!Socket) return;
	if (IsHost())
	{
		for (int32 i = Mates.Num() - 1; i >= 0; --i)
			if (Now - Mates[i].Heard > Patience) { Said.Add(NameOf(Mates[i].Id) + TEXT(" has lost the connection")); Mates.RemoveAt(i); }
	}
	else if (const FMate* Boss = bUp ? Find(0) : nullptr; Boss && Now - Boss->Heard > Patience) { Close(); bLost = true; }
}

void FRVLink::ReadMirror(const uint8* D, int32 Num)
{
	// The answer of a STUN server: our address as the internet sees it, mixed with a fixed number.
	if (Num < 20 || D[0] != 1 || D[1] != 1 || FMemory::Memcmp(D + 8, Query, 12) != 0) return;
	for (int32 At = 20; At + 4 <= Num;)
	{
		const int32 Kind = D[At] << 8 | D[At + 1], Size = D[At + 2] << 8 | D[At + 3];
		if (At + 4 + Size > Num) return;
		if (Kind == 0x20 && Size >= 8 && D[At + 5] == 1)
		{
			const uint8* V = D + At + 6;
			Mapped = {(uint32(V[2]) << 24 | uint32(V[3]) << 16 | uint32(V[4]) << 8 | V[5]) ^ 0x2112A442u, uint16((V[0] << 8 | V[1]) ^ 0x2112)};
			return;
		}
		At += 4 + ((Size + 3) & ~3);
	}
}

void FRVLink::Read(double Now, const FPlace& From, const uint8* Data, int32 Num)
{
	if (Mirrors.Contains(From)) { ReadMirror(Data, Num); return; }
	FReader R{Data, Num};
	if (R.Get<uint16>() != Magic) return;
	const uint8 Its = R.Get<uint8>(), Kind = R.Get<uint8>();
	const uint16 Word = R.Get<uint16>(), Key = R.Get<uint16>();
	if (Its != Version) { if (!R.bBad && !IsUp() && !IsHost()) Refused = TEXT("Your friend has another version of the game. Both need the same one."); return; }
	if (R.bBad || Key == MyKey) return;
	if (Kind == ::Find)
	{
		// Somebody on this network is looking for a race. The knock back carries the token.
		if (IsHost() && bRoom && HasRoom()) { Knock.AddUnique(From); if (Knock.Num() > 16) Knock.RemoveAt(0); }
		return;
	}
	if (Now_ == EMode::Nearby && !bUp && Kind == Hello && Knock.Num() == 0) { Token = Word; Knock.Add(From); }
	if (Word != Token) return;

	// ---- who is it from
	FMate* Who = nullptr;
	if (IsHost())
	{
		Who = Mates.FindByPredicate([&](const FMate& M) { return M.Key == Key; });
		if (!Who)
		{
			if (Kind != Hello) return;
			if (!bRoom || !HasRoom()) { FWriter W(Full, Token, MyKey); W.Put(uint8(HasRoom() ? 2 : 1)); SendTo(From, W.B); return; }
			int32 Id = 1;
			while (Find(Id)) ++Id;
			Who = &Mates.AddDefaulted_GetRef();
			Who->Id = Id; Who->Key = Key; Who->Place = From;
			NextHello = 0;
			UE_LOG(LogTemp, Display, TEXT("Redline: player %d connected"), Id);
		}
		else if (!(Who->Place == From)) { if (Now - Who->Heard > 2 && Kind == Hello) Who->Place = From; else return; }
	}
	else
	{
		if (!bUp)
		{
			if (Kind == Full) { Refused = R.Get<uint8>() == 1 ? TEXT("That race is full: six can play.") : TEXT("They are racing now. You will be let in when they are back in the lobby."); return; }
			if (Kind != Hello) return;
			const uint8 About = R.Get<uint8>(), You = R.Get<uint8>();
			// Not let in yet, but this is a way that works.
			if (You == 0 || You >= Most) { Knock.AddUnique(From); if (Knock.Num() > 16) Knock.RemoveAt(0); return; }
			if (R.bBad || About != 0) return;
			bUp = true; MyId = You; Peer = From; NextHello = 0;
			Refused.Empty();
			Mates.Reset();
			Mates.AddDefaulted();
			R = FReader{Data + 8, Num - 8};
			UE_LOG(LogTemp, Display, TEXT("Redline: connected as player %d"), MyId);
		}
		Who = Mate(0);
		if (!Who) return;
		if (!(From == Peer)) { if (Now - Who->Heard > 2 && Kind == Hello) Peer = From; else return; }
		Who->Place = Peer;
	}
	Who->Heard = Now;

	switch (Kind)
	{
	case Hello:
	{
		const uint8 About = R.Get<uint8>(), You = R.Get<uint8>(), Here = R.Get<uint8>();
		const uint8 Wanted=R.Get<uint8>(), Flow=R.Get<uint8>();
		FRVCard C;
		uint32 Sum = 0;
		if (!ReadCard(R, C, Sum)) return;
		if (!IsHost())
		{
			if (About >= Most || About == MyId || You != MyId) return;
			if(About==0){ Requested=FMath::Min<int32>(2,Wanted); Density=FMath::Min<int32>(3,Flow); }
			if (!(Here >> MyId & 1)) { Close(); bLost = true; return; }
			for (int32 i = Mates.Num() - 1; i >= 0; --i) if (!(Here >> Mates[i].Id & 1)) { Said.Add(NameOf(Mates[i].Id) + TEXT(" has left")); Mates.RemoveAt(i); }
			if (!(Here >> About & 1)) return;
			Who = Mate(About);
			if (!Who) { Who = &Mates.AddDefaulted_GetRef(); Who->Id = About; }
		}
		const bool bNew = Who->CardNo == 0;
		if (bNew || Sum != Who->CardSum) { Who->CardSum = Sum; Who->CardNo = ++Cards; }
		Who->Card = C;
		if (bNew) Said.Add(NameOf(Who->Id) + (Who->Id == 0 ? TEXT(" is the host") : TEXT(" has joined")));
		break;
	}
	case Probe: { FWriter W(Reply, Token, MyKey); W.Put(R.Get<double>()); W.Put(Now); if (!R.bBad) SendTo(Who->Place, W.B); break; }
	case Reply:
	{
		const double Sent = R.Get<double>(), There = R.Get<double>(), T = Now - Sent;
		if (R.bBad || !(T >= 0 && T < 3) || !FMath::IsFinite(There)) return;
		Who->Trip += (T - Who->Trip) * .3;
		// The quickest answers tell the time best; let the record fade so a slow drift is followed.
		Who->BestTrip += .0004;
		if (T <= Who->BestTrip + .002) { Who->Ahead = There - (Sent + T / 2); Who->BestTrip = FMath::Min(Who->BestTrip, T); }
		break;
	}
	case Start:
	{
		const int32 Id = R.Get<int32>();
		const float Wait = R.Real(0, 30);
		const uint8 Time = R.Get<uint8>(), Sky = R.Get<uint8>(), Set = R.Get<uint8>(), AI=R.Get<uint8>(), Flow=R.Get<uint8>();
		const double Epoch=R.Get<double>();
		const uint8 Count = R.Get<uint8>();
		TArray<int32> Row;
		for (int32 i = 0; i < Count && i < Most; ++i) { const uint8 V = R.Get<uint8>(); if (V < Most) Row.AddUnique(V); }
		if (R.bBad || IsHost() || Id<=Race || !FMath::IsFinite(Epoch) || Count>Most || AI>2 || Flow>3 || Count+AI>Most || !Row.Contains(MyId)) return;
		Race = Id; RaceAt = Now + FMath::Max(0.0, Wait - Who->Trip / 2); RaceTime = FMath::Min<int32>(Time, 5); RaceSky = FMath::Min<int32>(Sky, 4); RaceHazards = FMath::Min<int32>(Set, 2);
		Grid = Row; HostStart=Epoch; RaceAI=AI; RaceTraffic=Flow; for(auto& B:Rivals) B=FMate{};
		for (FMate& M : Mates) M.Past.Reset();
		break;
	}
	case Robots:
	{
		if(IsHost() || Who->Id!=0 || R.Get<int32>()!=Race || Race<=0) return;
		FRVMoment Frame[2];
		for(int32 I=0;I<RaceAI;++I) if(!ReadMoment(R,Frame[I])) return;
		for(int32 I=0;I<RaceAI;++I)
		{
			auto& B=Rivals[I];
			if(B.Past.Num() && Frame[I].T<=B.Past.Last().T) continue;
			B.Past.Add(Frame[I]); B.StateAt=Now;
			if(B.Past.Num()>24) B.Past.RemoveAt(0);
		}
		break;
	}
	case State:
	{
		const uint8 About = R.Get<uint8>();
		FRVMoment M;
		if (!ReadMoment(R, M)) return;
		if (!IsHost()) { Who = About == MyId ? nullptr : Mate(About); if (!Who) return; }
		if (Who->Past.Num() && M.T <= Who->Past.Last().T) return; // late or twice
		Who->Past.Add(M);
		Who->StateAt = Now;
		if (Who->Past.Num() > 40) Who->Past.RemoveAt(0);
		if (IsHost() && Mates.Num() > 1)
		{
			// On to the others, on the host's clock.
			M.T -= Who->Ahead;
			FWriter W(State, Token, MyKey);
			W.Put(uint8(Who->Id));
			WriteMoment(W, M);
			for (const FMate& To : Mates) if (To.Id != Who->Id) SendTo(To.Place, W.B);
		}
		break;
	}
	case Bye:
		if (!IsHost()) { Close(); bLost = true; break; }
		Said.Add(NameOf(Who->Id) + TEXT(" has left"));
		{ const int32 Gone = Who->Id; Mates.RemoveAll([Gone](const FMate& M) { return M.Id == Gone; }); }
		break;
	default: break;
	}
}

void FRVLink::Send(double Now, const FRVMoment& Mine)
{
	if (!IsUp() || Now - SentAt < 1.0 / 32) return;
	SentAt = Now;
	FRVMoment M = Mine;
	M.T = Now;
	FWriter W(State, Token, MyKey);
	W.Put(uint8(MyId));
	WriteMoment(W, M);
	if (IsHost()) { for (const FMate& To : Mates) SendTo(To.Place, W.B); } else SendTo(Peer, W.B);
}

void FRVLink::Go(double Now, double Wait, int32 Time, int32 Sky, int32 Hazards)
{
	Race = FMath::Max(1, Race + 1); RaceAt = Now + Wait; RaceTime = Time; RaceSky = Sky; RaceHazards = Hazards; NextGo = 0;
	Grid = {0};
	for (FMate& M : Mates) { Grid.Add(M.Id); M.Past.Reset(); }
	Grid.Sort(); RaceAI=FMath::Min(Requested,Most-Grid.Num()); RaceTraffic=Density; HostStart=RaceAt; LastAI=0;
}

bool FRVLink::Sample(double Now, int32 Id, FRVMoment& Out) const
{
	const FMate* Who = Id>=Most && Id<Most+RaceAI ? &Rivals[Id-Most] : Find(Id);
	const FMate* Clock = IsHost() ? Who : Find(0); // what is passed on carries the host's time
	if (!Who || !Clock || Who->Past.Num() == 0) return false;
	const TArray<FRVMoment>& Past = Who->Past;
	const double T = Now + Clock->Ahead - Lag(Id);
	if (T >= Past.Last().T)
	{
		// Nothing newer yet: carry on the way the car was going, for a moment.
		Out = Past.Last();
		const double D = FMath::Min(.3, T - Out.T);
		Out.X += float((Out.V * FMath::Sin(Out.A) + Out.Lat * FMath::Cos(Out.A)) * D);
		Out.Z += float((Out.V * FMath::Cos(Out.A) - Out.Lat * FMath::Sin(Out.A)) * D);
		Out.Y += float(Out.V * FMath::Tan(Out.Slope) * D);
		Out.S += float(Out.V * D);
		return true;
	}
	int32 i = Past.Num() - 1;
	while (i > 0 && Past[i - 1].T > T) --i;
	Out = Past[i];
	if (i == 0) return true;
	const FRVMoment& A = Past[i - 1];
	const float K = float(FMath::Clamp((T - A.T) / FMath::Max(1e-4, Out.T - A.T), 0.0, 1.0));
	for (float FRVMoment::* F : {&FRVMoment::X, &FRVMoment::Y, &FRVMoment::Z, &FRVMoment::V, &FRVMoment::Lat, &FRVMoment::Steer, &FRVMoment::Pitch, &FRVMoment::Roll, &FRVMoment::Slope, &FRVMoment::Rpm, &FRVMoment::Gas, &FRVMoment::Brake, &FRVMoment::S, &FRVMoment::Slip, &FRVMoment::Boost})
		Out.*F = FMath::Lerp(A.*F, Out.*F, K);
	Out.A = A.A + float(RV::Wrap(Out.A - A.A)) * K;
	return true;
}

void FRVLink::BroadcastAI(double Now,const TArray<FRVMoment>& Positions)
{
	if(!IsHost() || !RaceAI || Positions.Num()!=RaceAI || Now-LastAI<1./30) return;
	LastAI=Now;
	FWriter W(Robots,Token,MyKey);
	W.Put(Race);
	for(auto Pose:Positions){Pose.T=Now;WriteMoment(W,Pose);}
	for(const auto& PeerCar:Mates) SendTo(PeerCar.Place,W.B);
}

double FRVLink::RoadTime(double Now) const
{
	const auto* HostPeer=Find(0);
	const double Offset=HostPeer && HostPeer->BestTrip<3 ? HostPeer->Ahead : HostStart-RaceAt;
	return FMath::Max(0.,IsHost()?Now-RaceAt:Now+Offset-HostStart);
}
