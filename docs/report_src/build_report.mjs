#!/usr/bin/env node
/**
 * Builds the complete EVO Laundry 29-table Database Report:
 *   - docs/EVO_Laundry_Bao_Cao_CSDL_29_Bang.md
 *   - docs/EVO_Laundry_Bao_Cao_CSDL_29_Bang.html
 *   - docs/EVO_Laundry_Bao_Cao_CSDL_29_Bang.pdf (via Chrome Headless)
 *
 * Generates 6 crisp SVG ERD cluster diagrams directly from live SQL metadata
 * in docs/report_src/_catalog.json and compiles all 5 DeepSeek-authored parts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve('c:\\Projiect\\EVO_laundry');
const SRC_DIR = path.join(ROOT, 'docs', 'report_src');
const OUT_MD = path.join(ROOT, 'docs', 'EVO_Laundry_Bao_Cao_CSDL_29_Bang.md');
const OUT_HTML = path.join(ROOT, 'docs', 'EVO_Laundry_Bao_Cao_CSDL_29_Bang.html');
const OUT_PDF = path.join(ROOT, 'docs', 'EVO_Laundry_Bao_Cao_CSDL_29_Bang.pdf');

const catalog = JSON.parse(fs.readFileSync(path.join(SRC_DIR, '_catalog.json'), 'utf8'));
const tableMap = new Map(catalog.tables.map((t) => [t.TableName, t]));
const fkByTable = new Map();
for (const fk of catalog.foreignKeys) {
  if (!fkByTable.has(fk.FromTable)) fkByTable.set(fk.FromTable, new Set());
  fkByTable.get(fk.FromTable).add(fk.FromColumn);
}

// ============================================================================
// 1. 6 SVG ERD CLUSTER DEFINITIONS (covering 100% of 29 tables & 42 FKs)
// ============================================================================
const ERD_CLUSTERS = [
  {
    id: 1,
    title: 'Hình 3.1 — Sơ đồ ERD Cụm 1: Danh mục Dịch vụ, Nhân sự, Ca làm việc & Nhật ký (6 bảng)',
    tables: ['NHOMDICHVU', 'DICHVU', 'NHANVIEN', 'CA', 'CALAMVIEC', 'NHATKYTHAOTAC'],
    external: [],
    layout: [
      ['NHOMDICHVU', 'DICHVU', 'NHATKYTHAOTAC'],
      ['CA', 'CALAMVIEC', 'NHANVIEN'],
    ],
  },
  {
    id: 2,
    title: 'Hình 3.2 — Sơ đồ ERD Cụm 2: Khách hàng, Sổ địa chỉ, Khuyến mãi & Đơn giặt POS (5 bảng)',
    tables: ['KHACHHANG', 'SODIACHIKHACHHANG', 'KHUYENMAI', 'DONGIATSAY', 'CHITIETDONGIAT'],
    external: ['DICHVU', 'NHANVIEN', 'CALAMVIEC'],
    layout: [
      ['KHACHHANG', 'SODIACHIKHACHHANG', 'KHUYENMAI'],
      ['DONGIATSAY', 'CHITIETDONGIAT', 'DICHVU'],
    ],
  },
  {
    id: 3,
    title: 'Hình 3.3 — Sơ đồ ERD Cụm 3: Giao nhận 2 chiều & Timeline Shipper (2 bảng + 3 tham chiếu)',
    tables: ['YEUCAUGIAONHAN', 'LICHSUGIAONHAN'],
    external: ['DONGIATSAY', 'NHANVIEN', 'CALAMVIEC'],
    layout: [
      ['DONGIATSAY', 'YEUCAUGIAONHAN', 'LICHSUGIAONHAN'],
      ['CALAMVIEC', 'NHANVIEN'],
    ],
  },
  {
    id: 4,
    title: 'Hình 3.4 — Sơ đồ ERD Cụm 4: Kho Vật tư, Nhà cung cấp & Sự cố Bồi thường (6 bảng)',
    tables: ['NHACUNGCAP', 'VATTU', 'PHIEUNHAPVATTU', 'CHITIETPHIEUNHAP', 'SUDUNGVATTU', 'SUCOBOITHUONG'],
    external: ['NHANVIEN', 'DONGIATSAY'],
    layout: [
      ['NHACUNGCAP', 'PHIEUNHAPVATTU', 'CHITIETPHIEUNHAP'],
      ['VATTU', 'SUDUNGVATTU', 'SUCOBOITHUONG'],
    ],
  },
  {
    id: 5,
    title: 'Hình 3.5 — Sơ đồ ERD Cụm 5: Đồ tồn Quá hạn 3 lớp, Kệ 2hand & Cổng Khách hàng (4 bảng)',
    tables: ['GIAHANLUUKHO', 'THANHLYDOTON', 'DATLICHONLINE', 'DANHGIADICHVU'],
    external: ['DONGIATSAY', 'KHACHHANG'],
    layout: [
      ['DONGIATSAY', 'GIAHANLUUKHO', 'THANHLYDOTON'],
      ['KHACHHANG', 'DATLICHONLINE', 'DANHGIADICHVU'],
    ],
  },
  {
    id: 6,
    title: 'Hình 3.6 — Sơ đồ ERD Cụm 6: Đối tác B2B, Đại diện, Công nợ & Chi phí Vận hành (6 bảng)',
    tables: ['HOPDONGB2B', 'DAIDIENB2B', 'DONGIATB2B', 'BANGKECONGNOB2B', 'CHITIETBANGKEB2B', 'CHIPHIVANHANH'],
    external: ['KHACHHANG', 'DONGIATSAY'],
    layout: [
      ['HOPDONGB2B', 'DAIDIENB2B', 'DONGIATB2B'],
      ['BANGKECONGNOB2B', 'CHITIETBANGKEB2B', 'CHIPHIVANHANH'],
    ],
  },
];

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSqlType(col) {
  const t = col.DataType.toUpperCase();
  if (t === 'NVARCHAR' || t === 'NCHAR') {
    return `${t}(${col.MaxLength === -1 ? 'MAX' : col.MaxLength / 2})`;
  }
  if (t === 'VARCHAR' || t === 'CHAR') {
    return `${t}(${col.MaxLength === -1 ? 'MAX' : col.MaxLength})`;
  }
  if (t === 'DECIMAL' || t === 'NUMERIC') {
    return `${t}(${col.Precision},${col.Scale})`;
  }
  if (t === 'DATETIME2') return 'DATETIME2(0)';
  return t;
}

function selectDisplayCols(tableName, isExternal) {
  const tbl = tableMap.get(tableName);
  if (!tbl) return { cols: [], hidden: 0 };
  const fks = fkByTable.get(tableName) || new Set();
  const maxCols = isExternal ? 4 : 9;
  const cols = tbl.Columns;
  if (cols.length <= maxCols) return { cols, hidden: 0 };
  const priority = cols.filter((c) => c.IsPK || fks.has(c.ColumnName));
  const others = cols.filter((c) => !c.IsPK && !fks.has(c.ColumnName));
  const chosen = [...priority, ...others].slice(0, maxCols);
  chosen.sort((a, b) => a.Ord - b.Ord);
  return { cols: chosen, hidden: cols.length - chosen.length };
}

function generateClusterSvg(cluster) {
  const colWidth = 268;
  const colGap = 44;
  const rowGap = 54;
  const padX = 24;
  const padY = 20;
  const headerH = 28;
  const rowH = 18;
  const maxColsInRow = Math.max(...cluster.layout.map((r) => r.length));
  const svgW = padX * 2 + maxColsInRow * colWidth + (maxColsInRow - 1) * colGap;

  const boxes = new Map();
  let curY = padY;

  for (const row of cluster.layout) {
    let maxBoxH = 0;
    const rowWidth = row.length * colWidth + (row.length - 1) * colGap;
    const startX = Math.round((svgW - rowWidth) / 2);

    row.forEach((tName, idx) => {
      const isExt = cluster.external.includes(tName);
      const { cols, hidden } = selectDisplayCols(tName, isExt);
      const totalRows = cols.length + (hidden > 0 ? 1 : 0);
      const h = headerH + totalRows * rowH + 8;
      if (h > maxBoxH) maxBoxH = h;
      boxes.set(tName, {
        name: tName,
        isExt,
        x: startX + idx * (colWidth + colGap),
        y: curY,
        w: colWidth,
        h,
        cols,
        hidden,
        totalCols: tableMap.get(tName)?.ColumnCount || 0,
      });
    });
    curY += maxBoxH + rowGap;
  }

  // Collect FKs between visible boxes in this diagram
  const visibleSet = new Set(boxes.keys());
  const clusterSet = new Set(cluster.tables);
  const internalFks = catalog.foreignKeys.filter(
    (fk) => visibleSet.has(fk.FromTable) && visibleSet.has(fk.ToTable)
      && (clusterSet.has(fk.FromTable) || clusterSet.has(fk.ToTable))
  );

  // Deduplicate parallel FK edges between same pair of tables
  const edgePairCount = new Map();
  const edgePaths = [];

  for (const fk of internalFks) {
    const fromB = boxes.get(fk.FromTable);
    const toB = boxes.get(fk.ToTable);
    if (!fromB || !toB) continue;

    const pairKey = [fk.FromTable, fk.ToTable].sort().join('::');
    const idx = edgePairCount.get(pairKey) || 0;
    edgePairCount.set(pairKey, idx + 1);
    const offset = (idx - 0.5) * 14;

    let pathD = '';
    let labelX = 0;
    let labelY = 0;

    if (fk.FromTable === fk.ToTable) {
      // Self-referencing loop
      const x1 = fromB.x + fromB.w;
      const y1 = fromB.y + 34;
      pathD = `M ${x1} ${y1} C ${x1 + 26} ${y1 - 12}, ${x1 + 26} ${y1 + 28}, ${x1} ${y1 + 20}`;
      labelX = x1 + 14;
      labelY = y1 + 4;
    } else if (Math.abs(fromB.y - toB.y) < 10) {
      // Same horizontal row
      const leftToRight = fromB.x < toB.x;
      const gap = Math.abs(fromB.x - toB.x) - colWidth;
      if (gap <= colGap + 10) {
        // Adjacent boxes
        const x1 = leftToRight ? fromB.x + fromB.w : fromB.x;
        const x2 = leftToRight ? toB.x : toB.x + toB.w;
        const y1 = fromB.y + Math.min(fromB.h - 14, headerH + 22 + idx * 16);
        const y2 = toB.y + Math.min(toB.h - 14, headerH + 22 + idx * 16);
        const mx = (x1 + x2) / 2;
        pathD = `M ${x1} ${y1} L ${mx} ${y1} L ${mx} ${y2} L ${x2} ${y2}`;
        labelX = mx;
        labelY = (y1 + y2) / 2 - 4;
      } else {
        // Non-adjacent in same row: route above or below row
        const x1 = fromB.x + fromB.w / 2 + offset;
        const x2 = toB.x + toB.w / 2 + offset;
        const routeTop = fromB.y <= padY + 10;
        const yStart = routeTop ? fromB.y : fromB.y + fromB.h;
        const yEnd = routeTop ? toB.y : toB.y + toB.h;
        const railY = routeTop ? Math.max(8, fromB.y - 14 - idx * 7) : Math.max(fromB.y + fromB.h, toB.y + toB.h) + 16 + idx * 8;
        pathD = `M ${x1} ${yStart} L ${x1} ${railY} L ${x2} ${railY} L ${x2} ${yEnd}`;
        labelX = (x1 + x2) / 2;
        labelY = railY - 3;
      }
    } else {
      // Different rows: route through the middle channel between rows
      const topIsFrom = fromB.y < toB.y;
      const topB = topIsFrom ? fromB : toB;
      const botB = topIsFrom ? toB : fromB;
      const x1 = fromB.x + fromB.w / 2 + offset;
      const x2 = toB.x + toB.w / 2 + offset;
      const y1 = topIsFrom ? fromB.y + fromB.h : fromB.y;
      const y2 = topIsFrom ? toB.y : toB.y + toB.h;
      const midY = topB.y + topB.h + Math.round((botB.y - (topB.y + topB.h)) / 2) + idx * 7 - 4;
      pathD = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
      labelX = (x1 + x2) / 2;
      labelY = midY - 3;
    }

    edgePaths.push({
      pathD,
      label: fk.FromColumn,
      labelX,
      labelY,
      isExternal: !clusterSet.has(fk.FromTable) || !clusterSet.has(fk.ToTable),
    });
  }

  // External FKs referencing tables NOT drawn in this cluster (listed in footer strip)
  const omittedFks = catalog.foreignKeys.filter(
    (fk) => clusterSet.has(fk.FromTable) && !visibleSet.has(fk.ToTable)
  );

  const legendY = curY - 22;
  const extraFooterH = omittedFks.length > 0 ? 22 : 0;
  const svgH = legendY + 28 + extraFooterH;

  const lines = [];
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" role="img" aria-label="${escapeXml(cluster.title)}" style="display:block;font-family:'Segoe UI',Arial,sans-serif;background:#FFFFFF;border:1px solid #CBD5E1;border-radius:6px;">`);
  lines.push(`<defs>
    <marker id="arrow-fk-${cluster.id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4ED8"/>
    </marker>
    <marker id="arrow-ext-${cluster.id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B"/>
    </marker>
    <marker id="dot-n-${cluster.id}" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5">
      <circle cx="4" cy="4" r="3" fill="#1D4ED8"/>
    </marker>
  </defs>`);

  // Draw edges first (behind boxes)
  for (const e of edgePaths) {
    const stroke = e.isExternal ? '#64748B' : '#1D4ED8';
    const dash = e.isExternal ? ' stroke-dasharray="4 3"' : '';
    const mEnd = e.isExternal ? `url(#arrow-ext-${cluster.id})` : `url(#arrow-fk-${cluster.id})`;
    lines.push(`<path d="${e.pathD}" fill="none" stroke="${stroke}" stroke-width="1.35"${dash} marker-start="url(#dot-n-${cluster.id})" marker-end="${mEnd}"/>`);
  }

  // Draw table boxes
  for (const box of boxes.values()) {
    const fks = fkByTable.get(box.name) || new Set();
    const borderStroke = box.isExt ? '#64748B' : '#1B365D';
    const borderDash = box.isExt ? ' stroke-dasharray="5 3"' : '';
    const headerFill = box.isExt ? '#475569' : '#1B365D';

    lines.push(`<g>`);
    lines.push(`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="5" fill="#FFFFFF" stroke="${borderStroke}" stroke-width="1.3"${borderDash}/>`);
    lines.push(`<path d="M ${box.x} ${box.y + 5} Q ${box.x} ${box.y} ${box.x + 5} ${box.y} L ${box.x + box.w - 5} ${box.y} Q ${box.x + box.w} ${box.y} ${box.x + box.w} ${box.y + 5} L ${box.x + box.w} ${box.y + headerH} L ${box.x} ${box.y + headerH} Z" fill="${headerFill}"/>`);
    lines.push(`<text x="${box.x + 10}" y="${box.y + 18}" fill="#FFFFFF" font-size="11.5" font-weight="700">${escapeXml(box.name)}</text>`);
    lines.push(`<text x="${box.x + box.w - 8}" y="${box.y + 18}" fill="#CBD5E1" font-size="9.5" text-anchor="end">${box.isExt ? 'tham chiếu' : `${box.totalCols} cột`}</text>`);

    box.cols.forEach((col, i) => {
      const cy = box.y + headerH + i * rowH;
      if (i % 2 === 1) {
        lines.push(`<rect x="${box.x + 1}" y="${cy}" width="${box.w - 2}" height="${rowH}" fill="#F8FAFC"/>`);
      }
      const isPk = !!col.IsPK;
      const isFk = fks.has(col.ColumnName);
      let badgeX = box.x + 8;
      if (isPk) {
        lines.push(`<rect x="${badgeX}" y="${cy + 3}" width="18" height="12" rx="2" fill="#FEF3C7" stroke="#D97706" stroke-width="0.6"/>`);
        lines.push(`<text x="${badgeX + 9}" y="${cy + 12}" fill="#92400E" font-size="7.5" font-weight="700" text-anchor="middle">PK</text>`);
        badgeX += 21;
      }
      if (isFk) {
        lines.push(`<rect x="${badgeX}" y="${cy + 3}" width="18" height="12" rx="2" fill="#DBEAFE" stroke="#2563EB" stroke-width="0.6"/>`);
        lines.push(`<text x="${badgeX + 9}" y="${cy + 12}" fill="#1E40AF" font-size="7.5" font-weight="700" text-anchor="middle">FK</text>`);
        badgeX += 21;
      }
      const nameX = Math.max(badgeX + 2, box.x + 10);
      const colLabel = col.ColumnName.length > 22 ? col.ColumnName.slice(0, 20) + '…' : col.ColumnName;
      lines.push(`<text x="${nameX}" y="${cy + 13}" fill="#0F172A" font-size="9.5" font-weight="${isPk ? '700' : '400'}">${escapeXml(colLabel)}</text>`);
      lines.push(`<text x="${box.x + box.w - 8}" y="${cy + 13}" fill="#64748B" font-size="8.2" text-anchor="end">${escapeXml(formatSqlType(col))}</text>`);
    });

    if (box.hidden > 0) {
      const hy = box.y + headerH + box.cols.length * rowH;
      lines.push(`<text x="${box.x + 10}" y="${hy + 13}" fill="#64748B" font-size="8.8" font-style="italic">+ ${box.hidden} cột thuộc tính nghiệp vụ khác (xem Chương 4)</text>`);
    }
    lines.push(`</g>`);
  }

  // Edge labels (on top with subtle white pill so readable)
  for (const e of edgePaths) {
    const lbl = e.label.length > 18 ? e.label.slice(0, 16) + '…' : e.label;
    const pillW = Math.max(46, lbl.length * 5.2 + 8);
    lines.push(`<rect x="${e.labelX - pillW / 2}" y="${e.labelY - 9}" width="${pillW}" height="12" rx="2" fill="#FFFFFF" fill-opacity="0.92"/>`);
    lines.push(`<text x="${e.labelX}" y="${e.labelY}" fill="${e.isExternal ? '#475569' : '#1E40AF'}" font-size="8" font-weight="600" text-anchor="middle">${escapeXml(lbl)}</text>`);
  }

  // Legend bar
  lines.push(`<line x1="${padX}" y1="${legendY - 6}" x2="${svgW - padX}" y2="${legendY - 6}" stroke="#E2E8F0" stroke-width="1"/>`);
  lines.push(`<rect x="${padX}" y="${legendY + 2}" width="18" height="12" rx="2" fill="#FEF3C7" stroke="#D97706" stroke-width="0.6"/>`);
  lines.push(`<text x="${padX + 9}" y="${legendY + 11}" fill="#92400E" font-size="7.5" font-weight="700" text-anchor="middle">PK</text>`);
  lines.push(`<text x="${padX + 24}" y="${legendY + 11}" fill="#334155" font-size="9">Khóa chính</text>`);

  lines.push(`<rect x="${padX + 94}" y="${legendY + 2}" width="18" height="12" rx="2" fill="#DBEAFE" stroke="#2563EB" stroke-width="0.6"/>`);
  lines.push(`<text x="${padX + 103}" y="${legendY + 11}" fill="#1E40AF" font-size="7.5" font-weight="700" text-anchor="middle">FK</text>`);
  lines.push(`<text x="${padX + 118}" y="${legendY + 11}" fill="#334155" font-size="9">Khóa ngoại (N → 1)</text>`);

  lines.push(`<rect x="${padX + 230}" y="${legendY + 2}" width="14" height="12" rx="2" fill="#1B365D"/>`);
  lines.push(`<text x="${padX + 250}" y="${legendY + 11}" fill="#334155" font-size="9">Bảng thuộc cụm</text>`);

  lines.push(`<rect x="${padX + 340}" y="${legendY + 2}" width="14" height="12" rx="2" fill="#475569" stroke="#475569" stroke-dasharray="3 2"/>`);
  lines.push(`<text x="${padX + 360}" y="${legendY + 11}" fill="#334155" font-size="9">Bảng tham chiếu ngoại cụm</text>`);

  if (omittedFks.length > 0) {
    const extSummary = omittedFks
      .map((fk) => `${fk.FromTable}.${fk.FromColumn} → ${fk.ToTable}`)
      .join(' · ');
    const trimmed = extSummary.length > 135 ? extSummary.slice(0, 132) + '…' : extSummary;
    lines.push(`<text x="${padX}" y="${legendY + 28}" fill="#475569" font-size="8.5" font-style="italic">Liên kết ngoại cụm bổ sung: ${escapeXml(trimmed)}</text>`);
  }

  lines.push(`</svg>`);
  return `<figure class="erd-figure">\n${lines.join('\n')}\n<figcaption>${escapeXml(cluster.title)}</figcaption>\n</figure>`;
}

// ============================================================================
// 2. CLEAN MARKDOWN -> ACADEMIC HTML PARSER (with TOC & Formula Callouts)
// ============================================================================
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderInline(text) {
  // Protect inline code spans first
  const codeSpans = [];
  let s = text.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  // Protect escaped literal asterisks \*
  s = s.replace(/\\\*/g, '\u0000STAR\u0000');
  s = escapeHtml(s);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  s = s.replace(/\u0000STAR\u0000/g, '*');
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeSpans[Number(i)]);
  return s;
}

