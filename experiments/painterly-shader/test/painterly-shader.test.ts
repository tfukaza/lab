import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import {
  bladeCurveAngleRadians,
  bladeCurveWeight,
  bladeDroopWeight,
  bladeRowHeightRatio,
  bladeRowWidth,
  buildBentBladeRows,
  buildBladeBendProfile,
  buildBladeVertexData,
} from '../src/generator/blade-geometry.js';
import {
  bladeDarkSideAmbientWeight,
  bladeDiffuseLightResponse,
  transformBladeInstanceNormal,
} from '../src/generator/blade-lighting-math.js';
import { buildFlowerDiscVertexData } from '../src/generator/flower-geometry.js';
import {
  bladeDensityProbability,
  bladeTiltRadians,
  bladeWindInfluenceMultiplier,
  clumpNoise2D,
  fbmNoise2D,
  perlinNoise2D,
  sampleBladeTiltPatch,
  voronoiNoise2D,
} from '../src/generator/blade-patch-noise.js';
import { FrameCadenceTracker, passesSixtyHertzCadence } from '../src/generator/frame-cadence.js';
import { cameraRelativeGroundDirection, encodeCrushDirection } from '../src/generator/interaction-motion.js';
import {
  defaultBladeModelParams,
  estimateTextureSamples,
  flowerHeadHeight,
  normalizeBladeSegments,
  shaderVariantKey,
} from '../src/generator/config.js';
import { SHOWCASE_TEXTURED_MESH_SCALE } from '../src/generator/showcase-material.js';
import { compileGraph } from '../src/ui/graph/compile.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';

