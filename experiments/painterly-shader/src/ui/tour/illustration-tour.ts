import type {
  CompiledGrassLayer,
  CompiledMeadow,
  CompiledShrubLayer,
} from '../../generator/config.js';
import type {
  TerrainCameraState,
  TourPresentationStage,
} from '../../generator/scene.js';
import { compileGraph } from '../graph/compile.js';
import { loadPresetGraph } from '../graph/presets.js';
import { createDefaultEnvironment } from '../environment/presets.js';
import type { MeadowEnvironmentConfig } from '../environment/types.js';

export type IllustrationTourSection = 'terrain' | 'grass' | 'shrubs' | 'finish';

export interface IllustrationTourChapter {
  id: string;
  section: IllustrationTourSection;
  kicker: string;
  title: string;
  body: string;
  camera: TerrainCameraState;
  subject: { kind: 'meadow' } | { kind: 'layer'; layerId: string };
  config: CompiledMeadow;
  presentation: TourPresentationStage;
}

export interface IllustrationTourDefinition {
  id: 'illustration-meadow';
  title: string;
  environment: MeadowEnvironmentConfig;
  chapters: IllustrationTourChapter[];
}

const CONTOUR_GRASS_ID = 'n71';
const HIGHLIGHT_GRASS_ID = 'n98';
const SHRUB_ID = 'n134';

const camera = (
  alpha: number,
  beta: number,
  radius: number,
  target: [number, number, number] = [0, 0, 0],
): TerrainCameraState => ({ alpha, beta, radius, target });

const topDownCamera = (): TerrainCameraState =>
  camera(-Math.PI / 2, 0.08, 165);

function enabledLayers(
  finalConfig: CompiledMeadow,
  enabledLayerIds: readonly string[] = [],
): CompiledMeadow {
  const enabled = new Set(enabledLayerIds);
  const config = structuredClone(finalConfig);
  config.layers = config.layers.map((layer) => ({
    ...layer,
    enabled: enabled.has(layer.id),
  }));
  config.stages = {
    ...config.stages,
    bladeCover: enabled.has(CONTOUR_GRASS_ID) || enabled.has(HIGHLIGHT_GRASS_ID),
    shrubCover: enabled.has(SHRUB_ID),
  };
  config.wind = { ...config.wind, speed: 0 };
  return config;
}

function grassLayer(config: CompiledMeadow, id: string): CompiledGrassLayer {
  const layer = config.layers.find(
    (candidate): candidate is CompiledGrassLayer =>
      candidate.id === id && candidate.kind === 'blades',
  );
  if (!layer) throw new Error(`The Illustration Meadow tour is missing grass layer ${id}.`);
  return layer;
}

function shrubLayer(config: CompiledMeadow): CompiledShrubLayer {
  const layer = config.layers.find(
    (candidate): candidate is CompiledShrubLayer =>
      candidate.id === SHRUB_ID && candidate.kind === 'shrub',
  );
  if (!layer) throw new Error(`The Illustration Meadow tour is missing shrub layer ${SHRUB_ID}.`);
  return layer;
}

function neutralizeShrub(layer: CompiledShrubLayer): void {
  layer.gradientStops = [
    { t: 0, color: '#727272' },
    { t: 1, color: '#d2d2d2' },
  ];
  layer.fields.cardAlpha = { kind: 'constant', value: 1 };
  layer.fields.cardTint = null;
  layer.clump = {
    ...layer.clump,
    tintStrength: 0,
    bandCount: 2,
    cardBandOffset: 0,
    cardJagStrength: 0,
    rimStrength: 0,
    coreBandOffset: 0,
    coreJagStrength: 0,
  };
}

function presentation(
  visibleLayerIds: readonly string[] = [],
  shrubParts: Partial<TourPresentationStage['shrubParts']> = {},
): TourPresentationStage {
  return {
    visibleLayerIds,
    shrubParts: {
      core: false,
      cards: false,
      leaves: false,
      ...shrubParts,
    },
  };
}

function chapter(
  config: CompiledMeadow,
  id: string,
  section: IllustrationTourSection,
  kicker: string,
  title: string,
  body: string,
  cameraState: TerrainCameraState,
  presentation: TourPresentationStage,
  subject: IllustrationTourChapter['subject'] = { kind: 'meadow' },
): IllustrationTourChapter {
  return {
    id,
    section,
    kicker,
    title,
    body,
    camera: cameraState,
    presentation,
    subject,
    config,
  };
}

