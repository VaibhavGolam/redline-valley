#include "RVWheel.h"
#include "Misc/App.h"
#include "HAL/PlatformTime.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include "Windows/WindowsHWrapper.h"
THIRD_PARTY_INCLUDES_START
#ifndef DIRECTINPUT_VERSION
#define DIRECTINPUT_VERSION 0x0800
#endif
#include <dinput.h>
THIRD_PARTY_INCLUDES_END
#include "Windows/HideWindowsPlatformTypes.h"

struct FRVWheel::FDevice
{
	IDirectInput8W* Api=nullptr;
	IDirectInputDevice8W* Wheel=nullptr;
	IDirectInputEffect* Motor=nullptr;
	bool bAsk=false, bReleased=false;
	double Pulse=0;
	~FDevice()
	{
		if(Motor){ Motor->Stop(); Motor->Release(); }
		if(Wheel){ Wheel->Unacquire(); Wheel->Release(); }
		if(Api) Api->Release();
	}
	static BOOL CALLBACK Find(const DIDEVICEINSTANCEW* Info, void* Context)
	{
		auto& D=*static_cast<FDevice*>(Context);
		if(GET_DIDEVICE_TYPE(Info->dwDevType)!=DI8DEVTYPE_DRIVING) return DIENUM_CONTINUE;
		return SUCCEEDED(D.Api->CreateDevice(Info->guidInstance,&D.Wheel,nullptr))?DIENUM_STOP:DIENUM_CONTINUE;
	}
	bool Open(bool bFF)
	{
		HWND Window=GetForegroundWindow();
		DWORD Owner=0;
		if(!Window || !GetWindowThreadProcessId(Window,&Owner) || Owner!=GetCurrentProcessId()) return false;
		if(FAILED(DirectInput8Create(GetModuleHandleW(nullptr),DIRECTINPUT_VERSION,IID_IDirectInput8W,(void**)&Api,nullptr))) return false;
		Api->EnumDevices(DI8DEVCLASS_GAMECTRL,Find,this,DIEDFL_ATTACHEDONLY);
		if(!Wheel || FAILED(Wheel->SetDataFormat(&c_dfDIJoystick2))) return false;
		bAsk=bFF;
		if(FAILED(Wheel->SetCooperativeLevel(Window,DISCL_FOREGROUND|(bFF?DISCL_EXCLUSIVE:DISCL_NONEXCLUSIVE)))) return false;
		if(FAILED(Wheel->Acquire())) return false;
		if(bFF)
		{
			DWORD Axis=DIJOFS_X;
			LONG Dir=10000;
			DICONSTANTFORCE Initial={0};
			DIEFFECT FX={};
			FX.dwSize=sizeof(FX); FX.dwFlags=DIEFF_CARTESIAN|DIEFF_OBJECTOFFSETS;
			FX.dwDuration=110000; FX.dwGain=DI_FFNOMINALMAX; FX.dwTriggerButton=DIEB_NOTRIGGER;
			FX.cAxes=1; FX.rgdwAxes=&Axis; FX.rglDirection=&Dir;
			FX.cbTypeSpecificParams=sizeof(Initial); FX.lpvTypeSpecificParams=&Initial;
			Wheel->CreateEffect(GUID_ConstantForce,&FX,&Motor,nullptr);
		}
		return true;
	}
};
#else
struct FRVWheel::FDevice {};
#endif

FRVWheel::~FRVWheel(){ Close(); }
void FRVWheel::Close(){ Device.Reset(); }
bool FRVWheel::HasForce() const
{
#if PLATFORM_WINDOWS
	return Device && Device->Motor;
#else
	return false;
#endif
}

void FRVWheel::Poll(FRVInput& Input,const FRVCarState& Car,int32 Layout,int32 Gain,int32 Force)
{
#if PLATFORM_WINDOWS
	if(!FApp::HasFocus()){ Close(); return; }
	const double Now=FPlatformTime::Seconds();
	if(Device && Device->bAsk!=(Force>0)) Close();
	if(!Device)
	{
		if(Now<Retry) return;
		Retry=Now+2;
		Device=MakeShared<FDevice>();
		if(!Device->Open(Force>0)){ Close(); return; }
	}
	DIJOYSTATE2 State={};
	Device->Wheel->Poll();
	if(FAILED(Device->Wheel->GetDeviceState(sizeof(State),&State))){ Close(); return; }
	const float X=State.lX/32767.5f-1;
	if(FMath::Abs(X)>.018f) Input.Steer=FMath::Clamp((X-FMath::Sign(X)*.018f)*Gain/98.2f,-1.f,1.f);
	auto Axis=[Layout](LONG V){ return FMath::Clamp(((Layout>=4?V:65535-V)/65535.f-.03f)/.96f,0.f,1.f); };
	const bool bZ=Layout==2 || Layout==5;
	float Gas=Axis(bZ?State.lZ:State.lY), Brake=Axis((Layout==1 || Layout==4)?State.lZ:State.lRz);
	if(Layout==3){ const float Y=State.lY/32767.5f-1; Gas=FMath::Clamp(-Y-.02f,0.f,1.f); Brake=FMath::Clamp(Y-.02f,0.f,1.f); }
	// Never apply an inverted or missing axis as full throttle on first contact.
	if(Gas<.05f && Brake<.05f) Device->bReleased=true;
	if(Device->bReleased)
	{
		Input.Throttle=FMath::Max(Input.Throttle,Gas);
		Input.Brake=FMath::Max(Input.Brake,Brake);
	}
	Input.Handbrake|=(State.rgbButtons[0]&128)!=0;
	if(Device->Motor && Device->bReleased && Now>Device->Pulse)
	{
		Device->Pulse=Now+.02;
		const double Load=FMath::Min(1.,FMath::Abs(Car.V)/18.);
		const double Align=-X*(.16+.48*Load)*(1-.58*Car.Drift);
		const double Road=Load*(.024*FMath::Sin(Car.S*3.3)+.13*Car.Wall);
		DICONSTANTFORCE Power={LONG(FMath::Clamp((Align+Road)*Force*75.,-5500.,5500.))};
		DIEFFECT FX={}; FX.dwSize=sizeof(FX); FX.dwFlags=DIEFF_CARTESIAN|DIEFF_OBJECTOFFSETS;
		FX.cbTypeSpecificParams=sizeof(Power); FX.lpvTypeSpecificParams=&Power;
		Device->Motor->SetParameters(&FX,DIEP_TYPESPECIFICPARAMS|DIEP_START);
	}
#endif
}
