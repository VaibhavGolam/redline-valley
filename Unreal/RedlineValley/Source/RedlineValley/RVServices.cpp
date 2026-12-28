#include "RVTraffic.h"
#include "RVCity.h"
#include "RVTrack.h"
#include "RVWorld.h"
#include "Components/StaticMeshComponent.h"

using namespace RV;

// Compact, closed tours of the town. Sample once, including the lane offset,
// then round the corners. Progress is in samples at about two metres each.
void ARVTraffic::BuildServices()
{
	const auto& T=FRVTrack::Get();
	DistrictLanes.Reset();
	ActiveDistrict=-1;
	// Only one pool of local cars is rendered. Precompute the lane paths
	// for each town and swap their backing arrays at a district boundary.
	for (const auto& H:T.Hubs)
	{
		auto& Plans=DistrictLanes.AddDefaulted_GetRef();
		for(int32 I=0;I<Local.Num();++I)
		{
			auto& Plan=Plans.AddDefaulted_GetRef();
			const double A=T.Angle(H.Centre);
			const FVector2D Across(-FMath::Cos(A),FMath::Sin(A)), Along(FMath::Sin(A),FMath::Cos(A)), Mid=T.At(H.Centre);
			// Intersect the actual sloping feeders with the common cross streets.
			auto Foot=[&](int32 K,double Z)
			{
				const auto& St=T.Streets()[H.First+K];
				const FVector2D B=T.At(St.Base)-Mid, E=T.At(St.Base+St.Long)-Mid;
				const double ZB=B|Across, ZE=E|Across;
				const double V=FMath::Clamp(Z,ZB,ZE);
				return FVector2D(H.Centre+((B+(E-B)*((V-ZB)/(ZE-ZB)))|Along),V);
			};
			const int32 L=2-I%3, R=4+(I/3)%3;
			const double Z0=FMath::Max(Foot(L,-H.Width*((I/4)%3)).Y,Foot(R,-H.Width*((I/4)%3)).Y);
			const double Z1=FMath::Min(Foot(L,H.Width*(1+I%2)).Y,Foot(R,H.Width*(1+I%2)).Y);
			FVector2D Corners[]={Foot(L,Z0),Foot(R,Z0),Foot(R,Z1),Foot(L,Z1)};
			if (I%2) Swap(Corners[1],Corners[3]);
			for (int32 J=0;J<4;++J)
			{
				const auto C=Corners[J], D=Corners[(J+1)%4]-C, U=D.GetSafeNormal();
				// Positive lateral coordinates are on the right in the district plan.
				for (double M=0;M<D.Size();M+=2)
				{
					const auto Q=C+M*U+FVector2D(U.Y,-U.X)*1.95;
					const auto V=T.At(Q.X)+FVector2D(-FMath::Cos(A),FMath::Sin(A))*Q.Y;
					if(J%2==0 && M==38 && I%3==0) Plan.Stops.Add(Plan.Points.Num());
					Plan.Points.Add(FVector(V.X,V.Y,T.Height(Q.X)+.03));
				}
			}
			for(int32 Pass=0;Pass<6;Pass++)
			{
				const auto Old=Plan.Points;
				const int32 N=Old.Num();
				for(int32 J=0;J<N;++J) Plan.Points[J]=(Old[(J+N-1)%N]+Old[J]*2+Old[(J+1)%N])*.25;
			}
		}
	}
	static const int32 Tours[][5]={
		{2,4,3,0,7},{1,8,7,0,2},{3,4,6,2,0},{0,7,1,9,8},
		{4,2,10,11,3},{7,3,2,6,5},{3,1,8,7,4},{2,4,0,1,5}
	};
	for(int32 I=0;I<Local.Num();++I)
	{
		FMover& F=Local[I];
		const auto& K=Kinds[F.Kind];
		auto& R=Routes.AddDefaulted_GetRef();
		const bool Bus=K.Name==TEXT("bus"), Taxi=K.Name==TEXT("rickshaw");
		auto Add=[&](double S,double Dir)
		{
			const double A=T.Angle(S), U=Dir*T.Half(S)*(K.bSmall ? .62 : .48);
			const FVector2D P=T.At(S)+FVector2D(FMath::Cos(A),-FMath::Sin(A))*U;
			FVector V(P.X,P.Y,T.Height(S)+.03);
			if(R.Lane.Num())
			{
				const FVector Last=R.Lane.Last();
				const int32 N=FMath::CeilToInt32((Last-V).Size()/2.2);
				for(int32 J=1;J<N;++J) R.Lane.Add(FMath::Lerp(Last,V,double(J)/N));
			}
			R.Lane.Add(V);
		};
		const auto& Places=Tours[I%8];
		// Buses keep to the wide road, stopping at the stand and college in both directions.
		if(Bus)
		{
			for(int32 D:{1,-1}) for(int32 M=0;M<1100;M++)
			{
				const double At=D>0 ? 350+2*M : 2550-2*M;
				if(At==1790 || At==1060) R.Stops.Add(R.Lane.Num());
				Add(T.Out(At),T.bDown ? -D : D);
			}
		}
		else for(int32 J=0;J<5;++J)
		{
			const int32 A=I<8 ? J : (5-J)%5, B=I<8 ? (J+1)%5 : (9-J)%5;
			TArray<RVCity::FLeg> Legs;
			if(!RVCity::Route(RVCity::Stop(Places[A]),RVCity::Stop(Places[B]),Legs)) {R.Lane.Reset(); break;}
			if(Taxi) R.Stops.Add(R.Lane.Num());
			for(const auto& L:Legs)
			{
				const double Dir=FMath::Sign(L.To-L.From);
				for(double M=0; M<FMath::Abs(L.To-L.From); M+=2) Add(L.From+M*Dir,Dir);
			}
		}
		const int32 N=R.Lane.Num();
		if(N<20) continue;
		for(int32 Pass=0;Pass<4;++Pass)
		{
			const auto Orig=R.Lane;
			for(int32 J=0;J<N;++J) R.Lane[J]=(Orig[(J+N-1)%N]+Orig[J]*2+Orig[(J+1)%N])*.25;
		}
		if(Taxi || Bus)
		{
			if(const auto* Person=Props.Find(TEXT("walk1_2")))
				R.Rider=Put(Root,Person->Near,FTransform::Identity,true,0,8500);
			if(R.Rider) R.Rider->SetVisibility(false);
		}
		F.Cruise=Bus ? 9.0 : Taxi ? 6.8 : 7.7+(I%4)*.55;
	}
}

