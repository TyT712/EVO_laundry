#!/usr/bin/env node
/**
 * Extracts the 12 core business & financial formula blocks from
 * docs/report_src/part1_ch1_3.md and compiles a standalone A4 PDF handbook:
 *   docs/EVO_Laundry_12_Cong_Thuc_Nghiep_Vu.pdf
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve('c:\\Projiect\\EVO_laundry');
const SRC_MD = path.join(ROOT, 'docs', 'report_src', 'part1_ch1_3.md');
const OUT_HTML = path.join(ROOT, 'docs', 'report_src', '_12_cong_thuc.html');
const OUT_PDF = path.join(ROOT, 'docs', 'EVO_Laundry_12_Cong_Thuc_Nghiep_Vu.pdf');

const md = fs.readFileSync(SRC_MD, 'utf8').replace(/\r\n/g, '\n');

// Extract all 12 blockquote formula blocks starting with `> **Công thức N —`
const blockRegex = /(?:^> .*(?:\n|$))+/gm;
const rawBlocks = [...md.matchAll(blockRegex)]
  .map((m) => m[0].trim())
  .filter((b) => /^>\s*\*\*Công thức\s+\d+\s+—/.test(b));

if (rawBlocks.length !== 12) {
  console.error(`Expected 12 formula blocks, found ${rawBlocks.length}`);
  process.exit(1);
}

const DOMAIN_MAP = {
  1: 'Bảng giá & Dòng dịch vụ',
  2: 'Đơn giặt & Cân sau giặt',
  3: 'Giao nhận 2 chiều',
  4: 'Khuyến mãi B2C',
  5: 'Điểm thưởng B2C',
  6: 'Thanh toán & COD',
  7: 'Hợp đồng & Công nợ B2B',
  8: 'Đồ tồn 3 lớp & Lưu kho',
  9: 'Két tiền mặt 3 ca',
  10: 'Chấm công 3 ca',
  11: 'Bảng lương động tháng',
  12: 'Báo cáo P&L tháng',
};

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderInline(text) {
  const codeSpans = [];
  let s = text.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  s = escapeHtml(s);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeSpans[Number(i)]);
  return s;
}

// Parse each formula block into structured parts
const formulas = rawBlocks.map((block) => {
  const lines = block.split('\n').map((l) => l.replace(/^>\s?/, '').trim());
  const headLine = lines[0];
  // Format: **Công thức 1 — Title (`obj1`, `obj2`):** Description
  const mHead = headLine.match(/^\*\*Công thức\s+(\d+)\s+—\s+(.+?)\s+\(([^)]+)\):\*\*\s*(.*)$/);
  if (!mHead) {
    throw new Error(`Cannot parse formula header: ${headLine}`);
  }
  const num = Number(mHead[1]);
  const title = mHead[2].trim();
  const sqlObjects = [...mHead[3].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
  const summary = mHead[4].trim();

  const sections = [];
  for (const l of lines.slice(1)) {
    const mSec = l.match(/^-\s*([^:]+):\s*(.*)$/);
    if (mSec) {
      sections.push({ label: mSec[1].trim(), body: mSec[2].trim() });
    }
  }
  return { num, title, sqlObjects, summary, sections, domain: DOMAIN_MAP[num] || '' };
});

function formatFormulaStatements(rawBody) {
  // Split multiple `;`-separated formula statements outside backticks or split on `; ` cleanly
  // Actually each formula in Công thức line uses `; ` between distinct equations/rules
  const parts = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < rawBody.length; i++) {
    const ch = rawBody[i];
    if (ch === '`') inCode = !inCode;
    if (ch === ';' && !inCode) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  if (parts.length <= 1) return `<div class="expr-line">${renderInline(rawBody)}</div>`;
  return parts.map((p) => `<div class="expr-line">${renderInline(p)}</div>`).join('\n');
}

const indexRowsHtml = formulas
  .map(
    (f) => `<tr>
      <td style="text-align:center;font-weight:700;color:#1B365D;">CT-${String(f.num).padStart(2, '0')}</td>
      <td style="font-weight:700;">${escapeHtml(f.title)}</td>
      <td>${f.sqlObjects.map((o) => `<code>${escapeHtml(o)}</code>`).join(', ')}</td>
      <td>${escapeHtml(f.domain)}</td>
    </tr>`
  )
  .join('\n');

function capFirst(s) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const cardsHtml = formulas
  .map((f) => {
    const numPad = String(f.num).padStart(2, '0');
    const chips = f.sqlObjects.map((o) => `<span class="sql-chip">${escapeHtml(o)}</span>`).join('');
    const rows = f.sections
      .map((sec) => {
        const keyLower = sec.label.toLowerCase();
        if (keyLower.includes('công thức')) {
          return `<div class="sec-box sec-formula">
            <div class="sec-label">Công thức chuẩn</div>
            <div class="sec-content">${formatFormulaStatements(sec.body)}</div>
          </div>`;
        }
        if (keyLower.includes('ví dụ')) {
          return `<div class="sec-box sec-example">
            <div class="sec-label">Ví dụ tính số (VNĐ)</div>
            <div class="sec-content">${renderInline(capFirst(sec.body))}</div>
          </div>`;
        }
        return `<div class="sec-box sec-vars">
          <div class="sec-label">${escapeHtml(sec.label)}</div>
          <div class="sec-content">${renderInline(capFirst(sec.body))}</div>
        </div>`;
      })
      .join('\n');

    return `<article class="formula-card">
      <header class="card-head">
        <div class="card-title-row">
          <span class="ct-badge">CT-${numPad}</span>
          <h2>${escapeHtml(f.title)}</h2>
          <span class="domain-tag">${escapeHtml(f.domain)}</span>
        </div>
        <div class="chip-row">${chips}</div>
      </header>
      <div class="card-body">
        <p class="card-summary">${renderInline(f.summary)}</p>
        ${rows}
      </div>
    </article>`;
  })
  .join('\n');

const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8"/>
<title>Sổ Tay 12 Khối Công Thức Nghiệp Vụ — EVO Laundry (29 Bảng BCNF)</title>
<style>
  @page {
    size: A4 portrait;
    margin: 15mm 16mm 17mm 20mm;
    @top-right {
      content: "EVO Laundry (29 bảng BCNF) — 12 Khối Công thức Nghiệp vụ & Tài chính";
      font-family: "Times New Roman", Times, serif;
      font-size: 8.5pt;
      color: #64748B;
      border-bottom: 0.5pt solid #CBD5E1;
      padding-bottom: 2.5pt;
      margin-bottom: 5pt;
    }
    @bottom-center {
      content: "Trang " counter(page) " / " counter(pages);
      font-family: "Times New Roman", Times, serif;
      font-size: 9.5pt;
      color: #475569;
    }
  }
  @page :first {
    @top-right { content: none; border: none; }
  }

  * { box-sizing: border-box; }
  body {
    font-family: "Times New Roman", "Liberation Serif", Georgia, serif;
    font-size: 11pt;
    line-height: 1.42;
    color: #0F172A;
    margin: 0;
    padding: 0;
  }

  /* Title Banner */
  .doc-banner {
    border: 2pt solid #1B365D;
    padding: 3pt;
    margin-bottom: 12pt;
  }
  .doc-banner-inner {
    border: 0.8pt solid #1B365D;
    background: #F8FAFC;
    padding: 11pt 14pt;
    text-align: center;
  }
  .doc-kicker {
    font-size: 9.5pt;
    font-weight: 700;
    letter-spacing: 0.8pt;
    text-transform: uppercase;
    color: #1E40AF;
    margin-bottom: 3pt;
  }
  .doc-banner h1 {
    font-size: 16pt;
    font-weight: 700;
    text-transform: uppercase;
    color: #1B365D;
    margin: 0 0 4pt 0;
    line-height: 1.28;
  }
  .doc-sub {
    font-size: 10pt;
    font-style: italic;
    color: #334155;
    margin: 0;
  }

  /* Quick Reference Index Table */
  .index-heading {
    font-size: 11.5pt;
    font-weight: 700;
    color: #1B365D;
    text-transform: uppercase;
    margin: 0 0 6pt 0;
    border-bottom: 1.2pt solid #1B365D;
    padding-bottom: 3pt;
  }
  table.ref-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.8pt;
    line-height: 1.3;
    margin-bottom: 14pt;
  }
  table.ref-table th {
    background: #1B365D;
    color: #FFFFFF;
    padding: 4.5pt 5pt;
    border: 0.5pt solid #1B365D;
    text-align: left;
  }
  table.ref-table td {
    padding: 3.8pt 5pt;
    border: 0.5pt solid #CBD5E1;
    vertical-align: top;
  }
  table.ref-table tbody tr:nth-child(even) {
    background: #F8FAFC;
  }

  code {
    font-family: "Consolas", "Courier New", monospace;
    font-size: 8.4pt;
    background: #F1F5F9;
    color: #0F172A;
    padding: 0.5pt 2.5pt;
    border-radius: 2pt;
    overflow-wrap: break-word;
  }

  .cards-start {
    page-break-before: always;
  }

  /* Formula Card */
  .formula-card {
    border: 0.9pt solid #CBD5E1;
    border-radius: 4pt;
    margin-bottom: 8.5pt;
    overflow: hidden;
    break-inside: avoid;
    page-break-inside: avoid;
    background: #FFFFFF;
  }
  .card-head {
    background: #1B365D;
    color: #FFFFFF;
    padding: 5pt 9pt 4.5pt 9pt;
  }
  .card-title-row {
    display: flex;
    align-items: center;
    gap: 6pt;
    margin-bottom: 2.5pt;
  }
  .ct-badge {
    display: inline-block;
    background: #FEF3C7;
    color: #92400E;
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 7.8pt;
    font-weight: 700;
    padding: 1pt 5pt;
    border-radius: 2.5pt;
    flex-shrink: 0;
  }
  .card-head h2 {
    font-size: 11pt;
    font-weight: 700;
    margin: 0;
    color: #FFFFFF;
    flex: 1;
  }
  .domain-tag {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 7.4pt;
    color: #DBEAFE;
    border: 0.5pt solid rgba(219, 234, 254, 0.45);
    padding: 0.8pt 4.5pt;
    border-radius: 2.5pt;
    white-space: nowrap;
  }
  .chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 3.5pt;
  }
  .sql-chip {
    font-family: "Consolas", "Courier New", monospace;
    font-size: 7.4pt;
    background: rgba(255, 255, 255, 0.14);
    color: #F8FAFC;
    padding: 0.6pt 4pt;
    border-radius: 2pt;
  }

  .card-body {
    padding: 6pt 9pt 6.5pt 9pt;
  }
  .card-summary {
    margin: 0 0 5pt 0;
    text-align: justify;
    font-size: 9.7pt;
    line-height: 1.36;
  }

  .sec-box {
    border-radius: 3pt;
    padding: 4pt 7pt;
    margin-top: 3.8pt;
    font-size: 9.1pt;
    line-height: 1.33;
  }
  .sec-label {
    font-family: "Segoe UI", Arial, sans-serif;
    font-size: 7.2pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4pt;
    margin-bottom: 1.8pt;
  }
  .sec-vars {
    background: #F8FAFC;
    border: 0.5pt solid #E2E8F0;
    border-left: 2.5pt solid #64748B;
  }
  .sec-vars .sec-label { color: #475569; }

  .sec-formula {
    background: #EFF6FF;
    border: 0.6pt solid #93C5FD;
    border-left: 3pt solid #1D4ED8;
  }
  .sec-formula .sec-label { color: #1E40AF; }
  .sec-formula .expr-line {
    margin: 2pt 0;
  }
  .sec-formula code {
    background: #FFFFFF;
    border: 0.4pt solid #BFDBFE;
    color: #0F172A;
    font-size: 8.5pt;
    padding: 1pt 3.5pt;
  }

  .sec-example {
    background: #F0FDF4;
    border: 0.5pt solid #BBF7D0;
    border-left: 2.5pt solid #15803D;
  }
  .sec-example .sec-label { color: #166534; }
  .sec-example code {
    background: #FFFFFF;
    border: 0.4pt solid #BBF7D0;
  }
</style>
</head>
<body>

<section class="doc-banner">
  <div class="doc-banner-inner">
    <div class="doc-kicker">Hệ Cơ Sở Dữ Liệu EVO Laundry — Lược Đồ 29 Bảng (100% BCNF)</div>
    <h1>Tổng Hợp 12 Khối Công Thức Nghiệp Vụ &amp; Tài Chính</h1>
    <p class="doc-sub">Trích xuất trực tiếp từ các đối tượng T-SQL hiện hành (<code>02_functions.sql</code>, <code>03_views.sql</code>, <code>05_stored_procedures.sql</code>) trên Microsoft SQL Server — Kèm ví dụ tính số thực tế bằng VNĐ</p>
  </div>
</section>

<h2 class="index-heading">Bảng tra cứu nhanh 12 khối công thức</h2>
<table class="ref-table">
  <thead>
    <tr>
      <th style="width:9%;text-align:center;">Mã</th>
      <th style="width:33%;">Tên khối công thức</th>
      <th style="width:37%;">Đối tượng T-SQL cài đặt</th>
      <th style="width:21%;">Phân hệ</th>
    </tr>
  </thead>
  <tbody>
    ${indexRowsHtml}
  </tbody>
</table>

<p style="font-size:9.8pt;color:#334155;font-style:italic;margin:0;text-align:justify;">
  <strong>Nguyên tắc tính toán của kiến trúc T-SQL-First:</strong> Toàn bộ 12 công thức dưới đây được cài đặt tập trung tại tầng Microsoft SQL Server nhằm bảo đảm một nguồn sự thật duy nhất (Single Source of Truth) giữa POS tại quầy, ứng dụng Shipper, Cổng khách hàng và báo cáo quản trị Chủ tiệm. Các thuộc tính dẫn xuất không lưu dư thừa trên bảng nguồn (đảm bảo 100% BCNF), trong khi các thông số lịch sử tại thời điểm phát sinh giao dịch (<code>DonGiaApDung</code>, <code>MucGiaToiThieuApDung</code>, <code>SoTienTheoSo</code>, tổng chốt bảng kê B2B) được chụp snapshot bất biến để bảo vệ khả năng đối soát kế toán.
</p>

<main class="cards-start">
  ${cardsHtml}
</main>

</body>
</html>
`;

fs.writeFileSync(OUT_HTML, html, 'utf8');

const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const browserExe = chromeCandidates.find((p) => fs.existsSync(p));
if (!browserExe) {
  console.error('No Chromium/Edge binary found.');
  process.exit(1);
}

execFileSync(
  browserExe,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-pdf-header-footer',
    `--print-to-pdf=${OUT_PDF}`,
    'file:///' + OUT_HTML.replace(/\\/g, '/'),
  ],
  { stdio: 'inherit', timeout: 60000 }
);

const stat = fs.statSync(OUT_PDF);
const pages = (fs.readFileSync(OUT_PDF).toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
console.log(`Generated ${OUT_PDF} (${(stat.size / 1024).toFixed(1)} KB, ${pages} pages)`);
