# Enemy Proximity Alerts and Tactical Map

When a hostile enters a configurable detection radius:
1. Display an alert such as **HOSTILE APPROACHING**.
2. Add a threat marker to the tactical map.
3. Keep the player's position and heading marker visible.
4. Indicate threat direction and approximate distance when detected.
5. Update marker position while tracked.
6. Clear or downgrade the alert when the enemy leaves detection, is defeated or becomes undetected.

Map layers: player, detected/last-known threats, objectives, Boss Key gates, enterable building entrances, pickups and regeneration platforms. Include zoom, pan, recenter, legend, minimap and full-screen map.

Do not reveal enemies through walls unless a scanner, ability, mission rule or accessibility setting explicitly permits it. Distinguish detected threats from last-known positions. Use shape/icon as well as color for accessibility.