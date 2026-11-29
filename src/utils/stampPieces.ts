/**
 * Splits the logo's filled paths into its separate pieces, so the Snake loader can give each piece
 * its own snake, clipped to that piece alone (see SnakeStamp).
 *
 * A piece is one outline plus the holes inside it (the frame, say, with its hollow middle).
 */
export interface StampPiece {
  /** The piece's whole shape (outline and holes), for clipping its snake. */
  d: string;
  /** The outline alone, which the snake runs along. */
  outline: string;
  /** The outline's rough length in SVG units, so a snake takes longer round a longer piece. */
  length: number;
  /** The piece's average line width in SVG units, so its snake can be sized to fill it. */
  lineWidth: number;
}

const ARG_COUNTS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

interface Subpath {
  d: string;
  /** Command end points, a rough polygon of the subpath (enough for area and containment). */
  points: [number, number][];
}

function tokenize(d: string) {
  // Arc flags can be written without separators ("a1 1 0 011 1"); the logo's aren't, so a plain
  // number pattern does.
  return d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) ?? [];
}

/** Splits one path's `d` into subpaths, each starting with an absolute M so it stands alone. */
function splitSubpaths(d: string): Subpath[] {
  const tokens = tokenize(d);
  const subpaths: Subpath[] = [];
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let current: { parts: string[]; points: [number, number][] } | null = null;
  let i = 0;
  let command = '';

  const finish = () => {
    if (current) subpaths.push({ d: current.parts.join(' '), points: current.points });
    current = null;
  };

  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    const lower = command.toLowerCase();
    const relative = command === lower;
    const count = ARG_COUNTS[lower];
    if (count === undefined) throw new Error(`Unsupported path command ${command}`);

    if (lower === 'z') {
      current?.parts.push('Z');
      x = startX;
      y = startY;
      continue;
    }

    const args = tokens.slice(i, i + count).map(Number);
    i += count;

    if (lower === 'm') {
      finish();
      x = relative ? x + args[0] : args[0];
      y = relative ? y + args[1] : args[1];
      startX = x;
      startY = y;
      current = { parts: [`M${x} ${y}`], points: [[x, y]] };
      // Further pairs after a moveto are linetos.
      command = relative ? 'l' : 'L';
      continue;
    }

    if (!current) throw new Error('Path must start with a moveto');
    current.parts.push(`${command}${args.join(' ')}`);
    if (lower === 'h') x = relative ? x + args[0] : args[0];
    else if (lower === 'v') y = relative ? y + args[0] : args[0];
    else {
      x = relative ? x + args[count - 2] : args[count - 2];
      y = relative ? y + args[count - 1] : args[count - 1];
    }
    current.points.push([x, y]);
  }
  finish();
  return subpaths;
}

function signedArea(points: [number, number][]) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function contains(points: [number, number][], [px, py]: [number, number]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function perimeter(points: [number, number][]) {
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    total += Math.hypot(x2 - x1, y2 - y1);
  }
  return total;
}

/** Groups each path's subpaths into pieces: an outline and the holes inside it. */
export function stampPieces(paths: string[]): StampPiece[] {
  return paths.flatMap((d) => {
    const subpaths = splitSubpaths(d);
    // Outlines wind one way and holes the other (the nonzero fill rule): the largest subpath is
    // always an outline, so its direction tells which is which.
    const largest = subpaths.reduce((a, b) =>
      Math.abs(signedArea(b.points)) > Math.abs(signedArea(a.points)) ? b : a,
    );
    const outlineSign = Math.sign(signedArea(largest.points));
    const outlines = subpaths.filter((s) => Math.sign(signedArea(s.points)) === outlineSign);
    const holes = subpaths.filter((s) => Math.sign(signedArea(s.points)) !== outlineSign);

    // A hole belongs to the smallest outline around it (a glyph's hole is inside the frame too).
    const owner = (hole: Subpath) =>
      outlines
        .filter((outline) => contains(outline.points, hole.points[0]))
        .sort((a, b) => Math.abs(signedArea(a.points)) - Math.abs(signedArea(b.points)))[0];

    return outlines.map((outline) => {
      const own = holes.filter((hole) => owner(hole) === outline);
      const length = perimeter(outline.points);
      // A thin shape's area is about its width times half its total edge length.
      const area =
        Math.abs(signedArea(outline.points)) -
        own.reduce((sum, hole) => sum + Math.abs(signedArea(hole.points)), 0);
      const edges = length + own.reduce((sum, hole) => sum + perimeter(hole.points), 0);
      return {
        d: [outline.d, ...own.map((hole) => hole.d)].join(' '),
        outline: outline.d,
        length,
        lineWidth: (2 * area) / edges,
      };
    });
  });
}
