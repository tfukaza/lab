# Foliage shader pipeline

Grass blades, flower heads, and broadleaf plants use the same production
`BladeLightingPlugin`. The isolated preview changes placement and stage
visibility only; it does not substitute geometry, materials, or shaders.

The vertex pipeline applies authored curvature, optional view-facing width
rotation, the inverse-transpose thin-instance normal transform, then wind and
interaction rotations. Position, diffuse normal, and curved specular normal
follow the same deformation order.

Diffuse lighting intentionally retains the two-sided stylized response.
Specular lighting is coherent GGX: `N·L`, `N·V`, and `N·H` all use the curved
foliage specular normal. Roughness, specular intensity, glint spread, glint
color, tip bias, and root shading remain authored controls. There is no
horizontal sun-facing gate.

Specimen mode evaluates the selected layer at world coordinate `(0, 0)`,
disables interaction, and defaults wind off while preserving authored
view-facing. These controls are inspection-only state and never enter preset
JSON.
