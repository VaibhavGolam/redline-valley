using UnrealBuildTool;

public class RedlineValleyTarget : TargetRules
{
	public RedlineValleyTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("RedlineValley");
	}
}
