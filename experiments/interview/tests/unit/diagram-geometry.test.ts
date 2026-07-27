import { describe, expect, it } from 'vitest';
import {
  boundaryToward,
  clampNodeToBounds,
  edgeLabelPosition,
  edgePoints,
  exactBoundaryPoint,
  isNearBorder
} from '../../src/lib/diagram/geometry';
import type { DiagramEdge, DiagramNode } from '../../src/lib/interview';

const nodes: DiagramNode[] = [
  {
    id: 'api',
    kind: 'api-gateway',
    label: 'API',
    notes: '',
    x: 100,
    y: 100,
    width: 200,
    height: 100
  },
  {
    id: 'cache',
    kind: 'cache',
    label: 'Cache',
    notes: '',
    x: 500,
    y: 100,
    width: 120,
    height: 120
  }
];

describe('diagram geometry', () => {
  it('detects box borders without treating the center as a border', () => {
    expect(isNearBorder(nodes[0], { x: 100, y: 150 })).toBe(true);
    expect(isNearBorder(nodes[0], { x: 84, y: 150 })).toBe(true);
    expect(isNearBorder(nodes[0], { x: 83.9, y: 150 })).toBe(false);
    expect(isNearBorder(nodes[0], { x: 84, y: 84 })).toBe(false);
    expect(isNearBorder(nodes[0], { x: 200, y: 150 })).toBe(false);
  });

  it('detects circle borders by radius', () => {
    expect(isNearBorder(nodes[1], { x: 620, y: 160 })).toBe(true);
    expect(isNearBorder(nodes[1], { x: 636, y: 160 })).toBe(true);
    expect(isNearBorder(nodes[1], { x: 636.1, y: 160 })).toBe(false);
    expect(isNearBorder(nodes[1], { x: 604, y: 160 })).toBe(true);
    expect(isNearBorder(nodes[1], { x: 603.9, y: 160 })).toBe(false);
    expect(isNearBorder(nodes[1], { x: 560, y: 160 })).toBe(false);
  });

  it('uses the rendered ellipse when a circle node is not square', () => {
    const ellipse = { ...nodes[1], width: 160, height: 80 };
    expect(exactBoundaryPoint(ellipse, { x: 700, y: 140 })).toEqual({ x: 660, y: 140 });
    expect(exactBoundaryPoint(ellipse, { x: 580, y: 240 })).toEqual({ x: 580, y: 180 });
    expect(isNearBorder(ellipse, { x: 676, y: 140 })).toBe(true);
    expect(isNearBorder(ellipse, { x: 676.1, y: 140 })).toBe(false);
  });

  it('projects box and circle preview points exactly onto their rims', () => {
    expect(exactBoundaryPoint(nodes[0], { x: 108, y: 150 })).toEqual({ x: 100, y: 150 });
    expect(exactBoundaryPoint(nodes[0], { x: 320, y: 80 })).toEqual({ x: 300, y: 100 });
    expect(exactBoundaryPoint(nodes[1], { x: 604, y: 160 })).toEqual({ x: 620, y: 160 });
  });

  it('places edge endpoints on node boundaries', () => {
    const edge: DiagramEdge = { id: 'edge', source: 'api', target: 'cache', label: 'read', kind: 'request' };
    const points = edgePoints(edge, nodes);
    expect(points?.start.x).toBeCloseTo(300);
    expect(points?.end.x).toBeLessThan(560);
  });

  it('computes midpoint label positions', () => {
    const edge: DiagramEdge = { id: 'edge', source: 'api', target: 'cache', label: 'read', kind: 'request' };
    const label = edgeLabelPosition(edge, nodes);
    expect(label?.x).toBeGreaterThan(300);
    expect(label?.x).toBeLessThan(560);
  });

  it('supports box boundary calculation toward arbitrary points', () => {
    expect(boundaryToward(nodes[0], { x: 500, y: 150 })).toEqual({ x: 300, y: 150 });
  });

  it('recomputes settled endpoints from moved node centers', () => {
    const edge: DiagramEdge = { id: 'edge', source: 'api', target: 'cache', label: '', kind: 'request' };
    const before = edgePoints(edge, nodes);
    const movedNodes = nodes.map((node) => (node.id === 'cache' ? { ...node, x: 100, y: 400 } : node));
    const after = edgePoints(edge, movedNodes);

    expect(before?.start.x).toBe(300);
    expect(before?.start.y).toBeCloseTo(152.78, 2);
    expect(after?.start.y).toBe(200);
    expect(after?.end.y).toBeLessThan(460);
  });

  it('clamps nodes to every stage edge without changing their schema', () => {
    expect(clampNodeToBounds({ ...nodes[0], x: -30, y: 480 }, { width: 640, height: 500 })).toEqual({
      ...nodes[0],
      x: 0,
      y: 400
    });
  });
});
