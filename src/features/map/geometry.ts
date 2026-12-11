type Ring = number[][];

function inside([x, y]: number[], ring: Ring): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// The tiles join the buildings of a block into one shape; this keeps the one polygon that holds the point.
export function polygonAt(geometry: { type: string; coordinates: unknown }, at: number[]): { type: "Polygon"; coordinates: Ring[] } | null {
  const polygons = (geometry.type === "MultiPolygon" ? geometry.coordinates : geometry.type === "Polygon" ? [geometry.coordinates] : []) as Ring[][];
  const hit = polygons.find(([outer]) => inside(at, outer));
  return hit ? { type: "Polygon", coordinates: hit } : null;
}
