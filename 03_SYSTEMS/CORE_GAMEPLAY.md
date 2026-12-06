# Core Gameplay Systems

## Vehicle combat
Arcade throttle, steering, braking and handbrake; vehicle-specific handling/durability; primary and secondary weapons; special abilities; ammo types; projectile/explosion damage; collision forces; hazards; readable damage feedback; AI combat states.

## Vehicle entry/exit
Interact near an eligible vehicle to transfer controller possession to it. On exit, collision-sweep for a safe transform and spawn the active driver's on-foot character class. Preserve driver identity, health, inventory and campaign state. Prevent exits inside walls, other vehicles or lethal hazards; support re-entry and vehicle ownership checks.

## Driver-specific on-foot look
Each driver data record references their own character Blueprint/class, skeletal mesh, outfit materials, animation blueprint, accessories and optional voice set. Exiting a car spawns that driver's signature look, not a generic character. Missing references should warn during development and use only an explicitly configured test fallback.

## On-foot exploration
Third-person movement, camera, health, interaction trace and vehicle interaction. Buildings contain standard/special ammunition, temporary weapon boosts, health/armor, clues and secrets. Pickups update real inventory and weapon values; timed boosts need stacking rules and HUD timers.

## Doors, gates and regeneration
Door/gate states: Closed, Opening, Open, Closing, Locked, KeyRequired, MissionLocked, Disabled. Interactions require prompts, access checks, animation, collision updates, audio and persistence. Regeneration platforms restore configured on-foot health and optionally armor/ammo. Vehicle repair is separately configured.