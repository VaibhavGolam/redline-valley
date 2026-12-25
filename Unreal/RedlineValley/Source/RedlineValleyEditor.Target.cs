using UnrealBuildTool;

public class RedlineValleyEditorTarget : TargetRules
{
	public RedlineValleyEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("RedlineValley");
	}
}
