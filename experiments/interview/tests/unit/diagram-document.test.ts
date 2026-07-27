import { describe, expect, it } from 'vitest';
import {
  createDiagramNode,
  normalizeDiagramDocument,
  resolveNodeRole,
  type DiagramDocument
} from '../../src/lib/diagram/document';
import { DiagramHistory, deleteDiagramSelection } from '../../src/lib/diagram/history';

describe('diagram document', () => {
  it('normalizes the old pre-alpha shape and style format only at the boundary', () => {
    const document = normalizeDiagramDocument({
      nodes: [
        {
          id: 'api',
          shape: 'box',
          label: 'Gateway',
          notes: '',
          x: 10,
          y: 20,
          width: 100,
          height: 80
        }
      ],
      edges: [
        {
          id: 'self',
          source: 'api',
          target: 'api',
          label: '',
          style: 'double-arrow'
        }
      ]
    });

    expect(document.nodes[0].kind).toBe('generic-box');
    expect(document.edges[0].kind).toBe('bidirectional');
    expect('shape' in document.nodes[0]).toBe(false);
    expect('style' in document.edges[0]).toBe(false);
  });

  it('uses semantic kinds before label inference', () => {
    expect(resolveNodeRole(createDiagramNode('cache', 'cache', 0, 0))).toBe('cache');
    expect(resolveNodeRole(createDiagramNode('generic-box', 'db', 0, 0, { label: 'Postgres' }))).toBe(
      'database'
    );
  });
});

describe('diagram history', () => {
  const initial: DiagramDocument = {
    version: 2,
    nodes: [createDiagramNode('service', 'service', 0, 0)],
    edges: []
  };

  it('undoes and redoes document transactions', () => {
    const history = new DiagramHistory(initial);
    history.replace({
      ...initial,
      nodes: [{ ...initial.nodes[0], x: 40 }]
    });
    expect(history.undo()?.nodes[0].x).toBe(0);
    expect(history.redo()?.nodes[0].x).toBe(40);
  });

  it('deletes edges connected to selected nodes atomically', () => {
    const document: DiagramDocument = {
      version: 2,
      nodes: [
        createDiagramNode('client', 'client', 0, 0),
        createDiagramNode('service', 'service', 200, 0)
      ],
      edges: [
        {
          id: 'request',
          source: 'client',
          target: 'service',
          label: '',
          kind: 'request'
        }
      ]
    };
    const next = deleteDiagramSelection(document, new Set(['client']), null);
    expect(next.nodes.map((node) => node.id)).toEqual(['service']);
    expect(next.edges).toEqual([]);
  });
});
