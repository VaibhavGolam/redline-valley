using UnrealBuildTool;

// The moving picture shown while the game starts. A module of its own because it must run before the engine is ready.
public class RedlineLoading : ModuleRules
{
	public RedlineLoading(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicIncludePaths.Add(ModuleDirectory);
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "MoviePlayer", "Slate", "SlateCore", "ImageWrapper", "ImageCore", "InputCore" });
	}
}
