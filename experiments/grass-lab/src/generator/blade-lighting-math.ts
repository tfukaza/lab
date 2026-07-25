export interface Direction3 {
  x: number;
  y: number;
  z: number;
}

export interface BladeDiffuseControls {
  diffuseEnabled: boolean;
  translucencyEnabled: boolean;
  translucencyStrength: number;
  diffuseDirectionality: number;
}

function dot(a: Direction3, b: Direction3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalize(value: Direction3): Direction3 {
  const length = Math.hypot(value.x, value.y, value.z) || 1;
  return { x: value.x / length, y: value.y / length, z: value.z / length };
}

/**
 * Matches the shader's mask for the fake ambient fill. The sun-facing side
 * receives no boost; grazing and back-facing normals receive the full fill.
 */
export function bladeDarkSideAmbientWeight(
  normal: Direction3,
  lightDirection: Direction3,
): number {
  const facing = dot(normalize(normal), normalize(lightDirection));
  return 1 - Math.max(0, Math.min(1, facing));
}

/**
 * CPU mirror of bladeTransformInstanceNormal() in the GLSL plugin. Instance
 * axes include scale, so normals must use the inverse scale along each
 * normalized axis instead of the ordinary position/vector transform.
 */
export function transformBladeInstanceNormal(
  value: Direction3,
  axisX: Direction3,
  axisY: Direction3,
  axisZ: Direction3,
): Direction3 {
  const scaleX = Math.max(Math.hypot(axisX.x, axisX.y, axisX.z), 0.00001);
  const scaleY = Math.max(Math.hypot(axisY.x, axisY.y, axisY.z), 0.00001);
  const scaleZ = Math.max(Math.hypot(axisZ.x, axisZ.y, axisZ.z), 0.00001);
  const directionX = normalize(axisX);
  const directionY = normalize(axisY);
  const directionZ = normalize(axisZ);
  return normalize({
    x:
      directionX.x * (value.x / scaleX) +
      directionY.x * (value.y / scaleY) +
      directionZ.x * (value.z / scaleZ),
    y:
      directionX.y * (value.x / scaleX) +
      directionY.y * (value.y / scaleY) +
      directionZ.y * (value.z / scaleZ),
    z:
      directionX.z * (value.x / scaleX) +
      directionY.z * (value.y / scaleY) +
      directionZ.z * (value.z / scaleZ),
  });
}

/**
 * CPU mirror of bladeDiffuseFacing() and its directionality mix in the GLSL
 * plugin. Used by the specimen heatmap so its triangle colors have the same
 * meaning as the actual direct-light diffuse response.
 */
export function bladeDiffuseLightResponse(
  normal: Direction3,
  lightDirection: Direction3,
  controls: BladeDiffuseControls,
): number {
  const n = normalize(normal);
  const light = normalize(lightDirection);
  const facing = Math.max(-1, Math.min(1, dot(n, light)));
  const diffuseEnabled = controls.diffuseEnabled ? 1 : 0;
  const translucencyEnabled = controls.translucencyEnabled ? 1 : 0;
  const translucencyStrength = Math.max(0, Math.min(2, controls.translucencyStrength));
  const frontDiffuse = Math.max(facing, 0) * diffuseEnabled;
  const backTransmission = Math.max(-facing, 0);
  const grazingWrap = 0.5 * (1 - Math.abs(facing));
  const transmission =
    (backTransmission + grazingWrap) * translucencyEnabled * translucencyStrength;
  const active = Math.max(
    diffuseEnabled,
    translucencyEnabled * Math.min(translucencyStrength, 1),
  );
  const directionality = Math.max(0, Math.min(1, controls.diffuseDirectionality));
  return Math.max(
    0,
    0.5 * active + (frontDiffuse + transmission - 0.5 * active) * directionality,
  );
}
