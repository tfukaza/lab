import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import type { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';

// The moving "other cars": simple meshes orbiting the test objects on looping
// paths. NOTE: with render-once reflection probes they do NOT appear in
// reflections (a frozen capture of a moving object looks broken) — dynamic
// reflections are a later problem, per the prototype's current scope.

type ProxyShape = 'box' | 'sphere' | 'capsule';

interface ProxyDef {
  shape: ProxyShape;
  // box: half-extents / sphere: x = radius / capsule: x = radius, y = half-height
  size: Vector3;
  color: string;
  orbitRadius: number;
  angularSpeed: number; // rad/s; negative = counter-clockwise
  phase: number;
}

const PROXY_DEFS: ProxyDef[] = [
  {
    shape: 'box',
    size: new Vector3(4.2, 1.4, 1.9),
    color: '#2e8ca8',
    orbitRadius: 26,
    angularSpeed: 0.28,
    phase: 0,
  },
  {
    shape: 'box',
    size: new Vector3(3.4, 1.2, 1.7),
    color: '#d9a531',
    orbitRadius: 36,
    angularSpeed: -0.2,
    phase: 2.1,
  },
  {
    shape: 'capsule',
    size: new Vector3(1.4, 2.6, 0),
    color: '#e8e4d8',
    orbitRadius: 20,
    angularSpeed: 0.42,
    phase: 4.0,
  },
  {
    shape: 'sphere',
    size: new Vector3(2.2, 0, 0),
    color: '#7a5ea8',
    orbitRadius: 31,
    angularSpeed: -0.16,
    phase: 5.2,
  },
];

export class ProxyRig {
  readonly meshes: Mesh[] = [];
  private elapsedSeconds = 0;

  // groundY: world height of the ground the proxies rest on (terrain height
  // at the origin in meadow mode, 0 in the bare scene).
  constructor(scene: Scene, private readonly groundY = 0) {
    for (const [i, def] of PROXY_DEFS.entries()) {
      let mesh: Mesh;
      if (def.shape === 'box') {
        mesh = MeshBuilder.CreateBox(
          `proxy-box-${i}`,
          { width: def.size.x * 2, height: def.size.y * 2, depth: def.size.z * 2 },
          scene,
        );
      } else if (def.shape === 'sphere') {
        mesh = MeshBuilder.CreateSphere(
          `proxy-sphere-${i}`,
          { diameter: def.size.x * 2, segments: 24 },
          scene,
        );
      } else {
        mesh = MeshBuilder.CreateCapsule(
          `proxy-capsule-${i}`,
          { radius: def.size.x, height: (def.size.y + def.size.x) * 2 },
          scene,
        );
      }
      const material = new StandardMaterial(`proxy-${i}`, scene);
      material.diffuseColor = Color3.FromHexString(def.color);
      material.specularColor = Color3.Black();
      mesh.material = material;
      mesh.rotationQuaternion = Quaternion.Identity();
      this.meshes.push(mesh);
    }
    this.update(0);
  }

  update(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    const t = this.elapsedSeconds;
    for (const [i, def] of PROXY_DEFS.entries()) {
      const mesh = this.meshes[i];
      if (!mesh) continue;
      const angle = def.phase + def.angularSpeed * t;
      // Rest height keeps each shape sitting on the ground plane.
      const restY =
        def.shape === 'box' ? def.size.y : def.shape === 'sphere' ? def.size.x : def.size.x;
      mesh.position.set(
        Math.cos(angle) * def.orbitRadius,
        this.groundY + restY,
        Math.sin(angle) * def.orbitRadius,
      );
      // Face the direction of travel: the orbit tangent. d/dt of
      // (cos, sin) is (-sin, cos) times the signed speed.
      const vx = -Math.sin(angle) * def.angularSpeed;
      const vz = Math.cos(angle) * def.angularSpeed;
      const yaw = Math.atan2(vx, vz);
      // Capsules are authored along +Y; roll them 90° onto their side so
      // they read as a car-ish lozenge, then yaw along the path.
      mesh.rotationQuaternion =
        def.shape === 'capsule'
          ? Quaternion.FromEulerAngles(0, yaw, Math.PI / 2)
          : Quaternion.FromEulerAngles(0, yaw, 0);
    }
  }
}
