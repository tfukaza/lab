import type {
  ConnectorAnchor,
  ConnectorGeometrySnapshot,
  ConnectorPoint,
  ConnectorSurfaceStrategy
} from '@snap-engine/snapline';
import { getDiagramCatalogEntry, type DiagramNodeKind } from './catalog';
import { BORDER_HIT_PX } from './geometry';

type ShapeBounds = Pick<
  ConnectorGeometrySnapshot,
  'left' | 'right' | 'top' | 'bottom' | 'width' | 'height' | 'center'
>;

export function createDiagramBorderSurface(
  kind: DiagramNodeKind,
  priority: number | (() => number) = 0
): ConnectorSurfaceStrategy {
  const hitTest: NonNullable<ConnectorSurfaceStrategy['sourceHitTest']> = ({ geometry, position }) => {
    const anchor = shapeBoundaryAnchor(getDiagramCatalogEntry(kind).geometry, geometry, position);
    const distance = Math.hypot(position.x - anchor.x, position.y - anchor.y);
    return distance <= BORDER_HIT_PX
      ? { anchor, distance, priority: typeof priority === 'function' ? priority() : priority }
      : null;
  };

  return {
    sourceHitTest: hitTest,
    targetHitTest: hitTest,
    resolveAnchor: ({ geometry, hit, peerGeometry, phase, position, role }) => {
      // A target hit is already the exact rim point under the pointer. The
      // source hit only authorizes the gesture; its preview anchor must keep
      // resolving toward the live pointer/candidate instead of freezing at
      // pointerdown.
      if (role === 'target' && phase !== 'connected' && hit) return hit.anchor;
      return shapeBoundaryToward(
        getDiagramCatalogEntry(kind).geometry,
        geometry,
        peerGeometry?.center ?? position
      );
    }
  };
}

export function shapeBoundaryAnchor(
  shape: 'box' | 'circle' | 'text' | 'note' | 'frame',
  bounds: ShapeBounds,
  toward: ConnectorPoint
): ConnectorAnchor {
  if (shape === 'circle') return ellipseAnchor(bounds, toward);
  return rectangleAnchor(bounds, toward);
}

export function shapeBoundaryToward(
  shape: 'box' | 'circle' | 'text' | 'note' | 'frame',
  bounds: ShapeBounds,
  toward: ConnectorPoint
): ConnectorAnchor {
  if (shape === 'circle') return ellipseAnchor(bounds, toward);

  const dx = toward.x - bounds.center.x;
  const dy = toward.y - bounds.center.y;
  if (Math.hypot(dx, dy) < 0.0001) {
    return { x: bounds.right, y: bounds.center.y, normal: { x: 1, y: 0 } };
  }

  const halfWidth = bounds.width / 2;
  const halfHeight = bounds.height / 2;
  const scale = Math.min(
    halfWidth / Math.max(Math.abs(dx), 0.0001),
    halfHeight / Math.max(Math.abs(dy), 0.0001)
  );
  const x = bounds.center.x + dx * scale;
  const y = bounds.center.y + dy * scale;
  const horizontalSide = Math.abs(x - bounds.center.x) / Math.max(halfWidth, 0.0001);
  const verticalSide = Math.abs(y - bounds.center.y) / Math.max(halfHeight, 0.0001);
  const normal =
    horizontalSide >= verticalSide
      ? { x: dx < 0 ? -1 : 1, y: 0 }
      : { x: 0, y: dy < 0 ? -1 : 1 };
  return { x, y, normal };
}

function ellipseAnchor(bounds: ShapeBounds, toward: ConnectorPoint): ConnectorAnchor {
  const radiusX = Math.max(bounds.width / 2, 0.0001);
  const radiusY = Math.max(bounds.height / 2, 0.0001);
  const dx = toward.x - bounds.center.x;
  const dy = toward.y - bounds.center.y;
  if (Math.hypot(dx, dy) < 0.0001) {
    return {
      x: bounds.center.x + radiusX,
      y: bounds.center.y,
      normal: { x: 1, y: 0 }
    };
  }

  const scale = 1 / Math.sqrt((dx * dx) / (radiusX * radiusX) + (dy * dy) / (radiusY * radiusY));
  const x = bounds.center.x + dx * scale;
  const y = bounds.center.y + dy * scale;
  // The geometric normal of an ellipse is its implicit-function gradient.
  const normalX = (x - bounds.center.x) / (radiusX * radiusX);
  const normalY = (y - bounds.center.y) / (radiusY * radiusY);
  const normalLength = Math.max(Math.hypot(normalX, normalY), 0.0001);

  return {
    x,
    y,
    normal: {
      x: normalX / normalLength,
      y: normalY / normalLength
    }
  };
}

function rectangleAnchor(bounds: ShapeBounds, toward: ConnectorPoint): ConnectorAnchor {
  const x = clamp(toward.x, bounds.left, bounds.right);
  const y = clamp(toward.y, bounds.top, bounds.bottom);

  if (toward.x < bounds.left || toward.x > bounds.right || toward.y < bounds.top || toward.y > bounds.bottom) {
    const horizontalDistance = Math.max(bounds.left - toward.x, 0, toward.x - bounds.right);
    const verticalDistance = Math.max(bounds.top - toward.y, 0, toward.y - bounds.bottom);
    if (horizontalDistance >= verticalDistance && toward.x !== x) {
      return { x, y, normal: { x: toward.x < bounds.left ? -1 : 1, y: 0 } };
    }
    if (toward.y !== y) {
      return { x, y, normal: { x: 0, y: toward.y < bounds.top ? -1 : 1 } };
    }
  }

  const sides = [
    { distance: Math.abs(toward.x - bounds.left), anchor: { x: bounds.left, y, normal: { x: -1, y: 0 } } },
    { distance: Math.abs(bounds.right - toward.x), anchor: { x: bounds.right, y, normal: { x: 1, y: 0 } } },
    { distance: Math.abs(toward.y - bounds.top), anchor: { x, y: bounds.top, normal: { x: 0, y: -1 } } },
    { distance: Math.abs(bounds.bottom - toward.y), anchor: { x, y: bounds.bottom, normal: { x: 0, y: 1 } } }
  ];
  return sides.reduce((nearest, candidate) =>
    candidate.distance < nearest.distance ? candidate : nearest
  ).anchor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
