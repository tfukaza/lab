import { ShaderStore } from '@babylonjs/core/Engines/shaderStore.js';

export type ShaderColorEncoding =
  | 'linear-hdr'
  | 'linear-ldr'
  | 'srgb'
  | 'coverage'
  | 'depth'
  | 'object-id'
  | 'other-data';

export type ShaderWorkingColorSpace = 'linear' | 'display' | 'data';

export interface ShaderColorContract {
  /** Color/data encoding expected for named texture samplers. */
  readonly inputs?: Readonly<Record<string, ShaderColorEncoding>>;
  /** Space in which lighting and filtering math is evaluated. */
  readonly working: ShaderWorkingColorSpace;
  /** Encoding written by the pass. */
  readonly output: ShaderColorEncoding;
}

export interface ShaderIncludeContract {
  /** Babylon `#include<name>` identifier. */
  readonly name: string;
  /** Subsystem responsible for the include and its tests. */
  readonly owner: string;
  readonly source: string;
}

export interface ShaderProgramContract {
  /** Babylon effect base name, without a VertexShader/PixelShader suffix. */
  readonly name: string;
  /** Subsystem responsible for the program and its pass integration. */
  readonly owner: string;
  readonly vertexSource?: string;
  readonly fragmentSource?: string;
  readonly attributes?: readonly string[];
  readonly uniforms?: readonly string[];
  readonly samplers?: readonly string[];
  readonly includes?: readonly ShaderIncludeContract[];
  readonly color?: ShaderColorContract;
}

export interface ShaderSourceStores {
  readonly shaders: Record<string, string>;
  readonly includes: Record<string, string>;
}

export const BABYLON_GLSL_SHADER_STORES: ShaderSourceStores = {
  shaders: ShaderStore.ShadersStore,
  includes: ShaderStore.IncludesShadersStore,
};

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function vertexShaderStoreKey(name: string): string {
  return `${name}VertexShader`;
}

export function fragmentShaderStoreKey(name: string): string {
  return `${name}PixelShader`;
}