describe('independent Painterly Shader experiment', () => {
  it('maps flower height and blade tilt fields directly', () => {
    assert.equal(flowerHeadHeight(6, 0), 0);
    assert.equal(flowerHeadHeight(6, 0.5), 3);
    assert.equal(flowerHeadHeight(6, 1), 6);
    assert.equal(flowerHeadHeight(6, Number.NaN), 0);
    const radians = (degrees: number) => (degrees * Math.PI) / 180;
    assert.ok(Math.abs(bladeTiltRadians(radians(32), 0.5) - radians(77)) < 1e-12);
    assert.ok(Math.abs(bladeTiltRadians(radians(32), 1) - radians(90)) < 1e-12);
    assert.ok(Math.abs(bladeTiltRadians(0, 1, radians(-15)) - radians(90)) < 1e-12);
  });

  it('attenuates mapped wind deterministically without exceeding the authored response', () => {
    assert.equal(bladeWindInfluenceMultiplier(1, 0, 0), 1);
    assert.equal(bladeWindInfluenceMultiplier(0.4, 0, 0.25), 0.4);
    assert.equal(bladeWindInfluenceMultiplier(1, 1, 0), 0);
    assert.equal(bladeWindInfluenceMultiplier(1, 1, 1), 1);
    assert.equal(bladeWindInfluenceMultiplier(0.8, 0.5, 0.25), 0.5);
    assert.equal(bladeWindInfluenceMultiplier(2, 2, 2), 1);
    assert.equal(bladeWindInfluenceMultiplier(-1, 0.5, 0.5), 0);
  });

  it('mirrors the independently toggled blade diffuse and translucency response', () => {
    const up = { x: 0, y: 1, z: 0 };
    const down = { x: 0, y: -1, z: 0 };
    const side = { x: 1, y: 0, z: 0 };
    const allOn = {
      diffuseEnabled: true,
      translucencyEnabled: true,
      translucencyStrength: 1,
      diffuseDirectionality: 1,
    };
    assert.equal(bladeDiffuseLightResponse(up, up, allOn), 1);
    assert.equal(bladeDiffuseLightResponse(down, up, allOn), 1);
    assert.equal(bladeDiffuseLightResponse(side, up, allOn), 0.5);
    assert.equal(
      bladeDiffuseLightResponse(down, up, { ...allOn, translucencyEnabled: false }),
      0,
    );
    assert.equal(
      bladeDiffuseLightResponse(up, up, { ...allOn, diffuseEnabled: false }),
      0,
    );
    assert.equal(
      bladeDiffuseLightResponse(side, up, { ...allOn, diffuseEnabled: false }),
      0.5,
    );
    assert.equal(
      bladeDiffuseLightResponse(side, up, {
        ...allOn,
        translucencyStrength: 1.5,
      }),
      0.75,
    );
    assert.equal(
      bladeDiffuseLightResponse(side, up, {
        ...allOn,
        diffuseEnabled: false,
        translucencyEnabled: false,
      }),
      0,
    );
    const flat = { ...allOn, diffuseDirectionality: 0 };
    const normal = { x: 0, y: 0.6, z: 0.8 };
    const response = bladeDiffuseLightResponse(normal, { x: 0, y: 0.8, z: 0.6 }, flat);
    assert.equal(
      response,
      bladeDiffuseLightResponse(
        { x: -normal.x, y: -normal.y, z: -normal.z },
        { x: 0, y: 0.8, z: 0.6 },
        flat,
      ),
    );
  });

  it('fills grazing and back-facing blade normals with fake ambient light', () => {
    const up = { x: 0, y: 1, z: 0 };
    assert.equal(bladeDarkSideAmbientWeight(up, up), 0);
    assert.equal(bladeDarkSideAmbientWeight({ x: 0, y: -1, z: 0 }, up), 1);
    assert.equal(bladeDarkSideAmbientWeight({ x: 1, y: 0, z: 0 }, up), 1);
    assert.ok(
      Math.abs(
        bladeDarkSideAmbientWeight({ x: 0, y: 1, z: 1 }, up)
        - (1 - Math.SQRT1_2),
      ) < 1e-12,
    );
  });

  it('transforms diagnostic normals with the shader instance normal transform', () => {
    const angle = Math.PI / 5;
    const axisX = { x: 2, y: 0, z: 0 };
    const axisY = { x: 0, y: 3 * Math.cos(angle), z: 3 * Math.sin(angle) };
    const axisZ = { x: 0, y: -0.5 * Math.sin(angle), z: 0.5 * Math.cos(angle) };
    const normal = transformBladeInstanceNormal({ x: 0, y: 0, z: 1 }, axisX, axisY, axisZ);
    const tangentLength = Math.hypot(axisY.x, axisY.y, axisY.z);
    const tangent = {
      x: axisY.x / tangentLength,
      y: axisY.y / tangentLength,
      z: axisY.z / tangentLength,
    };
    assert.ok(Math.abs(normal.x * tangent.x + normal.y * tangent.y + normal.z * tangent.z) < 1e-12);
    assert.ok(Math.abs(Math.hypot(normal.x, normal.y, normal.z) - 1) < 1e-12);
  });

  it('ships terrain props with embedded 1024-square textures', async () => {
    const io = new NodeIO();
    for (const file of ['public/models/terrain/rusting-relic.glb', 'public/models/terrain/rusty-stop-sign.glb']) {
      const document = await io.read(file);
      const textures = document.getRoot().listTextures();
      assert.equal(textures.length, 4);
      for (const texture of textures) {
        const image = texture.getImage();
        assert.ok(image);
        const metadata = await sharp(image).metadata();
        assert.equal(metadata.width, 1024);
        assert.equal(metadata.height, 1024);
      }
    }
  });

  it('ships one UV-mapped blue-stripe showcase mesh with only its base-color texture', async () => {
    const file = 'public/models/showcase/blue-stripe-silver.glb';
    assert.equal(fs.existsSync(file), true);

    const document = await new NodeIO().read(file);
    const root = document.getRoot();
    assert.equal(root.listScenes().length, 1);
    assert.equal(root.listNodes().length, 1);
    assert.equal(root.listMeshes().length, 1);

    const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
    assert.equal(primitives.length, 1);
    const primitive = primitives[0]!;
    assert.equal(primitive.getMode(), 4);
    assert.equal(primitive.getIndices()?.getCount(), 9414);
    assert.deepEqual(primitive.listSemantics(), [
      'POSITION',
      'NORMAL',
      'TANGENT',
      'TEXCOORD_0',
    ]);

    const positions = primitive.getAttribute('POSITION');
    const normals = primitive.getAttribute('NORMAL');
    const uvs = primitive.getAttribute('TEXCOORD_0');
    assert.ok(positions);
    assert.equal(positions.getCount(), 4554);
    assert.equal(normals?.getCount(), positions.getCount());
    assert.equal(uvs?.getCount(), positions.getCount());
    const minimum = positions.getMin([]);
    const maximum = positions.getMax([]);
    const scaledLongAxis =
      (maximum[0]! - minimum[0]!) * SHOWCASE_TEXTURED_MESH_SCALE;
    assert.ok(Math.abs(scaledLongAxis - 12) < 0.001);

    const materials = root.listMaterials();
    const textures = root.listTextures();
    assert.equal(materials.length, 1);
    assert.equal(textures.length, 1);
    const material = materials[0]!;
    const texture = textures[0]!;
    assert.equal(material.getBaseColorTexture(), texture);
    assert.equal(material.getMetallicRoughnessTexture(), null);
    assert.equal(material.getNormalTexture(), null);
    assert.equal(material.getEmissiveTexture(), null);
    assert.equal(material.getDoubleSided(), true);
    assert.equal(material.getAlphaMode(), 'OPAQUE');
    assert.equal(texture.getMimeType(), 'image/jpeg');
    const image = texture.getImage();
    assert.ok(image);
    const metadata = await sharp(image).metadata();
    assert.equal(metadata.width, 2048);
    assert.equal(metadata.height, 2048);

    const sceneSource = fs.readFileSync('src/generator/scene.ts', 'utf8');
    assert.match(
      sceneSource,
      /experimentAssetUrl\('models\/showcase\/blue-stripe-silver\.glb'\)/,
    );
    assert.match(sceneSource, /SHOWCASE_TEXTURED_MESH_SCALE/);
  });

  it('restores the static rusted car at 70 percent scale without the driving integration', () => {
    const sceneSource = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const appSource = fs.readFileSync('src/ui/App.svelte', 'utf8');
    const viewportSource = fs.readFileSync('src/ui/ViewportPane.svelte', 'utf8');

    assert.match(
      sceneSource,
      /experimentAssetUrl\('models\/terrain\/rusting-relic\.glb'\)[\s\S]*?44\.1[\s\S]*?'horizontal'/,
    );
    assert.doesNotMatch(sceneSource, /world-unit-reference-cube|MeadowVehicle|setDriveMode/);
    assert.doesNotMatch(appSource, /meadow-vehicle|drivingMode|vehicleTelemetry/);
    assert.doesNotMatch(viewportSource, /DrivingOverlay|Drive SUV|data-driving-mode/);
  });

  it('keeps the cube gizmo attached when its utility-layer handles are pressed', () => {
    const sceneSource = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const viewportSource = fs.readFileSync('src/ui/ViewportPane.svelte', 'utf8');
    const stylesSource = fs.readFileSync('src/ui/styles.css', 'utf8');
    assert.match(sceneSource, /new UtilityLayerRenderer\(this\.scene, false\)/);
    assert.match(sceneSource, /editorCubeUtilityLayer\.setRenderCamera\(this\.camera\)/);
    assert.match(sceneSource, /editorCubeUtilityLayer\.utilityLayerScene\.skipPointerMovePicking = false/);
    assert.match(sceneSource, /const forwardEditorGizmoPointer =/);
    assert.match(sceneSource, /utilityScene\.pick\(\s*pointerX,\s*pointerY/);
    assert.match(sceneSource, /new PointerInfo\(type, event, pick\)/);
    assert.match(sceneSource, /'pointermove',\s*\(event\) => forwardEditorGizmoPointer\(PointerEventTypes\.POINTERMOVE, event\)/);
    assert.match(sceneSource, /const projectedEditorAxes =/);
    assert.match(sceneSource, /Vector3\.Project\(\s*originWorld/);
    assert.match(sceneSource, /boundingBox\.vectorsWorld/);
    assert.match(sceneSource, /projected\.tipX/);
    assert.match(sceneSource, /const hitEditorAxis =/);
    assert.match(sceneSource, /projectedPixels \/ editorScreenDrag\.pixelsPerWorldUnit/);
    assert.match(sceneSource, /this\.camera\.detachControl\(\)/);
    assert.match(sceneSource, /clearGizmoOnEmptyPointerEvent = false/);
    assert.match(sceneSource, /makeHandleHoverObvious\(axis\.hoverMaterial\)/);
    assert.match(sceneSource, /emissiveColor = Color3\.FromHexString\('#fff000'\)/);
    assert.match(sceneSource, /editorCubeGizmos\.isHovered \? 'grab' : ''/);
    assert.doesNotMatch(viewportSource, /pointerProbe|viewport-pointer-probe|data-pointer-/);
    assert.doesNotMatch(stylesSource, /\.viewport-pointer-probe\s*{/);
  });

  it('maps sphere controls to the camera ground plane', () => {
    assert.deepEqual(cameraRelativeGroundDirection(0, -10, 0, 0, 0, 1), { x: 0, z: 1 });
    assert.deepEqual(cameraRelativeGroundDirection(0, -10, 0, 0, 1, 0), { x: 1, z: 0 });
    assert.deepEqual(encodeCrushDirection(1, 0), [255, 128]);
    assert.deepEqual(encodeCrushDirection(0, -1), [128, 0]);
  });

  it('tracks missed refreshes in a fixed-capacity cadence ring', () => {
    const tracker = new FrameCadenceTracker(5);
    for (const frameMs of [10, 20, 25, 34, 40, 15]) tracker.add(frameMs);
    const snapshot = tracker.snapshot();
    assert.equal(snapshot.samples, 5);
    assert.equal(snapshot.framesOver25Ms, 3);
    assert.equal(snapshot.framesOver33Ms, 2);
    assert.equal(snapshot.frameMaxMs, 40);
    assert.equal(passesSixtyHertzCadence(snapshot), false);
  });

  it('compiles the canonical graph into the renderer configuration', () => {
    const { compiled, issues } = compileGraph(createDefaultGraph(), createDefaultEnvironment());
    assert.deepEqual(issues, []);
    assert.equal(compiled.fieldSize, 104);
    assert.ok(compiled.layers.length > 0);
    assert.ok(compiled.groundColorExpr);
    assert.equal(estimateTextureSamples(compiled), 2);
    assert.match(shaderVariantKey(compiled), /procGround/);
    assert.equal(shaderVariantKey(compiled, true), 'production-reference');
  });

  it('samples current noise and vector-map fields deterministically', () => {
    const perlin = perlinNoise2D(0.37, -1.21, 1337);
    assert.equal(perlin, perlinNoise2D(0.37, -1.21, 1337));
    assert.notEqual(perlin, perlinNoise2D(0.37, -1.21, 7331));
    assert.equal(fbmNoise2D(0.37, -1.21, 1337), fbmNoise2D(0.37, -1.21, 1337));
    assert.equal(voronoiNoise2D(0.37, -1.21, 1337), voronoiNoise2D(0.37, -1.21, 1337));
    assert.equal(clumpNoise2D(0.37, -1.21, 1337), clumpNoise2D(0.37, -1.21, 1337));
    assert.notEqual(clumpNoise2D(0.37, -1.21, 1337), clumpNoise2D(0.37, -1.21, 7331));
    // The clump field is a dome carpet: every sample stays in range, and a
    // coarse sweep must find both near-floor valleys and tall dome peaks.
    let clumpMinimum = Number.POSITIVE_INFINITY;
    let clumpMaximum = Number.NEGATIVE_INFINITY;
    for (let sampleX = -8; sampleX <= 8; sampleX += 0.25) {
      for (let sampleZ = -8; sampleZ <= 8; sampleZ += 0.25) {
        const clump = clumpNoise2D(sampleX, sampleZ, 1337);
        assert.ok(clump >= 0 && clump <= 1);
        clumpMinimum = Math.min(clumpMinimum, clump);
        clumpMaximum = Math.max(clumpMaximum, clump);
      }
    }
    assert.ok(clumpMinimum < 0.05);
    assert.ok(clumpMaximum > 0.7);
    assert.ok(bladeDensityProbability(0.42, 1, 1.75) > 0.2);
    const tilt = sampleBladeTiltPatch(12.5, -8.75, 1337, 12, 0.5, 0.32);
    assert.deepEqual(tilt, sampleBladeTiltPatch(12.5, -8.75, 1337, 12, 0.5, 0.32));
    assert.ok(tilt.rgb.every((channel) => channel >= 0 && channel <= 1));
    assert.ok(Math.abs(Math.hypot(tilt.directionX, tilt.directionZ) - 1) < 1e-9);
  });

  it('builds segmented ribbons with authored outline curvature and row distribution', () => {
    const settings = { ...defaultBladeModelParams(), rootColor: '#587f49', tipColor: '#91b86f' };
    const blade = buildBladeVertexData(settings);
    const rows = settings.segments + 1;
    const verticesPerFace = rows * 2;
    assert.equal(blade.positions.length, verticesPerFace * 2 * 3);
    assert.equal(blade.indices.length, settings.segments * 4 * 3);
    assert.deepEqual(blade.foldWeights.slice(0, 2), [0, 0]);
    assert.deepEqual(blade.rowIndices.slice(0, 6), [0, 0, 1, 1, 2, 2]);
    for (let vertex = 0; vertex < verticesPerFace; vertex++) {
      const frontOffset = vertex * 3;
      const backOffset = (vertex + verticesPerFace) * 3;
      for (let component = 0; component < 3; component++) {
        assert.ok(
          Math.abs(blade.normals[frontOffset + component]! + blade.normals[backOffset + component]!)
            < 1e-12,
        );
        assert.ok(
          Math.abs(blade.specNormals[frontOffset + component]! + blade.specNormals[backOffset + component]!)
            < 1e-12,
        );
      }
    }
    assert.equal(bladeRowHeightRatio(0, 6, 0), 0);
    assert.equal(bladeRowHeightRatio(1, 6, 0), 1);
    assert.equal(bladeRowHeightRatio(3, 6, 0.5), 0.75);
    assert.equal(bladeRowHeightRatio(3, 6, 1), 0.5);
    const equalSpacings = Array.from({ length: settings.segments }, (_, index) =>
      bladeRowHeightRatio(index + 1, settings.segments, 1)
      - bladeRowHeightRatio(index, settings.segments, 1),
    );
    for (const spacing of equalSpacings) assert.ok(Math.abs(spacing - 1 / settings.segments) < 1e-12);

    const rootWidth = bladeRowWidth(0, 6, settings.width, 0.25, settings.topWidth, 0.5);
    const tipWidth = bladeRowWidth(6, 6, settings.width, 0.25, settings.topWidth, 0.5);
    assert.equal(rootWidth, settings.width);
    assert.equal(tipWidth, settings.topWidth);
    const linearMid = bladeRowWidth(3, 6, settings.width, 0, settings.topWidth, 1);
    assert.ok(Math.abs(linearMid - (settings.width + settings.topWidth) / 2) < 1e-12);
    const ellipticalMid = bladeRowWidth(3, 6, settings.width, 1, settings.topWidth, 1);
    const expectedEllipse =
      settings.topWidth + (settings.width - settings.topWidth) * Math.sqrt(1 - 0.5 ** 2);
    assert.ok(Math.abs(ellipticalMid - expectedEllipse) < 1e-12);
    const curvedWidths = Array.from({ length: 7 }, (_, row) =>
      bladeRowWidth(row, 6, settings.width, 0.25, settings.topWidth, 1),
    );
    for (let row = 1; row < curvedWidths.length; row++) {
      assert.ok(curvedWidths[row]! <= curvedWidths[row - 1]!);
    }

    assert.equal(bladeDroopWeight(0, settings.tipDropRatio), 0);
    assert.equal(bladeDroopWeight(1, settings.tipDropRatio), 1);
    assert.equal(
      bladeCurveWeight(
        settings.segments,
        settings.segments,
        settings.tipDropRatio,
        settings.subdivisionDistribution,
      ),
      1,
    );
    assert.equal(bladeCurveAngleRadians(3, 6, 0.25, 0, 0.5), 0);
    assert.equal(
      bladeCurveAngleRadians(3, 6, 0.25, 45, 0.5),
      bladeCurveAngleRadians(3, 6, 0.25, 90, 0.5) * 0.5,
    );
    const collapsed = buildBladeVertexData({ ...settings, subdivisionDistribution: 0 });
    assert.ok(collapsed.positions.every(Number.isFinite));
    assert.ok(collapsed.normals.every(Number.isFinite));
    assert.equal(normalizeBladeSegments(6.6), 7);
    assert.equal(normalizeBladeSegments(99), 12);
  });

  it('bends blade rows progressively without changing segment lengths', () => {
    const settings = defaultBladeModelParams();
    const profile = buildBladeBendProfile(
      settings.height,
      settings.segments,
      settings.tipDropRatio,
      settings.subdivisionDistribution,
    );
    const rows = buildBentBladeRows(profile, Math.PI / 2);
    assert.equal(rows.length, settings.segments + 1);
    for (let segment = 0; segment < profile.segmentLengths.length; segment++) {
      const lower = rows[segment]!;
      const upper = rows[segment + 1]!;
      assert.ok(
        Math.abs(Math.hypot(upper.y - lower.y, upper.z - lower.z) - profile.segmentLengths[segment]!)
          < 1e-12,
      );
      assert.equal(upper.tangentRadians, Math.PI / 2 * profile.segmentAngleWeights[segment]!);
      if (segment > 0) {
        assert.ok(profile.segmentAngleWeights[segment]! >= profile.segmentAngleWeights[segment - 1]!);
        assert.ok(upper.tangentRadians >= rows[segment]!.tangentRadians);
      }
      assert.ok(upper.y >= lower.y);
      assert.ok(upper.z >= lower.z);
    }
    const totalAuthoredLength = profile.segmentLengths.reduce((sum, length) => sum + length, 0);
    assert.ok(Math.abs(totalAuthoredLength - settings.height) < 1e-12);
    const top = rows.at(-1)!;
    const belowTop = rows.at(-2)!;
    const topSegmentLength = Math.hypot(top.y - belowTop.y, top.z - belowTop.z);
    const tangentY = (top.y - belowTop.y) / topSegmentLength;
    const tangentZ = (top.z - belowTop.z) / topSegmentLength;
    const rotatedFrontNormalY = Math.sin(top.tangentRadians);
    const rotatedFrontNormalZ = -Math.cos(top.tangentRadians);
    assert.ok(Math.abs(rotatedFrontNormalY - tangentZ) < 1e-12);
    assert.ok(Math.abs(rotatedFrontNormalZ + tangentY) < 1e-12);
  });

  it('builds conical octagonal flower heads with smooth rim normals', () => {
    const cone = buildFlowerDiscVertexData({
      radius: 1.6,
      segments: 8,
      normalStrength: 0.85,
      profile: 'cone',
      coneDepth: 0.4,
    });
    assert.equal(cone.positions.length / 3, 24);
    assert.equal(cone.indices.length, 24);
    assert.equal(cone.positions[1], -0.4);
    assert.deepEqual(cone.normals.slice(0, 3), [0, 1, 0]);
    assert.ok(cone.normals[3] !== 0 || cone.normals[5] !== 0);
  });

  it('keeps segmented view-facing deformation and interaction in the shader', () => {
    const plugin = fs.readFileSync('src/generator/blade-lighting-plugin.ts', 'utf8');
    const scene = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const viewportTools = fs.readFileSync('src/ui/ViewportToolRail.svelte', 'utf8');
    assert.match(plugin, /bladeSegmentAngle = bladeBend\.x \* bladeSegmentAngleWeights/);
    assert.match(plugin, /bladeBentCenter \+= vec2\(cos\(bladeSegmentAngle\), sin\(bladeSegmentAngle\)\)/);
    assert.doesNotMatch(plugin, /bladeBend \* bladeCurveWeight/);
    assert.match(plugin, /float bladeWidthOffset = positionUpdated\.x/);
    assert.match(plugin, /positionUpdated\.z -= bladeFacingSin \* bladeWidthOffset/);
    assert.match(plugin, /bladeRigidWeight = max/);
    assert.doesNotMatch(plugin, /bladeLegacyTipWeight/);
    assert.match(plugin, /texture2D\(bladeInteractionTrail, bladeInteractionTrailUv\)/);
    assert.match(plugin, /bladeTransformInstanceNormal/);
    assert.doesNotMatch(plugin, /bladeCompensateInstanceNormal/);
    assert.doesNotMatch(plugin, /normalUpdated\.xz = vec2/);
    assert.match(plugin, /vBladeSpecW = bladeTransformInstanceNormal\(bladeBentSpecNormal\)/);
    assert.match(scene, /view-facing moves ribbon width but does/);
    assert.match(scene, /not rotate lighting normals/);
    assert.match(plugin, /smithVisibility_GGXCorrelated\(bladeSpecNdotL\(info\.L\),bladeSpecNdotV\(\),alphaG\)/);
    assert.doesNotMatch(plugin, /bladeGlintGate/);
    assert.match(plugin, /uniform float bladeDiffuseEnabled/);
    assert.match(plugin, /uniform float bladeSpecularEnabled/);
    assert.match(plugin, /uniform float bladeTranslucencyEnabled/);
    assert.match(plugin, /uniform float bladeTranslucencyStrength/);
    assert.match(plugin, /uniform float bladeDarkSideAmbientBoost/);
    assert.match(plugin, /uniform float bladeAmbientIntensity/);
    assert.match(plugin, /uniform vec3 bladeAmbientColor/);
    assert.match(plugin, /uniform vec3 bladeSunLightDirection/);
    assert.match(plugin, /float backTransmission = max\(-facing, 0\.0\)/);
    assert.match(plugin, /float grazingWrap = 0\.5 \* \(1\.0 - abs\(facing\)\)/);
    assert.match(plugin, /finalSpecularScaled \*= bladeSpecularEnabled/);
    assert.match(plugin, /finalDiffuse \*= max\(/);
    assert.match(plugin, /float bladeDarkSideWeight = 1\.0 - bladeSunFacing/);
    assert.match(plugin, /surfaceAlbedo\s+\* bladeAmbientColor\s+\* bladeAmbientIntensity/s);
    assert.match(plugin, /attribute vec2 bladeBend/);
    assert.match(plugin, /bladeWindProfile \* bladeBend\.y/);
    assert.match(scene, /seeded\(blade\.seed \^ 0x71d5e7 \^ layerSalt\)/);
    assert.match(scene, /thinInstanceSetBuffer\('bladeBend', bendAndWind/);
    assert.match(scene, /setVerticesData\('bladeRowIndex'/);
    assert.match(scene, /CreateLineSystem\(\s*`blade-normal-debug:/);
    assert.match(scene, /'off' \| 'geometry' \| 'diffuse' \| 'specular' \| 'sun-response'/);
    assert.match(viewportTools, /Blade normal arrows/);
    assert.match(viewportTools, />Triangle surface</);
    assert.match(viewportTools, />Diffuse shader</);
    assert.match(viewportTools, />Specular shader</);
    assert.match(viewportTools, />Effective sun response</);
    assert.match(viewportTools, /Incoming sun/);
    assert.match(scene, /const incomingDirection = sunDirection\.normalize\(\)/);
    assert.match(scene, /new ShadowGenerator\(2048, this\.sun, true\)/);
  });

  it('offers deterministic production specimens without persisting preview state', () => {
    const scene = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const app = fs.readFileSync('src/ui/App.svelte', 'utf8');
    const viewportTools = fs.readFileSync('src/ui/ViewportToolRail.svelte', 'utf8');
    assert.match(scene, /const x = specimen \? 0/);
    assert.match(scene, /if \(specimen\) this\.placeSpecimen/);
    assert.match(scene, /const yaw = specimen\s*\?\s*0/);
    assert.match(scene, /const lean = specimen \? 0/);
    assert.match(scene, /const heightFactor = specimen\s*\?\s*1/);
    assert.match(scene, /bendAndWind\[bendAndWindOffset\] = specimen\s*\?\s*Math\.max\(0, Math\.min\(Math\.PI \/ 2, baseBend\)\)/);
    assert.match(scene, /this\.specimenViewFacing = specimen && viewFacingEnabled \? material\.viewFacing : 0/);
    assert.match(scene, /this\.camera\.alpha = layer\.kind === 'blades' \? -Math\.PI \/ 4/);
    assert.match(scene, /this\.camera\.beta = layer\.kind === 'blades' \? 1\.25/);
    assert.match(scene, /private frameBladeNormalProfile/);
    assert.match(scene, /this\.camera\.alpha = 0/);
    assert.match(scene, /this\.camera\.beta = 1\.5/);
    assert.match(scene, /sphereRadius: 0/);
    assert.match(viewportTools, />Full Meadow</);
    assert.match(viewportTools, /\sWind\s/);
    assert.match(viewportTools, /\sView-facing\s/);
    assert.doesNotMatch(app, /exportJson = JSON\.stringify\([^)]*previewState/s);
  });

  it('uses only the node-authored ground expression without ground image or emission paths', () => {
    const scene = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const terrainPlugin = fs.readFileSync('src/generator/terrain-plugin.ts', 'utf8');
    assert.equal(fs.existsSync('src/generator/assets/terrain'), false);
    assert.doesNotMatch(scene, /assets\/terrain|textureById|groundBounce/);
    assert.doesNotMatch(terrainPlugin, /painterlyGroundEmission/);
  });

  it('splits the workspace between the viewport and current node canvas', () => {
    const app = fs.readFileSync('src/ui/App.svelte', 'utf8');
    const nodeCanvas = fs.readFileSync('src/ui/NodeCanvasPane.svelte', 'utf8');
    assert.match(app, /data-view-mode={viewMode}/);
    assert.match(app, /<ViewportPane/);
    assert.match(app, /<NodeCanvasPane/);
    assert.match(nodeCanvas, /<GlobalSettingsSidebar/);
    assert.match(nodeCanvas, /<OutputNode/);
    assert.match(nodeCanvas, /<LayerNode/);
    assert.doesNotMatch(nodeCanvas, /GroundTextureNode|ground-texture|PlaceholderNode/);
  });

  it('separates the public tour gate from the URL-selected dev editor', () => {
    const app = fs.readFileSync('src/ui/App.svelte', 'utf8');
    const viewMode = fs.readFileSync('src/ui/view-mode.ts', 'utf8');
    const overlay = fs.readFileSync('src/ui/IntroOverlay.svelte', 'utf8');
    const wordmark = fs.readFileSync('src/ui/Wordmark.svelte', 'utf8');
    assert.match(viewMode, /get\('dev'\) === 'true'/);
    assert.match(viewMode, /appMode === 'public'\) return 'preview'/);
    assert.match(app, /initialAppMode\(window\.location\.search\)/);
    assert.match(app, /initialViewMode\(window\.location\.search, appMode\)/);
    assert.match(app, /introVisible = appMode === 'public'/);
    assert.match(app, /<IntroOverlay/);
    assert.match(overlay, /background: #101110/);
    assert.match(overlay, /animation: loading-dots/);
    assert.match(overlay, /\.loading-dots\s*\{[\s\S]*width: 3ch/);
    assert.match(overlay, /clip-path: inset\(0 2ch 0 0\)/);
    assert.match(overlay, /text="painterly shader"/);
    assert.match(overlay, />\s*Take a Tour\s*</);
    assert.doesNotMatch(overlay, />\s*Enter\s*</);
    assert.match(wordmark, /"Bitcount Single Variable"/);
    const bladeModelNode = fs.readFileSync('src/ui/nodes/BladeModelNode.svelte', 'utf8');
    assert.match(app, /import\('\.\.\/generator\/scene\.js'\)/);
    assert.match(app, /<IntroOverlay ready=\{sceneReady\}/);
    assert.match(overlay, /disabled=\{!ready \|\| starting\}/);
    assert.match(overlay, /font-family: "Bitcount Single Variable", ui-monospace, monospace;/);
    assert.match(overlay, /border-radius: 0;/);
    assert.match(bladeModelNode, /\{#await import\('\.\/BladeModelPreview\.svelte'\)\}/);
  });

  it('keeps shrub density thinning identical in color, leaf, and shadow passes', () => {
    const scene = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const materials = fs.readFileSync('src/generator/illustration-material.ts', 'utf8');
    assert.match(
      scene,
      /thinInstanceSetBuffer\('shrubDensityRatio', buffers\.densityRatios, 1, false\)/,
    );
    assert.match(materials, /if \(shrubCardRandom > shrubDensityRatio\)/);
    assert.equal(
      materials.match(/\$\{SHRUB_DENSITY_REJECT_VERTEX\}/g)?.length,
      3,
    );
    assert.equal(
      materials.match(/attribute float shrubDensityRatio;/g)?.length,
      3,
    );
    assert.equal(
      materials.match(/'shrubDensityRatio'/g)?.length,
      3,
    );
  });

  it('culls and reduces shrubs with projected-size LOD while keeping GPU buffers resident', () => {
    const scene = fs.readFileSync('src/generator/scene.ts', 'utf8');
    const shrubRenderer = scene.slice(
      scene.indexOf('class PainterlyShrubCover'),
      scene.indexOf('export interface TerrainPreviewState'),
    );
    assert.match(shrubRenderer, /classifyShrubLod\(pixels, placement, record\.lod\)/);
    assert.match(shrubRenderer, /Frustum\.GetPlanes\(cameraTransform\)/);
    assert.match(shrubRenderer, /lastLodCameraMatrix\.set\(transformValues\)/);
    assert.match(shrubRenderer, /ensureFarProxy\(this\.instanceCount\)/);
    assert.match(shrubRenderer, /thinInstanceBufferUpdated\('matrix'\)/);
    assert.match(shrubRenderer, /thinInstancePartialBufferUpdate\('shrubPatch', buffers\.count, 0\)/);
    assert.match(shrubRenderer, /thinInstanceCount = buffers\.count/);
    assert.match(shrubRenderer, /subsetShrubTemplate\(template, SHRUB_LOD_CARD_RATIO\.mid\)/);
    assert.match(shrubRenderer, /set\.midCardBuffers/);
    assert.match(shrubRenderer, /Math\.min\(2, layer\.surface\.subdivisions\)/);
    assert.match(shrubRenderer, /mesh\.rawBoundingInfo = new BoundingInfo/);
    assert.match(shrubRenderer, /const sampleHeight = compileFieldExpr\(layer\.fields\.height\)/);
    assert.match(shrubRenderer, /heightCap: placement\.canopyHeight \* heightFactor/);
    assert.match(shrubRenderer, /scaleVector\.set\(scale, scale \* heightFactor, scale\)/);
    assert.doesNotMatch(shrubRenderer, /renderingGroupId = 1/);
    assert.doesNotMatch(shrubRenderer, /alwaysSelectAsActiveMesh = true/);
    assert.match(scene, /await run\('no-shrubs'/);
    assert.match(scene, /await run\('shrub-full-detail'/);
  });

  it('does not import the production client, simulation, HUD, multiplayer, or production audio', () => {
    const files = fs.readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => /\.(ts|svelte)$/.test(file));
    const source = files.map((file) => fs.readFileSync(path.join('src', file), 'utf8')).join('\n');
    assert.doesNotMatch(source, /src\/client|src\/shared|GameScreen|Renderer3D|battle-audio|Colyseus/);
  });
});
