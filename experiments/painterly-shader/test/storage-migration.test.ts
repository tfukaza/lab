import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createDefaultWorldEditorState } from '../src/generator/world-editor.js';
import { createDefaultShowcaseMaterialState } from '../src/generator/showcase-material.js';
import { createDefaultEnvironment } from '../src/ui/environment/presets.js';
import {
  ENVIRONMENT_STORAGE_KEY,
  LEGACY_ENVIRONMENT_STORAGE_KEY,
  clearStoredEnvironment,
  loadStoredEnvironment,
} from '../src/ui/environment/persist.js';
import { createDefaultGraph } from '../src/ui/graph/default-graph.js';
import {
  GRAPH_STORAGE_KEY,
  LEGACY_GRAPH_STORAGE_KEY,
  clearStoredGraph,
  loadStoredGraph,
} from '../src/ui/graph/persist.js';
import {
  LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
  SHOWCASE_MATERIAL_STORAGE_KEY,
  clearStoredShowcaseMaterialState,
  loadStoredShowcaseMaterialState,
} from '../src/ui/showcase-material-state.js';
import {
  LEGACY_WORLD_EDITOR_STORAGE_KEY,
  WORLD_EDITOR_STORAGE_KEY,
  clearStoredWorldEditorState,
  loadStoredWorldEditorState,
} from '../src/ui/world-editor-state.js';

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  clear(): void {
    this.values.clear();
  }
}

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function installStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage,
  });
  return storage;
}

afterEach(() => {
  if (originalStorage)
    Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else
    Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('Painterly Shader storage namespace migration', () => {
  it('moves every valid Terrain Lab value to the new namespace', () => {
    const storage = installStorage();
    const graph = createDefaultGraph();
    const environment = createDefaultEnvironment();
    const world = createDefaultWorldEditorState();
    const materials = createDefaultShowcaseMaterialState();
    const migrations = [
      {
        legacyKey: LEGACY_GRAPH_STORAGE_KEY,
        key: GRAPH_STORAGE_KEY,
        value: graph,
        load: loadStoredGraph,
      },
      {
        legacyKey: LEGACY_ENVIRONMENT_STORAGE_KEY,
        key: ENVIRONMENT_STORAGE_KEY,
        value: environment,
        load: loadStoredEnvironment,
      },
      {
        legacyKey: LEGACY_WORLD_EDITOR_STORAGE_KEY,
        key: WORLD_EDITOR_STORAGE_KEY,
        value: world,
        load: loadStoredWorldEditorState,
      },
      {
        legacyKey: LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
        key: SHOWCASE_MATERIAL_STORAGE_KEY,
        value: materials,
        load: loadStoredShowcaseMaterialState,
      },
    ];

    for (const migration of migrations) {
      storage.setItem(migration.legacyKey, JSON.stringify(migration.value));
      assert.deepEqual(migration.load(), migration.value);
      assert.equal(storage.getItem(migration.key), JSON.stringify(migration.value));
      assert.equal(storage.getItem(migration.legacyKey), null);
    }
  });

  it('prefers current data, removes invalid legacy data, and clears both namespaces', () => {
    const storage = installStorage();
    const currentGraph = createDefaultGraph();
    currentGraph.nextId += 10;
    const legacyGraph = createDefaultGraph();
    storage.setItem(GRAPH_STORAGE_KEY, JSON.stringify(currentGraph));
    storage.setItem(LEGACY_GRAPH_STORAGE_KEY, JSON.stringify(legacyGraph));
    assert.deepEqual(loadStoredGraph(), currentGraph);
    assert.notEqual(storage.getItem(LEGACY_GRAPH_STORAGE_KEY), null);

    storage.removeItem(GRAPH_STORAGE_KEY);
    storage.setItem(LEGACY_GRAPH_STORAGE_KEY, '{invalid');
    assert.equal(loadStoredGraph(), null);
    assert.equal(storage.getItem(LEGACY_GRAPH_STORAGE_KEY), null);

    const storageKeyPairs: ReadonlyArray<readonly [string, string]> = [
      [GRAPH_STORAGE_KEY, LEGACY_GRAPH_STORAGE_KEY],
      [ENVIRONMENT_STORAGE_KEY, LEGACY_ENVIRONMENT_STORAGE_KEY],
      [WORLD_EDITOR_STORAGE_KEY, LEGACY_WORLD_EDITOR_STORAGE_KEY],
      [
        SHOWCASE_MATERIAL_STORAGE_KEY,
        LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY,
      ],
    ];
    for (const [key, legacyKey] of storageKeyPairs) {
      storage.setItem(key, '{}');
      storage.setItem(legacyKey, '{}');
    }
    clearStoredGraph();
    clearStoredEnvironment();
    clearStoredWorldEditorState();
    clearStoredShowcaseMaterialState();
    assert.equal(storage.getItem(GRAPH_STORAGE_KEY), null);
    assert.equal(storage.getItem(LEGACY_GRAPH_STORAGE_KEY), null);
    assert.equal(storage.getItem(ENVIRONMENT_STORAGE_KEY), null);
    assert.equal(storage.getItem(LEGACY_ENVIRONMENT_STORAGE_KEY), null);
    assert.equal(storage.getItem(WORLD_EDITOR_STORAGE_KEY), null);
    assert.equal(storage.getItem(LEGACY_WORLD_EDITOR_STORAGE_KEY), null);
    assert.equal(storage.getItem(SHOWCASE_MATERIAL_STORAGE_KEY), null);
    assert.equal(storage.getItem(LEGACY_SHOWCASE_MATERIAL_STORAGE_KEY), null);
  });
});
