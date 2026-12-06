using UnrealBuildTool;
using System.Collections.Generic;
public class RECKONINGTarget : TargetRules
{
    public RECKONINGTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_4;
        ExtraModuleNames.Add("RECKONING");
    }
}
