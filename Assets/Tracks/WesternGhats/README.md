# Western Ghats road data

V20 uses selected ghat sections. The gates trim the approach roads to keep each drive focused on the pass.

## Sources

- [roads.json](roads.json) stores longitude and latitude from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the Open Database License. The Kumbharli line comes from [way 165612357](https://www.openstreetmap.org/way/165612357). The other lines use OSRM routes on OpenStreetMap roads.
- The three local HGT files cover N16E073 through N18E073. They are one arc-second [Mapzen terrain tiles](https://registry.opendata.aws/terrain-tiles/) in Skadi format. See [terrain attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

## From coordinates to road

[prepare.mjs](prepare.mjs) cuts the six lines at the gates in metres along the original routes. It projects coordinates into local metres and samples the terrain every two metres along the road. The underlying elevation samples are roughly 30 metres apart. Interpolation, smoothing and grade limits reduce abrupt steps across cliffs and bridges. A separate 40 metre grid shapes the surrounding hills.

The displayed heights are estimates of the terrain at the gates. Local road cuts, bridge decks and very tight bends can differ from the real road. The game rounds the tightest corners for guardrail clearance. Shops, waterfalls, vegetation and the town are artistic reconstructions.

Karul and Bhuibawada share a grid origin at 16.544616° N, 73.831253° E. Their final samples share one position and elevation. The through drive uses Karul uphill, skips the duplicate junction point and continues down Bhuibawada. Reversing this line gives the other direction.

## Rebuild offline

From the project root, run `node Assets/Tracks/WesternGhats/prepare.mjs` to regenerate [ghats.json](ghats.json), followed by `npm run build`. Use `npm run tracks:check` to verify reproducibility without changing the data. Run `npm test` to check the finish gates, grade limits, reverse directions and junction continuity.
