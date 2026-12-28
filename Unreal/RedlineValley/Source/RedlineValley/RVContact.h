#pragma once
#include "RVDrive.h"

// Plan-view convex body with clipped bumper corners. Width and length are half extents.
namespace RVContact
{
	struct FBody
	{
		FVector2D Centre, Forward, Left;
		double W,L,Cut;
		FBody(double X,double Z,double A,double Width,double Length)
			: Centre(X,Z),Forward(FMath::Sin(A),FMath::Cos(A)),Left(Forward.Y,-Forward.X),
			  W(Width*.949),L(Length*.967),Cut(FMath::Min(.23,Width*.23)) {}
		double Radius(const FVector2D& Axis) const
		{
			const double X=FMath::Abs(Axis|Left), Z=FMath::Abs(Axis|Forward);
			return W*X+L*Z-Cut*FMath::Min(X,Z);
		}
	};
	struct FHit { FVector2D Normal{}; double Depth=1.e9; };
	inline bool Overlap(const FBody& A,const FBody& B,FHit& Hit)
	{
		const auto Gap=A.Centre-B.Centre;
		if(Gap.SizeSquared()>FMath::Square(A.L+B.L+A.W+B.W)) return false;
		Hit.Depth=1.e9;
		for(const FBody* H:{&A,&B})
			for(const FVector2D& Axis:{H->Left,H->Forward,(H->Forward+H->Left)*.70710678118,(H->Forward-H->Left)*.70710678118})
			{
				const double D=Gap|Axis;
				const double Depth=A.Radius(Axis)+B.Radius(Axis)-FMath::Abs(D);
				if(Depth<=0) return false;
				if(Depth<Hit.Depth) { Hit.Depth=Depth; Hit.Normal=D<0?-Axis:Axis; }
			}
		return true;
	}
	inline double Resolve(FRVCarState& P,const FBody& A,const FVector2D& Other,const FHit& Hit,double Share)
	{
		const auto Velocity=A.Forward*P.V+A.Left*P.Lat;
		const double Closing=FMath::Max(0.,(Other-Velocity)|Hit.Normal);
		const auto Push=Hit.Normal*(FMath::Min(.55,Hit.Depth)*Share);
		P.X+=Push.X; P.Z+=Push.Y;
		P.V+=(A.Forward|Hit.Normal)*Closing*Share;
		P.Lat+=(A.Left|Hit.Normal)*Closing*Share;
		return Closing;
	}
}