function slugify(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode && trimmed[i - 1] !== '\\') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells.map((c) => c.replace(/\\\|/g, '|'));
}

function isSeparatorRow(line) {
  const t = line.trim();
  if (!t.includes('|')) return false;
  const cells = parseTableRow(t);
  return cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c));
}

function convertMarkdownToHtml(md, svgMap) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const toc = [];
  const usedIds = new Map();

  function uniqueId(text) {
    const base = slugify(text) || 'sec';
    const count = usedIds.get(base) || 0;
    usedIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  }

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // ERD placeholder injection
    const erdMatch = line.trim().match(/^<!--\s*ERD_CLUSTER_(\d+)\s*-->$/);
    if (erdMatch) {
      const id = Number(erdMatch[1]);
      if (svgMap.has(id)) html.push(svgMap.get(id));
      i++;
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = line.trim().match(/^```([a-zA-Z0-9_-]*)/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'sql';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing ```
      const lenCls = codeLines.length <= 28 ? ' short-code' : ' long-code';
      html.push(`<pre class="code-block${lenCls}"><div class="code-lang">${escapeHtml(lang.toUpperCase())}</div><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      html.push('<hr/>');
      i++;
      continue;
    }

    // Headings (h1-h6)
    const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const rawText = hMatch[2].trim();
      const id = uniqueId(rawText);
      if (level === 2 || level === 3) {
        toc.push({ level, id, text: rawText });
      }
      const cls = level === 2 ? ' class="chapter-heading"' : '';
      html.push(`<h${level} id="${id}"${cls}>${renderInline(rawText)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote (styled as academic formula/note box)
    if (line.trim().startsWith('>')) {
      const bqLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        bqLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const joined = bqLines.join('\n');
      const isFormula = /công thức|formula|=|MAX\(|ROUND\(|SUM\(/i.test(joined);
      const cls = isFormula ? 'formula-box' : 'note-box';
      const inner = bqLines.map((l) => (l.trim() ? `<p>${renderInline(l)}</p>` : '')).join('\n');
      html.push(`<blockquote class="${cls}">${inner}</blockquote>`);
      continue;
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const headers = parseTableRow(line);
      const sepCells = parseTableRow(lines[i + 1]);
      const aligns = sepCells.map((c) => {
        if (c.startsWith(':') && c.endsWith(':')) return 'center';
        if (c.endsWith(':')) return 'right';
        return 'left';
      });
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      const colCount = headers.length;
      const tblCls = colCount >= 7 ? 'data-table compact-table' : 'data-table';
      const thead = `<thead><tr>${headers
        .map((h, idx) => `<th style="text-align:${aligns[idx] || 'left'}">${renderInline(h)}</th>`)
        .join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (r) =>
            `<tr>${headers
              .map((_, idx) => `<td style="text-align:${aligns[idx] || 'left'}">${renderInline(r[idx] ?? '')}</td>`)
              .join('')}</tr>`
        )
        .join('')}</tbody>`;
      html.push(`<table class="${tblCls}">${thead}${tbody}</table>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*[-*+]\s+/, '');
        items.push(`<li>${renderInline(itemText)}</li>`);
        i++;
      }
      html.push(`<ul>${items.join('\n')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const startNum = Number(line.match(/^\s*(\d+)\.\s+/)[1]);
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(`<li>${renderInline(itemText)}</li>`);
        i++;
      }
      const startAttr = startNum > 1 ? ` start="${startNum}"` : '';
      html.push(`<ol${startAttr}>${items.join('\n')}</ol>`);
      continue;
    }

    // Paragraph (gather contiguous text lines)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^<!--\s*ERD_CLUSTER_\d+\s*-->$/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1]))
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    if (pLines.length > 0) {
      html.push(`<p>${renderInline(pLines.join(' '))}</p>`);
    }
  }

  return { bodyHtml: html.join('\n'), toc };
}

// ============================================================================
// 3. ASSEMBLE ALL 5 PARTS -> MD, HTML, PDF
// ============================================================================
const PART_FILES = [
  'part1_ch1_3.md',
  'part2_ch4.md',
  'part3_ch5_6.md',
  'part4_ch7.md',
  'part5_ch8_10.md',
];

for (const f of PART_FILES) {
  const full = path.join(SRC_DIR, f);
  if (!fs.existsSync(full)) {
    console.error(`Missing part file: ${full}`);
    process.exit(1);
  }
}

const partsMd = PART_FILES.map((f) => fs.readFileSync(path.join(SRC_DIR, f), 'utf8').trim());

const mdFrontMatter = `# BÁO CÁO ĐẶC TẢ & PHÂN TÍCH HỆ CƠ SỞ DỮ LIỆU EVO LAUNDRY
## Phiên bản 29 Bảng — Chuẩn hóa 100% BCNF trên Microsoft SQL Server

- **Trường:** [Điền tên Trường Đại học / Học viện]
- **Khoa / Bộ môn:** [Điền tên Khoa / Bộ môn]
- **Học phần:** Hệ Cơ Sở Dữ Liệu
- **Giảng viên hướng dẫn:** [Điền học hàm, học vị & họ tên GVHD]
- **Sinh viên thực hiện:** [Điền họ tên sinh viên & MSSV]
- **Quy mô đối tượng CSDL:** ${catalog.summary.tables} Bảng · ${catalog.summary.columns} Cột · ${catalog.summary.foreignKeys} Khóa ngoại · ${catalog.summary.checks} CHECK · ${catalog.summary.uniqueConstraints} UNIQUE · ${catalog.summary.filteredIndexes} Filtered Index (${catalog.summary.nonPkIndexesTotal} Non-PK Index) · ${catalog.summary.functions} Functions · ${catalog.summary.views} Views · ${catalog.summary.triggers} Triggers · ${catalog.summary.procedures} Stored Procedures · ${catalog.summary.roles} Database Roles · ${catalog.summary.errorCodes} Mã lỗi \`50xxx\`

---

`;

const combinedBodyMd = partsMd.join('\n\n---\n\n');
const fullMd = mdFrontMatter + combinedBodyMd + '\n';
fs.writeFileSync(OUT_MD, fullMd, 'utf8');

// Generate 6 SVG diagrams
const svgMap = new Map();
for (const cluster of ERD_CLUSTERS) {
  svgMap.set(cluster.id, generateClusterSvg(cluster));
}

const { bodyHtml, toc } = convertMarkdownToHtml(combinedBodyMd, svgMap);

const tocHtml = toc
  .map((item) => {
    const cls = item.level === 2 ? 'toc-ch' : 'toc-sec';
    return `<li class="${cls}"><a href="#${item.id}">${renderInline(item.text)}</a></li>`;
  })
  .join('\n');

const fullHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8"/>
<title>Báo cáo Đặc tả Hệ Cơ Sở Dữ Liệu EVO Laundry (29 Bảng — 100% BCNF)</title>
<style>
  @page {
    size: A4 portrait;
    margin: 20mm 20mm 20mm 30mm;
    @top-right {
      content: "Báo cáo Đặc tả CSDL EVO Laundry (29 bảng — 100% BCNF)";
      font-family: "Times New Roman", Times, serif;
      font-size: 9pt;
      color: #64748B;
      border-bottom: 0.5pt solid #CBD5E1;
      padding-bottom: 3pt;
      margin-bottom: 6pt;
    }
    @bottom-center {
      content: "Trang " counter(page) " / " counter(pages);
      font-family: "Times New Roman", Times, serif;
      font-size: 10pt;
      color: #475569;
    }
  }
  @page :first {
    margin: 14mm;
    @top-right { content: none; border: none; }
    @bottom-center { content: none; }
  }

  * { box-sizing: border-box; }
  body {
    font-family: "Times New Roman", "Liberation Serif", Georgia, serif;
    font-size: 12pt;
    line-height: 1.48;
    color: #0F172A;
    margin: 0;
    padding: 0;
  }

  /* Cover Page — Vietnamese Academic Double Border */
  .cover-page {
    page-break-after: always;
    height: 268mm;
    border: 3pt solid #1B365D;
    padding: 4mm;
    display: flex;
    flex-direction: column;
  }
  .cover-inner {
    flex: 1;
    border: 1pt solid #1B365D;
    padding: 16mm 14mm 12mm 14mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: center;
  }
  .cover-top p {
    margin: 2pt 0;
    font-size: 12.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4pt;
    color: #1B365D;
  }
  .cover-top .dept {
    font-size: 12pt;
    font-weight: 700;
    border-bottom: 1.2pt solid #1B365D;
    display: inline-block;
    padding-bottom: 4pt;
    margin-top: 2pt;
  }
  .cover-middle {
    margin: auto 0;
  }
  .cover-label {
    font-size: 14pt;
    font-weight: 700;
    letter-spacing: 1pt;
    color: #334155;
    margin-bottom: 8pt;
  }
  .cover-course {
    font-size: 15pt;
    font-weight: 700;
    color: #1B365D;
    margin-bottom: 22pt;
  }
  .cover-title {
    font-size: 18.5pt;
    font-weight: 700;
    line-height: 1.38;
    color: #0F172A;
    text-transform: uppercase;
    margin: 0 auto 14pt auto;
    padding: 12pt 10pt;
    border-top: 1.5pt solid #1B365D;
    border-bottom: 1.5pt solid #1B365D;
    background: #F8FAFC;
  }
  .cover-subtitle {
    font-size: 11.5pt;
    font-style: italic;
    color: #334155;
    margin: 10pt 0 24pt 0;
  }
  .cover-meta {
    width: 88%;
    margin: 0 auto;
    border-collapse: collapse;
    text-align: left;
    font-size: 12pt;
  }
  .cover-meta td {
    padding: 5pt 6pt;
    vertical-align: top;
  }
  .cover-meta td.meta-key {
    width: 42%;
    font-weight: 700;
    color: #1B365D;
  }
  .cover-stats {
    margin: 18pt auto 0 auto;
    padding: 8pt 12pt;
    background: #EFF6FF;
    border: 0.75pt solid #BFDBFE;
    border-radius: 4pt;
    font-size: 10pt;
    color: #1E3A8A;
    width: 92%;
  }
  .cover-bottom {
    font-size: 12pt;
    font-weight: 700;
    color: #1B365D;
    letter-spacing: 0.3pt;
  }

  /* Table of Contents */
  .toc-page {
    page-break-after: always;
  }
  .toc-title {
    font-size: 16pt;
    font-weight: 700;
    color: #1B365D;
    text-align: center;
    text-transform: uppercase;
    margin: 0 0 14pt 0;
    padding-bottom: 6pt;
    border-bottom: 1.5pt solid #1B365D;
  }
  .toc-list {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .toc-list li {
    margin: 3.5pt 0;
    line-height: 1.35;
  }
  .toc-list li.toc-ch {
    font-weight: 700;
    font-size: 11.5pt;
    margin-top: 8pt;
    color: #1B365D;
  }
  .toc-list li.toc-sec {
    font-size: 10.5pt;
    padding-left: 16pt;
    color: #334155;
  }
  .toc-list a {
    color: inherit;
    text-decoration: none;
  }

  /* Headings */
  h2.chapter-heading {
    page-break-before: always;
    font-size: 15.5pt;
    font-weight: 700;
    color: #1B365D;
    text-transform: uppercase;
    border-bottom: 1.5pt solid #1B365D;
    padding-bottom: 5pt;
    margin: 0 0 12pt 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  h3 {
    font-size: 13pt;
    font-weight: 700;
    color: #1E3A8A;
    margin: 14pt 0 6pt 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  h4 {
    font-size: 11.5pt;
    font-weight: 700;
    color: #0F172A;
    margin: 11pt 0 4pt 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  h5, h6 {
    font-size: 10.8pt;
    font-weight: 700;
    color: #1E3A8A;
    margin: 9pt 0 3pt 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  p {
    margin: 0 0 6.5pt 0;
    text-align: justify;
  }
  ul, ol {
    margin: 4pt 0 8pt 0;
    padding-left: 18pt;
  }
  li {
    margin-bottom: 3pt;
    text-align: justify;
  }
  hr {
    border: none;
    border-top: 0.75pt solid #CBD5E1;
    margin: 12pt 0;
  }

  /* Inline code & Code blocks */
  code {
    font-family: "Consolas", "Courier New", monospace;
    font-size: 9pt;
    background: #F1F5F9;
    color: #0F172A;
    padding: 0.5pt 3pt;
    border-radius: 2pt;
    overflow-wrap: anywhere;
  }
  pre.code-block {
    background: #F8FAFC;
    border: 0.75pt solid #CBD5E1;
    border-left: 3pt solid #1B365D;
    border-radius: 3pt;
    padding: 8pt 10pt;
    margin: 8pt 0 10pt 0;
    overflow-x: auto;
    white-space: pre-wrap;
    word-break: break-word;
  }
  pre.code-block.short-code {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  pre.code-block.long-code {
    break-inside: auto;
    page-break-inside: auto;
  }
  pre.code-block .code-lang {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 7.5pt;
    font-weight: 700;
    color: #475569;
    letter-spacing: 0.5pt;
    margin-bottom: 4pt;
    text-transform: uppercase;
  }
  pre.code-block code {
    background: transparent;
    padding: 0;
    font-size: 8.5pt;
    line-height: 1.38;
    display: block;
  }

  /* Formula & Note Callout Boxes */
  blockquote.formula-box {
    margin: 8pt 0 10pt 0;
    padding: 8pt 12pt;
    background: #EFF6FF;
    border: 0.75pt solid #93C5FD;
    border-left: 3.5pt solid #1D4ED8;
    border-radius: 3pt;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  blockquote.note-box {
    margin: 8pt 0 10pt 0;
    padding: 7pt 11pt;
    background: #F8FAFC;
    border: 0.75pt solid #CBD5E1;
    border-left: 3.5pt solid #475569;
    border-radius: 3pt;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  blockquote p:last-child { margin-bottom: 0; }

  /* Academic Tables */
  table.data-table {
    width: 100%;
    border-collapse: collapse;
    margin: 7pt 0 11pt 0;
    font-size: 9.2pt;
    line-height: 1.34;
    table-layout: auto;
  }
  table.compact-table {
    font-size: 7.2pt;
    line-height: 1.24;
  }
  table.compact-table th,
  table.compact-table td {
    padding: 3pt 3.2pt;
  }
  table.compact-table td[style*="text-align:right"],
  table.compact-table td[style*="text-align:center"] {
    white-space: nowrap;
  }
  table.data-table thead {
    display: table-header-group;
  }
  table.data-table th {
    background: #1B365D;
    color: #FFFFFF;
    font-weight: 700;
    padding: 5pt 5.5pt;
    border: 0.6pt solid #1B365D;
    vertical-align: middle;
  }
  table.data-table th code {
    background: rgba(255, 255, 255, 0.16);
    color: #FFFFFF;
    font-size: 8.2pt;
  }
  table.data-table td {
    padding: 4pt 5.5pt;
    border: 0.5pt solid #CBD5E1;
    vertical-align: top;
    overflow-wrap: break-word;
    word-break: normal;
  }
  table.data-table td[style*="text-align:center"] {
    white-space: nowrap;
  }
  table.data-table tbody tr:nth-child(even) {
    background: #F8FAFC;
  }
  table.data-table tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  table.data-table td code {
    font-size: 8.2pt;
  }
  table.compact-table td code {
    font-size: 7.4pt;
  }

  /* ERD SVG Figures */
  figure.erd-figure {
    margin: 10pt 0 14pt 0;
    text-align: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  figure.erd-figure figcaption {
    margin-top: 5pt;
    font-size: 10pt;
    font-style: italic;
    font-weight: 700;
    color: #1B365D;
  }
</style>
</head>
<body>

<section class="cover-page">
  <div class="cover-inner">
    <div class="cover-top">
      <p>[ĐIỀN TÊN TRƯỜNG ĐẠI HỌC / HỌC VIỆN]</p>
      <p class="dept">[ĐIỀN TÊN KHOA / BỘ MÔN]</p>
    </div>

    <div class="cover-middle">
      <div class="cover-label">BÁO CÁO ĐỒ ÁN HỌC PHẦN</div>
      <div class="cover-course">HỆ CƠ SỞ DỮ LIỆU</div>
      <h1 class="cover-title">Thiết kế, Chuẩn hóa 100% BCNF và Đặc tả Toàn diện Hệ Cơ Sở Dữ Liệu Quản lý Vận hành Tiệm Giặt Sấy EVO Laundry</h1>
      <div class="cover-subtitle">Kiến trúc T-SQL-First trên Microsoft SQL Server — Mô phỏng Vận hành Thực tế tại TP. Huế (2026)</div>

      <table class="cover-meta">
        <tr><td class="meta-key">Giảng viên hướng dẫn:</td><td>[Điền học hàm, học vị &amp; họ tên GVHD]</td></tr>
        <tr><td class="meta-key">Sinh viên thực hiện:</td><td>[Điền họ tên sinh viên &amp; MSSV]</td></tr>
        <tr><td class="meta-key">Lớp / Nhóm học phần:</td><td>[Điền mã lớp — Hệ Cơ Sở Dữ Liệu]</td></tr>
        <tr><td class="meta-key">Hệ quản trị CSDL:</td><td>Microsoft SQL Server Express (T-SQL)</td></tr>
        <tr><td class="meta-key">Phiên bản lược đồ:</td><td>29 Bảng · 255 Cột · 42 Khóa ngoại (100% BCNF)</td></tr>
      </table>

      <div class="cover-stats">
        <strong>Quy mô đối tượng đã kiểm chứng:</strong>
        ${catalog.summary.tables} Bảng &middot; ${catalog.summary.columns} Cột &middot; ${catalog.summary.foreignKeys} FK &middot; ${catalog.summary.checks} CHECK &middot; ${catalog.summary.uniqueConstraints} UNIQUE &middot; ${catalog.summary.filteredIndexes} Filtered Index &middot; ${catalog.summary.functions} Functions &middot; ${catalog.summary.views} Views &middot; ${catalog.summary.triggers} Triggers &middot; ${catalog.summary.procedures} Stored Procedures &middot; ${catalog.summary.roles} Database Roles &middot; ${catalog.summary.errorCodes} Mã lỗi <code>50xxx</code>
      </div>
    </div>

    <div class="cover-bottom">THÀNH PHỐ HUẾ — NĂM 2026</div>
  </div>
</section>

<section class="toc-page">
  <h1 class="toc-title">Mục Lục</h1>
  <ul class="toc-list">
    ${tocHtml}
  </ul>
</section>

<main class="report-body">
${bodyHtml}
</main>

</body>
</html>
`;

fs.writeFileSync(OUT_HTML, fullHtml, 'utf8');
console.log(`Wrote MD (${fullMd.length} chars) -> ${OUT_MD}`);
console.log(`Wrote HTML (${fullHtml.length} chars) -> ${OUT_HTML}`);

// Compile PDF using Chrome Headless
const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const browserExe = chromeCandidates.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('No Chromium/Edge binary found for PDF rendering.');
  process.exit(1);
}

const fileUrl = 'file:///' + OUT_HTML.replace(/\\/g, '/');
console.log(`Rendering PDF via ${path.basename(browserExe)} ...`);
execFileSync(browserExe, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--no-pdf-header-footer',
  `--print-to-pdf=${OUT_PDF}`,
  fileUrl,
], { stdio: 'inherit', timeout: 120000 });

const pdfStat = fs.statSync(OUT_PDF);
console.log(`Wrote PDF (${(pdfStat.size / 1024).toFixed(1)} KB) -> ${OUT_PDF}`);