/**
 * Builds an authored presentation from bundled presets. The tour owns cloned
 * snapshots and never replaces or writes the graph/environment being edited.
 */
export async function createIllustrationTour(): Promise<IllustrationTourDefinition> {
  const graph = await loadPresetGraph('illustration-meadow');
  if (!graph) throw new Error('The Illustration Meadow tour preset is unavailable.');

  const environment = createDefaultEnvironment();
  const result = compileGraph(graph, environment);
  if (result.issues.length > 0) {
    throw new Error(`The Illustration Meadow tour is invalid: ${result.issues.join('; ')}`);
  }

  const finalConfig = structuredClone(result.compiled);

  const field = enabledLayers(finalConfig);
  field.groundColorExpr = { kind: 'constant', color: '#7fba26' };
  field.groundNormal = null;
  field.groundShading = 'pbr';
  field.shadeRampStops = null;
  field.shadeNoiseExpr = null;
  field.illustration = { ...field.illustration, jagStrength: 0 };

  const silhouette = structuredClone(field);
  silhouette.groundNormal = structuredClone(finalConfig.groundNormal);

  const color = structuredClone(silhouette);
  color.groundColorExpr = structuredClone(finalConfig.groundColorExpr);

  const ink = structuredClone(color);
  ink.groundShading = 'illustration';
  ink.illustration = { ...structuredClone(finalConfig.illustration), jagStrength: 0 };
  ink.shadeRampStops = structuredClone(finalConfig.shadeRampStops);

  const brokenEdge = structuredClone(ink);
  brokenEdge.illustration = structuredClone(finalConfig.illustration);
  brokenEdge.shadeNoiseExpr = structuredClone(finalConfig.shadeNoiseExpr);

  const contourGrass = enabledLayers(brokenEdge, [CONTOUR_GRASS_ID]);
  const highlightedGrass = enabledLayers(brokenEdge, [
    CONTOUR_GRASS_ID,
    HIGHLIGHT_GRASS_ID,
  ]);

  const authoredShrub = shrubLayer(finalConfig);

  const shrubCore = enabledLayers(brokenEdge, [
    CONTOUR_GRASS_ID,
    HIGHLIGHT_GRASS_ID,
    SHRUB_ID,
  ]);
  const coreLayer = shrubLayer(shrubCore);
  neutralizeShrub(coreLayer);
  coreLayer.clump.tuftDensity = 0;
  coreLayer.clump.leafDensity = 0;

  const shrubCards = structuredClone(shrubCore);
  shrubLayer(shrubCards).clump.tuftDensity = authoredShrub.clump.tuftDensity;

  const paintedShrubs = enabledLayers(brokenEdge, [
    CONTOUR_GRASS_ID,
    HIGHLIGHT_GRASS_ID,
    SHRUB_ID,
  ]);
  shrubLayer(paintedShrubs).clump.leafDensity = 0;

  const leafyShrubs = enabledLayers(brokenEdge, [
    CONTOUR_GRASS_ID,
    HIGHLIGHT_GRASS_ID,
    SHRUB_ID,
  ]);
  const finalVisibleLayerIds = finalConfig.layers
    .filter((layer) => layer.enabled)
    .map((layer) => layer.id);
  const finishedPresentation = (): TourPresentationStage =>
    presentation(finalVisibleLayerIds, {
      core: true,
      cards: true,
      leaves: true,
    });
  const scenicCamera = (): TerrainCameraState =>
    camera(-Math.PI / 2, 0.4, 165);
  const creditsCamera = (): TerrainCameraState =>
    camera(-Math.PI / 4, 1.5, 205, [0, 2, 0]);
  const sunlightCameraAlpha =
    ((finalConfig.lighting.sunAzimuth - 90) * Math.PI) / 180;

  return {
    id: 'illustration-meadow',
    title: 'How we painted a meadow',
    // App.svelte keeps this authored mix muted until the ambience chapter.
    environment,
    chapters: [
      chapter(field, 'field', 'terrain', '01 Foundation', 'Begin with a green plate',
        'We first start with a very basic green plate.',
        camera(-Math.PI / 2, 0.4, 165), presentation()),
      chapter(silhouette, 'silhouette', 'terrain', '02 Bumps', 'Bumps',
        'We use a normal map to create noticeable bumps on the field.',
        topDownCamera(), presentation()),
      chapter(color, 'color', 'terrain', '03 · Palette', 'Paint in variation',
        'Flat color became overlapping fields of green and warm light. The variation is procedural, but it is arranged in large painted masses instead of noisy pixels.',
        topDownCamera(), presentation()),
      chapter(ink, 'ink', 'terrain', '04 · Light', 'Turn light into ink',
        'Instead of the usual physics-based light, we use a custom shader that detects the direction of the sun and paints shadows onto the ground.',
        topDownCamera(), presentation()),
      chapter(brokenEdge, 'edge', 'terrain', '05 · Texture', 'Break the edge',
        'A perfectly clean boundary felt synthetic. World-space noise roughens the terminator so the shadow reads like a drawn edge instead of a mathematical contour.',
        topDownCamera(), presentation()),
      chapter(contourGrass, 'grass', 'grass', '06 Grass', 'Grass',
        'We place grasses that match the color of the ground and the shadows we painted in earlier.',
        topDownCamera(), presentation([CONTOUR_GRASS_ID])),
      chapter(highlightedGrass, 'highlight', 'grass', '07 · Highlights', 'Add a highlight register',
        'Add a second layer of taller, brightly colored grasses that adds highlights to simulate strands of grass with strong specular lighting.',
        camera(-1.28, 1.14, 76, [6, 0, -4]), presentation([CONTOUR_GRASS_ID, HIGHLIGHT_GRASS_ID])),
      chapter(shrubCore, 'blob', 'shrubs', '08 · Canopy volume', 'Fuse growth into a blob',
        'The scaffold itself stays invisible. Instead, its joints become overlapping metaballs, and Surface Nets extracts one smooth hull whose normals make the whole canopy read as a single soft volume.',
        camera(-1.42, 1.05, 52, [10, 1, -4]), presentation([CONTOUR_GRASS_ID, HIGHLIGHT_GRASS_ID, SHRUB_ID], { core: true })),
      chapter(shrubCards, 'billboards', 'shrubs', '09 · Surface marks', 'Cover it with billboards',
        'We cover the neutral canopy with many small billboard cards. Each card begins as a collapsed quad anchored to the hull, then the vertex shader opens it toward the camera to build the shrub silhouette from inexpensive, view-facing marks.',
        camera(-1.18, 1.16, 43, [10, 1.5, -4]), presentation([CONTOUR_GRASS_ID, HIGHLIGHT_GRASS_ID, SHRUB_ID], { core: true, cards: true })),
      chapter(paintedShrubs, 'shrub-ink', 'shrubs', '10 · Painted shader', 'Shade the cards like paint',
        'The production shader clips each card with a noisy mask, quantizes light into color bands, breaks their boundaries, adds field-driven tint and a restrained rim, and shades the inset core with the same visual language.',
        camera(-1.05, 1.22, 48, [8, 1.5, -3]), presentation([CONTOUR_GRASS_ID, HIGHLIGHT_GRASS_ID, SHRUB_ID], { core: true, cards: true })),
      chapter(leafyShrubs, 'leaves', 'shrubs', '11 · Leaf highlights', 'Add highlight leaves',
        'Leaves are a second sampled card shell, not details baked into the blob. A sun-facing and silhouette gate keeps the bright marks selective, while independent offset, size, and facing jitter loosen their edge.',
        camera(sunlightCameraAlpha, 1.5, 12, [10, 3, -4]), presentation([CONTOUR_GRASS_ID, HIGHLIGHT_GRASS_ID, SHRUB_ID], { core: true, cards: true, leaves: true })),
      chapter(finalConfig, 'breathe', 'finish', '12 · Motion', 'Let the system breathe',
        'Finally, shared wind ties grass, shrub cards, leaves, cores, and their shadows together. The finished meadow is a stack of small systems designed to reinforce the same illustration.',
        scenicCamera(), finishedPresentation()),
      chapter(finalConfig, 'ambience', 'finish', '13 Sound', 'Add chill ambience sound effects',
        'Add chill ambience sound effects.',
        scenicCamera(), finishedPresentation()),
      chapter(finalConfig, 'music', 'finish', '14 Music', 'Cue vibey music',
        'Cue vibey music.',
        scenicCamera(), finishedPresentation()),
      chapter(finalConfig, 'credits-intro', 'finish', '15 Roll the credits', 'Roll the credits',
        'Roll the credits.',
        scenicCamera(), finishedPresentation()),
      // An unnumbered scroll panel lets the Chapter 15 card leave the viewport
      // naturally before the credits take over the meadow.
      chapter(finalConfig, 'credits', 'finish', '', 'Credits',
        '',
        creditsCamera(), finishedPresentation()),
    ],
  };
}
