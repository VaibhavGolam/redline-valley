#pragma once

#include "CoreMinimal.h"
#include "Async/Future.h"
#include "RVFleet.h"

class FSocket;

// Where the friend's car is and what it is doing, sent about thirty times a second.
struct FRVMoment
{
	double T = 0; // the sender's clock
	float X = 0, Y = 0, Z = 0, A = 0, V = 0, Lat = 0, Steer = 0, Pitch = 0, Roll = 0, Slope = 0, Rpm = 900, Gas = 0, Brake = 0, S = 0, Slip = 0, Boost = 0;
	int32 Gear = 1, Skid = 0;
	bool bHandbrake = false;
	float Finished = 0; // seconds from the start, 0 while still driving
};

// Who is driving what.
struct FRVCard
{
	FString Name, Car;
	FRVBuild Build;
	TMap<FString, int32> Look;
	bool bReady = false;
	int32 Road = 0; // the ghat they stand on: its number times two, plus one downhill
};

// Up to six games talking straight to each other, with no server and no account. The host makes a code that holds
// its addresses; every friend's game knocks on each of them. When a home router turns the knock away, the friend's
// own code, typed in by the host, makes both sides knock at once, which opens most routers.
// Friends talk only to the host, whose game passes on where everybody is.
class FRVLink
{
public:
	enum class EMode : uint8 { Off, Host, Join, Nearby };
	static constexpr int32 Most = 6;       // players, the host among them
	~FRVLink() { Close(); }

	static FString Check(); // sends cards through the wire format; empty when all is well
	bool Host();
	bool Join(const FString& Code);  // false when the code makes no sense
	bool Nearby();                   // look on this network
	void Deafen() { Knock.Reset(); }  // for tests: as if a router ate every knock
	bool AddReply(const FString& Code); // the host, given a friend's code
	void Close();
	// bOpen: the host lets newcomers in, which is so in the lobby and not during a race.
	void Tick(double Now, const FRVCard& Mine, bool bOpen);
	void Send(double Now, const FRVMoment& M);
	void Go(double Now, double Wait, int32 Time, int32 Sky, int32 Hazards); // the host starts a race

	EMode Mode() const { return Now_; }
	bool IsUp() const { return IsHost() ? Mates.Num() > 0 : bUp; }
	bool IsHost() const { return Now_ == EMode::Host; }
	bool HasRoom() const { return Mates.Num() + 1 < Most; }
	bool KnowsInternet() const { return Mapped.Port != 0; }
	bool Lost() { const bool b = bLost; bLost = false; return b; } // the host is gone; true once
	bool News(FString& Out) { if (Said.Num() == 0) return false; Out = Said[0]; Said.RemoveAt(0); return true; }
	double Waited(double Now) const { return Now - OpenedAt; }
	FString Code() const;
	FString Refused; // why the host does not let us in, empty when it does

	// Everybody else. The host is number 0, the others 1 to 5 in the order they came.
	struct FPlace { uint32 Ip = 0; uint16 Port = 0; bool operator==(const FPlace& O) const { return Ip == O.Ip && Port == O.Port; } };
	struct FMate
	{
		int32 Id = 0;
		FRVCard Card;
		int32 CardNo = 0; // another number whenever the car or clothes change
		double Trip = .05;
		double StateAt = 0; // when the last word about their car came
		// The way to them, their clock minus ours, and where their car was.
		FPlace Place;
		uint16 Key = 0;
		uint32 CardSum = 0;
		double Heard = 0, Ahead = 0, BestTrip = 9;
		TArray<FRVMoment> Past;
	};
	const TArray<FMate>& Others() const { return Mates; }
	const FMate* Find(int32 Id) const { return Mates.FindByPredicate([Id](const FMate& M) { return M.Id == Id; }); }
	FString NameOf(int32 Id) const;
	int32 Me() const { return MyId; }
	// The race the host called: its number, when it starts on this clock, the sky, the hazards, and the grid.
	int32 Density=2, Requested=2, RaceAI=0, RaceTraffic=0;
	double RoadTime(double Now) const;
	void BroadcastAI(double Now,const TArray<FRVMoment>& Positions);
	FMate Rivals[2];
	int32 Race = 0, RaceTime = 1, RaceSky = 0, RaceHazards = 0;
	double RaceAt = 0, HostStart=0, LastAI=0;
	TArray<int32> Grid;
	// A friend's car is shown a moment ago, smoothed between messages, so late ones do not make it jump.
	double Lag(int32 Id) const { return IsHost() || Id == 0 ? .11 : .16; }
	bool Sample(double Now, int32 Id, FRVMoment& Out) const;

private:
	EMode Now_ = EMode::Off;
	FSocket* Socket = nullptr;
	uint16 Port = 0, Token = 0, MyKey = 0;
	int32 MyId = 0, Cards = 0;
	TArray<FMate> Mates;
	FPlace Peer, Mapped;        // the host's address, and our own as the internet sees it
	TArray<FPlace> Home, Knock; // this computer's addresses, and where to knock
	TArray<FPlace> Mirrors;     // public servers that tell a computer its own internet address
	TFuture<TArray<FPlace>> Finding;
	TArray<FString> Said;
	uint8 Query[12] = {};
	bool bUp = false, bLost = false, bRoom = true;
	double OpenedAt = 0, NextHello = 0, NextPing = 0, NextAsk = 0, NextGo = 0, SentAt = 0;

	bool Open();
	FMate* Mate(int32 Id) { return Mates.FindByPredicate([Id](const FMate& M) { return M.Id == Id; }); }
	void SendTo(const FPlace& To, const TArray<uint8>& Bytes);
	TArray<uint8> Greeting(int32 Who, int32 You, const FRVCard& Card) const;
	void Read(double Now, const FPlace& From, const uint8* Data, int32 Num);
	void ReadMirror(const uint8* Data, int32 Num);
	bool Decode(const FString& Code, uint16& OutToken, TArray<FPlace>& Out) const;
};
