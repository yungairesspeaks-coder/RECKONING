using UnrealBuildTool;
public class RECKONING : ModuleRules
{
    public RECKONING(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[] {
            "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput",
            "GameplayTags", "UMG", "AIModule", "Niagara", "ChaosVehicles",
            "HTTP", "Json", "JsonUtilities"
        });
    }
}
