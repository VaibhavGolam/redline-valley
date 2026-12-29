using UnrealBuildTool;

public class RedlineValley : ModuleRules
{
	public RedlineValley(ReadOnlyTargetRules Target) : base(Target)
	{
		if (Target.Platform == UnrealTargetPlatform.Win64) PublicSystemLibraries.AddRange(new string[] { "dinput8.lib", "dxguid.lib" });
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] {
			"Niagara", "Core", "CoreUObject", "Engine", "RenderCore", "InputCore",
			"ProceduralMeshComponent", "Json", "MeshDescription", "StaticMeshDescription", "Slate", "SlateCore", "RHI", "Sockets", "ApplicationCore", "RedlineLoading"
		});
	}
}
