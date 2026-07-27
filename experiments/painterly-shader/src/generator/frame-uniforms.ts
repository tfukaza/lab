import type { Camera } from '@babylonjs/core/Cameras/camera.js';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import type { Effect } from '@babylonjs/core/Materials/effect.js';
import { Matrix, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector.js';
import type { Scene } from '@babylonjs/core/scene.js';

export const FRAME_UNIFORM_NAMES = {
  view: 'uFrameView',
  projection: 'uFrameProjection',
  viewProjection: 'uFrameViewProjection',
  cameraPosition: 'uFrameCameraPosition',
  cameraNearFar: 'uFrameCameraNearFar',
  sunDirection: 'uFrameSunDirection',
  sunColorIntensity: 'uFrameSunColorIntensity',
  viewport: 'uFrameViewport',
  cssViewport: 'uFrameCssViewport',
  time: 'uFrameTime',
} as const;

export const FRAME_UNIFORM_LIST = Object.freeze(Object.values(FRAME_UNIFORM_NAMES));

export type FrameUniformTarget = Pick<
  Effect,
  'setMatrix' | 'setVector3' | 'setVector4'
>;

export interface FrameUniformUpdateOptions {
  readonly camera?: Camera | null;
  readonly sun?: DirectionalLight | null;
  /** Optional authoritative clock. Otherwise engine delta time is accumulated. */
  readonly elapsedSeconds?: number;
}

/**
 * Mutable, allocation-free snapshot of values shared by most shader passes.
 *
 * The scene pipeline owns one instance, calls `update` at its frame boundary,
 * then materials and post-processes call `bind`. `update` is idempotent for a
 * Babylon frame ID so reflection probes and auxiliary targets cannot advance
 * time or observe a different camera halfway through a frame.
 */
export class FrameUniforms {
  readonly view = Matrix.Identity();
  readonly projection = Matrix.Identity();
  readonly viewProjection = Matrix.Identity();
  readonly cameraPosition = Vector3.Zero();
  readonly cameraNearFar = new Vector4(0.1, 1000, 10, 0.001);
  /** Normalized world-space direction from the shaded point toward the sun. */
  readonly sunDirection = Vector3.Up();
  readonly sunColorIntensity = new Vector4(1, 1, 1, 1);
  /** Render width, height, inverse width, inverse height. */
  readonly viewport = new Vector4(1, 1, 1, 1);
  /** CSS width, height, render/CSS scale X, render/CSS scale Y. */
  readonly cssViewport = new Vector4(1, 1, 1, 1);
  /** Elapsed seconds, delta seconds, frame ID, reserved. */
  readonly time = Vector4.Zero();

  private lastFrameId = -1;
  private elapsedSeconds = 0;

  get frameId(): number {
    return this.lastFrameId;
  }

  update(scene: Scene, options: FrameUniformUpdateOptions = {}): boolean {
    const frameId = scene.getFrameId();
    if (frameId === this.lastFrameId) return false;

    const engine = scene.getEngine();
    const deltaSeconds = Math.max(0, engine.getDeltaTime()) / 1000;
    const explicitTime = options.elapsedSeconds;
    this.elapsedSeconds =
      explicitTime !== undefined && Number.isFinite(explicitTime)
        ? Math.max(0, explicitTime)
        : this.elapsedSeconds + deltaSeconds;

    const renderWidth = Math.max(engine.getRenderWidth(), 1);
    const renderHeight = Math.max(engine.getRenderHeight(), 1);
    this.viewport.set(
      renderWidth,
      renderHeight,
      1 / renderWidth,
      1 / renderHeight,
    );
    const clientRect = engine.getRenderingCanvasClientRect();
    const cssWidth = Math.max(clientRect?.width ?? renderWidth, 1);
    const cssHeight = Math.max(clientRect?.height ?? renderHeight, 1);
    this.cssViewport.set(
      cssWidth,
      cssHeight,
      renderWidth / cssWidth,
      renderHeight / cssHeight,
    );

    const camera = options.camera === undefined ? scene.activeCamera : options.camera;
    if (camera) {
      this.view.copyFrom(camera.getViewMatrix());
      this.projection.copyFrom(camera.getProjectionMatrix());
      this.view.multiplyToRef(this.projection, this.viewProjection);
      this.cameraPosition.copyFrom(camera.globalPosition);
      const near = Math.max(camera.minZ, 1e-6);
      const far = Math.max(camera.maxZ, near + 1e-6);
      this.cameraNearFar.set(near, far, 1 / near, 1 / far);
    } else {
      Matrix.IdentityToRef(this.view);
      Matrix.IdentityToRef(this.projection);
      Matrix.IdentityToRef(this.viewProjection);
      this.cameraPosition.setAll(0);
      this.cameraNearFar.set(0.1, 1000, 10, 0.001);
    }

    const sun = options.sun;
    if (sun) {
      this.sunDirection.copyFrom(sun.direction).scaleInPlace(-1);
      if (this.sunDirection.lengthSquared() <= 1e-12) {
        this.sunDirection.set(0, 1, 0);
      } else {
        this.sunDirection.normalize();
      }
      this.sunColorIntensity.set(
        sun.diffuse.r,
        sun.diffuse.g,
        sun.diffuse.b,
        Math.max(0, sun.intensity),
      );
    } else {
      this.sunDirection.set(0, 1, 0);
      this.sunColorIntensity.set(1, 1, 1, 0);
    }

    this.time.set(this.elapsedSeconds, deltaSeconds, frameId, 0);
    this.lastFrameId = frameId;
    return true;
  }

  bind(effect: FrameUniformTarget): void {
    effect.setMatrix(FRAME_UNIFORM_NAMES.view, this.view);
    effect.setMatrix(FRAME_UNIFORM_NAMES.projection, this.projection);
    effect.setMatrix(FRAME_UNIFORM_NAMES.viewProjection, this.viewProjection);
    effect.setVector3(FRAME_UNIFORM_NAMES.cameraPosition, this.cameraPosition);
    effect.setVector4(FRAME_UNIFORM_NAMES.cameraNearFar, this.cameraNearFar);
    effect.setVector3(FRAME_UNIFORM_NAMES.sunDirection, this.sunDirection);
    effect.setVector4(FRAME_UNIFORM_NAMES.sunColorIntensity, this.sunColorIntensity);
    effect.setVector4(FRAME_UNIFORM_NAMES.viewport, this.viewport);
    effect.setVector4(FRAME_UNIFORM_NAMES.cssViewport, this.cssViewport);
    effect.setVector4(FRAME_UNIFORM_NAMES.time, this.time);
  }
}
