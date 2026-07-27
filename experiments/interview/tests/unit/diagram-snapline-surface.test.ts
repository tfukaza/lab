import type {
  ConnectorGeometrySnapshot,
  ConnectorSurfaceHitTestEvent
} from '@snap-engine/snapline';
import { describe, expect, it } from 'vitest';
import {
  createDiagramBorderSurface,
  shapeBoundaryAnchor,
  shapeBoundaryToward
} from '../../src/lib/diagram/snapline-surface';

const bounds = {
  left: 100,
  right: 300,
  top: 100,
  bottom: 200,
  width: 200,
  height: 100,
  center: { x: 200, y: 150 }
};

describe('SnapLine diagram border surface', () => {
  it('projects rectangle preview contacts to the nearest rim', () => {
    expect(shapeBoundaryAnchor('box', bounds, { x: 108, y: 150 })).toMatchObject({
      x: 100,
      y: 150,
      normal: { x: -1, y: 0 }
    });
    expect(shapeBoundaryAnchor('text', bounds, { x: 320, y: 80 })).toMatchObject({
      x: 300,
      y: 100
    });
  });

  it('projects circle-shaped DOM boxes as ellipses when dimensions differ', () => {
    expect(shapeBoundaryAnchor('circle', bounds, { x: 260, y: 150 })).toMatchObject({
      x: 300,
      y: 150,
      normal: { x: 1, y: 0 }
    });
    expect(shapeBoundaryAnchor('circle', bounds, { x: 200, y: 180 })).toMatchObject({
      x: 200,
      y: 200,
      normal: { x: 0, y: 1 }
    });
  });

  it('uses a center-to-center ray for settled rectangle anchors', () => {
    expect(shapeBoundaryToward('box', bounds, { x: 210, y: 151 })).toMatchObject({
      x: 300,
      y: 160
    });
  });

  it('accepts source and target contacts through exactly sixteen pixels', () => {
    const surface = createDiagramBorderSurface('generic-box');
    const hitAt = (x: number, y: number) =>
      surface.sourceHitTest?.({
        connector: {} as ConnectorSurfaceHitTestEvent['connector'],
        geometry: bounds as ConnectorGeometrySnapshot,
        phase: 'source-start',
        position: { x, y } as ConnectorSurfaceHitTestEvent['position']
      });

    expect(hitAt(84, 150)).toMatchObject({ distance: 16, anchor: { x: 100, y: 150 } });
    expect(hitAt(83.9, 150)).toBeNull();
    expect(surface.targetHitTest).toBe(surface.sourceHitTest);
  });

  it('keeps the source preview anchor aimed at the live pointer', () => {
    const surface = createDiagramBorderSurface('generic-box');
    const resolveAnchor = surface.resolveAnchor;
    expect(resolveAnchor).toBeDefined();

    const anchor = resolveAnchor?.({
      connector: {} as never,
      peer: null,
      line: {} as never,
      role: 'source',
      phase: 'preview-free',
      position: { x: 320, y: 150 },
      geometry: bounds as ConnectorGeometrySnapshot,
      peerGeometry: null,
      hit: {
        anchor: { x: 100, y: 150 },
        distance: 0
      }
    });

    expect(anchor).toMatchObject({
      x: 300,
      y: 150,
      normal: { x: 1, y: 0 }
    });
  });
});