function duplicateNames(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

/**
 * Performs inexpensive contract checks before a shader reaches Babylon's
 * global stores. GLSL compilation remains the renderer's responsibility.
 */
export function validateShaderContract(contract: ShaderProgramContract): readonly string[] {
  const issues: string[] = [];
  if (!IDENTIFIER.test(contract.name)) {
    issues.push(`Shader name "${contract.name}" is not a valid Babylon shader identifier.`);
  }
  if (contract.owner.trim().length === 0) issues.push('Shader owner must not be empty.');
  if (!contract.vertexSource?.trim() && !contract.fragmentSource?.trim()) {
    issues.push('Shader contract must provide a vertex or fragment source.');
  }

  for (const [kind, values] of [
    ['attribute', contract.attributes ?? []],
    ['uniform', contract.uniforms ?? []],
    ['sampler', contract.samplers ?? []],
  ] as const) {
    for (const name of values) {
      if (!IDENTIFIER.test(name)) issues.push(`Invalid ${kind} identifier "${name}".`);
    }
    for (const name of duplicateNames(values)) {
      issues.push(`Duplicate ${kind} identifier "${name}".`);
    }
  }

  for (const include of contract.includes ?? []) {
    if (!IDENTIFIER.test(include.name)) {
      issues.push(`Invalid include identifier "${include.name}".`);
    }
    if (include.owner.trim().length === 0) {
      issues.push(`Shader include "${include.name}" must have an owner.`);
    }
    if (include.source.trim().length === 0) {
      issues.push(`Shader include "${include.name}" must not be empty.`);
    }
  }
  for (const name of duplicateNames((contract.includes ?? []).map((include) => include.name))) {
    issues.push(`Duplicate include "${name}".`);
  }

  const declaredSamplers = new Set(contract.samplers ?? []);
  for (const sampler of Object.keys(contract.color?.inputs ?? {})) {
    if (!declaredSamplers.has(sampler)) {
      issues.push(`Color input "${sampler}" is not declared as a sampler.`);
    }
  }
  return issues;
}

function sameValues(left: readonly string[] | undefined, right: readonly string[] | undefined): boolean {
  const a = left ?? [];
  const b = right ?? [];
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sameIncludes(
  left: readonly ShaderIncludeContract[] | undefined,
  right: readonly ShaderIncludeContract[] | undefined,
): boolean {
  const a = left ?? [];
  const b = right ?? [];
  return (
    a.length === b.length &&
    a.every((value, index) => {
      const candidate = b[index];
      return (
        candidate !== undefined &&
        value.name === candidate.name &&
        value.owner === candidate.owner &&
        value.source === candidate.source
      );
    })
  );
}

function sameColor(
  left: ShaderColorContract | undefined,
  right: ShaderColorContract | undefined,
): boolean {
  if (left === right) return true;
  if (!left || !right || left.working !== right.working || left.output !== right.output) {
    return false;
  }
  const leftInputs = Object.entries(left.inputs ?? {});
  const rightInputs = Object.entries(right.inputs ?? {});
  return (
    leftInputs.length === rightInputs.length &&
    leftInputs.every(([name, encoding]) => right.inputs?.[name] === encoding)
  );
}

function sameContract(left: ShaderProgramContract, right: ShaderProgramContract): boolean {
  return (
    left.name === right.name &&
    left.owner === right.owner &&
    left.vertexSource === right.vertexSource &&
    left.fragmentSource === right.fragmentSource &&
    sameValues(left.attributes, right.attributes) &&
    sameValues(left.uniforms, right.uniforms) &&
    sameValues(left.samplers, right.samplers) &&
    sameIncludes(left.includes, right.includes) &&
    sameColor(left.color, right.color)
  );
}

function registerSource(
  store: Record<string, string>,
  key: string,
  source: string,
  kind: string,
): void {
  const existing = store[key];
  if (existing !== undefined && existing !== source) {
    throw new Error(`${kind} "${key}" is already registered with different source.`);
  }
  store[key] = source;
}

/**
 * Owns declarative shader metadata and is the only supported writer for new
 * application shaders. Re-registering an identical contract is intentionally
 * safe for Vite hot reload; conflicting global-store writes fail immediately.
 */
export class ShaderContractRegistry {
  private readonly programs = new Map<string, ShaderProgramContract>();
  private readonly includeContracts = new Map<string, ShaderIncludeContract>();

  constructor(private readonly stores: ShaderSourceStores = BABYLON_GLSL_SHADER_STORES) {}

  registerInclude(include: ShaderIncludeContract): ShaderIncludeContract {
    if (!IDENTIFIER.test(include.name)) {
      throw new Error(`Invalid shader include identifier "${include.name}".`);
    }
    if (include.owner.trim().length === 0 || include.source.trim().length === 0) {
      throw new Error(`Shader include "${include.name}" requires an owner and non-empty source.`);
    }
    const existing = this.includeContracts.get(include.name);
    if (
      existing &&
      (existing.owner !== include.owner || existing.source !== include.source)
    ) {
      throw new Error(`Shader include "${include.name}" has conflicting contracts.`);
    }
    registerSource(this.stores.includes, include.name, include.source, 'Shader include');
    this.includeContracts.set(include.name, existing ?? include);
    return existing ?? include;
  }

  register(contract: ShaderProgramContract): ShaderProgramContract {
    const issues = validateShaderContract(contract);
    if (issues.length > 0) {
      throw new Error(`Invalid shader contract "${contract.name}": ${issues.join(' ')}`);
    }
    const existing = this.programs.get(contract.name);
    if (existing && !sameContract(existing, contract)) {
      throw new Error(`Shader "${contract.name}" has conflicting contracts.`);
    }
    for (const include of contract.includes ?? []) this.registerInclude(include);
    if (contract.vertexSource !== undefined) {
      registerSource(
        this.stores.shaders,
        vertexShaderStoreKey(contract.name),
        contract.vertexSource,
        'Vertex shader',
      );
    }
    if (contract.fragmentSource !== undefined) {
      registerSource(
        this.stores.shaders,
        fragmentShaderStoreKey(contract.name),
        contract.fragmentSource,
        'Fragment shader',
      );
    }
    this.programs.set(contract.name, existing ?? contract);
    return existing ?? contract;
  }

  get(name: string): ShaderProgramContract | undefined {
    return this.programs.get(name);
  }

  list(): readonly ShaderProgramContract[] {
    return [...this.programs.values()];
  }
}

export const shaderContracts = new ShaderContractRegistry();

export function registerShaderContract(contract: ShaderProgramContract): ShaderProgramContract {
  return shaderContracts.register(contract);
}

export function registerShaderInclude(include: ShaderIncludeContract): ShaderIncludeContract {
  return shaderContracts.registerInclude(include);
}
