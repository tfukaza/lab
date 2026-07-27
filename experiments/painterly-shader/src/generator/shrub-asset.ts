import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/loaders/glTF/index.js';

export interface ShrubAssetGeometry {
  positions: Float32Array;
  indices: Uint32Array;
  /** Undefined when any contributing primitive omitted authored normals. */
  normals?: Float32Array;
  sourceUrl: string;
}

/**
 * Bare IDs are intentionally registry-backed so presets never depend on a
 * transient browser File. Project-relative and root-relative GLB paths can be
 * authored directly.
 */
export const SHRUB_SHAPE_ASSETS: Readonly<Record<string, string>> = {};

export function resolveShrubAssetUrl(assetRef: string): string {
  const ref = assetRef.trim();
  if (!ref) throw new Error('the shrub Shape asset reference is empty');
  const registered = SHRUB_SHAPE_ASSETS[ref];
  if (registered) return registered;
  if (/^(?:\/|\.\.?\/)/.test(ref)) return ref;
  if (/\.glb(?:[?#].*)?$/i.test(ref)) return `/${ref.replace(/^\/+/, '')}`;
  throw new Error(`unknown shrub Shape asset id "${ref}"`);
}

/**
 * Loads every static triangle primitive in a GLB into one canonical stream.
 * Node transforms are baked, mirrored transforms have their winding repaired,
 * and authored normals use the inverse-transpose transform. The AssetContainer
 * is never added to the visible scene.
 */
export async function loadShrubAssetGeometry(
  scene: Scene,
  assetRef: string,
): Promise<ShrubAssetGeometry> {
  const sourceUrl = resolveShrubAssetUrl(assetRef);
  const container = await LoadAssetContainerAsync(sourceUrl, scene);
  try {
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    let allHaveNormals = true;

    for (const mesh of container.meshes) {
      const localPositions = mesh.getVerticesData(VertexBuffer.PositionKind);
      if (!localPositions || localPositions.length < 9) continue;
      mesh.computeWorldMatrix(true);
      const world = mesh.getWorldMatrix();
      const normalMatrix = Matrix.Transpose(world.clone().invert());
      const localNormals = mesh.getVerticesData(VertexBuffer.NormalKind);
      if (!localNormals || localNormals.length !== localPositions.length)
        allHaveNormals = false;

      const vertexBase = positions.length / 3;
      for (let offset = 0; offset < localPositions.length; offset += 3) {
        const position = Vector3.TransformCoordinates(
          new Vector3(
            localPositions[offset]!,
            localPositions[offset + 1]!,
            localPositions[offset + 2]!,
          ),
          world,
        );
        positions.push(position.x, position.y, position.z);
        if (localNormals && localNormals.length === localPositions.length) {
          const normal = Vector3.TransformNormal(
            new Vector3(
              localNormals[offset]!,
              localNormals[offset + 1]!,
              localNormals[offset + 2]!,
            ),
            normalMatrix,
          ).normalize();
          normals.push(normal.x, normal.y, normal.z);
        } else {
          // Preserve indexing while allowing the generic surface builder to
          // replace the entire mixed stream with generated smooth normals.
          normals.push(0, 0, 0);
        }
      }

      const meshIndices =
        mesh.getIndices() ??
        Array.from(
          { length: Math.floor(localPositions.length / 9) * 3 },
          (_, index) => index,
        );
      const mirrored = world.determinant() < 0;
      for (let offset = 0; offset + 2 < meshIndices.length; offset += 3) {
        const a = Number(meshIndices[offset]);
        const b = Number(meshIndices[offset + 1]);
        const c = Number(meshIndices[offset + 2]);
        const vertexCount = localPositions.length / 3;
        if (
          !Number.isInteger(a) ||
          !Number.isInteger(b) ||
          !Number.isInteger(c) ||
          a < 0 ||
          b < 0 ||
          c < 0 ||
          a >= vertexCount ||
          b >= vertexCount ||
          c >= vertexCount
        ) continue;
        indices.push(
          vertexBase + a,
          vertexBase + (mirrored ? c : b),
          vertexBase + (mirrored ? b : c),
        );
      }
    }

    if (positions.length < 9 || indices.length < 3)
      throw new Error('the GLB contains no static triangle geometry');

    const result: ShrubAssetGeometry = {
      positions: Float32Array.from(positions),
      indices: Uint32Array.from(indices),
      sourceUrl,
    };
    if (allHaveNormals) result.normals = Float32Array.from(normals);
    return result;
  } finally {
    container.dispose();
  }
}

export type ShrubAssetLoadState = 'idle' | 'loading' | 'ready' | 'error';

export interface ShrubAssetCacheEntry {
  state: ShrubAssetLoadState;
  promise: Promise<ShrubAssetGeometry>;
  geometry?: ShrubAssetGeometry;
  error?: string;
}

/** Shared promise cache: repeated layers and stale rebuilds load one GLB once. */
export class ShrubAssetGeometryCache {
  private entries = new Map<string, ShrubAssetCacheEntry>();

  constructor(private scene: Scene) {}

  get(assetRef: string): ShrubAssetCacheEntry {
    const url = resolveShrubAssetUrl(assetRef);
    const existing = this.entries.get(url);
    if (existing) return existing;
    const entry: ShrubAssetCacheEntry = {
      state: 'loading',
      promise: Promise.resolve(null as never),
    };
    entry.promise = loadShrubAssetGeometry(this.scene, url).then(
      (geometry) => {
        entry.state = 'ready';
        entry.geometry = geometry;
        return geometry;
      },
      (error: unknown) => {
        entry.state = 'error';
        entry.error = error instanceof Error ? error.message : String(error);
        throw error;
      },
    );
    // Attach a rejection observer immediately; callers still receive the
    // original rejecting promise, but an unused failed entry is never an
    // unhandled browser rejection.
    void entry.promise.catch(() => {});
    this.entries.set(url, entry);
    return entry;
  }

  dispose(): void {
    this.entries.clear();
  }
}