double ARVTraffic::CrossingLimit(double X,double Z,double A,double Long,double Want) const
{
	const auto& T=FRVTrack::Get();
	for(const auto& Cross:Walkways)
	{
		if(Cross.Delay>0 || !Cross.Body->IsVisible()) continue;
		const auto C=T.At(Cross.S);
		const double Along=(C.X-X)*FMath::Sin(A)+(C.Y-Z)*FMath::Cos(A);
		if(Along>0 && Along<32 && FMath::Abs((C.X-X)*FMath::Cos(A)-(C.Y-Z)*FMath::Sin(A))<7)
			Want=FMath::Min(Want,FMath::Max(0.,(Along-Long-3.5)*.82));
	}
	return Want;
}

// Yield to a vehicle already crossing the lane. Through traffic keeps priority.
double ARVTraffic::CityLimit(const FMover& F,double Want) const
{
	Want=CrossingLimit(F.X,F.Z,F.A,Kinds[F.Kind].Long,FMath::Min(Want,10.8));
	for(const auto& B:Local)
	{
		if(!B.bOn) continue;
		const double X=B.X-F.X,Z=B.Z-F.Z;
		if(FMath::Abs(X)>26 || FMath::Abs(Z)>26) continue;
		const double Front=X*FMath::Sin(F.A)+Z*FMath::Cos(F.A);
		if(Front<0 || FMath::Abs(X*FMath::Cos(F.A)-Z*FMath::Sin(F.A))>Kinds[F.Kind].Wide+Kinds[B.Kind].Wide+.22) continue;
		const double Forward=FMath::Cos(F.A-B.A);
		if(Forward<-.45) continue;
		Want=FMath::Min(Want,FMath::Max(0.,B.V*Forward+.82*(Front-Kinds[F.Kind].Long-Kinds[B.Kind].Long-2)));
	}
	return Want;
}

