#pragma once
#include "CoreMinimal.h"
#include "RVDrive.h"

class FRVWheel
{
public:
	~FRVWheel();
	void Close();
	void Poll(FRVInput& Input, const FRVCarState& Car, int32 Layout, int32 Gain, int32 Force);
	bool Connected() const { return Device.IsValid(); }
	bool HasForce() const;
private:
	struct FDevice;
	TSharedPtr<FDevice> Device;
	double Retry=0;
};
