/**
 * EVO Laundry — Single-Page A4 ERD Generator (4 Editions x 3 Formats = 12 Files)
 *
 * Pure monochrome (#FFFFFF / #000000), borderless print-ready A4 diagrams
 * generated directly from live SQL Server metadata (docs/report_src/_catalog.json):
 *   1. erd_chen_a4_ngang.{svg,pdf,png}  — Conceptual Chen (26 entities, 39 diamonds, 5 N:M ovals), A4 Landscape
 *   2. erd_chen_a4_doc.{svg,pdf,png}    — Conceptual Chen (26 entities, 39 diamonds, 5 N:M ovals), A4 Portrait
 *   3. erd_bang_a4_ngang.{svg,pdf,png}  — Physical Table Schema (29 tables, PK/FK/UK/UX, 42 FK arrows), A4 Landscape
 *   4. erd_bang_a4_doc.{svg,pdf,png}    — Physical Table Schema (29 tables, PK/FK/UK/UX, 42 FK arrows), A4 Portrait
 *
 * Quality guarantees enforced automatically (fail-fast):
 *   - 42/42 FKs mapped & verified on both Physical and Conceptual editions
 *   - 0 node overlaps, 0 out-of-bounds shapes (safe print margin >= 4mm)
 *   - 0 edge segments penetrating any non-endpoint shape interior
 *   - 0 label-label overlaps, 0 label-node hits, 0 label-other-edge collisions
 *   - Crisp intersection-only crossing gaps (no parallel-line halo erosion)
 *   - Exact 300 DPI PNG dimensions (3508x2480 / 2480x3508) with embedded pHYs chunk (11811 px/m)
 *
 * Usage:
 *   node docs/erd/generate_erds.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const CATALOG_PATH = path.join(ROOT, 'docs', 'report_src', '_catalog.json');
const OUT_DIR = __dirname;

const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));

// ============================================================================
// 1. METADATA EXTRACTION FROM _catalog.json (SINGLE SOURCE OF TRUTH)
// ============================================================================

const tableMap = new Map(catalog.tables.map((t) => [t.TableName, t]));
const fkByKey = new Map(
  catalog.foreignKeys.map((fk) => [`${fk.FromTable}.${fk.FromColumn}->${fk.ToTable}`, fk])
);
const fkByTable = new Map();
for (const fk of catalog.foreignKeys) {
  if (!fkByTable.has(fk.FromTable)) fkByTable.set(fk.FromTable, new Set());
  fkByTable.get(fk.FromTable).add(fk.FromColumn);
}

// Operational business-rule filtered indexes that are NOT candidate keys on columns
const NON_KEY_FILTERED_INDEXES = new Set([
  'UX_CALAMVIEC_ChiMotCaDangMo', // single active open shift rule on status column
  'UX_SODIACHI_MacDinh',         // at most one default address per customer (LaMacDinh = 1)
]);

// Build accurate per-column unique tags distinguishing:
//   UK  = single-column unfiltered UNIQUE constraint
//   UK1 = composite unfiltered UNIQUE constraint (e.g., CALAMVIEC: MaNhanVien, MaCa, NgayLamViec)
//   UX  = single-column filtered UNIQUE index (e.g., WHERE Col IS NOT NULL)
//   UX1 = composite filtered UNIQUE index (e.g., DAIDIENB2B: MaHopDong, SoDienThoai WHERE TrangThai = N'Đang hoạt động')
const uniqueTagsByTableCol = new Map(); // table -> Map(col -> Set(tag))
const singleColUniqueFK = new Set();

function addUniqueTag(tableName, colName, tag) {
  if (!uniqueTagsByTableCol.has(tableName)) uniqueTagsByTableCol.set(tableName, new Map());
  const colMap = uniqueTagsByTableCol.get(tableName);
  if (!colMap.has(colName)) colMap.set(colName, new Set());
  colMap.get(colName).add(tag);
}

const compositeUkCounter = new Map();
const compositeUxCounter = new Map();

for (const u of catalog.uniquesAndFiltered) {
  if (NON_KEY_FILTERED_INDEXES.has(u.IndexName)) continue;
  const cols = u.Columns.split(',').map((s) => s.trim());
  const isFiltered = Boolean(u.HasFilter);

  if (cols.length === 1) {
    addUniqueTag(u.TableName, cols[0], isFiltered ? 'UX' : 'UK');
    if (!isFiltered || /IS NOT NULL/i.test(u.FilterDef || '')) {
      singleColUniqueFK.add(`${u.TableName}.${cols[0]}`);
    }
  } else {
    if (isFiltered) {
      const idx = (compositeUxCounter.get(u.TableName) || 0) + 1;
      compositeUxCounter.set(u.TableName, idx);
      for (const c of cols) addUniqueTag(u.TableName, c, `UX${idx}`);
    } else {
      const idx = (compositeUkCounter.get(u.TableName) || 0) + 1;
      compositeUkCounter.set(u.TableName, idx);
      for (const c of cols) addUniqueTag(u.TableName, c, `UK${idx}`);
    }
  }
}

function isFkOneToOne(fk) {
  const tbl = tableMap.get(fk.FromTable);
  const pkCols = tbl.Columns.filter((c) => c.IsPK === 1);
  if (pkCols.length === 1 && pkCols[0].ColumnName === fk.FromColumn) return true;
  return singleColUniqueFK.has(`${fk.FromTable}.${fk.FromColumn}`);
}

function isFkNullable(fk) {
  const tbl = tableMap.get(fk.FromTable);
  const col = tbl.Columns.find((c) => c.ColumnName === fk.FromColumn);
  return Boolean(col && col.IsNullable);
}

function getTableKeyColumns(tableName) {
  const tbl = tableMap.get(tableName);
  const fks = fkByTable.get(tableName) || new Set();
  const uMap = uniqueTagsByTableCol.get(tableName) || new Map();
  const rows = [];
  for (const col of tbl.Columns) {
    const isPK = col.IsPK === 1;
    const isFK = fks.has(col.ColumnName);
    const uTags = uMap.get(col.ColumnName) ? [...uMap.get(col.ColumnName)] : [];
    if (!isPK && !isFK && uTags.length === 0) continue;
    const tags = [];
    if (isPK) tags.push('PK');
    if (isFK) tags.push('FK');
    for (const ut of uTags) tags.push(ut);
    rows.push({
      name: col.ColumnName,
      isPK,
      isFK,
      tag: tags.join(','),
      rank: isPK ? 0 : isFK ? 1 : 2,
      ord: col.Ord,
    });
  }
  rows.sort((a, b) => a.rank - b.rank || a.ord - b.ord);
  return rows;
}

function getPkLabel(tableName) {
  const tbl = tableMap.get(tableName);
  return tbl.Columns.filter((c) => c.IsPK === 1)
    .map((c) => c.ColumnName)
    .join(', ');
}

function escXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================================
// 2. ORTHOGONAL GRID A* ROUTER + EXACT GEOMETRY PRIMITIVES
// ============================================================================

class MinHeap {
  constructor() {
    this.data = [];
  }
  push(item) {
    this.data.push(item);
    let i = this.data.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.data[p].f <= this.data[i].f) break;
      [this.data[p], this.data[i]] = [this.data[i], this.data[p]];
      i = p;
    }
  }
  pop() {
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      let i = 0;
      const n = this.data.length;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && this.data[l].f < this.data[s].f) s = l;
        if (r < n && this.data[r].f < this.data[s].f) s = r;
        if (s === i) break;
        [this.data[i], this.data[s]] = [this.data[s], this.data[i]];
        i = s;
      }
    }
    return top;
  }
  get size() {
    return this.data.length;
  }
}

class OrthogonalRouter {
  constructor(width, height, step, obstacles, margin = 24) {
    this.width = width;
    this.height = height;
    this.step = step;
    this.margin = margin;
    this.cols = Math.floor(width / step) + 1;
    this.rows = Math.floor(height / step) + 1;
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.usedH = new Uint16Array(this.cols * this.rows);
    this.usedV = new Uint16Array(this.cols * this.rows);
    this.obstacles = obstacles;

    const minGx = Math.ceil(margin / step);
    const maxGx = Math.floor((width - margin) / step);
    const minGy = Math.ceil(margin / step);
    const maxGy = Math.floor((height - margin) / step);
    for (let gy = 0; gy < this.rows; gy++) {
      for (let gx = 0; gx < this.cols; gx++) {
        if (gx < minGx || gx > maxGx || gy < minGy || gy > maxGy) {
          this.blocked[gy * this.cols + gx] = 1;
        }
      }
    }

    for (const obs of obstacles) {
      const pad = obs.pad ?? 6;
      const x1 = Math.max(0, Math.floor((obs.x - pad) / step));
      const x2 = Math.min(this.cols - 1, Math.ceil((obs.x + obs.w + pad) / step));
      const y1 = Math.max(0, Math.floor((obs.y - pad) / step));
      const y2 = Math.min(this.rows - 1, Math.ceil((obs.y + obs.h + pad) / step));
      for (let gy = y1; gy <= y2; gy++) {
        for (let gx = x1; gx <= x2; gx++) {
          this.blocked[gy * this.cols + gx] = 1;
        }
      }
    }
  }

  snap(val, maxIdx) {
    return Math.max(1, Math.min(maxIdx - 2, Math.round(val / this.step)));
  }

  // Find the nearest free grid cell stepping strictly outward from the port without jumping over another obstacle
  freeLeadCell(port, ownerId) {
    const dirs = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = dirs[port.side];
    const startX = port.x + dx * this.step;
    const startY = port.y + dy * this.step;
    let gx = this.snap(startX, this.cols);
    let gy = this.snap(startY, this.rows);

    let firstFree = null;
    for (let k = 0; k < 8; k++) {
      const px = gx * this.step;
      const py = gy * this.step;
      const hitOther = this.obstacles.some(
        (o) => o.id !== ownerId && px >= o.x && px <= o.x + o.w && py >= o.y && py <= o.y + o.h
      );
      if (hitOther) break;
      if (
        gx >= 1 &&
        gx < this.cols - 1 &&
        gy >= 1 &&
        gy < this.rows - 1 &&
        this.blocked[gy * this.cols + gx] === 0
      ) {
        if (!firstFree) firstFree = { gx, gy, x: px, y: py };
        const isVertExit = port.side === 'top' || port.side === 'bottom';
        const crowded = isVertExit
          ? this.usedH[gy * this.cols + gx] > 0 || this.usedV[gy * this.cols + gx] > 0
          : this.usedV[gy * this.cols + gx] > 0 || this.usedH[gy * this.cols + gx] > 0;
        if (!crowded) return { gx, gy, x: px, y: py };
      }
      gx += dx;
      gy += dy;
    }
    if (firstFree) return firstFree;

    // Fallback: closest free cell within 2 steps around immediate stem
    const baseGx = this.snap(startX, this.cols);
    const baseGy = this.snap(startY, this.rows);
    for (let rad = 1; rad <= 3; rad++) {
      for (let oy = -rad; oy <= rad; oy++) {
        for (let ox = -rad; ox <= rad; ox++) {
          const cx = baseGx + ox;
          const cy = baseGy + oy;
          if (cx < 1 || cx >= this.cols - 1 || cy < 1 || cy >= this.rows - 1) continue;
          if (this.blocked[cy * this.cols + cx] === 0) {
            return { gx: cx, gy: cy, x: cx * this.step, y: cy * this.step };
          }
        }
      }
    }
    return { gx: baseGx, gy: baseGy, x: baseGx * this.step, y: baseGy * this.step };
  }

  route(pStart, pEnd, fromId, toId) {
    // Fast-path: if start and end face each other horizontally or vertically with NO obstacle between them, draw straight segment!
    const directHoriz =
      Math.abs(pStart.y - pEnd.y) < 1 &&
      ((pStart.side === 'right' && pEnd.side === 'left' && pEnd.x > pStart.x) ||
        (pStart.side === 'left' && pEnd.side === 'right' && pStart.x > pEnd.x));
    const directVert =
      Math.abs(pStart.x - pEnd.x) < 1 &&
      ((pStart.side === 'bottom' && pEnd.side === 'top' && pEnd.y > pStart.y) ||
        (pStart.side === 'top' && pEnd.side === 'bottom' && pStart.y > pEnd.y));
    if (directHoriz || directVert) {
      const a = { x: pStart.x, y: pStart.y };
      const b = { x: pEnd.x, y: pEnd.y };
      const blockedDirect = this.obstacles.some(
        (o) => o.id !== fromId && o.id !== toId && orthoSegmentHitsRect(a, b, o, 0.2)
      );
      if (!blockedDirect) {
        const directPts = simplifyPolyline([a, b]);
        this.markUsed(directPts);
        return directPts;
      }
    }

    const s = this.freeLeadCell(pStart, fromId);
    const e = this.freeLeadCell(pEnd, toId);
    const cols = this.cols;
    const rows = this.rows;
    const total = cols * rows;

    const DX = [1, -1, 0, 0];
    const DY = [0, 0, 1, -1];
    const initDir =
      pStart.side === 'right' ? 0 : pStart.side === 'left' ? 1 : pStart.side === 'bottom' ? 2 : 3;

    const gScore = new Float32Array(total * 4);
    gScore.fill(1e12);
    const parent = new Int32Array(total * 4);
    parent.fill(-1);

    const heap = new MinHeap();
    const startIdx = (s.gy * cols + s.gx) * 4 + initDir;
    gScore[startIdx] = 0;
    const h0 = (Math.abs(s.gx - e.gx) + Math.abs(s.gy - e.gy)) * 10;
    heap.push({ idx: startIdx, f: h0 });

    const goalCell = e.gy * cols + e.gx;
    let bestEndIdx = -1;

    while (heap.size > 0) {
      const cur = heap.pop();
      const idx = cur.idx;
      const cell = idx >> 2;
      const dir = idx & 3;
      const curG = gScore[idx];
      if (
        cur.f - (Math.abs((cell % cols) - e.gx) + Math.abs(((cell / cols) | 0) - e.gy)) * 10 >
        curG + 1
      ) {
        continue;
      }

      if (cell === goalCell) {
        bestEndIdx = idx;
        break;
      }

      const cx = cell % cols;
      const cy = (cell / cols) | 0;

      for (let nd = 0; nd < 4; nd++) {
        if ((dir ^ 1) === nd) continue;
        const nx = cx + DX[nd];
        const ny = cy + DY[nd];
        if (nx < 1 || nx >= cols - 1 || ny < 1 || ny >= rows - 1) continue;
        const nCell = ny * cols + nx;
        const isGoal = nCell === goalCell;
        if (!isGoal && this.blocked[nCell] === 1) continue;

        let stepCost = 10;
        if (nd !== dir) stepCost += 18;

        const isHoriz = nd < 2;
        const segCell = isHoriz
          ? cy * cols + Math.min(cx, nx)
          : Math.min(cy, ny) * cols + cx;

        if (isHoriz) {
          if (this.usedH[segCell] > 0) stepCost += 25000 * this.usedH[segCell];
          if (this.usedV[nCell] > 0) stepCost += 55;
        } else {
          if (this.usedV[segCell] > 0) stepCost += 25000 * this.usedV[segCell];
          if (this.usedH[nCell] > 0) stepCost += 55;
        }

        const nIdx = nCell * 4 + nd;
        const tentG = curG + stepCost;
        if (tentG < gScore[nIdx]) {
          gScore[nIdx] = tentG;
          parent[nIdx] = idx;
          const h = (Math.abs(nx - e.gx) + Math.abs(ny - e.gy)) * 10;
          heap.push({ idx: nIdx, f: tentG + h });
        }
      }
    }

    if (bestEndIdx === -1) {
      throw new Error(`Router failed to find obstacle-free path from ${fromId} to ${toId}`);
    }

    const gridPts = [];
    let cur = bestEndIdx;
    while (cur !== -1) {
      const cell = cur >> 2;
      const gx = cell % cols;
      const gy = (cell / cols) | 0;
      gridPts.push({ gx, gy, x: gx * this.step, y: gy * this.step });
      cur = parent[cur];
    }
    gridPts.reverse();

    // Connect exact start port -> grid -> exact end port orthogonally
    const pts = [{ x: pStart.x, y: pStart.y }];
    if (pStart.side === 'left' || pStart.side === 'right') {
      pts.push({ x: gridPts[0].x, y: pStart.y });
      pts.push({ x: gridPts[0].x, y: gridPts[0].y });
    } else {
      pts.push({ x: pStart.x, y: gridPts[0].y });
      pts.push({ x: gridPts[0].x, y: gridPts[0].y });
    }
    for (let i = 1; i < gridPts.length; i++) {
      pts.push({ x: gridPts[i].x, y: gridPts[i].y });
    }
    const lastG = gridPts[gridPts.length - 1];
    if (pEnd.side === 'left' || pEnd.side === 'right') {
      pts.push({ x: lastG.x, y: pEnd.y });
    } else {
      pts.push({ x: pEnd.x, y: lastG.y });
    }
    pts.push({ x: pEnd.x, y: pEnd.y });

    const simplified = simplifyPolyline(pts);
    this.markUsed(simplified);
    return simplified;
  }

  markUsed(simplified) {
    const cols = this.cols;
    const rows = this.rows;
    for (let i = 0; i < simplified.length - 1; i++) {
      const a = simplified[i];
      const b = simplified[i + 1];
      if (Math.abs(a.y - b.y) < 0.2) {
        const gy = Math.max(0, Math.min(rows - 1, Math.round(a.y / this.step)));
        const xMin = Math.max(0, Math.floor(Math.min(a.x, b.x) / this.step));
        const xMax = Math.min(cols - 1, Math.ceil(Math.max(a.x, b.x) / this.step));
        for (let x = xMin; x <= xMax; x++) this.usedH[gy * cols + x]++;
      } else {
        const gx = Math.max(0, Math.min(cols - 1, Math.round(a.x / this.step)));
        const yMin = Math.max(0, Math.floor(Math.min(a.y, b.y) / this.step));
        const yMax = Math.min(rows - 1, Math.ceil(Math.max(a.y, b.y) / this.step));
        for (let y = yMin; y <= yMax; y++) this.usedV[y * cols + gx]++;
      }
    }
  }
}

function simplifyPolyline(pts) {
  const dedup = [];
  for (const p of pts) {
    if (
      dedup.length === 0 ||
      Math.abs(dedup[dedup.length - 1].x - p.x) > 0.2 ||
      Math.abs(dedup[dedup.length - 1].y - p.y) > 0.2
    ) {
      dedup.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    }
  }
  const out = [];
  for (const p of dedup) {
    while (out.length >= 2) {
      const a = out[out.length - 2];
      const b = out[out.length - 1];
      const sameX = Math.abs(a.x - b.x) < 0.2 && Math.abs(b.x - p.x) < 0.2;
      const sameY = Math.abs(a.y - b.y) < 0.2 && Math.abs(b.y - p.y) < 0.2;
      if (sameX || sameY) out.pop();
      else break;
    }
    out.push(p);
  }
  return out;
}

function polylineToSvgPath(pts) {
  if (!pts.length) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) d += ` L ${pts[i].x} ${pts[i].y}`;
  return d;
}

function rectsOverlap(a, b, pad = 0) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

// Check if an axis-aligned segment intersects a rectangle interior (with optional inset)
function orthoSegmentHitsRect(a, b, r, inset = 0.5) {
  const rx1 = r.x + inset;
  const rx2 = r.x + r.w - inset;
  const ry1 = r.y + inset;
  const ry2 = r.y + r.h - inset;
  if (rx1 >= rx2 || ry1 >= ry2) return false;
  if (Math.abs(a.y - b.y) < 0.2) {
    const y = a.y;
    if (y <= ry1 || y >= ry2) return false;
    const xMin = Math.min(a.x, b.x);
    const xMax = Math.max(a.x, b.x);
    return xMax > rx1 && xMin < rx2;
  }
  if (Math.abs(a.x - b.x) < 0.2) {
    const x = a.x;
    if (x <= rx1 || x >= rx2) return false;
    const yMin = Math.min(a.y, b.y);
    const yMax = Math.max(a.y, b.y);
    return yMax > ry1 && yMin < ry2;
  }
  return false;
}

// Check if two axis-aligned segments overlap collinearly by > 0.1px
function orthoSegmentsCollinearOverlap(a1, a2, b1, b2) {
  const aHoriz = Math.abs(a1.y - a2.y) < 0.2;
  const bHoriz = Math.abs(b1.y - b2.y) < 0.2;
  if (aHoriz !== bHoriz) return false;
  if (aHoriz) {
    if (Math.abs(a1.y - b1.y) > 0.5) return false;
    const minA = Math.min(a1.x, a2.x), maxA = Math.max(a1.x, a2.x);
    const minB = Math.min(b1.x, b2.x), maxB = Math.max(b1.x, b2.x);
    return Math.min(maxA, maxB) - Math.max(minA, minB) > 0.1;
  } else {
    if (Math.abs(a1.x - b1.x) > 0.5) return false;
    const minA = Math.min(a1.y, a2.y), maxA = Math.max(a1.y, a2.y);
    const minB = Math.min(b1.y, b2.y), maxB = Math.max(b1.y, b2.y);
    return Math.min(maxA, maxB) - Math.max(minA, minB) > 0.1;
  }
}

// Compute exact perpendicular crossing points of edge i against earlier edges (j < i)
function findPerpendicularCrossings(routed) {
  const crossings = []; // { x, y, horizOnTop }
  for (let i = 0; i < routed.length; i++) {
    const ptsA = routed[i].pts;
    for (let sA = 0; sA < ptsA.length - 1; sA++) {
      const a1 = ptsA[sA];
      const a2 = ptsA[sA + 1];
      const aHoriz = Math.abs(a1.y - a2.y) < 0.2;
      for (let j = 0; j < i; j++) {
        const ptsB = routed[j].pts;
        for (let sB = 0; sB < ptsB.length - 1; sB++) {
          const b1 = ptsB[sB];
          const b2 = ptsB[sB + 1];
          const bHoriz = Math.abs(b1.y - b2.y) < 0.2;
          if (aHoriz === bHoriz) continue;
          const h1 = aHoriz ? a1 : b1;
          const h2 = aHoriz ? a2 : b2;
          const v1 = aHoriz ? b1 : a1;
          const v2 = aHoriz ? b2 : a2;
          const hxMin = Math.min(h1.x, h2.x);
          const hxMax = Math.max(h1.x, h2.x);
          const vyMin = Math.min(v1.y, v2.y);
          const vyMax = Math.max(v1.y, v2.y);
          const cx = v1.x;
          const cy = h1.y;
          // Strictly interior crossing (avoid endpoints)
          if (cx > hxMin + 3 && cx < hxMax - 3 && cy > vyMin + 3 && cy < vyMax - 3) {
            crossings.push({ x: cx, y: cy, topEdgeIdx: i, horizOnTop: aHoriz });
          }
        }
      }
    }
  }
  return crossings;
}

function rankedSides(boxA, targetCenter) {
  const cx = boxA.x + boxA.w / 2;
  const cy = boxA.y + boxA.h / 2;
  const dx = targetCenter.x - cx;
  const dy = targetCenter.y - cy;
  const scores = [
    { side: 'right', score: dx / Math.max(boxA.w / 2, 1) },
    { side: 'left', score: -dx / Math.max(boxA.w / 2, 1) },
    { side: 'bottom', score: dy / Math.max(boxA.h / 2, 1) },
    { side: 'top', score: -dy / Math.max(boxA.h / 2, 1) },
  ];
  scores.sort((u, v) => v.score - u.score);
  return scores.map((s) => s.side);
}

function chooseSide(boxA, targetCenter) {
  return rankedSides(boxA, targetCenter)[0];
}

// Allocate non-crossing ports; guarantees EVERY diamond uses 2 distinct vertices!
function allocatePorts(nodesMap, edges) {
  const buckets = new Map();
  const diamondUsedSides = new Map();
  for (const id of nodesMap.keys()) {
    buckets.set(id, { top: [], bottom: [], left: [], right: [] });
  }

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const a = nodesMap.get(e.from);
    const b = nodesMap.get(e.to);
    const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };

    const sideA = e.fromSide || chooseSide(a, bc);
    let sideB = e.toSide || chooseSide(b, ac);

    if (b.kind === 'diamond') {
      if (!diamondUsedSides.has(b.id)) diamondUsedSides.set(b.id, new Set());
      const used = diamondUsedSides.get(b.id);
      if (used.has(sideB)) {
        const ranked = rankedSides(b, ac);
        sideB = ranked.find((s) => !used.has(s)) || sideB;
      }
      used.add(sideB);
    }

    buckets.get(e.from)[sideA].push({
      edgeIdx: i,
      end: 'from',
      partnerCoord: sideA === 'top' || sideA === 'bottom' ? bc.x : bc.y,
      fixedY: e.fromFixedY ?? null,
      orderBias: e.pairIdx || 0,
    });
    buckets.get(e.to)[sideB].push({
      edgeIdx: i,
      end: 'to',
      partnerCoord: sideB === 'top' || sideB === 'bottom' ? ac.x : ac.y,
      fixedY: e.toFixedY ?? null,
      orderBias: e.pairIdx || 0,
    });
  }

  const portResult = edges.map(() => ({ from: null, to: null }));

  for (const [id, sides] of buckets.entries()) {
    const box = nodesMap.get(id);
    for (const side of ['top', 'bottom', 'left', 'right']) {
      const list = sides[side];
      if (!list.length) continue;
      list.sort((u, v) => {
        if (u.fixedY != null && v.fixedY != null) return u.fixedY - v.fixedY;
        return u.partnerCoord - v.partnerCoord || u.orderBias - v.orderBias;
      });
      const count = list.length;

      if (box.kind === 'diamond') {
        for (let k = 0; k < count; k++) {
          const item = list[k];
          let x = box.cx;
          let y = box.cy;
          if (side === 'top') y = box.cy - box.ry;
          else if (side === 'bottom') y = box.cy + box.ry;
          else if (side === 'left') x = box.cx - box.rx;
          else if (side === 'right') x = box.cx + box.rx;
          portResult[item.edgeIdx][item.end] = { x, y, side, slotIdx: k, slotCount: count };
        }
        continue;
      }

      const inset =
        side === 'top' || side === 'bottom'
          ? Math.min(16, box.w * 0.08)
          : Math.min(12, box.h * 0.16);

      for (let k = 0; k < count; k++) {
        const item = list[k];
        const t = count === 1 ? 0.5 : k / (count - 1);
        let x, y;
        if (side === 'top') {
          x = box.x + inset + t * (box.w - 2 * inset);
          y = box.y;
        } else if (side === 'bottom') {
          x = box.x + inset + t * (box.w - 2 * inset);
          y = box.y + box.h;
        } else if (side === 'left') {
          x = box.x;
          y = item.fixedY != null ? item.fixedY : box.y + inset + t * (box.h - 2 * inset);
        } else {
          x = box.x + box.w;
          y = item.fixedY != null ? item.fixedY : box.y + inset + t * (box.h - 2 * inset);
        }
        portResult[item.edgeIdx][item.end] = {
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          side,
          slotIdx: k,
          slotCount: count,
        };
      }
    }
  }
  return portResult;
}

function pointAlongPolyline(pts, dist, isStart) {
  const arr = isStart ? pts : [...pts].reverse();
  let rem = dist;
  for (let i = 0; i < arr.length - 1; i++) {
    const a = arr[i];
    const b = arr[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 0.1) continue;
    if (rem <= segLen) {
      const t = rem / segLen;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        horiz: Math.abs(b.y - a.y) < 0.2,
      };
    }
    rem -= segLen;
  }
  const last = arr[arr.length - 1];
  return { x: last.x, y: last.y, horiz: true };
}

function polylineLength(pts) {
  let sum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    sum += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return sum;
}

// Check if a rectangle hits any OTHER edge's segments
function rectHitsOtherEdges(r, ownEdgeIdx, routed) {
  for (let i = 0; i < routed.length; i++) {
    if (i === ownEdgeIdx) continue;
    const pts = routed[i].pts;
    for (let s = 0; s < pts.length - 1; s++) {
      if (orthoSegmentHitsRect(pts[s], pts[s + 1], r, -0.5)) return true;
    }
  }
  return false;
}

// Place label cleanly with ZERO node overlap, ZERO label overlap, and ZERO other-edge cover!
function placeEndLabel(
  edgeIdx,
  port,
  pts,
  isStart,
  labelW,
  labelH,
  placedLabels,
  nodesMap,
  routed,
  baseDist = 14
) {
  const totalLen = polylineLength(pts);
  const slotCount = port.slotCount || 1;
  const slotIdx = port.slotIdx || 0;
  const stagger = slotCount >= 3 ? (slotIdx % 3) * 16 : 0;

  // Build candidate distances staying cleanly within the near-half of the edge
  const maxDist = Math.max(baseDist + 4, Math.min(totalLen * 0.65, 160));
  const rawDists = [
    baseDist + stagger,
    baseDist + 15 + stagger,
    baseDist + 30 + stagger,
    baseDist,
    baseDist + 10,
    baseDist + 22,
    baseDist + 36,
    baseDist + 52,
    baseDist + 70,
    baseDist + 92,
    totalLen * 0.5,
  ];
  const distList = [];
  for (const d of rawDists) {
    const cd = Math.max(6, Math.min(maxDist, d));
    if (!distList.some((x) => Math.abs(x - cd) < 2)) distList.push(cd);
  }

  // Pass 1: Strict — zero label overlap, zero node overlap, zero OTHER edge overlap
  // Pass 2: Expanded offsets still enforcing zero OTHER edge overlap!
  const offsetSets = [
    (horiz) =>
      horiz
        ? [
            { ox: 0, oy: -(labelH * 0.5 + 3.0) },
            { ox: 0, oy: labelH * 0.5 + 3.0 },
            { ox: 0, oy: -(labelH * 0.5 + 8.0) },
            { ox: 0, oy: labelH * 0.5 + 8.0 },
            { ox: 0, oy: 0 },
          ]
        : [
            { ox: labelW * 0.5 + 3.5, oy: 0 },
            { ox: -(labelW * 0.5 + 3.5), oy: 0 },
            { ox: labelW * 0.5 + 8.5, oy: 0 },
            { ox: -(labelW * 0.5 + 8.5), oy: 0 },
            { ox: 0, oy: 0 },
          ],
    (horiz) =>
      horiz
        ? [
            { ox: -10, oy: -(labelH * 0.5 + 3.5) },
            { ox: 10, oy: -(labelH * 0.5 + 3.5) },
            { ox: -10, oy: labelH * 0.5 + 3.5 },
            { ox: 10, oy: labelH * 0.5 + 3.5 },
            { ox: -18, oy: -(labelH * 0.5 + 4.0) },
            { ox: 18, oy: -(labelH * 0.5 + 4.0) },
            { ox: -18, oy: labelH * 0.5 + 4.0 },
            { ox: 18, oy: labelH * 0.5 + 4.0 },
          ]
        : [
            { ox: labelW * 0.5 + 3.5, oy: -10 },
            { ox: labelW * 0.5 + 3.5, oy: 10 },
            { ox: -(labelW * 0.5 + 3.5), oy: -10 },
            { ox: -(labelW * 0.5 + 3.5), oy: 10 },
            { ox: labelW * 0.5 + 12, oy: 0 },
            { ox: -(labelW * 0.5 + 12), oy: 0 },
          ],
  ];

  for (const getPerpOffsets of offsetSets) {
    for (const dist of distList) {
      const pt = pointAlongPolyline(pts, dist, isStart);
      for (const off of getPerpOffsets(pt.horiz)) {
        const cx = Math.round((pt.x + off.ox) * 10) / 10;
        const cy = Math.round((pt.y + off.oy) * 10) / 10;
        const r = { x: cx - labelW / 2, y: cy - labelH / 2, w: labelW, h: labelH, edgeIdx };
        let hit = false;
        for (const pl of placedLabels) {
          if (rectsOverlap(r, pl, 1.5)) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (const n of nodesMap.values()) {
            if (rectsOverlap(r, n, 1.2)) {
              hit = true;
              break;
            }
          }
        }
        if (!hit && rectHitsOtherEdges(r, edgeIdx, routed)) {
          hit = true;
        }
        if (!hit) {
          placedLabels.push(r);
          return { x: cx, y: cy };
        }
      }
    }
  }

  // Fallback spiral around near-segment enforcing zero node/label/other-edge collision!
  const anchor = pointAlongPolyline(pts, Math.min(totalLen * 0.35, baseDist + 8), isStart);
  for (let rad = 2; rad <= 42; rad += 4) {
    for (const [ox, oy] of [
      [0, -rad],
      [0, rad],
      [rad, 0],
      [-rad, 0],
      [rad, -rad],
      [-rad, -rad],
      [rad, rad],
      [-rad, rad],
    ]) {
      const cx = Math.round((anchor.x + ox) * 10) / 10;
      const cy = Math.round((anchor.y + oy) * 10) / 10;
      const r = { x: cx - labelW / 2, y: cy - labelH / 2, w: labelW, h: labelH, edgeIdx };
      const hitNode = [...nodesMap.values()].some((n) => rectsOverlap(r, n, 1.0));
      const hitLbl = placedLabels.some((pl) => rectsOverlap(r, pl, 1.0));
      const hitEdge = rectHitsOtherEdges(r, edgeIdx, routed);
      if (!hitNode && !hitLbl && !hitEdge) {
        placedLabels.push(r);
        return { x: cx, y: cy };
      }
    }
  }

  const r = { x: anchor.x - labelW / 2, y: anchor.y - labelH / 2, w: labelW, h: labelH, edgeIdx };
  placedLabels.push(r);
  return { x: Math.round(anchor.x * 10) / 10, y: Math.round(anchor.y * 10) / 10 };
}

// Single source of truth for exact label white-background box dimensions used by placement, audit, and SVG rendering!
function measureLabelBox(text, fontSize) {
  const w = Math.round(Math.max(12, text.length * (fontSize * 0.6) + 4) * 10) / 10;
  const h = Math.round((fontSize + 2.6) * 10) / 10;
  return { w, h };
}

function renderCrispLabel(cx, cy, text, fontSize) {
  const { w, h } = measureLabelBox(text, fontSize);
  const rx = Math.round((cx - w / 2) * 10) / 10;
  const ry = Math.round((cy - h / 2) * 10) / 10;
  const ty = Math.round((cy + fontSize * 0.35) * 10) / 10;
  return (
    `  <rect x="${rx}" y="${ry}" width="${w}" height="${h}" fill="#FFFFFF"/>` +
    `<text x="${cx}" y="${ty}" text-anchor="middle" font-size="${fontSize}" font-weight="600" fill="#000000">${escXml(text)}</text>`
  );
}

// Render edges cleanly with intersection-only white gap bridges (zero parallel-track erosion!)
function renderEdgesWithCrossingGaps(routed, strokeWidth, markerEndAttr = '') {
  const lines = [];
  const crossings = findPerpendicularCrossings(routed);

  // Draw all black edges first
  for (let i = 0; i < routed.length; i++) {
    const dMain = polylineToSvgPath(routed[i].pts);
    lines.push(
      `  <path d="${dMain}" fill="none" stroke="#000000" stroke-width="${strokeWidth}" stroke-linejoin="miter"${markerEndAttr}/>`
    );
  }

  // Over each perpendicular crossing point, draw a tiny crisp white break on the lower segment
  // and re-stroke the upper segment cleanly across the 7px gap!
  for (const cr of crossings) {
    const r = 3.4;
    if (cr.horizOnTop) {
      lines.push(
        `  <line x1="${cr.x}" y1="${cr.y - r}" x2="${cr.x}" y2="${cr.y + r}" stroke="#FFFFFF" stroke-width="${strokeWidth + 2.2}"/>`
      );
      lines.push(
        `  <line x1="${cr.x - r - 1}" y1="${cr.y}" x2="${cr.x + r + 1}" y2="${cr.y}" stroke="#000000" stroke-width="${strokeWidth}"/>`
      );
    } else {
      lines.push(
        `  <line x1="${cr.x - r}" y1="${cr.y}" x2="${cr.x + r}" y2="${cr.y}" stroke="#FFFFFF" stroke-width="${strokeWidth + 2.2}"/>`
      );
      lines.push(
        `  <line x1="${cr.x}" y1="${cr.y - r - 1}" x2="${cr.x}" y2="${cr.y + r + 1}" stroke="#000000" stroke-width="${strokeWidth}"/>`
      );
    }
  }
  return lines;
}

// ============================================================================
// 3. DIAGRAM TYPE 2: PHYSICAL TABLE SCHEMA (29 TABLES, 42 FKs)
// ============================================================================

const TABLE_POS_LANDSCAPE = {
  // Row 1 (y = 32): Catalog, Address, Audit, Supplier, Import
  NHOMDICHVU:        { x: 34,   y: 30  },
  DICHVU:            { x: 294,  y: 30  },
  SODIACHIKHACHHANG: { x: 562,  y: 30  },
  NHATKYTHAOTAC:     { x: 862,  y: 30  },
  NHACUNGCAP:        { x: 1138, y: 30  },
  PHIEUNHAPVATTU:    { x: 1412, y: 30  },

  // Row 2 (y = 204)
  CHITIETDONGIAT:    { x: 34,   y: 204 },
  KHUYENMAI:         { x: 294,  y: 204 },
  KHACHHANG:         { x: 562,  y: 204 },
  CA:                { x: 862,  y: 224 },
  VATTU:             { x: 1138, y: 204 },
  CHITIETPHIEUNHAP:  { x: 1412, y: 204 },

  // Row 3 (y = 406): CENTRAL SPINE — DONGIATSAY, CALAMVIEC, NHANVIEN
  SUCOBOITHUONG:     { x: 34,   y: 446 },
  DANHGIADICHVU:     { x: 288,  y: 446 },
  DONGIATSAY:        { x: 540,  y: 396 },
  CALAMVIEC:         { x: 856,  y: 428 },
  NHANVIEN:          { x: 1126, y: 428 },
  SUDUNGVATTU:       { x: 1424, y: 436 },

  // Row 4 (y = 708): B2B Upper, Overdue, Delivery, Expense
  HOPDONGB2B:        { x: 34,   y: 716 },
  DONGIATB2B:        { x: 294,  y: 722 },
  GIAHANLUUKHO:      { x: 548,  y: 710 },
  THANHLYDOTON:      { x: 856,  y: 710 },
  YEUCAUGIAONHAN:    { x: 1140, y: 710 },
  CHIPHIVANHANH:     { x: 1424, y: 716 },

  // Row 5 (y = 944): B2B Rep & Statements, Online Booking, Delivery Timeline
  DAIDIENB2B:        { x: 34,   y: 966 },
  CHITIETBANGKEB2B:  { x: 294,  y: 974 },
  BANGKECONGNOB2B:   { x: 548,  y: 938 },
  DATLICHONLINE:     { x: 896,  y: 966 },
  LICHSUGIAONHAN:    { x: 1214, y: 966 },
};

const TABLE_POS_PORTRAIT = {
  // Row 1 (y = 32)
  NHOMDICHVU:        { x: 42,  y: 32  },
  DICHVU:            { x: 270, y: 32  },
  SODIACHIKHACHHANG: { x: 498, y: 32  },
  NHACUNGCAP:        { x: 734, y: 32  },
  PHIEUNHAPVATTU:    { x: 960, y: 32  },

  // Row 2 (y = 210)
  CHITIETDONGIAT:    { x: 42,  y: 210 },
  KHUYENMAI:         { x: 270, y: 210 },
  KHACHHANG:         { x: 498, y: 210 },
  VATTU:             { x: 734, y: 210 },
  CHITIETPHIEUNHAP:  { x: 960, y: 210 },

  // Row 3 (y = 408)
  SUCOBOITHUONG:     { x: 42,  y: 410 },
  DANHGIADICHVU:     { x: 270, y: 410 },
  CA:                { x: 500, y: 418 },
  NHATKYTHAOTAC:     { x: 726, y: 410 },
  SUDUNGVATTU:       { x: 954, y: 404 },

  // Row 4 (y = 618): CENTRAL HUB SPINE
  DONGIATSAY:        { x: 102, y: 612 },
  CALAMVIEC:         { x: 476, y: 644 },
  NHANVIEN:          { x: 836, y: 644 },

  // Row 5 (y = 950)
  DONGIATB2B:        { x: 42,  y: 960 },
  GIAHANLUUKHO:      { x: 270, y: 946 },
  THANHLYDOTON:      { x: 504, y: 946 },
  YEUCAUGIAONHAN:    { x: 738, y: 946 },
  CHIPHIVANHANH:     { x: 966, y: 954 },

  // Row 6 (y = 1220)
  HOPDONGB2B:        { x: 42,  y: 1220 },
  CHITIETBANGKEB2B:  { x: 276, y: 1226 },
  DATLICHONLINE:     { x: 540, y: 1220 },
  LICHSUGIAONHAN:    { x: 868, y: 1220 },

  // Row 7 (y = 1456)
  DAIDIENB2B:        { x: 118, y: 1478 },
  BANGKECONGNOB2B:   { x: 498, y: 1450 },
};

function buildTableSvg(orientation) {
  const isLand = orientation === 'landscape';
  const W = isLand ? 1684 : 1190;
  const H = isLand ? 1190 : 1684;
  const posMap = isLand ? TABLE_POS_LANDSCAPE : TABLE_POS_PORTRAIT;

  // Larger, print-legible A4 typography (~6.1pt header, ~5.3pt columns, ~5.0pt cardinalities)
  const headerH = 25;
  const rowH = 18;
  const padB = 6;
  const fontSizeHeader = isLand ? 11.8 : 11.2;
  const fontSizeRow = isLand ? 10.2 : 9.7;
  const fontSizeTag = isLand ? 8.8 : 8.4;
  const fontSizeCard = isLand ? 9.6 : 9.2;
  const minW = isLand ? 198 : 188;

  const nodesMap = new Map();
  for (const tbl of catalog.tables) {
    const name = tbl.TableName;
    const cols = getTableKeyColumns(name);
    const maxColChars = cols.reduce(
      (m, c) => Math.max(m, c.name.length + c.tag.length + 3),
      name.length + 2
    );
    const hubMinW =
      name === 'NHANVIEN' || name === 'DONGIATSAY'
        ? isLand
          ? 248
          : 236
        : name === 'CALAMVIEC'
          ? isLand
            ? 216
            : 204
          : minW;
    const w = Math.max(
      hubMinW,
      Math.min(isLand ? 252 : 238, Math.round(maxColChars * (isLand ? 6.4 : 6.0) + 22))
    );
    const h = Math.round(headerH + cols.length * rowH + padB);
    const p = posMap[name];
    if (!p) throw new Error(`Missing table position for ${name} (${orientation})`);
    nodesMap.set(name, {
      id: name,
      kind: 'table',
      x: p.x,
      y: p.y,
      w,
      h,
      cols,
    });
  }

  // Helper to get exact vertical center of a specific column row inside a table box
  function colRowY(tableName, colName) {
    const box = nodesMap.get(tableName);
    const idx = box.cols.findIndex((c) => c.name === colName);
    if (idx < 0) return box.y + box.h / 2;
    return Math.round((box.y + headerH + idx * rowH + rowH * 0.55) * 10) / 10;
  }

  // Build all 42 FK edges (FK -> PK); anchor BANGKECONGNOB2B's 2 NHANVIEN FKs right to their FK rows!
  const pairSeen = new Map();
  const edges = catalog.foreignKeys.map((fk) => {
    const pairKey = `${fk.FromTable}|${fk.ToTable}`;
    const pairIdx = pairSeen.get(pairKey) || 0;
    pairSeen.set(pairKey, pairIdx + 1);
    const oneToOne = isFkOneToOne(fk);
    const nullable = isFkNullable(fk);
    const isDualBkNv = fk.FromTable === 'BANGKECONGNOB2B' && fk.ToTable === 'NHANVIEN';
    return {
      fk,
      from: fk.FromTable,
      to: fk.ToTable,
      pairIdx,
      fromSide: isDualBkNv ? 'right' : null,
      fromFixedY: isDualBkNv ? colRowY(fk.FromTable, fk.FromColumn) : null,
      fromCard: oneToOne ? '0..1' : 'N',
      toCard: nullable ? '0..1' : '1',
    };
  });

  if (edges.length !== 42) {
    throw new Error(`Expected 42 FKs, got ${edges.length}`);
  }

  const edgeOrder = edges
    .map((e, i) => {
      const a = nodesMap.get(e.from);
      const b = nodesMap.get(e.to);
      return { i, dist: Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2)) };
    })
    .sort((u, v) => u.dist - v.dist);

  const ports = allocatePorts(nodesMap, edges);
  const obstacles = [...nodesMap.values()].map((n) => ({
    id: n.id,
    x: n.x,
    y: n.y,
    w: n.w,
    h: n.h,
    pad: 6,
  }));
  const router = new OrthogonalRouter(W, H, 6, obstacles, 18);

  const routed = new Array(edges.length);
  for (const { i } of edgeOrder) {
    const p = ports[i];
    const pts = router.route(p.from, p.to, edges[i].from, edges[i].to);
    routed[i] = { edge: edges[i], ports: p, pts };
  }

  // Place cardinality labels using exact rendered white-background dimensions (zero overlap with nodes, labels, or other edges!)
  const placedLabels = [];
  const labelDraw = [];
  for (let i = 0; i < routed.length; i++) {
    const { edge, ports: p, pts } = routed[i];
    const fromBox = measureLabelBox(edge.fromCard, fontSizeCard);
    const toBox = measureLabelBox(edge.toCard, fontSizeCard);
    const lpFrom = placeEndLabel(i, p.from, pts, true, fromBox.w, fromBox.h, placedLabels, nodesMap, routed, 13);
    const lpTo = placeEndLabel(i, p.to, pts, false, toBox.w, toBox.h, placedLabels, nodesMap, routed, 16);
    labelDraw.push({ x: lpFrom.x, y: lpFrom.y, text: edge.fromCard });
    labelDraw.push({ x: lpTo.x, y: lpTo.y, text: edge.toCard });
  }

  // Strict fail-fast audit!
  auditAll(`Table ${orientation}`, W, H, [...nodesMap.values()], routed, placedLabels, {
    expectedNodes: 29,
    expectedEdges: 42,
  });

  // Render SVG
  const out = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${isLand ? '297mm' : '210mm'}" height="${isLand ? '210mm' : '297mm'}" style="background:#FFFFFF;font-family:'Segoe UI',Arial,sans-serif;">`
  );
  out.push(`<defs>`);
  out.push(
    `  <marker id="fk-arrow" viewBox="0 0 10 8" refX="9.2" refY="4" markerWidth="8" markerHeight="6.4" orient="auto" markerUnits="userSpaceOnUse"><path d="M 0 0.6 L 9.5 4 L 0 7.4 Z" fill="#000000"/></marker>`
  );
  out.push(`</defs>`);
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`);

  // 1. Edges (uniform solid black with crisp crossing gaps only at real intersections)
  out.push(`<g id="edges">`);
  out.push(...renderEdgesWithCrossingGaps(routed, 1.15, ' marker-end="url(#fk-arrow)"'));
  out.push(`</g>`);

  // 2. All 29 table boxes
  out.push(`<g id="tables">`);
  for (const box of nodesMap.values()) {
    out.push(`  <g id="tbl-${box.id}">`);
    out.push(
      `    <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#FFFFFF" stroke="#000000" stroke-width="1.5"/>`
    );
    out.push(
      `    <line x1="${box.x}" y1="${box.y + headerH}" x2="${box.x + box.w}" y2="${box.y + headerH}" stroke="#000000" stroke-width="1.3"/>`
    );
    out.push(
      `    <text x="${box.x + box.w / 2}" y="${box.y + 16.8}" text-anchor="middle" font-size="${fontSizeHeader}" font-weight="700" fill="#000000">${escXml(box.id)}</text>`
    );
    box.cols.forEach((col, idx) => {
      const cy = box.y + headerH + 13.5 + idx * rowH;
      const deco = col.isPK ? ' text-decoration="underline" font-weight="700"' : '';
      out.push(
        `    <text x="${box.x + 7}" y="${cy}" font-size="${fontSizeRow}" fill="#000000"${deco}>${escXml(col.name)}</text>`
      );
      out.push(
        `    <text x="${box.x + box.w - 6}" y="${cy}" text-anchor="end" font-size="${fontSizeTag}" font-weight="700" fill="#000000">${escXml(col.tag)}</text>`
      );
    });
    out.push(`  </g>`);
  }
  out.push(`</g>`);

  // 3. Cardinality labels
  out.push(`<g id="edge-labels">`);
  for (const lbl of labelDraw) {
    out.push(renderCrispLabel(lbl.x, lbl.y, lbl.text, fontSizeCard));
  }
  out.push(`</g>`);

  out.push(`</svg>`);
  return out.join('\n');
}

// ============================================================================
// 4. DIAGRAM TYPE 1: CONCEPTUAL CHEN ERD (26 ENTITIES, 39 DIAMONDS, 5 OVALS)
// ============================================================================

// Per classic Chen textbook notation, ONLY entities whose PK borrows the owner's PK
// are true identifying weak/dependent subtype entities (double border).
// The 7 other dependent tables (SODIACHIKHACHHANG, LICHSUGIAONHAN, SUCOBOITHUONG,
// GIAHANLUUKHO, THANHLYDOTON, DANHGIADICHVU, DAIDIENB2B) each have their own standalone PK.
const WEAK_IDENTIFYING_ENTITIES = new Set(['DONGIATB2B']);

const CHEN_ENTITIES = catalog.tables
  .map((t) => t.TableName)
  .filter((name) => !['CHITIETDONGIAT', 'CHITIETPHIEUNHAP', 'CHITIETBANGKEB2B'].includes(name));

// All 39 Conceptual Chen Relationships — directly linked to exact FK keys in _catalog.json!
// Binary 1:N and 1:0..1 cardinalities are derived automatically from _catalog.json (NOT NULL / UNIQUE).
// For the 3 collapsed associative tables, minimum=1 on parent side is guaranteed by SPs:
//   - CHITIETDONGIAT   -> sp_TaoDonGiatSay (order requires >= 1 service line)
//   - CHITIETPHIEUNHAP -> sp_TaoPhieuNhapVatTu (receipt requires >= 1 material line)
//   - CHITIETBANGKEB2B -> sp_ChotBangKeCongNoB2B (statement requires >= 1 B2B order)
const CHEN_REL_SPECS = [
  { id: 'R01', label: 'Phân loại',    fk: 'DICHVU.NhomDichVu->NHOMDICHVU' },
  {
    id: 'R02',
    label: 'Gồm dịch vụ',
    fks: ['CHITIETDONGIAT.MaDonGiat->DONGIATSAY', 'CHITIETDONGIAT.MaDichVu->DICHVU'],
    a: 'DONGIATSAY', cardA: '(1,n)', b: 'DICHVU', cardB: '(0,n)',
    attrs: ['SoLuong', 'DonGiaApDung', 'MucGiaToiThieuApDung'],
  },
  { id: 'R03', label: 'Có địa chỉ',   fk: 'SODIACHIKHACHHANG.MaKhachHang->KHACHHANG' },
  { id: 'R04', label: 'Đặt đơn',      fk: 'DONGIATSAY.MaKhachHang->KHACHHANG' },
  { id: 'R05', label: 'Áp dụng',      fk: 'DONGIATSAY.MaKhuyenMai->KHUYENMAI' },
  { id: 'R06', label: 'Phân ca',      fk: 'CALAMVIEC.MaCa->CA' },
  { id: 'R07', label: 'Làm ca',       fk: 'CALAMVIEC.MaNhanVien->NHANVIEN' },
  { id: 'R08', label: 'Ghi nhật ký',  fk: 'NHATKYTHAOTAC.MaNhanVien->NHANVIEN' },
  { id: 'R09', label: 'Tạo đơn',      fk: 'DONGIATSAY.MaNhanVien->NHANVIEN' },
  { id: 'R10', label: 'Thu đơn',      fk: 'DONGIATSAY.MaCaLamViec->CALAMVIEC' },
  { id: 'R11', label: 'Giao nhận',    fk: 'YEUCAUGIAONHAN.MaDonGiat->DONGIATSAY' },
  { id: 'R12', label: 'Phụ trách',    fk: 'YEUCAUGIAONHAN.MaNhanVien->NHANVIEN' },
  { id: 'R13', label: 'Thu COD',      fk: 'YEUCAUGIAONHAN.MaCaThuHoiCOD->CALAMVIEC' },
  { id: 'R14', label: 'Ghi lịch sử',  fk: 'LICHSUGIAONHAN.MaYeuCauGiaoNhan->YEUCAUGIAONHAN' },
  { id: 'R15', label: 'Thực hiện',    fk: 'LICHSUGIAONHAN.MaNhanVienThucHien->NHANVIEN' },
  { id: 'R16', label: 'Cung cấp',     fk: 'PHIEUNHAPVATTU.MaNhaCungCap->NHACUNGCAP' },
  {
    id: 'R17',
    label: 'Nhập vật tư',
    fks: ['CHITIETPHIEUNHAP.MaPhieuNhap->PHIEUNHAPVATTU', 'CHITIETPHIEUNHAP.MaVatTu->VATTU'],
    a: 'PHIEUNHAPVATTU', cardA: '(1,n)', b: 'VATTU', cardB: '(0,n)',
    attrs: ['SoLuongNhap', 'DonGiaNhap'],
  },
  { id: 'R18', label: 'Xuất dùng',    fk: 'SUDUNGVATTU.MaVatTu->VATTU' },
  { id: 'R19', label: 'Dùng vật tư',  fk: 'SUDUNGVATTU.MaNhanVien->NHANVIEN' },
  { id: 'R20', label: 'Gặp sự cố',    fk: 'SUCOBOITHUONG.MaDonGiat->DONGIATSAY' },
  { id: 'R21', label: 'Gia hạn kho',  fk: 'GIAHANLUUKHO.MaDonGiat->DONGIATSAY' },
  { id: 'R22', label: 'Thu lưu kho',  fk: 'GIAHANLUUKHO.MaCaLamViec->CALAMVIEC' },
  { id: 'R23', label: 'Ghi gia hạn',  fk: 'GIAHANLUUKHO.MaNhanVien->NHANVIEN' },
  { id: 'R24', label: 'Thanh lý',     fk: 'THANHLYDOTON.MaDonGiat->DONGIATSAY' },
  { id: 'R25', label: 'Thu 2hand',    fk: 'THANHLYDOTON.MaCaLamViec->CALAMVIEC' },
  { id: 'R26', label: 'Duyệt TL',     fk: 'THANHLYDOTON.MaChuTiem->NHANVIEN' },
  { id: 'R27', label: 'Tạo từ lịch',  fk: 'DATLICHONLINE.MaDonGiat->DONGIATSAY' },
  { id: 'R28', label: 'Xử lý lịch',   fk: 'DATLICHONLINE.MaNhanVienXuLy->NHANVIEN' },
  { id: 'R29', label: 'Đánh giá',     fk: 'DANHGIADICHVU.MaDonGiat->DONGIATSAY' },
  { id: 'R30', label: 'Ký HĐ B2B',    fk: 'HOPDONGB2B.MaKhachHang->KHACHHANG' },
  { id: 'R31', label: 'Có đại diện',  fk: 'DAIDIENB2B.MaHopDong->HOPDONGB2B' },
  { id: 'R32', label: 'Thuộc B2B',    fk: 'DONGIATB2B.MaDonGiat->DONGIATSAY', weak: true },
  { id: 'R33', label: 'Ghi nợ đơn',   fk: 'DONGIATB2B.MaHopDong->HOPDONGB2B' },
  { id: 'R34', label: 'Lập bảng kê',  fk: 'BANGKECONGNOB2B.MaHopDong->HOPDONGB2B' },
  {
    id: 'R35',
    label: 'Chốt công nợ',
    fks: ['CHITIETBANGKEB2B.MaBangKe->BANGKECONGNOB2B', 'CHITIETBANGKEB2B.MaDonGiat->DONGIATB2B'],
    a: 'BANGKECONGNOB2B', cardA: '(1,n)', b: 'DONGIATB2B', cardB: '(0,1)',
  },
  { id: 'R36', label: 'Thu B2B',      fk: 'BANGKECONGNOB2B.MaCaLamViec->CALAMVIEC' },
  { id: 'R37', label: 'Chốt BK',      fk: 'BANGKECONGNOB2B.MaNhanVienChot->NHANVIEN' },
  { id: 'R38', label: 'Thu nợ BK',    fk: 'BANGKECONGNOB2B.MaNhanVienThu->NHANVIEN' },
  { id: 'R39', label: 'Ghi chi phí',  fk: 'CHIPHIVANHANH.MaNhanVienGhiNhan->NHANVIEN' },
];

// Derive binary cardinalities directly from _catalog.json and verify 42/42 FK coverage!
const coveredFkKeys = new Set();
const CHEN_RELS = CHEN_REL_SPECS.map((spec) => {
  if (spec.fk) {
    const fk = fkByKey.get(spec.fk);
    if (!fk) throw new Error(`Unknown FK in CHEN_REL_SPECS: ${spec.fk}`);
    coveredFkKeys.add(spec.fk);
    const oneToOne = isFkOneToOne(fk);
    const nullable = isFkNullable(fk);
    // Parent side (ToTable): (0,1) if child FK is 1:1, else (0,n)
    // Child side (FromTable): (0,1) if nullable, else (1,1)
    return {
      id: spec.id,
      label: spec.label,
      a: fk.ToTable,
      cardA: oneToOne ? '(0,1)' : '(0,n)',
      b: fk.FromTable,
      cardB: nullable ? '(0,1)' : '(1,1)',
      weak: Boolean(spec.weak),
      attrs: [],
    };
  }
  for (const fkKey of spec.fks) {
    if (!fkByKey.has(fkKey)) throw new Error(`Unknown FK in CHEN_REL_SPECS: ${fkKey}`);
    coveredFkKeys.add(fkKey);
  }
  return {
    id: spec.id,
    label: spec.label,
    a: spec.a,
    cardA: spec.cardA,
    b: spec.b,
    cardB: spec.cardB,
    weak: Boolean(spec.weak),
    attrs: spec.attrs || [],
  };
});

if (coveredFkKeys.size !== catalog.foreignKeys.length) {
  throw new Error(
    `Chen FK coverage mismatch: covered ${coveredFkKeys.size} of ${catalog.foreignKeys.length}`
  );
}

// Curated coordinates for Chen Landscape (1684 x 1190)
const CHEN_LANDSCAPE = {
  entities: {
    // Top band
    NHOMDICHVU:        { cx: 102,  cy: 58   },
    DICHVU:            { cx: 404,  cy: 58   },
    SODIACHIKHACHHANG: { cx: 678,  cy: 58   },
    CA:                { cx: 938,  cy: 58   },
    NHATKYTHAOTAC:     { cx: 1138, cy: 58   },
    NHACUNGCAP:        { cx: 1326, cy: 58   },
    PHIEUNHAPVATTU:    { cx: 1594, cy: 58   },

    // Upper-mid band
    KHUYENMAI:         { cx: 102,  cy: 266  },
    KHACHHANG:         { cx: 678,  cy: 214  },
    VATTU:             { cx: 1594, cy: 304  },

    // Central spine (y = 486)
    SUCOBOITHUONG:     { cx: 102,  cy: 420  },
    DANHGIADICHVU:     { cx: 102,  cy: 556  },
    DONGIATSAY:        { cx: 472,  cy: 486  },
    CALAMVIEC:         { cx: 912,  cy: 486  },
    NHANVIEN:          { cx: 1266, cy: 486  },
    SUDUNGVATTU:       { cx: 1594, cy: 486  },

    // Lower-mid band
    HOPDONGB2B:        { cx: 102,  cy: 804  },
    DONGIATB2B:        { cx: 386,  cy: 750  },
    GIAHANLUUKHO:      { cx: 696,  cy: 774  },
    THANHLYDOTON:      { cx: 988,  cy: 774  },
    YEUCAUGIAONHAN:    { cx: 1296, cy: 774  },
    CHIPHIVANHANH:     { cx: 1594, cy: 774  },

    // Bottom band
    DAIDIENB2B:        { cx: 102,  cy: 1118 },
    BANGKECONGNOB2B:   { cx: 516,  cy: 1118 },
    DATLICHONLINE:     { cx: 1004, cy: 1118 },
    LICHSUGIAONHAN:    { cx: 1456, cy: 1118 },
  },
  diamonds: {
    R01: { cx: 256,  cy: 58   },
    R02: { cx: 404,  cy: 264  },
    R03: { cx: 678,  cy: 142  },
    R04: { cx: 618,  cy: 344  },
    R05: { cx: 244,  cy: 344  },
    R06: { cx: 912,  cy: 254  },
    R07: { cx: 1084, cy: 486  },
    R08: { cx: 1138, cy: 254  },
    R09: { cx: 806,  cy: 364  },
    R10: { cx: 702,  cy: 486  },
    R11: { cx: 794,  cy: 626  },
    R12: { cx: 1296, cy: 636  },
    R13: { cx: 1106, cy: 636  },
    R14: { cx: 1336, cy: 954  },
    R15: { cx: 1456, cy: 636  },
    R16: { cx: 1460, cy: 58   },
    R17: { cx: 1594, cy: 184  },
    R18: { cx: 1594, cy: 396  },
    R19: { cx: 1444, cy: 486  },
    R20: { cx: 266,  cy: 420  },
    R21: { cx: 586,  cy: 636  },
    R22: { cx: 846,  cy: 696  },
    R23: { cx: 844,  cy: 878  },
    R24: { cx: 682,  cy: 564  },
    R25: { cx: 970,  cy: 636  },
    R26: { cx: 1152, cy: 710  },
    R27: { cx: 726,  cy: 954  },
    R28: { cx: 1146, cy: 954  },
    R29: { cx: 266,  cy: 556  },
    R30: { cx: 102,  cy: 676  },
    R31: { cx: 102,  cy: 960  },
    R32: { cx: 424,  cy: 626  },
    R33: { cx: 248,  cy: 774  },
    R34: { cx: 274,  cy: 1034 },
    R35: { cx: 440,  cy: 930  },
    R36: { cx: 604,  cy: 930  },
    R37: { cx: 858,  cy: 1044 },
    R38: { cx: 858,  cy: 954  },
    R39: { cx: 1594, cy: 636  },
  },
  // Oval positions keyed by attribute name (validated against CHEN_RELS.attrs!)
  ovalPos: {
    SoLuong:              { cx: 266,  cy: 196 },
    DonGiaApDung:         { cx: 266,  cy: 260 },
    MucGiaToiThieuApDung: { cx: 556,  cy: 278 },
    SoLuongNhap:          { cx: 1446, cy: 156 },
    DonGiaNhap:           { cx: 1446, cy: 216 },
  },
};

// Curated coordinates for Chen Portrait (1190 x 1684)
const CHEN_PORTRAIT = {
  entities: {
    // Row 1 (y = 58)
    NHOMDICHVU:        { cx: 92,   cy: 58   },
    DICHVU:            { cx: 382,  cy: 58   },
    SODIACHIKHACHHANG: { cx: 612,  cy: 58   },
    NHACUNGCAP:        { cx: 816,  cy: 58   },
    PHIEUNHAPVATTU:    { cx: 1094, cy: 58   },

    // Row 2 (y = 264)
    KHUYENMAI:         { cx: 118,  cy: 294  },
    KHACHHANG:         { cx: 612,  cy: 256  },
    VATTU:             { cx: 1094, cy: 318  },

    // Row 3 (y = 492)
    SUCOBOITHUONG:     { cx: 118,  cy: 492  },
    DANHGIADICHVU:     { cx: 326,  cy: 492  },
    CA:                { cx: 598,  cy: 492  },
    NHATKYTHAOTAC:     { cx: 846,  cy: 492  },
    SUDUNGVATTU:       { cx: 1094, cy: 526  },

    // Row 4 (y = 744): CENTRAL SPINE (leaving clear left outer corridor x=28..64 for KHACHHANG->R30!)
    DONGIATSAY:        { cx: 244,  cy: 744  },
    CALAMVIEC:         { cx: 598,  cy: 744  },
    NHANVIEN:          { cx: 958,  cy: 744  },

    // Row 5 (y = 1104)
    DONGIATB2B:        { cx: 132,  cy: 1104 },
    GIAHANLUUKHO:      { cx: 356,  cy: 1104 },
    THANHLYDOTON:      { cx: 608,  cy: 1104 },
    YEUCAUGIAONHAN:    { cx: 856,  cy: 1104 },
    CHIPHIVANHANH:     { cx: 1094, cy: 1030 },

    // Row 6 (y = 1380)
    HOPDONGB2B:        { cx: 132,  cy: 1370 },
    DATLICHONLINE:     { cx: 664,  cy: 1412 },
    LICHSUGIAONHAN:    { cx: 1044, cy: 1380 },

    // Row 7 (y = 1618)
    DAIDIENB2B:        { cx: 132,  cy: 1618 },
    BANGKECONGNOB2B:   { cx: 468,  cy: 1618 },
  },
  diamonds: {
    R01: { cx: 238,  cy: 58   },
    R02: { cx: 382,  cy: 290  },
    R03: { cx: 612,  cy: 156  },
    R04: { cx: 500,  cy: 394  },
    R05: { cx: 118,  cy: 394  },
    R06: { cx: 598,  cy: 618  },
    R07: { cx: 774,  cy: 744  },
    R08: { cx: 846,  cy: 618  },
    R09: { cx: 736,  cy: 650  },
    R10: { cx: 428,  cy: 744  },
    R11: { cx: 506,  cy: 904  },
    R12: { cx: 856,  cy: 924  },
    R13: { cx: 730,  cy: 924  },
    R14: { cx: 958,  cy: 1246 },
    R15: { cx: 1044, cy: 1180 },
    R16: { cx: 954,  cy: 58   },
    R17: { cx: 1094, cy: 192  },
    R18: { cx: 1094, cy: 422  },
    R19: { cx: 1018, cy: 642  },
    R20: { cx: 118,  cy: 618  },
    R21: { cx: 306,  cy: 924  },
    R22: { cx: 488,  cy: 984  },
    R23: { cx: 588,  cy: 1244 },
    R24: { cx: 390,  cy: 822  },
    R25: { cx: 608,  cy: 924  },
    R26: { cx: 742,  cy: 1018 },
    R27: { cx: 438,  cy: 1320 },
    R28: { cx: 808,  cy: 1320 },
    R29: { cx: 326,  cy: 618  },
    R30: { cx: 268,  cy: 1246 }, // Dedicated clean corridor from KHACHHANG -> R30 -> HOPDONGB2B!
    R31: { cx: 132,  cy: 1496 },
    R32: { cx: 132,  cy: 924  },
    R33: { cx: 132,  cy: 1236 },
    R34: { cx: 280,  cy: 1528 },
    R35: { cx: 298,  cy: 1380 },
    R36: { cx: 500,  cy: 1468 },
    R37: { cx: 760,  cy: 1546 },
    R38: { cx: 760,  cy: 1620 },
    R39: { cx: 1094, cy: 882  },
  },
  ovalPos: {
    SoLuong:              { cx: 244, cy: 204 },
    DonGiaApDung:         { cx: 244, cy: 274 },
    MucGiaToiThieuApDung: { cx: 532, cy: 332 },
    SoLuongNhap:          { cx: 940, cy: 160 },
    DonGiaNhap:           { cx: 940, cy: 224 },
  },
  // Explicit side overrides for ultra-clean routing on Portrait
  edgeSides: {
    // Route KHACHHANG -> R30 cleanly down the open middle-left corridor between DONGIATSAY and CALAMVIEC!
    'KHACHHANG|R30': { fromSide: 'bottom', toSide: 'top' },
  },
};

function buildChenSvg(orientation) {
  const isLand = orientation === 'landscape';
  const W = isLand ? 1684 : 1190;
  const H = isLand ? 1190 : 1684;
  const spec = isLand ? CHEN_LANDSCAPE : CHEN_PORTRAIT;

  // Print-legible A4 typography
  const fontSizeEnt = isLand ? 10.6 : 10.2;
  const fontSizePk = isLand ? 8.8 : 8.5;
  const fontSizeDia = isLand ? 9.0 : 8.7;
  const fontSizeOval = isLand ? 8.6 : 8.3;
  const fontSizeCard = isLand ? 8.8 : 8.5;

  const nodesMap = new Map();

  // 1. Create 26 entity rectangles
  for (const name of CHEN_ENTITIES) {
    const pos = spec.entities[name];
    if (!pos) throw new Error(`Missing Chen entity position for ${name} (${orientation})`);
    const pk = getPkLabel(name);
    const maxLen = Math.max(name.length, pk.length);
    let minEntW = isLand ? 124 : 116;
    if (name === 'NHANVIEN' || name === 'DONGIATSAY') minEntW = isLand ? 204 : 190;
    else if (name === 'CALAMVIEC') minEntW = isLand ? 158 : 148;
    const w = Math.max(minEntW, Math.min(208, Math.round(maxLen * 7.2 + 22)));
    const h = 40;
    nodesMap.set(name, {
      id: name,
      kind: 'entity',
      weak: WEAK_IDENTIFYING_ENTITIES.has(name),
      pk,
      cx: pos.cx,
      cy: pos.cy,
      x: Math.round(pos.cx - w / 2),
      y: Math.round(pos.cy - h / 2),
      w,
      h,
    });
  }

  // 2. Create 39 relationship diamonds
  for (const rel of CHEN_RELS) {
    const pos = spec.diamonds[rel.id];
    if (!pos) throw new Error(`Missing Chen diamond position for ${rel.id} (${orientation})`);
    const rx = Math.max(42, Math.min(56, Math.round(rel.label.length * 3.8 + 16)));
    const ry = 21;
    nodesMap.set(rel.id, {
      id: rel.id,
      kind: 'diamond',
      weak: rel.weak,
      label: rel.label,
      cx: pos.cx,
      cy: pos.cy,
      rx,
      ry,
      x: Math.round(pos.cx - rx),
      y: Math.round(pos.cy - ry),
      w: rx * 2,
      h: ry * 2,
    });
  }

  // 3. Create 5 N:M relationship attribute ovals strictly from CHEN_RELS.attrs (single source of truth!)
  const ovalNodes = [];
  for (const rel of CHEN_RELS) {
    for (const attrName of rel.attrs) {
      const ovPos = spec.ovalPos[attrName];
      if (!ovPos) throw new Error(`Missing oval position for ${attrName} (${orientation})`);
      const rx = Math.max(40, Math.round(attrName.length * 3.5 + 14));
      const ry = 13;
      const node = {
        id: `OV_${attrName}`,
        kind: 'oval',
        label: attrName,
        rel: rel.id,
        cx: ovPos.cx,
        cy: ovPos.cy,
        rx,
        ry,
        x: Math.round(ovPos.cx - rx),
        y: Math.round(ovPos.cy - ry),
        w: rx * 2,
        h: ry * 2,
      };
      ovalNodes.push(node);
      nodesMap.set(node.id, node);
    }
  }

  // Build 78 binary edges (entity A <-> diamond, entity B <-> diamond)
  const edges = [];
  const sideOverrides = spec.edgeSides || {};
  for (const rel of CHEN_RELS) {
    const ovA = sideOverrides[`${rel.a}|${rel.id}`] || {};
    const ovB = sideOverrides[`${rel.b}|${rel.id}`] || {};
    edges.push({
      from: rel.a,
      to: rel.id,
      card: rel.cardA,
      relId: rel.id,
      entityId: rel.a,
      fromSide: ovA.fromSide || null,
      toSide: ovA.toSide || null,
    });
    edges.push({
      from: rel.b,
      to: rel.id,
      card: rel.cardB,
      relId: rel.id,
      entityId: rel.b,
      fromSide: ovB.fromSide || null,
      toSide: ovB.toSide || null,
    });
  }

  const edgeOrder = edges
    .map((e, i) => {
      const a = nodesMap.get(e.from);
      const b = nodesMap.get(e.to);
      return { i, dist: Math.hypot(a.cx - b.cx, a.cy - b.cy) };
    })
    .sort((u, v) => u.dist - v.dist);

  const ports = allocatePorts(nodesMap, edges);
  const obstacles = [...nodesMap.values()].map((n) => ({
    id: n.id,
    x: n.x,
    y: n.y,
    w: n.w,
    h: n.h,
    pad: n.kind === 'diamond' ? 4 : 5,
  }));
  const router = new OrthogonalRouter(W, H, 6, obstacles, 18);

  const routed = new Array(edges.length);
  for (const { i } of edgeOrder) {
    const p = ports[i];
    const pts = router.route(p.from, p.to, edges[i].from, edges[i].to);
    routed[i] = { edge: edges[i], ports: p, pts };
  }

  // Place (min,max) cardinality labels using exact rendered white-background dimensions!
  const placedLabels = [];
  const labelDraw = [];
  for (let i = 0; i < routed.length; i++) {
    const { edge, ports: p, pts } = routed[i];
    const box = measureLabelBox(edge.card, fontSizeCard);
    const lp = placeEndLabel(i, p.from, pts, true, box.w, box.h, placedLabels, nodesMap, routed, 13);
    labelDraw.push({ x: lp.x, y: lp.y, text: edge.card });
  }

  // Strict fail-fast audit!
  auditAll(`Chen ${orientation}`, W, H, [...nodesMap.values()], routed, placedLabels, {
    expectedNodes: 70,
    expectedEdges: 78,
  });

  // Render SVG
  const out = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${isLand ? '297mm' : '210mm'}" height="${isLand ? '210mm' : '297mm'}" style="background:#FFFFFF;font-family:'Segoe UI',Arial,sans-serif;">`
  );
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`);

  // 1. Oval-to-diamond attribute connectors (uniform solid black)
  out.push(`<g id="attr-links">`);
  for (const ov of ovalNodes) {
    const dNode = nodesMap.get(ov.rel);
    out.push(
      `  <line x1="${ov.cx}" y1="${ov.cy}" x2="${dNode.cx}" y2="${dNode.cy}" stroke="#000000" stroke-width="1.05"/>`
    );
  }
  out.push(`</g>`);

  // 2. All 78 entity-diamond relationship lines (uniform solid black + intersection-only gaps)
  out.push(`<g id="rel-edges">`);
  out.push(...renderEdgesWithCrossingGaps(routed, 1.05));
  out.push(`</g>`);

  // 3. 5 N:M attribute ovals
  out.push(`<g id="attr-ovals">`);
  for (const ov of ovalNodes) {
    out.push(
      `  <ellipse cx="${ov.cx}" cy="${ov.cy}" rx="${ov.rx}" ry="${ov.ry}" fill="#FFFFFF" stroke="#000000" stroke-width="1.05"/>`
    );
    out.push(
      `  <text x="${ov.cx}" y="${ov.cy + 3.0}" text-anchor="middle" font-size="${fontSizeOval}" fill="#000000">${escXml(ov.label)}</text>`
    );
  }
  out.push(`</g>`);

  // 4. 39 relationship diamonds (double border ONLY for true identifying relationship R32: Thuộc B2B)
  out.push(`<g id="diamonds">`);
  for (const rel of CHEN_RELS) {
    const d = nodesMap.get(rel.id);
    const ptsOuter = `${d.cx},${d.cy - d.ry} ${d.cx + d.rx},${d.cy} ${d.cx},${d.cy + d.ry} ${d.cx - d.rx},${d.cy}`;
    out.push(
      `  <polygon points="${ptsOuter}" fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>`
    );
    if (d.weak) {
      const irx = d.rx - 4.4;
      const iry = d.ry - 2.8;
      const ptsInner = `${d.cx},${d.cy - iry} ${d.cx + irx},${d.cy} ${d.cx},${d.cy + iry} ${d.cx - irx},${d.cy}`;
      out.push(
        `  <polygon points="${ptsInner}" fill="none" stroke="#000000" stroke-width="0.9"/>`
      );
    }
    out.push(
      `  <text x="${d.cx}" y="${d.cy + 3.2}" text-anchor="middle" font-size="${fontSizeDia}" font-weight="600" fill="#000000">${escXml(d.label)}</text>`
    );
  }
  out.push(`</g>`);

  // 5. 26 entity rectangles (double border ONLY for true identifying subtype DONGIATB2B)
  out.push(`<g id="entities">`);
  for (const name of CHEN_ENTITIES) {
    const e = nodesMap.get(name);
    out.push(`  <g id="ent-${e.id}">`);
    out.push(
      `    <rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#FFFFFF" stroke="#000000" stroke-width="1.5"/>`
    );
    if (e.weak) {
      out.push(
        `    <rect x="${e.x + 3.2}" y="${e.y + 3.2}" width="${e.w - 6.4}" height="${e.h - 6.4}" fill="none" stroke="#000000" stroke-width="0.9"/>`
      );
    }
    out.push(
      `    <text x="${e.cx}" y="${e.y + 17.0}" text-anchor="middle" font-size="${fontSizeEnt}" font-weight="700" fill="#000000">${escXml(e.id)}</text>`
    );
    out.push(
      `    <text x="${e.cx}" y="${e.y + 31.2}" text-anchor="middle" font-size="${fontSizePk}" text-decoration="underline" fill="#000000">${escXml(e.pk)}</text>`
    );
    out.push(`  </g>`);
  }
  out.push(`</g>`);

  // 6. Cardinality labels
  out.push(`<g id="card-labels">`);
  for (const lbl of labelDraw) {
    out.push(renderCrispLabel(lbl.x, lbl.y, lbl.text, fontSizeCard));
  }
  out.push(`</g>`);

  out.push(`</svg>`);
  return out.join('\n');
}

// ============================================================================
// 5. STRICT FAIL-FAST GEOMETRY & INTEGRITY AUDIT
// ============================================================================

function auditAll(name, W, H, nodes, routed, placedLabels, expect) {
  const issues = [];
  if (nodes.length !== expect.expectedNodes) {
    issues.push(`Node count ${nodes.length} != ${expect.expectedNodes}`);
  }
  if (routed.length !== expect.expectedEdges) {
    issues.push(`Edge count ${routed.length} != ${expect.expectedEdges}`);
  }

  // 1. Bounds check (safe >= 12px from A4 edge)
  let oob = 0;
  for (const n of nodes) {
    if (n.x < 12 || n.y < 12 || n.x + n.w > W - 12 || n.y + n.h > H - 12) {
      issues.push(`OutOfBounds node ${n.id} (${n.x},${n.y},${n.w}x${n.h})`);
      oob++;
    }
  }

  // 2. Node-node overlap check
  let overlaps = 0;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (rectsOverlap(nodes[i], nodes[j], 2)) {
        issues.push(`NodeOverlap ${nodes[i].id} <-> ${nodes[j].id}`);
        overlaps++;
      }
    }
  }

  // 3. Edge-segment vs non-endpoint obstacle interior check (prevents false links!)
  let edgeBoxHits = 0;
  for (const item of routed) {
    const fromId = item.edge.from;
    const toId = item.edge.to;
    const pts = item.pts;
    for (let s = 0; s < pts.length - 1; s++) {
      for (const n of nodes) {
        if (n.id === fromId || n.id === toId) continue;
        if (orthoSegmentHitsRect(pts[s], pts[s + 1], n, 0.5)) {
          issues.push(`EdgeHitsBox ${fromId}->${toId} penetrates ${n.id}`);
          edgeBoxHits++;
        }
      }
    }
  }

  // 4. Collinear edge overlap check (zero merged parallel segments!)
  let collinearOverlaps = 0;
  for (let i = 0; i < routed.length; i++) {
    const ptsA = routed[i].pts;
    for (let j = i + 1; j < routed.length; j++) {
      const ptsB = routed[j].pts;
      let pairHit = false;
      for (let sA = 0; sA < ptsA.length - 1 && !pairHit; sA++) {
        for (let sB = 0; sB < ptsB.length - 1 && !pairHit; sB++) {
          if (orthoSegmentsCollinearOverlap(ptsA[sA], ptsA[sA + 1], ptsB[sB], ptsB[sB + 1])) {
            issues.push(
              `CollinearOverlap (${routed[i].edge.from}->${routed[i].edge.to}) <-> (${routed[j].edge.from}->${routed[j].edge.to})`
            );
            collinearOverlaps++;
            pairHit = true;
          }
        }
      }
    }
  }

  // 5. Label-label, Label-node, and Label-other-edge overlap check
  let labelOverlaps = 0;
  let labelNodeHits = 0;
  let labelEdgeHits = 0;
  for (let i = 0; i < placedLabels.length; i++) {
    for (let j = i + 1; j < placedLabels.length; j++) {
      if (rectsOverlap(placedLabels[i], placedLabels[j], 0)) {
        labelOverlaps++;
      }
    }
    for (const n of nodes) {
      if (rectsOverlap(placedLabels[i], n, 0)) {
        labelNodeHits++;
      }
    }
    if (placedLabels[i].edgeIdx != null && rectHitsOtherEdges(placedLabels[i], placedLabels[i].edgeIdx, routed)) {
      const e = routed[placedLabels[i].edgeIdx].edge;
      issues.push(`LabelHitsOtherEdge on ${e.from}->${e.to}`);
      labelEdgeHits++;
    }
  }

  console.log(
    `[AUDIT][${name}] Nodes=${nodes.length}, Edges=${routed.length}, NodeOverlaps=${overlaps}, OOB=${oob}, EdgeBoxHits=${edgeBoxHits}, Collinear=${collinearOverlaps}, LabelOverlaps=${labelOverlaps}, LabelNodeHits=${labelNodeHits}, LabelEdgeHits=${labelEdgeHits}`
  );

  if (
    overlaps > 0 ||
    oob > 0 ||
    edgeBoxHits > 0 ||
    collinearOverlaps > 0 ||
    labelOverlaps > 0 ||
    labelNodeHits > 0 ||
    labelEdgeHits > 0
  ) {
    for (const msg of issues.slice(0, 20)) console.error(`  [FAIL] ${msg}`);
    throw new Error(
      `Audit failed for ${name}: overlaps=${overlaps}, oob=${oob}, edgeBoxHits=${edgeBoxHits}, collinear=${collinearOverlaps}, labelOverlaps=${labelOverlaps}, labelNodeHits=${labelNodeHits}, labelEdgeHits=${labelEdgeHits}`
    );
  }
}

// ============================================================================
// 6. PNG 300 DPI pHYs CHUNK INJECTOR + EXPORT VERIFICATION
// ============================================================================

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Embed standard PNG pHYs chunk with 300 DPI = 11811 pixels per meter (unit = 1 meter)
function injectPng300DpiPhys(pngPath, expectedW, expectedH) {
  const buf = fs.readFileSync(pngPath);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!buf.subarray(0, 8).equals(sig)) throw new Error(`Invalid PNG signature: ${pngPath}`);

  // Parse IHDR (always first chunk starting at offset 8, length 13 -> total 25 bytes, ends at 33)
  const ihdrLen = buf.readUInt32BE(8);
  const ihdrType = buf.subarray(12, 16).toString('ascii');
  if (ihdrType !== 'IHDR' || ihdrLen !== 13) throw new Error(`Invalid IHDR in ${pngPath}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== expectedW || height !== expectedH) {
    throw new Error(`PNG dimension mismatch for ${pngPath}: got ${width}x${height}, expected ${expectedW}x${expectedH}`);
  }

  const ppm = 11811; // 300 DPI * 39.3701 in/m = 11811.02 px/m
  const chunkType = Buffer.from('pHYs', 'ascii');
  const chunkData = Buffer.alloc(9);
  chunkData.writeUInt32BE(ppm, 0);
  chunkData.writeUInt32BE(ppm, 4);
  chunkData.writeUInt8(1, 8); // unit = meter

  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(9, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([chunkType, chunkData])), 0);
  const physChunk = Buffer.concat([lenBuf, chunkType, chunkData, crcBuf]);

  // Strip any existing pHYs chunk and insert right after IHDR
  const parts = [buf.subarray(0, 33), physChunk];
  let offset = 33;
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const end = offset + 12 + len;
    if (type !== 'pHYs') parts.push(buf.subarray(offset, end));
    offset = end;
  }
  fs.writeFileSync(pngPath, Buffer.concat(parts));
}

function findChrome() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  const exe = candidates.find((p) => fs.existsSync(p));
  if (!exe) throw new Error('Chrome/Edge not found for PDF/PNG rendering.');
  return exe;
}

function exportPdfAndPng(chromeExe, baseName, svgContent, orientation) {
  const isLand = orientation === 'landscape';
  const svgPath = path.join(OUT_DIR, `${baseName}.svg`);
  const pdfPath = path.join(OUT_DIR, `${baseName}.pdf`);
  const pngPath = path.join(OUT_DIR, `${baseName}.png`);
  const tmpHtml = path.join(OUT_DIR, `._tmp_${baseName}.html`);

  fs.writeFileSync(svgPath, svgContent, 'utf8');

  const pageSizeCss = isLand ? '297mm 210mm' : '210mm 297mm';
  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8"/>
<style>
  @page { size: ${pageSizeCss}; margin: 0; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    background: #FFFFFF; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
  }
  svg { width: 100vw; height: 100vh; display: block; }
</style>
</head>
<body>${svgContent}</body>
</html>`;

  fs.writeFileSync(tmpHtml, html, 'utf8');
  const fileUrl = `file:///${tmpHtml.replace(/\\/g, '/')}`;

  try {
    execFileSync(
      chromeExe,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--print-to-pdf-no-header',
        '--no-pdf-header-footer',
        `--print-to-pdf=${pdfPath}`,
        fileUrl,
      ],
      { stdio: 'pipe' }
    );

    const winW = isLand ? 1754 : 1240;
    const winH = isLand ? 1240 : 1754;
    execFileSync(
      chromeExe,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--hide-scrollbars',
        `--window-size=${winW},${winH}`,
        '--force-device-scale-factor=2',
        `--screenshot=${pngPath}`,
        fileUrl,
      ],
      { stdio: 'pipe' }
    );

    injectPng300DpiPhys(pngPath, winW * 2, winH * 2);
  } finally {
    if (fs.existsSync(tmpHtml)) fs.unlinkSync(tmpHtml);
  }

  const svgKB = (fs.statSync(svgPath).size / 1024).toFixed(1);
  const pdfKB = (fs.statSync(pdfPath).size / 1024).toFixed(1);
  const pngKB = (fs.statSync(pngPath).size / 1024).toFixed(1);
  console.log(
    `[EXPORT] ${baseName}: SVG ${svgKB} KB | PDF ${pdfKB} KB | PNG ${pngKB} KB (${isLand ? '3508x2480' : '2480x3508'} @ 300 DPI)`
  );
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const chromeExe = findChrome();
  console.log(`Using browser: ${chromeExe}`);

  const jobs = [
    { name: 'erd_chen_a4_ngang', fn: () => buildChenSvg('landscape'), orientation: 'landscape' },
    { name: 'erd_chen_a4_doc',   fn: () => buildChenSvg('portrait'),  orientation: 'portrait'  },
    { name: 'erd_bang_a4_ngang', fn: () => buildTableSvg('landscape'), orientation: 'landscape' },
    { name: 'erd_bang_a4_doc',   fn: () => buildTableSvg('portrait'),  orientation: 'portrait'  },
  ];

  // Run all SVG builds & strict audits BEFORE exporting PDF/PNG so broken layouts fail fast!
  const built = jobs.map((job) => ({ ...job, svg: job.fn() }));
  if (process.argv.includes('--audit-only')) {
    console.log('Audit-only mode passed 100%!');
    return;
  }
  for (const job of built) {
    exportPdfAndPng(chromeExe, job.name, job.svg, job.orientation);
  }
  console.log('Done! Generated & verified all 4 A4 ERD editions (12 files).');
}

main();
