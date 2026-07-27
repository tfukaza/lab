import type { DiagramEdge, DiagramNode } from '$lib/interview';
import { getDiagramCatalogEntry } from './catalog';

export type Point = { x: number; y: number };
export type EdgePoints = { start: Point; end: Point };

export const BORDER_HIT_PX = 16;

export function nodeCenter(node: DiagramNode): Point {
  return {
    x: node.x + node.width / 2,
    y: node.y + node.height / 2
  };
}

export function isNearBorder(node: DiagramNode, point: Point, hitPx = BORDER_HIT_PX): boolean {
  if (getDiagramCatalogEntry(node.kind).geometry === 'circle') {
    const projected = ellipseBoundary(
      nodeCenter(node),
      point,
      node.width / 2,
      node.height / 2
    );
    return Math.hypot(point.x - projected.x, point.y - projected.y) <= hitPx;
  }

  return rectangleBoundaryDistance(node, point) <= hitPx;
}

export function exactBoundaryPoint(node: DiagramNode, point: Point): Point {
  if (getDiagramCatalogEntry(node.kind).geometry === 'circle') {
    return ellipseBoundary(nodeCenter(node), point, node.width / 2, node.height / 2);
  }

  return rectangleBoundary(node, point);
}

export function edgePoints(edge: DiagramEdge, nodes: DiagramNode[]): EdgePoints | null {
  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  if (!source || !target) return null;

  return {
    start: boundaryToward(source, nodeCenter(target)),
    end: boundaryToward(target, nodeCenter(source))
  };
}

export function edgeLabelPosition(edge: DiagramEdge, nodes: DiagramNode[]): Point | null {
  const points = edgePoints(edge, nodes);
  if (!points) return null;
  return {
    x: (points.start.x + points.end.x) / 2,
    y: (points.start.y + points.end.y) / 2
  };
}

export function boundaryToward(node: DiagramNode, toward: Point): Point {
  const center = nodeCenter(node);
  if (getDiagramCatalogEntry(node.kind).geometry === 'circle') {
    return ellipseBoundary(center, toward, node.width / 2, node.height / 2);
  }

  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const halfWidth = node.width / 2;
  const halfHeight = node.height / 2;
  const scale = Math.min(
    halfWidth / Math.max(Math.abs(dx), 0.0001),
    halfHeight / Math.max(Math.abs(dy), 0.0001)
  );

  return {
    x: center.x + dx * scale,
    y: center.y + dy * scale
  };
}

export function circleBoundary(center: Point, toward: Point, radius: number): Point {
  return ellipseBoundary(center, toward, radius, radius);
}

export function ellipseBoundary(
  center: Point,
  toward: Point,
  radiusX: number,
  radiusY: number
): Point {
  const safeRadiusX = Math.max(radiusX, 0.0001);
  const safeRadiusY = Math.max(radiusY, 0.0001);
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  if (Math.hypot(dx, dy) < 0.0001) {
    return { x: center.x + safeRadiusX, y: center.y };
  }
  const scale =
    1 /
    Math.sqrt(
      (dx * dx) / (safeRadiusX * safeRadiusX) +
        (dy * dy) / (safeRadiusY * safeRadiusY)
    );
  return {
    x: center.x + dx * scale,
    y: center.y + dy * scale
  };
}

export function rectangleBoundary(
  bounds: Pick<DiagramNode, 'x' | 'y' | 'width' | 'height'>,
  point: Point
): Point {
  const left = bounds.x;
  const right = bounds.x + bounds.width;
  const top = bounds.y;
  const bottom = bounds.y + bounds.height;
  const x = clamp(point.x, left, right);
  const y = clamp(point.y, top, bottom);

  if (point.x < left || point.x > right || point.y < top || point.y > bottom) {
    return { x, y };
  }

  const distances = [
    { distance: Math.abs(point.x - left), point: { x: left, y } },
    { distance: Math.abs(right - point.x), point: { x: right, y } },
    { distance: Math.abs(point.y - top), point: { x, y: top } },
    { distance: Math.abs(bottom - point.y), point: { x, y: bottom } }
  ];
  return distances.reduce((nearest, candidate) =>
    candidate.distance < nearest.distance ? candidate : nearest
  ).point;
}

export function rectangleBoundaryDistance(
  bounds: Pick<DiagramNode, 'x' | 'y' | 'width' | 'height'>,
  point: Point
): number {
  const projected = rectangleBoundary(bounds, point);
  return Math.hypot(point.x - projected.x, point.y - projected.y);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clampNodeToBounds(node: DiagramNode, bounds: { width: number; height: number }): DiagramNode {
  return {
    ...node,
    x: clamp(node.x, 0, Math.max(0, bounds.width - node.width)),
    y: clamp(node.y, 0, Math.max(0, bounds.height - node.height))
  };
}
