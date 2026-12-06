# Unreal Engine 5 Architecture

## Suggested classes/subsystems
- `AReckoningVehiclePawn`: vehicle control, combat, health, enter/exit.
- `AReckoningOnFootCharacter`: movement, camera, interaction and health.
- `UCombatHealthComponent`: damage, repair and destroyed events.
- `AReckoningProjectile`: projectile collision, damage and impulse.
- `AWorldEncounterDirector`: encounter/wave orchestration.
- `AWorldInteractionActor`: repair, hazard, timed reward and story interaction.
- `UDriverDefeatCinematicComponent`: Sequencer/Niagara hooks.
- `UReckoningSoundtrackComponent` and `UMapMusicDirectorComponent`: music cue selection/crossfades.
- `UEnemyProximityAlertComponent`: hostile detection and alert events.
- `UReckoningCampaignSubsystem`: mission, Boss Key and district progression.
- `UReckoningMissionSubsystem`: objectives and completion.
- `UReckoningWorldMapSubsystem`: player, threat, entrance, objective and gate markers.
- `UDriverAppearanceDataAsset`: driver-specific on-foot appearance.

Use World Partition, Data Layers, Level Instances, Enhanced Input, UMG, Gameplay Tags, SaveGame, AI Perception, Behavior Trees or StateTree, Sequencer, Niagara and Chaos Vehicles where appropriate. Gameplay Ability System is optional.

Implement real mission state machines, required-driver tracking, boss rewards, gate checks, save/load, inventory/ammo consumption, powerup damage multipliers, keycard checks, safe vehicle exit, AI, HUD/map, interior streaming and audio/VFX wiring. A data field or design hook alone is not a completed feature.

Native 4K is a profiling target. 8K output/upscaling is aspirational and hardware-dependent. Console deployment requires authorized platform SDK/developer access and testing.