void ARVTraffic::RunServices(const FRVCarState& P,const FScene& Now,float Dt,bool bRun)
{
	const auto& T=FRVTrack::Get();
	const int32 District=T.District(P.S);
	const bool Reset=CityDrive!=Now.Drive || District!=ActiveDistrict;
	if (District!=ActiveDistrict)
	{
		auto ExchangeLanes=[&](int32 Index)
		{
			if(!DistrictLanes.IsValidIndex(Index)) return;
			for(int32 I=0;I<Routes.Num();++I)
			{
				auto& Plan=DistrictLanes[Index][I];
				Swap(Plan.Points,Routes[I].Lane);
				Swap(Plan.Stops,Routes[I].Stops);
			}
		};
		ExchangeLanes(ActiveDistrict); ExchangeLanes(District);
		ActiveDistrict=District;
	}
	CityDrive=Now.Drive;
	const bool InTown=(Now.bSprint || T.StreetsOpen()) && (T.InTown(P.S) || T.Out(P.Main)<T.Town+250) && !Now.bOncomingOnly;
	if(bRun) ServiceClock+=Dt;
	const int32 Amount=Now.Amount>0 ? (Now.Amount==1 ? 5 : Now.Amount==2 ? 11 : 16) : 0;
	for(int32 I=0;I<Local.Num();++I)
	{
		auto& F=Local[I]; auto& R=Routes[I]; const auto& K=Kinds[F.Kind];
		const int32 N=R.Lane.Num();
		if(N<20 || !InTown || I>=Amount)
		{
			F.bOn=false;
			if(R.Rider && R.Rider->IsVisible()) R.Rider->SetVisibility(false);
			continue;
		}
		auto At=[&](double Q)
		{
			Q=FMath::Fmod(Q+N,N);
			const int32 J=FMath::Clamp(int32(Q),0,N-1);
			return FMath::Lerp(R.Lane[J],R.Lane[(J+1)%N],Q-J);
		};
		if(Reset || !F.bOn)
		{
			R.Progress=FMath::Fmod(.19+I*.317,1.0)*N;
			if(District<0 && K.bHeavy) R.Progress=I==1 ? 680 : 1570;
			if(I==0) R.Progress=FMath::Max(1.,double(N)-35);
			// Put a local service a block ahead when starting in a side street.
			if((I==2 || I==3 || I==6) && FRVTrack::IsStreet(P.S))
			{
				const FVector Aim(P.X+FMath::Sin(P.A)*(42+8*I),P.Z+FMath::Cos(P.A)*(42+8*I),P.Y);
				double Best=95*95;
				for(int32 J=0;J<N;J+=4)
				{
					const double Gap=FVector::DistSquared(R.Lane[J],Aim);
					if(Gap<Best) {Best=Gap; R.Progress=J;}
				}
			}
			for(int32 J=0;J<12;++J)
			{
				const FVector V=At(R.Progress);
				bool Blocked=FVector2D::Distance({V.X,V.Y},{P.X,P.Z})<30;
				for(int32 M=0;M<I;++M) if(Local[M].bOn && FVector2D::Distance({V.X,V.Y},{Local[M].X,Local[M].Z})<12) Blocked=true;
				if(!Blocked) break;
				R.Progress=FMath::Fmod(R.Progress+41,N);
			}
			F.V=F.Cruise*.7; F.bOn=true;
			R.Hold=0; R.StopIndex=0;
			while(R.StopIndex<R.Stops.Num() && R.Stops[R.StopIndex]<R.Progress+3) ++R.StopIndex;
		}
		const FVector V=At(R.Progress), D=At(R.Progress+1)-At(R.Progress-1);
		F.X=V.X; F.Z=V.Y; F.A=FMath::Atan2(D.X,D.Y);
		const double Dist=FMath::Square(P.X-F.X)+FMath::Square(P.Z-F.Z);
		if(!bRun) continue;
		const double Sn=FMath::Sin(F.A),Cs=FMath::Cos(F.A);
		const FVector Future=At(R.Progress+4)-V;
		const double Curve=Wrap(FMath::Atan2(Future.X,Future.Y)-F.A);
		double Want=F.Cruise*(1-.22*World->Wetness())/(1+2.8*FMath::Abs(Curve));
		if(R.StopIndex<R.Stops.Num())
		{
			const double Gap=(R.Stops[R.StopIndex]-R.Progress)*2;
			if(Gap<15) Want=FMath::Min(Want,FMath::Sqrt(5*FMath::Max(0.,Gap)));
			if(Gap<.9) {++R.StopIndex; R.Hold=K.bHeavy ? 6+FMath::Fmod(60-FMath::Fmod(ServiceClock+6,60.),12.) : 5;}
		}
		R.Hold=FMath::Max(0.,R.Hold-Dt);
		if(R.Hold>0) Want=0;
		F.Stunned=FMath::Max(0.,F.Stunned-Dt);
		if(F.Stunned>0) Want=0;
		// Look ahead for cross traffic as well as following the vehicle in front.
		auto Yield=[&](double X,double Z,double A,double Speed,double L,double W,bool Priority)
		{
			X-=V.X; Z-=V.Y;
			if(FMath::Abs(X)>30 || FMath::Abs(Z)>30) return;
			const double Gap=X*Sn+Z*Cs,Side=X*Cs-Z*Sn;
			if(Gap<0) return;
			const double Along=FMath::Cos(A-F.A), Across=FMath::Sin(A-F.A);
			const double Ttc=FMath::Clamp(Gap/FMath::Max(F.V,3.),0.,2.);
			const double Limit=W+K.Wide+.24;
			if(Along<-.65 && FMath::Abs(Side)>Limit-.35) return;
			if(FMath::Abs(Side)>Limit && !(Priority && FMath::Abs(Across)>.5 && FMath::Abs(Side+Speed*Across*Ttc)<Limit+1)) return;
			const double GapLeft=Gap-K.Long-L-1.7;
			if(Along>.7) Want=FMath::Min(Want,FMath::Max(0.,Speed*Along+.85*(GapLeft-.8*F.V)));
			else if(Priority || GapLeft<0) Want=FMath::Min(Want,FMath::Max(0.,GapLeft*.8));
		};
		if(Dist<350*350)
		{
			Want=CrossingLimit(F.X,F.Z,F.A,K.Long,Want);
			Yield(P.X,P.Z,P.A,P.V,2.3,1,true);
			for(const auto& B:Fleet) if(B.bOn && B.Root->IsVisible()) Yield(B.X,B.Z,B.A,B.V,Kinds[B.Kind].Long,Kinds[B.Kind].Wide,true);
			for(int32 J=0;J<Local.Num();++J) if(I!=J && Local[J].bOn)
			{
				const auto& B=Local[J]; Yield(B.X,B.Z,B.A,B.V,Kinds[B.Kind].Long,Kinds[B.Kind].Wide,J<I);
			}
		}
		if(Dist<23*23 && Want<.5 && R.Hold==0 && HornWait<=0)
		{
			HornWait=5+I%4;
			HornHz=K.bHeavy?237:K.bSmall?490:376;
			HornLevel=.23f;
		}
		F.bBraking=Want<F.V-.4 || Want<.4;
		F.V=FMath::Max(0.,F.V+FMath::Clamp(Want-F.V,-6.*Dt,(K.bHeavy?1.45:2.2)*Dt));
		R.Progress+=F.V*Dt/FMath::Clamp(D.Size()*.5,1.,2.3);
		if(R.Progress>=N) {R.Progress-=N; R.StopIndex=0;}
		if(R.Rider)
		{
			const bool Boarding = R.StopIndex % 2 == 1;
			// Mirror a single four-second path. Hide only after the passenger
			// passes through the doorway, with a higher step on the bus.
			const double Phase = FMath::Clamp((R.Hold - .45) / 4., 0., 1.);
			const double Walk = Boarding ? Phase : 1. - Phase;
			const bool Active = R.Hold > 0 && Dist < 90*90 && Walk > .025;
			if (R.Rider->IsVisible() != Active) R.Rider->SetVisibility(Active);
			if (Active)
			{
				const double StepUp = 1. - FMath::SmoothStep(.06, .32, Walk);
				const double U = K.Wide + 2.25 * Walk - .38 * StepUp;
				const double Along = (K.bHeavy ? K.Long * .62 : -.24) + .52 * Walk * Walk;
				const double X = V.X + Cs*U + Sn*Along, Z = V.Y - Sn*U + Cs*Along;
				const double Y = FMath::Lerp(T.Surface(X,Z,V.Z), V.Z + (K.bHeavy ? .38 : .12), StepUp);
				const double Turn = F.A + (Boarding ? -UE_HALF_PI : UE_HALF_PI) - .45*Walk - .6*StepUp;
				const double Duck = FMath::Sin(UE_PI * StepUp);
				R.Rider->SetWorldLocationAndRotation(ToUE(X,Y,Z), FRotator(-9*Duck,YawDeg(Turn),0));
				R.Rider->SetWorldScale3D(FVector(1., 1., 1. - .09*Duck));
				const int32 Frame = Walk >= 1. ? 2 : FMath::FloorToInt((Boarding ? 1.-Walk : Walk)*32.) % Steps;
				if (const auto* Body = Props.Find(FString::Printf(TEXT("walk%d_%d"), (I + R.StopIndex/2)%3, Frame)))
					if (R.Rider->GetStaticMesh() != Body->Near.Mesh) R.Rider->SetStaticMesh(Body->Near.Mesh);
			}
		}
		if(Dist>280*280) continue;
		F.Root->SetWorldLocationAndRotation(ToUE(V.X,V.Z,V.Y),FRotator(FMath::RadiansToDegrees(FMath::Atan2(D.Z,FMath::Max(.01,D.Size2D()))),YawDeg(F.A),K.bSmall ? -Curve*16 : 0.));
		F.Spin=FMath::Fmod(F.Spin+Dt*F.V/K.Radius,UE_TWO_PI);
		if(Dist<80*80) for(int32 J=0;J<F.Wheels.Num();++J) if(F.Wheels[J])
			F.Wheels[J]->SetRelativeRotation(FQuat(FVector::UpVector,K.Wheels[J].bFront ? -Curve : 0.)*FQuat(FVector::RightVector,F.Spin));
	}
}
