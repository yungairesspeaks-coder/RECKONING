# Implementation Roadmap and QA

## Build order
1. UE5 module setup, vehicle pawn, on-foot character and possession transfer.
2. Mission framework, persistent campaign state, required rival tracking, bosses and Boss Keys.
3. World Partition map, seven connected districts, gates and streaming.
4. Enterable buildings, interiors, pickups, doors, terminals and regeneration.
5. Enemy proximity alerts, tactical map, HUD and entrance/objective markers.
6. Driver-specific character Blueprints and vehicle-exit appearance.
7. Mission content, AI, cinematics, audio, VFX, secrets and unlocks.
8. Save/load, optimization, accessibility and platform validation.

## Acceptance checklist
- [ ] Enter/exit vehicle without collision trapping.
- [ ] Correct driver's on-foot look spawns.
- [ ] Enemy alert appears at configured detection range.
- [ ] Tactical map shows player and valid threat markers.
- [ ] Threat markers update and clear/downgrade correctly.
- [ ] Districts connect without unintended invisible barriers.
- [ ] Every marked building entrance leads to a working interior.
- [ ] Ammo and powerups affect actual inventory/combat.
- [ ] Doors/gates enforce keys and mission requirements.
- [ ] Regeneration restores configured resources.
- [ ] All 30 missions start, complete, save and resume.
- [ ] Required rivals tracked individually.
- [ ] Boss Keys awarded only after boss victory.
- [ ] Gates validate the correct Boss Key.
- [ ] Save/load preserves mission, key, driver and district state.
- [ ] C++ compiles and packaged builds are tested on target hardware.

This commit is a specification/data package only; it does not establish playable implementation or verified performance.