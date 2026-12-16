#!/usr/bin/env node
/**
 * Builds the PreOp Vision Master Software Testing Plan (PV-STP-2.0) HTML and PDF
 * from the canonical companion CSV sources (RTM & Test Case Execution Sheet).
 *
 * Performs a two-pass Playwright Chromium PDF render so Table of Contents page
 * numbers are 100% verified against the rendered PDF via `pdftotext`.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(ROOT_DIR, 'frontend/node_modules/@playwright/test'));

const RTM_CSV_PATH = path.join(__dirname, 'requirement-traceability-matrix.csv');
const TC_CSV_PATH = path.join(__dirname, 'test-case-execution-sheet.csv');
const HTML_OUT_PATH = path.join(__dirname, 'render-plan.html');
const PDF_OUT_PATH = path.join(ROOT_DIR, 'PreOp Vision — Software Testing Plan.pdf');

// ---------------------------------------------------------------------------
// RFC-4180 CSV parser
// ---------------------------------------------------------------------------
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // ignore CR
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  const [headers, ...records] = rows;
  return records.map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h.trim()] = (r[idx] ?? '').trim();
    });
    return obj;
  });
}

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function splitTokens(str) {
  return String(str ?? '')
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Load & validate canonical CSV sources (build-time integrity gate)
// ---------------------------------------------------------------------------
const rtmRows = parseCsv(fs.readFileSync(RTM_CSV_PATH, 'utf8'));
const tcRows = parseCsv(fs.readFileSync(TC_CSV_PATH, 'utf8'));

function validateTraceability(rtm, tcs) {
  const tcSet = new Set(tcs.map((t) => t['TC ID']));
  if (tcs.length !== 42) {
    throw new Error(`Expected 42 test cases in execution sheet, found ${tcs.length}`);
  }
  const nonNotRun = tcs.filter((t) => t['Status'] !== 'Not run');
  if (nonNotRun.length > 0) {
    throw new Error(`Expected pre-execution status 'Not run' on all TCs, found mismatch.`);
  }

  const frCount = rtm.filter((r) => r['Requirement ID'].startsWith('FR-')).length;
  const assetCount = rtm.filter((r) => r['Requirement ID'].startsWith('ASSET-')).length;
  const nfrCount = rtm.filter((r) => r['Requirement ID'].startsWith('NFR-')).length;
  const acCount = rtm.filter((r) => r['Requirement ID'].startsWith('AC-')).length;
  const gateCount = rtm.filter((r) => r['Requirement ID'].startsWith('Gate-')).length;

  if (frCount !== 47 || assetCount !== 10 || nfrCount !== 14 || acCount !== 14 || gateCount !== 5) {
    throw new Error(
      `RTM count mismatch: FR=${frCount} ASSET=${assetCount} NFR=${nfrCount} AC=${acCount} Gate=${gateCount}`,
    );
  }

  for (const row of rtm) {
    const linkedTcs = splitTokens(row['Test Case IDs']);
    if (linkedTcs.length === 0) {
      throw new Error(`Orphaned requirement with zero TCs: ${row['Requirement ID']}`);
    }
    for (const tcId of linkedTcs) {
      if (!tcSet.has(tcId)) {
        throw new Error(`RTM row ${row['Requirement ID']} references unknown TC: ${tcId}`);
      }
    }
  }
  console.log(
    `[verify] RTM integrity OK: ${frCount} FR, ${assetCount} ASSET, ${nfrCount} NFR, ${acCount} AC, ${gateCount} Gates (90/90 = 100%) linked across ${tcs.length} TCs.`,
  );
}

validateTraceability(rtmRows, tcRows);

// ---------------------------------------------------------------------------
// Load local Inter variable fonts as file:// URIs (offline, crisp typography)
// ---------------------------------------------------------------------------
const fontDir = path.join(ROOT_DIR, 'frontend/node_modules/@fontsource-variable/inter/files');
const fontLatinNormal = pathToFileURL(path.join(fontDir, 'inter-latin-wght-normal.woff2')).href;
const fontLatinItalic = pathToFileURL(path.join(fontDir, 'inter-latin-wght-italic.woff2')).href;
const fontLatinExtNormal = pathToFileURL(
  path.join(fontDir, 'inter-latin-ext-wght-normal.woff2'),
).href;

// ---------------------------------------------------------------------------
// SVG Diagrams
// ---------------------------------------------------------------------------
const COVER_ART_SVG = `
<svg viewBox="0 0 360 360" width="330" height="330" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.38"/>
      <stop offset="65%" stop-color="#14b8a6" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#0d1829" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="180" cy="180" r="168" fill="url(#coreGlow)"/>
  <circle cx="180" cy="180" r="154" fill="none" stroke="#1e3a5f" stroke-width="1"/>
  <circle cx="180" cy="180" r="118" fill="none" stroke="#1e3a5f" stroke-width="1" stroke-dasharray="4 4"/>
  <circle cx="180" cy="180" r="82" fill="none" stroke="#24476e" stroke-width="1"/>
  <line x1="180" y1="16" x2="180" y2="344" stroke="#1e3a5f" stroke-width="1"/>
  <line x1="16" y1="180" x2="344" y2="180" stroke="#1e3a5f" stroke-width="1"/>
  <ellipse cx="180" cy="180" rx="154" ry="60" fill="none" stroke="#2dd4bf" stroke-width="1.35" stroke-opacity="0.85"/>
  <ellipse cx="180" cy="180" rx="60" ry="154" fill="none" stroke="#2dd4bf" stroke-width="1" stroke-opacity="0.35"/>
  <circle cx="180" cy="180" r="13.5" fill="#5eead4"/>
  <circle cx="180" cy="26" r="4.5" fill="#2dd4bf"/>
  <circle cx="334" cy="180" r="4.5" fill="#2dd4bf"/>
  <circle cx="96" cy="260" r="3.5" fill="#5eead4" fill-opacity="0.7"/>
  <!-- Verification checkmark cleanly centered inside core circle -->
  <path d="M 173.5 180.2 L 178 184.7 L 187 175.3" fill="none" stroke="#0d1829" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const PYRAMID_SVG = `
<svg viewBox="0 0 680 264" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="PreOp Vision 8-Level Testing Pyramid">
  <rect x="0" y="0" width="680" height="264" rx="8" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>

  <!-- Right vertical Regression Spine -->
  <rect x="618" y="16" width="48" height="232" rx="6" fill="#0f172a"/>
  <text x="642" y="132" fill="#5eead4" font-size="8.2" font-weight="700" letter-spacing="1.0" text-anchor="middle" transform="rotate(-90 642 132)">8. REGRESSION · CI NIGHTLY &amp; PUSH</text>

  <!-- Tier 7 (Top): Acceptance / UAT -->
  <polygon points="128,16 168,16 184,46 112,46" fill="#0f172a"/>
  <text x="148" y="34" fill="#ffffff" font-size="9" font-weight="700" text-anchor="middle">7. UAT</text>
  <line x1="178" y1="31" x2="294" y2="31" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="294" y="18" width="312" height="26" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="303" y="34" fill="#0f172a" font-size="8.4" font-weight="700">Acceptance (UAT)</text>
  <text x="394" y="34" fill="#475569" font-size="7.8">3–5 users + Clinical Reviewer sign-off (TC-42)</text>

  <!-- Tier 6: Non-Functional -->
  <polygon points="110,50 186,50 202,80 94,80" fill="#1e3a5f"/>
  <text x="148" y="68" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle">6. Non-Functional</text>
  <line x1="196" y1="65" x2="294" y2="65" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="294" y="52" width="312" height="26" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="303" y="68" fill="#0f172a" font-size="8.4" font-weight="700">Non-Functional</text>
  <text x="383" y="68" fill="#475569" font-size="7.8">Lighthouse, FPS/Mem, axe WCAG, ZAP, 8 browsers</text>

  <!-- Tier 5: 3D & Visual -->
  <polygon points="92,84 204,84 220,114 76,114" fill="#0369a1"/>
  <text x="148" y="102" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle">5. 3D &amp; Visual QA</text>
  <line x1="214" y1="99" x2="294" y2="99" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="294" y="86" width="312" height="26" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="303" y="102" fill="#0f172a" font-size="8.4" font-weight="700">3D &amp; Visual</text>
  <text x="366" y="102" fill="#475569" font-size="7.8">Playwright render diffs, highlight, opacity, presets</text>

  <!-- Tier 4: System / E2E -->
  <polygon points="74,118 222,118 238,148 58,148" fill="#0284c7"/>
  <text x="148" y="136" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle">4. System &amp; E2E</text>
  <line x1="232" y1="133" x2="294" y2="133" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="294" y="120" width="312" height="26" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="303" y="136" fill="#0f172a" font-size="8.4" font-weight="700">System / E2E</text>
  <text x="372" y="136" fill="#475569" font-size="7.8">Playwright (4 specs) + 42 scripted &amp; exploratory TCs</text>

  <!-- Tier 3: Asset & Governance QA -->
  <polygon points="56,152 240,152 256,182 40,182" fill="#0f766e"/>
  <text x="148" y="170" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle">3. Asset &amp; Governance QA</text>
  <line x1="250" y1="167" x2="294" y2="167" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="294" y="154" width="312" height="26" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="303" y="170" fill="#0f172a" font-size="8.4" font-weight="700">Asset &amp; Gov QA</text>
  <text x="383" y="170" fill="#475569" font-size="7.8">ASSET-001..010, GLB node parity &amp; audit trail</text>

  <!-- Tier 2: Integration & Contract -->
  <polygon points="38,186 258,186 274,216 22,216" fill="#0d9488"/>
  <text x="148" y="204" fill="#ffffff" font-size="8.5" font-weight="700" text-anchor="middle">2. Integration &amp; API Contracts</text>
  <line x1="268" y1="201" x2="294" y2="201" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="294" y="188" width="312" height="26" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>
  <text x="303" y="204" fill="#0f172a" font-size="8.4" font-weight="700">Integration</text>
  <text x="364" y="204" fill="#475569" font-size="7.8">DRF APIClient (35) + Vitest/MSW/Zod + OpenAPI</text>

  <!-- Tier 1 (Base): Unit Tests -->
  <polygon points="20,220 276,220 286,248 12,248" fill="#14b8a6"/>
  <text x="148" y="237" fill="#0d1829" font-size="9" font-weight="700" text-anchor="middle">1. Unit Tests (CI Merge Gate)</text>
  <rect x="294" y="221" width="312" height="26" rx="4" fill="#f0fdfa" stroke="#14b8a6" stroke-width="1"/>
  <text x="303" y="237" fill="#0f766e" font-size="8.4" font-weight="700">Unit (TDD)</text>
  <text x="360" y="237" fill="#134e4a" font-size="7.8">pytest (27, &gt;=80% cov) + Vitest (92) + ruff/eslint</text>
</svg>`;

const GANTT_SVG = `
<svg viewBox="0 0 680 304" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="PreOp Vision 7-Working-Day Test Schedule Gantt Chart">
  <rect x="0" y="0" width="680" height="304" rx="8" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>

  <!-- Title Bar -->
  <text x="18" y="24" fill="#0f172a" font-size="11.5" font-weight="700">Testing Runs Thursday 26 Nov – Friday 4 Dec 2026 (7 Working Days)</text>
  <text x="18" y="38" fill="#64748b" font-size="8.5">Pre-execution schedule · Sat 28 – Sun 29 Nov weekend shaded · High-priority TCs complete by Wed 2 Dec</text>

  <!-- Column headers (9 calendar days: x=204..654, 50px per col) -->
  <rect x="304" y="48" width="100" height="222" fill="#f1f5f9"/>
  <text x="354" y="264" fill="#94a3b8" font-size="7.5" font-weight="600" text-anchor="middle" letter-spacing="0.6">WEEKEND (CI ONLY)</text>

  <!-- Gridlines & Day labels -->
  <line x1="16" y1="68" x2="664" y2="68" stroke="#cbd5e1" stroke-width="1"/>
  <g font-size="8.5" font-weight="600" text-anchor="middle">
    <text x="229" y="61" fill="#334155">Thu 26</text>
    <text x="279" y="61" fill="#334155">Fri 27</text>
    <text x="329" y="61" fill="#94a3b8">Sat 28</text>
    <text x="379" y="61" fill="#94a3b8">Sun 29</text>
    <text x="429" y="61" fill="#334155">Mon 30</text>
    <text x="479" y="61" fill="#334155">Tue 1</text>
    <text x="529" y="61" fill="#0d9488">Wed 2 ★</text>
    <text x="579" y="61" fill="#334155">Thu 3</text>
    <text x="629" y="61" fill="#0f172a">Fri 4</text>
  </g>
  <!-- Vertical day separators -->
  <g stroke="#e2e8f0" stroke-width="0.8">
    <line x1="204" y1="48" x2="204" y2="270"/>
    <line x1="254" y1="48" x2="254" y2="270"/>
    <line x1="304" y1="48" x2="304" y2="270"/>
    <line x1="354" y1="48" x2="354" y2="270"/>
    <line x1="404" y1="48" x2="404" y2="270"/>
    <line x1="454" y1="48" x2="454" y2="270"/>
    <line x1="504" y1="48" x2="504" y2="270"/>
    <line x1="554" y1="48" x2="554" y2="270"/>
    <line x1="604" y1="48" x2="604" y2="270"/>
    <line x1="654" y1="48" x2="654" y2="270"/>
  </g>

  <!-- Wed 2 Dec Milestone vertical accent line -->
  <line x1="554" y1="68" x2="554" y2="270" stroke="#0d9488" stroke-width="1.2" stroke-dasharray="3 2"/>

  <!-- Track 1: Env setup & smoke (Thu 26) -->
  <text x="18" y="88" fill="#1e293b" font-size="9" font-weight="500">CI upgrade, env setup &amp; smoke</text>
  <rect x="208" y="77" width="42" height="14" rx="7" fill="#0d9488"/>
  <text x="256" y="87" fill="#64748b" font-size="8">Nov 26</text>

  <!-- Track 2: Unit & Asset QA (Thu 26 - Fri 27) -->
  <text x="18" y="110" fill="#1e293b" font-size="9" font-weight="500">Unit tests &amp; Asset QA (TC-34)</text>
  <rect x="208" y="99" width="92" height="14" rx="7" fill="#14b8a6"/>
  <text x="308" y="109" fill="#64748b" font-size="8">Nov 26–27</text>

  <!-- Track 3: Integration & API Contract (Fri 27 & Mon 30) -->
  <text x="18" y="132" fill="#1e293b" font-size="9" font-weight="500">Integration, RBAC &amp; API contracts</text>
  <rect x="258" y="121" width="42" height="14" rx="7" fill="#0284c7"/>
  <line x1="300" y1="128" x2="408" y2="128" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="3 3"/>
  <rect x="408" y="121" width="42" height="14" rx="7" fill="#0284c7"/>
  <text x="456" y="131" fill="#64748b" font-size="8">Nov 27 &amp; Nov 30</text>

  <!-- Track 4: System functional (Mon 30 - Wed 2) -->
  <text x="18" y="154" fill="#1e293b" font-size="9" font-weight="500">System tests (TC-01–21, 24–33)</text>
  <rect x="408" y="143" width="142" height="14" rx="7" fill="#0369a1"/>
  <text x="558" y="153" fill="#64748b" font-size="8">Nov 30–Dec 2</text>

  <!-- Track 5: 3D & Visual checks (Wed 2) -->
  <text x="18" y="176" fill="#1e293b" font-size="9" font-weight="500">3D &amp; visual render baselines</text>
  <rect x="508" y="165" width="42" height="14" rx="7" fill="#4f46e5"/>
  <text x="558" y="175" fill="#64748b" font-size="8">Dec 2</text>

  <!-- Track 6: Non-functional (Wed 2 - Thu 3) -->
  <text x="18" y="198" fill="#1e293b" font-size="9" font-weight="500">Non-functional (TC-22,23,35–41)</text>
  <rect x="508" y="187" width="92" height="14" rx="7" fill="#7c3aed"/>
  <text x="606" y="197" fill="#64748b" font-size="8">Dec 2–3</text>

  <!-- Track 7: UAT & Clinical review (Thu 3 - Fri 4) -->
  <text x="18" y="220" fill="#1e293b" font-size="9" font-weight="500">UAT &amp; clinical sign-off (TC-42)</text>
  <rect x="558" y="209" width="92" height="14" rx="7" fill="#d97706"/>
  <text x="550" y="219" fill="#64748b" font-size="8" text-anchor="end">Dec 3–4</text>

  <!-- Track 8: Regression & Retest (Thu 3 - Fri 4) -->
  <text x="18" y="242" fill="#1e293b" font-size="9" font-weight="500">Full regression &amp; defect retest</text>
  <rect x="558" y="231" width="92" height="14" rx="7" fill="#0f172a"/>
  <text x="550" y="241" fill="#64748b" font-size="8" text-anchor="end">Dec 3–4</text>

  <!-- Track 9: Final Report Milestone (Fri 4) -->
  <text x="18" y="264" fill="#0f172a" font-size="9" font-weight="700">Final Test Summary Report due</text>
  <polygon points="629,253 637,261 629,269 621,261" fill="#0d9488"/>
  <text x="615" y="264" fill="#0f766e" font-size="8.5" font-weight="700" text-anchor="end">Fri 4 Dec</text>

  <!-- Legend / Footer -->
  <line x1="16" y1="274" x2="664" y2="274" stroke="#e2e8f0" stroke-width="1"/>
  <text x="18" y="292" fill="#64748b" font-size="8">★ Wed 2 Dec gate: All High-priority functional, 3D, and security results complete · Automated unit/API CI suites execute nightly across the full window.</text>
</svg>`;

const DEFECT_SVG = `
<svg viewBox="0 0 680 186" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Defect Management Lifecycle State Machine">
  <defs>
    <marker id="arrDark" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0, 7 3.5, 0 7" fill="#475569"/>
    </marker>
    <marker id="arrTeal" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0, 7 3.5, 0 7" fill="#0d9488"/>
    </marker>
    <marker id="arrRose" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
      <polygon points="0 0, 7 3.5, 0 7" fill="#e11d48"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="680" height="186" rx="8" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>

  <!-- Main happy path states (y=46..82) -->
  <rect x="16" y="46" width="66" height="36" rx="6" fill="#ffffff" stroke="#0f172a" stroke-width="1.3"/>
  <text x="49" y="67" fill="#0f172a" font-size="9.5" font-weight="700" text-anchor="middle">New</text>

  <line x1="82" y1="64" x2="108" y2="64" stroke="#475569" stroke-width="1.3" marker-end="url(#arrDark)"/>

  <rect x="110" y="46" width="80" height="36" rx="6" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <text x="150" y="67" fill="#0369a1" font-size="9.5" font-weight="700" text-anchor="middle">Triaged</text>

  <line x1="190" y1="64" x2="216" y2="64" stroke="#475569" stroke-width="1.3" marker-end="url(#arrDark)"/>

  <rect x="218" y="46" width="82" height="36" rx="6" fill="#ffffff" stroke="#0284c7" stroke-width="1.3"/>
  <text x="259" y="67" fill="#0369a1" font-size="9.5" font-weight="700" text-anchor="middle">Assigned</text>

  <line x1="300" y1="64" x2="326" y2="64" stroke="#475569" stroke-width="1.3" marker-end="url(#arrDark)"/>

  <rect x="328" y="46" width="96" height="36" rx="6" fill="#ffffff" stroke="#0d9488" stroke-width="1.3"/>
  <text x="376" y="67" fill="#0f766e" font-size="9.5" font-weight="700" text-anchor="middle">In Progress</text>

  <line x1="424" y1="64" x2="450" y2="64" stroke="#475569" stroke-width="1.3" marker-end="url(#arrDark)"/>

  <rect x="452" y="46" width="108" height="36" rx="6" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.5"/>
  <text x="506" y="62" fill="#0f766e" font-size="9" font-weight="700" text-anchor="middle">Fixed / Ready</text>
  <text x="506" y="74" fill="#134e4a" font-size="8" text-anchor="middle">for QA Retest</text>

  <line x1="560" y1="64" x2="588" y2="64" stroke="#0d9488" stroke-width="1.5" marker-end="url(#arrTeal)"/>
  <text x="574" y="34" fill="#0f766e" font-size="7.8" font-weight="600" text-anchor="middle">QA Pass</text>

  <rect x="590" y="46" width="74" height="36" rx="6" fill="#0d9488"/>
  <text x="627" y="62" fill="#ffffff" font-size="9.5" font-weight="700" text-anchor="middle">Verified</text>
  <text x="627" y="74" fill="#ccfbf1" font-size="8" text-anchor="middle">&amp; Closed</text>

  <!-- Role annotations along top -->
  <text x="49" y="32" fill="#64748b" font-size="7.8" text-anchor="middle">QA logs</text>
  <text x="150" y="32" fill="#64748b" font-size="7.8" text-anchor="middle">Lead / PO</text>
  <text x="317" y="32" fill="#64748b" font-size="7.8" text-anchor="middle">Developer fixes + unit test</text>
  <text x="506" y="32" fill="#64748b" font-size="7.8" text-anchor="middle">Staging deploy</text>

  <!-- Branch 1: Deferred / Duplicate / Rejected -->
  <line x1="150" y1="82" x2="150" y2="122" stroke="#64748b" stroke-width="1.2" stroke-dasharray="3 2" marker-end="url(#arrDark)"/>
  <rect x="74" y="124" width="152" height="36" rx="6" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/>
  <text x="150" y="140" fill="#475569" font-size="8.8" font-weight="700" text-anchor="middle">Deferred / Duplicate</text>
  <text x="150" y="152" fill="#64748b" font-size="7.5" text-anchor="middle">Low/Med only · PO approval required</text>

  <!-- Branch 2: Reopened loop -->
  <line x1="506" y1="82" x2="506" y2="122" stroke="#e11d48" stroke-width="1.3" marker-end="url(#arrRose)"/>
  <text x="546" y="106" fill="#be123c" font-size="7.8" font-weight="600">QA Retest Fails</text>
  <rect x="452" y="124" width="108" height="36" rx="6" fill="#fff1f2" stroke="#e11d48" stroke-width="1.3"/>
  <text x="506" y="146" fill="#be123c" font-size="9.5" font-weight="700" text-anchor="middle">Reopened</text>

  <!-- Loop back from Reopened to In Progress -->
  <path d="M 452 142 L 376 142 L 376 84" fill="none" stroke="#e11d48" stroke-width="1.3" marker-end="url(#arrRose)"/>
  <text x="414" y="136" fill="#be123c" font-size="7.6" text-anchor="middle">Return to Dev</text>

  <!-- Governance footnote inside card -->
  <text x="16" y="176" fill="#64748b" font-size="7.8">Closure Rule: Only the reporting QA tester or Test Lead may verify and close a defect after clean retest on staging.</text>
</svg>`;

// ---------------------------------------------------------------------------
// Helpers to render Test Cases & RTM tables from canonical CSV rows
// ---------------------------------------------------------------------------
function priorityBadge(priority) {
  const p = priority.toLowerCase();
  const cls = p === 'high' ? 'badge-high' : p === 'medium' ? 'badge-med' : 'badge-low';
  return `<span class="badge ${cls}">${esc(priority)}</span>`;
}

function renderGroupedTestCases(tcs) {
  const groups = [];
  const byGroup = new Map();
  for (const tc of tcs) {
    const g = tc['Group'];
    if (!byGroup.has(g)) {
      byGroup.set(g, []);
      groups.push(g);
    }
    byGroup.get(g).push(tc);
  }

  return groups
    .map((groupName) => {
      const list = byGroup.get(groupName);
      const cards = list
        .map((tc) => {
          const acLabel = tc['Acceptance / Gate'] && tc['Acceptance / Gate'] !== '—'
            ? `<span class="meta-sep">·</span><strong>AC / Gate:</strong> <code>${esc(tc['Acceptance / Gate'])}</code>`
            : '';
          return `
          <div class="tc-card">
            <div class="tc-card-head">
              <div class="tc-head-left">
                <span class="tc-id">${esc(tc['TC ID'])}</span>
                <span class="tc-reqs"><code>${esc(tc['Requirement IDs'])}</code></span>
                ${acLabel}
              </div>
              <div class="tc-head-right">
                <span class="badge badge-level">${esc(tc['Test Level'])}</span>
                ${priorityBadge(tc['Priority'])}
                <span class="badge badge-status">${esc(tc['Status'])}</span>
              </div>
            </div>
            <div class="tc-meta-bar">
              <span><strong>Target:</strong> ${esc(tc['Page / Endpoint'])}</span>
              <span class="meta-sep">·</span>
              <span><strong>Technique:</strong> ${esc(tc['Technique'])}</span>
            </div>
            <div class="tc-grid">
              <div class="tc-col">
                <div class="tc-field">
                  <div class="tc-label">Preconditions &amp; Test Data</div>
                  <div class="tc-val">${esc(tc['Preconditions & Test Data'])}</div>
                </div>
                <div class="tc-field">
                  <div class="tc-label">Execution Steps</div>
                  <div class="tc-val">${esc(tc['Execution Steps'])}</div>
                </div>
              </div>
              <div class="tc-col">
                <div class="tc-field">
                  <div class="tc-label">Expected Result</div>
                  <div class="tc-val">${esc(tc['Expected Result'])}</div>
                </div>
                <div class="tc-field">
                  <div class="tc-label">Automation &amp; Verification Harness</div>
                  <div class="tc-val tc-auto"><code>${esc(tc['Automation Reference'])}</code></div>
                </div>
              </div>
            </div>
          </div>`;
        })
        .join('\n');

      return `
      <div class="tc-group-block">
        <h3 class="tc-group-title">Group ${esc(groupName)} <span class="group-count">(${list.length} cases)</span></h3>
        ${cards}
      </div>`;
    })
    .join('\n');
}

function formatHarnessList(str) {
  return String(str ?? '')
    .split(';')
    .map((item) => {
      const clean = esc(item.trim()).replaceAll('/', '/<wbr>');
      return `<div class="harness-item"><code>${clean}</code></div>`;
    })
    .join('');
}

function formatTcList(str) {
  return splitTokens(str)
    .map((id) => `<code class="nowrap">${esc(id)}</code>`)
    .join(' ');
}

function renderRtmTable(title, rows) {
  const trs = rows
    .map(
      (r) => `
      <tr>
        <td class="nowrap"><strong><code>${esc(r['Requirement ID'])}</code></strong></td>
        <td class="nowrap muted">${esc(r['SRS Section'])}</td>
        <td>${esc(r['Requirement Summary'])}</td>
        <td class="nowrap">${esc(r['Verification Method'])}</td>
        <td class="tc-col">${formatTcList(r['Test Case IDs'])}</td>
        <td class="auto-col">${formatHarnessList(r['Automated Test Modules'])}</td>
        <td class="nowrap"><span class="badge badge-status">${esc(r['Planned Status'])}</span></td>
      </tr>`,
    )
    .join('\n');

  return `
    <h3>${esc(title)}</h3>
    <table class="rtm-table">
      <thead>
        <tr>
          <th style="width:9%">Req ID</th>
          <th style="width:4.5%">SRS</th>
          <th style="width:32.5%">Requirement Summary</th>
          <th style="width:10%">Verify</th>
          <th style="width:11%">Test Case(s)</th>
          <th style="width:26%">Automated Harness / Suite</th>
          <th style="width:7%">Status</th>
        </tr>
      </thead>
      <tbody>
        ${trs}
      </tbody>
    </table>`;
}

// ---------------------------------------------------------------------------
// TOC Section definitions (titles match headings used for pass-2 page lookup)
// ---------------------------------------------------------------------------
const TOC_SECTIONS = [
  { num: '01', title: 'Introduction & Test Objectives', marker: 'SECTION 01' },
  { num: '02', title: 'Scope: Features to Be Tested & Excluded', marker: 'SECTION 02' },
  { num: '03', title: 'Test Strategy, Levels & Approach', marker: 'SECTION 03' },
  { num: '04', title: 'Test Environment, Browser Matrix, Hardware & Test Data', marker: 'SECTION 04' },
  { num: '05', title: 'Pass/Fail, Entry, Exit, Suspension & Resumption Criteria', marker: 'SECTION 05' },
  { num: '06', title: 'Comprehensive Test Case Specification (TC-01–TC-42)', marker: 'SECTION 06' },
  { num: '07', title: 'Requirement Traceability Matrix (RTM)', marker: 'SECTION 07' },
  { num: '08', title: 'Test Schedule & Milestones', marker: 'SECTION 08' },
  { num: '09', title: 'Roles, Responsibilities & Communication', marker: 'SECTION 09' },
  { num: '10', title: 'Defect Management, Triage & Quality Metrics', marker: 'SECTION 10' },
  { num: '11', title: 'Risk Management & Mitigation Plan', marker: 'SECTION 11' },
  { num: '12', title: 'Test Deliverables & Configuration Management', marker: 'SECTION 12' },
  { num: 'A', title: 'Appendix A — Role-Based Access Control (RBAC) Verification Matrix', marker: 'APPENDIX A' },
  { num: 'B', title: 'Appendix B — Pre-Execution Readiness Checklist', marker: 'APPENDIX B' },
];

// ---------------------------------------------------------------------------
// Build complete HTML document
// ---------------------------------------------------------------------------
function buildHtml(tocPages = {}) {
  const frRows = rtmRows.filter((r) => r['Requirement ID'].startsWith('FR-'));
  const assetRows = rtmRows.filter((r) => r['Requirement ID'].startsWith('ASSET-'));
  const nfrRows = rtmRows.filter((r) => r['Requirement ID'].startsWith('NFR-'));
  const acGateRows = rtmRows.filter(
    (r) => r['Requirement ID'].startsWith('AC-') || r['Requirement ID'].startsWith('Gate-'),
  );

  const highCount = tcRows.filter((t) => t['Priority'] === 'High').length;
  const medCount = tcRows.filter((t) => t['Priority'] === 'Medium').length;
  const lowCount = tcRows.filter((t) => t['Priority'] === 'Low').length;

  const tocHtml = TOC_SECTIONS.map((s) => {
    const pg = tocPages[s.marker] ? String(tocPages[s.marker]).padStart(2, '0') : '—';
    return `
      <div class="toc-row">
        <span class="toc-num">${esc(s.num)}</span>
        <span class="toc-title">${esc(s.title)}</span>
        <span class="toc-dots"></span>
        <span class="toc-page">${esc(pg)}</span>
      </div>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<title>PreOp Vision — Master Software Testing Plan (PV-STP-2.0)</title>
<style>
  @font-face {
    font-family: 'Inter';
    font-style: normal;
    font-weight: 100 900;
    src: url('${fontLatinNormal}') format('woff2');
  }
  @font-face {
    font-family: 'Inter';
    font-style: italic;
    font-weight: 100 900;
    src: url('${fontLatinItalic}') format('woff2');
  }
  @font-face {
    font-family: 'Inter';
    font-style: normal;
    font-weight: 100 900;
    src: url('${fontLatinExtNormal}') format('woff2');
    unicode-range: U+0100-02BA, U+2000-206F, U+2190-21FF, U+2200-22FF;
  }

  :root {
    --navy: #0d1829;
    --navy-soft: #13233b;
    --teal: #0d9488;
    --teal-bright: #14b8a6;
    --teal-tint: #f0fdfa;
    --ink: #1e293b;
    --ink-strong: #0f172a;
    --muted: #475569;
    --subtle: #64748b;
    --border: #e2e8f0;
    --border-strong: #cbd5e1;
    --surface: #f8fafc;
  }

  * { box-sizing: border-box; }

  @page {
    size: A4;
    margin: 20mm 15mm 18mm 15mm;
    @top-left {
      content: "PREOP VISION   ·   Software Testing Plan";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 600;
      color: #64748b;
      letter-spacing: 0.04em;
      border-bottom: 0.6pt solid #e2e8f0;
      padding-bottom: 4pt;
      margin-bottom: 8pt;
      vertical-align: bottom;
    }
    @top-right {
      content: "PV-STP-2.0 · Version 2.0";
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 500;
      color: #64748b;
      border-bottom: 0.6pt solid #e2e8f0;
      padding-bottom: 4pt;
      margin-bottom: 8pt;
      vertical-align: bottom;
    }
    @bottom-left {
      content: "Educational anatomy study tool · Generic reference anatomy · Not for patient-specific planning";
      font-family: 'Inter', sans-serif;
      font-size: 7pt;
      color: #94a3b8;
      border-top: 0.6pt solid #e2e8f0;
      padding-top: 5pt;
      vertical-align: top;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-family: 'Inter', sans-serif;
      font-size: 7.5pt;
      font-weight: 600;
      color: #475569;
      border-top: 0.6pt solid #e2e8f0;
      padding-top: 5pt;
      vertical-align: top;
    }
  }

  @page :first {
    margin: 0;
    @top-left { content: none; border: none; }
    @top-right { content: none; border: none; }
    @bottom-left { content: none; border: none; }
    @bottom-right { content: none; border: none; }
  }

  body {
    margin: 0;
    padding: 0;
    font-family: 'Inter', system-ui, -apple-system, sans-serif;
    font-size: 8.6pt;
    line-height: 1.42;
    color: var(--ink);
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* ---------------- Cover Page ---------------- */
  .cover {
    width: 210mm;
    height: 297mm;
    background: var(--navy);
    color: #ffffff;
    padding: 22mm 20mm 18mm 20mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    overflow: hidden;
    page-break-after: always;
  }
  .cover-topbar {
    display: flex;
    align-items: center;
    gap: 18px;
    font-size: 9pt;
    letter-spacing: 0.08em;
  }
  .cover-brand {
    color: #2dd4bf;
    font-weight: 700;
    text-transform: uppercase;
  }
  .cover-doc-type {
    color: #94a3b8;
    font-weight: 500;
  }
  .cover-art {
    position: absolute;
    top: 24mm;
    right: 12mm;
    opacity: 0.95;
  }
  .cover-main {
    margin-top: 86mm;
    max-width: 148mm;
    position: relative;
    z-index: 2;
  }
  .cover-eyebrow {
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #2dd4bf;
    margin-bottom: 10px;
  }
  .cover-title {
    font-size: 31pt;
    font-weight: 400;
    line-height: 1.12;
    letter-spacing: -0.02em;
    margin: 0 0 14px 0;
    color: #ffffff;
  }
  .cover-subtitle {
    font-size: 12.5pt;
    font-weight: 400;
    color: #cbd5e1;
    margin: 0 0 22px 0;
  }
  .cover-rule {
    width: 58px;
    height: 3px;
    background: #2dd4bf;
    margin-bottom: 24px;
  }
  .cover-dots {
    display: grid;
    grid-template-columns: repeat(9, 12px);
    gap: 6px;
    opacity: 0.28;
    margin-top: 8px;
  }
  .cover-dots span {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: #5eead4;
    display: block;
  }
  .cover-footer {
    position: relative;
    z-index: 2;
  }
  .cover-meta-grid {
    display: grid;
    grid-template-columns: 0.9fr 0.65fr 1.15fr 1.3fr;
    gap: 16px;
    padding-bottom: 16px;
    border-bottom: 1px solid #1e3a5f;
    margin-bottom: 12px;
  }
  .cover-meta-label {
    font-size: 7pt;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #94a3b8;
    margin-bottom: 4px;
  }
  .cover-meta-val {
    font-size: 10pt;
    font-weight: 600;
    color: #f8fafc;
  }
  .cover-stack {
    font-size: 8.5pt;
    color: #94a3b8;
    display: flex;
    justify-content: space-between;
  }

  /* ---------------- Typography & Sections ---------------- */
  .page-break { page-break-before: always; break-before: page; }

  .section-head {
    margin-top: 18px;
    margin-bottom: 10px;
    break-after: avoid;
    page-break-after: avoid;
  }
  .section-head.first-on-page { margin-top: 0; }
  .section-eyebrow {
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--teal);
    margin-bottom: 3px;
  }
  .section-bar {
    width: 28px;
    height: 2.5px;
    background: var(--teal-bright);
    margin-bottom: 7px;
  }
  h1 {
    font-size: 16.5pt;
    font-weight: 700;
    color: var(--ink-strong);
    letter-spacing: -0.015em;
    margin: 0 0 4px 0;
    line-height: 1.2;
  }
  .section-lead {
    font-size: 9.2pt;
    color: var(--muted);
    margin: 0 0 10px 0;
  }
  h2 {
    font-size: 10.5pt;
    font-weight: 700;
    color: var(--ink-strong);
    margin: 10px 0 5px 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  h3 {
    font-size: 9.2pt;
    font-weight: 700;
    color: var(--navy-soft);
    margin: 10px 0 4px 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  p { margin: 0 0 6px 0; }
  ul, ol { margin: 0 0 6px 0; padding-left: 17px; }
  li { margin-bottom: 2.2px; }
  code {
    font-family: 'DejaVu Sans Mono', ui-monospace, SFMono-Regular, monospace;
    font-size: 7.8pt;
    background: #f1f5f9;
    color: #0f172a;
    padding: 0.5px 3.5px;
    border-radius: 3px;
  }

  /* ---------------- Callouts & KPI Strips ---------------- */
  .callout {
    border-radius: 5px;
    padding: 9px 12px;
    margin: 9px 0 11px 0;
    break-inside: avoid;
    page-break-inside: avoid;
    font-size: 8.6pt;
  }
  .callout-title {
    font-weight: 700;
    font-size: 8.8pt;
    margin-bottom: 3px;
  }
  .callout-teal {
    background: var(--teal-tint);
    border-left: 3.5px solid var(--teal);
    color: #134e4a;
  }
  .callout-amber {
    background: #fffbeb;
    border-left: 3.5px solid #d97706;
    color: #78350f;
  }
  .callout-rose {
    background: #fff1f2;
    border-left: 3.5px solid #e11d48;
    color: #881337;
  }

  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
    margin: 10px 0 12px 0;
    break-inside: avoid;
  }
  .kpi-strip.cols-5 { grid-template-columns: repeat(5, 1fr); }
  .kpi-strip.cols-4 { grid-template-columns: repeat(4, 1fr); }
  .kpi-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-top: 2.5px solid var(--teal);
    border-radius: 5px;
    padding: 7px 8px;
    text-align: center;
  }
  .kpi-val {
    font-size: 13.5pt;
    font-weight: 800;
    color: var(--ink-strong);
    line-height: 1.15;
  }
  .kpi-lbl {
    font-size: 7pt;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--subtle);
    margin-top: 2px;
  }

  /* ---------------- TOC ---------------- */
  .toc-box {
    margin-top: 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 10px 14px;
    background: #ffffff;
  }
  .toc-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 3.5px 0;
    font-size: 8.8pt;
  }
  .toc-num {
    font-weight: 700;
    color: var(--teal);
    width: 22px;
    flex-shrink: 0;
  }
  .toc-title {
    font-weight: 600;
    color: var(--ink-strong);
    flex-shrink: 0;
  }
  .toc-dots {
    flex: 1;
    border-bottom: 1px dotted #cbd5e1;
    margin: 0 4px;
  }
  .toc-page {
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  /* ---------------- Tables ---------------- */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 11px 0;
    font-size: 8.1pt;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th {
    background: var(--surface);
    color: var(--ink-strong);
    font-size: 7.2pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    text-align: left;
    padding: 5.5px 6.5px;
    border-top: 1px solid var(--border-strong);
    border-bottom: 1.4px solid var(--border-strong);
  }
  td {
    padding: 4.3px 6px;
    border-bottom: 0.7px solid var(--border);
    vertical-align: top;
    color: var(--ink);
  }
  tbody tr:nth-child(even) td { background: #fcfdff; }
  .nowrap { white-space: nowrap; }
  .center { text-align: center; }
  .muted { color: var(--subtle); }

  /* RTM compact typography */
  .rtm-table { font-size: 7.2pt; }
  .rtm-table th { font-size: 6.6pt; padding: 4px 4.5px; }
  .rtm-table td { padding: 3.5px 4.5px; line-height: 1.32; }
  .rtm-table code { font-size: 6.5pt; padding: 0.5px 2.5px; }
  .rtm-table .auto-col { color: var(--muted); }
  .rtm-table .tc-col { line-height: 1.55; }
  .harness-item { margin-bottom: 1.5px; }
  .harness-item:last-child { margin-bottom: 0; }

  /* ---------------- Badges ---------------- */
  .badge {
    display: inline-block;
    padding: 1.5px 6px;
    border-radius: 99px;
    font-size: 6.9pt;
    font-weight: 700;
    white-space: nowrap;
    line-height: 1.35;
  }
  .badge-high { background: #fee2e2; color: #991b1b; }
  .badge-med  { background: #fef3c7; color: #92400e; }
  .badge-low  { background: #f1f5f9; color: #475569; }
  .badge-status { background: #f1f5f9; color: #334155; border: 0.6px solid #cbd5e1; }
  .badge-level { background: #e0f2fe; color: #075985; }
  .badge-allow { background: #dcfce7; color: #166534; }
  .badge-own   { background: #e0f2fe; color: #075985; }
  .badge-deny  { background: #fee2e2; color: #991b1b; }
  .badge-hide  { background: #f1f5f9; color: #475569; }

  /* ---------------- Test Case Cards (Section 06) ---------------- */
  .tc-group-block { margin-bottom: 10px; }
  .tc-group-title {
    font-size: 9.8pt;
    font-weight: 700;
    color: var(--ink-strong);
    background: #f1f5f9;
    border-left: 3.5px solid var(--teal);
    padding: 5px 9px;
    border-radius: 0 4px 4px 0;
    margin: 12px 0 7px 0;
    break-after: avoid;
    page-break-after: avoid;
  }
  .group-count { font-weight: 500; color: var(--subtle); font-size: 8.5pt; }
  .tc-card {
    border: 1px solid var(--border-strong);
    border-radius: 5px;
    margin-bottom: 7.5px;
    background: #ffffff;
    break-inside: avoid;
    page-break-inside: avoid;
    overflow: hidden;
  }
  .tc-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    background: var(--surface);
    padding: 4.5px 8px;
    border-bottom: 1px solid var(--border);
  }
  .tc-head-left {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    font-size: 7.7pt;
  }
  .tc-head-right {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .tc-id {
    display: inline-block;
    background: var(--navy);
    color: #5eead4;
    font-family: 'DejaVu Sans Mono', monospace;
    font-size: 7.8pt;
    font-weight: 700;
    padding: 1.5px 6px;
    border-radius: 3px;
    white-space: nowrap;
  }
  .tc-meta-bar {
    padding: 3.5px 8px;
    background: #ffffff;
    border-bottom: 0.7px dashed var(--border);
    font-size: 7.5pt;
    color: var(--muted);
  }
  .meta-sep { color: #cbd5e1; margin: 0 4px; }
  .tc-grid {
    display: grid;
    grid-template-columns: 1.05fr 1fr;
    gap: 10px;
    padding: 5.5px 8px 6.5px 8px;
  }
  .tc-field { margin-bottom: 4.5px; }
  .tc-field:last-child { margin-bottom: 0; }
  .tc-label {
    font-size: 6.7pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--teal);
    margin-bottom: 1.5px;
  }
  .tc-val {
    font-size: 7.6pt;
    line-height: 1.38;
    color: var(--ink);
  }
  .tc-auto code {
    font-size: 6.9pt;
    word-break: break-word;
    background: #f8fafc;
    color: #334155;
  }

  /* ---------------- Diagrams & Checklists ---------------- */
  .diagram-card {
    margin: 9px 0 12px 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .diagram-caption {
    font-size: 7.6pt;
    color: var(--subtle);
    margin-top: 4px;
    text-align: center;
  }
  .checklist {
    list-style: none;
    padding-left: 0;
    margin: 6px 0 10px 0;
  }
  .checklist li {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 5.5px 8px;
    border: 0.8px solid var(--border);
    border-radius: 4px;
    margin-bottom: 5px;
    background: #ffffff;
    font-size: 8.2pt;
    break-inside: avoid;
  }
  .chk-box {
    display: inline-block;
    width: 11px;
    height: 11px;
    border: 1.4px solid var(--teal);
    border-radius: 2px;
    margin-top: 2px;
    flex-shrink: 0;
  }
  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin: 6px 0 8px 0;
  }
  .sec01-compact { font-size: 8.2pt; line-height: 1.36; }
  .sec01-compact h2 { margin: 7.5px 0 3.5px 0; font-size: 10pt; }
  .sec01-compact p { margin-bottom: 4px; }
  .sec01-compact ul, .sec01-compact ol { margin-bottom: 5px; }
  .sec01-compact li { margin-bottom: 1.5px; }
  .sec01-compact .callout { padding: 7px 10px; margin: 6px 0 7px 0; font-size: 8.1pt; }
</style>
</head>
<body>

<!-- ============================= COVER PAGE ============================= -->
<section class="cover">
  <div class="cover-topbar">
    <span class="cover-brand">PREOP VISION</span>
    <span class="cover-doc-type">Master Software Testing Plan</span>
  </div>

  <div class="cover-art">${COVER_ART_SVG}</div>

  <div class="cover-main">
    <div class="cover-eyebrow">IEEE 829-2008 · ISO/IEC/IEEE 29119-3</div>
    <h1 class="cover-title">Verify every organ,<br/>every state, every<br/>boundary.</h1>
    <p class="cover-subtitle">Master Software Testing Plan — 3D Human Anatomy Study Workspace</p>
    <div class="cover-rule"></div>
    <div class="cover-dots">${'<span></span>'.repeat(36)}</div>
  </div>

  <div class="cover-footer">
    <div class="cover-meta-grid">
      <div>
        <div class="cover-meta-label">Document ID</div>
        <div class="cover-meta-val">PV-STP-2.0</div>
      </div>
      <div>
        <div class="cover-meta-label">Version</div>
        <div class="cover-meta-val">2.0</div>
      </div>
      <div>
        <div class="cover-meta-label">Date</div>
        <div class="cover-meta-val">24 November 2026</div>
      </div>
      <div>
        <div class="cover-meta-label">Status</div>
        <div class="cover-meta-val">Pre-Execution Baseline</div>
      </div>
    </div>
    <div class="cover-stack">
      <span>Django 5.2 · DRF · PostgreSQL / React 19 · TypeScript · Three.js · R3F / WebGL2</span>
      <span>Pytest · Vitest · Playwright</span>
    </div>
  </div>
</section>

<!-- ===================== PAGE 2: DOCUMENT CONTROL & APPROVAL ===================== -->
<div class="section-head first-on-page">
  <div class="section-eyebrow">DOCUMENT CONTROL &amp; GOVERNANCE</div>
  <div class="section-bar"></div>
  <h1>Document Control &amp; Approval</h1>
</div>

<table>
  <tbody>
    <tr><td style="width:24%"><strong>Product</strong></td><td>PreOp Vision — 3D Human Anatomy Study Workspace</td></tr>
    <tr><td><strong>Document Identifier</strong></td><td><code>PV-STP-2.0</code> (Master Software Testing Plan)</td></tr>
    <tr><td><strong>Version / Baseline Date</strong></td><td>Version 2.0 · 24 November 2026 · Testing Window: Thu 26 Nov – Fri 4 Dec 2026 (7 working days)</td></tr>
    <tr><td><strong>Standards Alignment</strong></td><td>IEEE Std 829-2008 &amp; ISO/IEC/IEEE 29119-3 (Test Plan, Traceability, Entry/Exit &amp; Suspension Criteria)</td></tr>
    <tr><td><strong>Baseline References</strong></td><td>PreOp Vision SRS v2.0 (24 Nov 2026); Architecture Diagrams <code>01</code>–<code>08</code>; ADR <code>0001</code>; UI Design Baseline (12 core screens + <code>/help</code>, <code>/terms</code>)</td></tr>
    <tr><td><strong>Audience</strong></td><td>Test Lead, QA Testers, Backend &amp; Frontend/3D Engineers, Clinical Reviewer, Product Owner, System Admins</td></tr>
    <tr><td><strong>Companion Artifacts</strong></td><td><code>docs/testing/software-testing-plan.md</code>, <code>requirement-traceability-matrix.csv</code>, <code>test-case-execution-sheet.csv</code>, <code>defect-log-template.csv</code></td></tr>
  </tbody>
</table>

<h3>Revision History</h3>
<table>
  <thead>
    <tr><th style="width:9%">Ver.</th><th style="width:15%">Date</th><th style="width:18%">Author</th><th>Summary of Changes</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>2.0</strong></td>
      <td class="nowrap">24 Nov 2026</td>
      <td>QA / Test Engineering</td>
      <td>Comprehensive IEEE 829 / ISO 29119-3 upgrade: aligned tools &amp; assets to codebase (<code>Vitest</code>, <code>open-anatomy-3d-male v0.1.0-pv2</code>, <code>Porta hepatis region</code> preset, mapped-vs-text-only <code>TC-11</code>/<code>TC-13</code> fix); eliminated schedule date &amp; phase-overlap contradictions; specified exact §3.3 browser versions; added Suspension/Resumption criteria, Defect Lifecycle, Severity vs. Priority, RBAC matrix, full 90-row 100% RTM, and 42 detailed test cases (<code>TC-01</code>–<code>TC-42</code>).</td>
    </tr>
    <tr>
      <td>1.0</td>
      <td class="nowrap">24 Nov 2026</td>
      <td>@WB</td>
      <td>Initial 9-page testing plan covering 7 sections and 24 core test cases (<code>TC-01</code>–<code>TC-24</code>).</td>
    </tr>
  </tbody>
</table>

<h3>Approval &amp; Sign-Off</h3>
<table>
  <thead>
    <tr><th style="width:26%">Role</th><th style="width:28%">Name</th><th style="width:16%">Decision</th><th>Signature &amp; Date</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Test Lead</strong></td><td class="muted">Assigned Test Lead</td><td>Pending</td><td></td></tr>
    <tr><td><strong>Backend Engineering Lead</strong></td><td class="muted">Assigned Backend Lead</td><td>Pending</td><td></td></tr>
    <tr><td><strong>Frontend / 3D Engineering Lead</strong></td><td class="muted">Assigned Frontend Lead</td><td>Pending</td><td></td></tr>
    <tr><td><strong>Clinical Reviewer (D-06)</strong></td><td class="muted">Appointed Clinical Reviewer</td><td>Pending</td><td></td></tr>
    <tr><td><strong>Product Owner</strong></td><td class="muted">Product Owner</td><td>Pending</td><td></td></tr>
  </tbody>
</table>

<!-- ===================== PAGE 3: DEDICATED TABLE OF CONTENTS ===================== -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">NAVIGATION &amp; PLAN SNAPSHOT</div>
  <div class="section-bar"></div>
  <h1>Table of Contents</h1>
  <p class="section-lead">Master index across all twelve IEEE 829 / ISO 29119-3 sections and technical verification appendices.</p>
</div>

<div class="toc-box">
  ${tocHtml}
</div>

<h2 style="margin-top:16px">Executive Baseline Summary</h2>
<div class="kpi-strip cols-5">
  <div class="kpi-card"><div class="kpi-val">7 Days</div><div class="kpi-lbl">26 Nov – 4 Dec</div></div>
  <div class="kpi-card"><div class="kpi-val">42</div><div class="kpi-lbl">Planned Test Cases</div></div>
  <div class="kpi-card"><div class="kpi-val">90 / 90</div><div class="kpi-lbl">100% SRS Traced</div></div>
  <div class="kpi-card"><div class="kpi-val">158</div><div class="kpi-lbl">Automated Baseline</div></div>
  <div class="kpi-card"><div class="kpi-val">8</div><div class="kpi-lbl">Exact Browser Targets</div></div>
</div>

<div class="callout callout-teal">
  <div class="callout-title">Key Upgrades in Master Baseline v2.0</div>
  <ul style="margin:3px 0 0 0;padding-left:16px">
    <li><strong>Full SRS v2.0 Traceability:</strong> Expanded from 24 to 42 test cases covering <code>47/47</code> Functional Requirements, <code>10/10</code> Asset Ingestion Rules, <code>14/14</code> NFRs, <code>14/14</code> Acceptance Criteria, and all <code>5</code> Feasibility Gates.</li>
    <li><strong>Codebase &amp; Asset Alignment:</strong> Replaced legacy Jest references with <code>Vitest</code>; aligned 3D scenarios to the validated 28-structure <code>open-anatomy-3d-male v0.1.0-pv2</code> asset (<code>TC-11</code> mapped Gallbladder/Liver; <code>TC-13</code> text-only Portal vein; <code>TC-16</code> <code>Porta hepatis region</code> preset).</li>
    <li><strong>Schedule &amp; Governance Consistency:</strong> Unified the 7-working-day calendar (26 Nov – 4 Dec 2026), resolved level-overlap criteria via feature-slice gating, and added Suspension/Resumption triggers, exact §3.3 browser versions, Defect Lifecycle, and RBAC matrix.</li>
  </ul>
</div>

<!-- ============================= SECTION 01 ============================= -->
<div class="page-break"></div>
<div class="sec01-compact">
<div class="section-head first-on-page" style="margin-bottom:7px">
  <div class="section-eyebrow">SECTION 01</div>
  <div class="section-bar"></div>
  <h1>Introduction &amp; Test Objectives</h1>
  <p class="section-lead" style="margin-bottom:6px">Verification scope, objectives, architecture under test, and non-negotiable educational safety boundaries for PreOp Vision v2.0.</p>
</div>

<h2>1.1 Purpose &amp; Testing Window</h2>
<p>This Master Software Testing Plan (<code>PV-STP-2.0</code>) defines the structured verification strategy, test levels, staging environment, deterministic datasets, entry/exit and suspension criteria, schedule, governance roles, defect management workflow, and complete traceable test suite for <strong>PreOp Vision v2.0</strong>.</p>
<p>Scheduled execution spans <strong>seven working days</strong>, from <strong>Thursday 26 November 2026 through Friday 4 December 2026</strong> (excluding the Saturday 28 – Sunday 29 November weekend), culminating in the Final Test Summary Report on Friday 4 December 2026. As a pre-execution baseline plan, all 42 test cases carry an initial execution status of <code>Not run</code>.</p>

<h2>1.2 Product Under Test</h2>
<p><strong>PreOp Vision</strong> is a browser-based workspace for studying generic human anatomy in 3D, one organ at a time, prior to a procedure:</p>
<ul>
  <li><strong>Backend API (<code>backend/</code>):</strong> Python 3.12, Django 5.2, Django REST Framework 3.18, SimpleJWT 5.5 (rotating refresh tokens with revocation blacklist), <code>django-filter</code>, <code>drf-spectacular</code> (OpenAPI 3.0), and PostgreSQL across seven modular apps: <code>common</code>, <code>accounts</code>, <code>governance</code>, <code>anatomy</code>, <code>assets</code>, <code>study</code>, and <code>learning</code>.</li>
  <li><strong>Frontend &amp; 3D Viewer (<code>frontend/</code>):</strong> React 19, TypeScript 6, Vite 8, Three.js 0.187, React Three Fiber 9, Drei 10, Zustand 5 + TanStack Query 5 (per ADR <code>0001</code>), React Router 8, Zod 4, and <code>react-i18next</code> running in WebGL2 browsers.</li>
  <li><strong>3D Reference Asset:</strong> <code>open-anatomy-3d-male</code> (<code>v0.1.0-pv2</code>, CC BY 4.0, 8.55 MB / 8,548,068 bytes, SHA-256 checksummed, 28 independently mapped components across 18 visibility groups), delivered statically from Vite/CDN rather than streamed through Django workers.</li>
</ul>

<h2>1.3 Primary Test Objectives</h2>
<ol>
  <li><strong>100% SRS v2.0 Traceability:</strong> Verify every mandatory requirement across 47 Functional Requirements (<code>FR-001</code>–<code>FR-047</code>), 10 Asset Ingestion Requirements (<code>ASSET-001</code>–<code>ASSET-010</code>), 14 Non-Functional Requirements (<code>NFR-001</code>–<code>NFR-014</code>), 14 Release Acceptance Criteria (<code>AC-01</code>–<code>AC-14</code>), and 5 Mandatory Feasibility Gates (<code>Gate A</code>–<code>Gate E</code>).</li>
  <li><strong>Synchronized Workspace Truth:</strong> Confirm that selection stays synchronized across the 3D viewer, left information panel, right structure tree, organ study guide, and contextual status notch within <code>&lt;= 300 ms</code> locally (<code>FR-004</code>, <code>FR-021</code>, <code>NFR-003</code>).</li>
  <li><strong>Strict Manifest Capability Gating:</strong> Confirm that 3D selection, hiding, isolation, and opacity execute solely from manifest declarations—never inferred from mesh names—and that unmapped structures cleanly disable 3D controls with an accessible reason (<code>§2.4</code>, <code>§7.3</code>, <code>FR-023</code>–<code>024</code>, <code>FR-034</code>–<code>035</code>).</li>
  <li><strong>Security, Privacy &amp; RBAC Enforcement:</strong> Enforce strict isolation of <code>/users/me/*</code> personal data, 5-attempt lockout, JWT revocation, plain-text/XSS note validation, log redaction, and 5-role server-side authorization (<code>AC-10</code>, <code>AC-11</code>, <code>NFR-007</code>, <code>NFR-008</code>, <code>NFR-011</code>).</li>
  <li><strong>Non-Functional Performance &amp; Accessibility:</strong> Verify shell TTI <code>&lt;= 3 s</code>, model load <code>&lt;= 10 s</code> p95 (GLB <code>&lt;= 80 MB</code>), <code>&gt;= 30 FPS</code> at 1080p with zero GPU memory leaks (<code>R-08</code>), WCAG 2.2 AA compliance, responsive breakpoints, and exact cross-browser WebGL2 parity.</li>
  <li><strong>Educational-Use Safety Verification:</strong> Prove that zero excluded SRS §2.2 capabilities (surgical simulation, tissue cutting, DICOM upload, patient data, AI diagnosis, scoring) exist anywhere in the production build, API, or database (<code>AC-01</code>, <code>AC-13</code>, <code>TC-24</code>).</li>
</ol>

<div class="callout callout-amber">
  <div class="callout-title">Safety &amp; Educational-Use Boundary (SRS §1.3)</div>
  PreOp Vision is an educational anatomy study tool built exclusively on generic reference anatomy. It is not a surgical simulator, surgical navigation system, patient-specific planning platform, or medical device. Generic models must never be presented as an individual patient's anatomy, and no real patient health information (PHI) is permitted in the application or test datasets.
</div>

<h2>1.4 Reference Documents</h2>
<ul>
  <li><strong>PreOp Vision Software Requirements Specification, v2.0</strong> (24 November 2026) — <code>PreOp_Vision_SRS_v1.0.pdf</code></li>
  <li><strong>System Architecture &amp; State Machine Diagrams</strong> — <code>preop-vision-diagrams/architecture/01</code> through <code>08</code></li>
  <li><strong>ADR 0001 — Frontend State Management</strong> — <code>docs/adr/0001-frontend-state-management.md</code></li>
  <li><strong>PreOp Vision UI Design Baseline</strong> — 12 core application mockups (<code>PreOp _ image UI/</code>) plus public <code>/help</code> and <code>/terms</code> pages</li>
  <li><strong>Testing Plan Assignment Brief</strong> &amp; <strong>IEEE Std 829-2008 / ISO/IEC/IEEE 29119-3</strong></li>
</ul>
</div>

<!-- ============================= SECTION 02 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 02</div>
  <div class="section-bar"></div>
  <h1>Scope: Features to Be Tested &amp; Excluded</h1>
  <p class="section-lead">Complete route-by-route test item inventory, in-scope capability areas, negative exclusion checks, and asset-gating truth.</p>
</div>

<h2>2.1 Test Items &amp; Application Route Coverage Matrix</h2>
<table>
  <thead>
    <tr><th style="width:4%">#</th><th style="width:20%">UI Design Screen</th><th style="width:26%">Application Route</th><th style="width:36%">Primary Verification Scope</th><th style="width:14%">Access / Note</th></tr>
  </thead>
  <tbody>
    <tr><td>1</td><td>Landing Page</td><td><code>/</code></td><td>Hero, 13-section overview, educational-use notice, zero simulation/upload claims</td><td>Public</td></tr>
    <tr><td>2</td><td>Sign In</td><td><code>/signin</code></td><td>JWT auth, 5-attempt lockout (<code>HTTP 423</code>), safe <code>next=</code> redirect validation</td><td>Public-only</td></tr>
    <tr><td>3</td><td>Sign Up</td><td><code>/signup</code></td><td>Self-registration, password policy, terms consent, admin role self-assign block</td><td>Public-only</td></tr>
    <tr><td>4</td><td>Dashboard</td><td><code>/dashboard</code></td><td>Continue studying, 7-day study time, per-system coverage, educator recommendations</td><td>Authenticated</td></tr>
    <tr><td>5</td><td>Anatomy Explorer (Body)</td><td><code>/explorer</code></td><td>Intact full-body 3D viewer, top nav, status notch, info panel, structure tree</td><td><strong>1 persistent route</strong></td></tr>
    <tr><td>6</td><td>3D Organ Viewer</td><td><code>/explorer?view=organ&amp;profile=…</code></td><td>Layers, hide/isolate/opacity, authored View Presets, 8-step Guided Tour</td><td>Same <code>/explorer</code></td></tr>
    <tr><td>7</td><td>Anatomy Details</td><td><code>/explorer?view=guide&amp;profile=…</code></td><td>13 ordered study sections, linked 3D/text chips, reviewed toggles, private notes</td><td>Same <code>/explorer</code></td></tr>
    <tr><td>8</td><td>Organ Overview</td><td><code>/study/:profileId</code></td><td>Organ overview, review metadata, 13-section index, coverage, newer-version banner</td><td>Authenticated</td></tr>
    <tr><td>9</td><td>Search &amp; Library</td><td><code>/library?q=…</code></td><td>Name, approved synonym &amp; system search; published-only results; URL query sync</td><td>Authenticated</td></tr>
    <tr><td>10</td><td>Learning Resources</td><td><code>/learn</code></td><td>Resource filter chips, glossary terms, deep links to tours &amp; 3D workspace</td><td>Mockup-built (PO flag)</td></tr>
    <tr><td>11</td><td>Bookmarks &amp; History</td><td><code>/bookmarks?tab=…</code></td><td>Self-scoped bookmarks, private plain-text notes (<code>&lt;= 5,000</code> chars), history</td><td>Authenticated</td></tr>
    <tr><td>12</td><td>Profile &amp; Settings</td><td><code>/settings</code></td><td>Profile update, read-only email, password change, confirmed account deletion</td><td>Authenticated</td></tr>
    <tr><td>13</td><td>Help &amp; Support</td><td><code>/help</code></td><td>Keyboard shortcuts, viewer controls help, educational disclaimer</td><td>Public info</td></tr>
    <tr><td>14</td><td>Terms &amp; Credits</td><td><code>/terms</code></td><td>Terms, privacy policy, CC BY 4.0 Open Anatomy 3D attribution (<code>ASSET-002</code>)</td><td>Public info</td></tr>
    <tr><td>—</td><td>Admin Console</td><td><code>/api/v1/admin/*</code></td><td>Content lifecycle, review/publish/retire, asset intake, user unlock/roles, audit logs</td><td><strong>API-only</strong> (UI TBD)</td></tr>
  </tbody>
</table>

<div class="page-break"></div>
<h2>2.2 In-Scope Testing Areas</h2>
<table>
  <thead>
    <tr><th style="width:22%">Area</th><th style="width:56%">In-Scope Verification Coverage</th><th style="width:22%">Linked Test Cases</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Accounts, Auth &amp; RBAC</strong></td><td>Registration, login, 5-attempt lockout (15 min) &amp; admin unlock, JWT refresh rotation/revocation, open-redirect defense, 5 SRS roles, Educator coverage without notes, account deletion &amp; cascading note wipe</td><td class="nowrap"><code>TC-01, 02, 25–27</code></td></tr>
    <tr><td><strong>Workspace &amp; Catalogue</strong></td><td>Single-route Explorer, guest flag (D-01), top nav, <code>&lt;= 300 ms</code> status notch, independent panel collapse, 4-level hierarchy, synonym search, published-only filter, related links, <code>FR-012</code> fallback</td><td class="nowrap"><code>TC-03–07, 28–29</code></td></tr>
    <tr><td><strong>3D Viewer &amp; Resilience</strong></td><td>Initial framing, orbit/zoom/pan/fullscreen/reset, visual highlight, Restore Full Body, manifest-only hit testing, unmapped mesh rejection, loading progress, error/retry, WebGL2 unavailable fallback</td><td class="nowrap"><code>TC-08–10, 30–31</code></td></tr>
    <tr><td><strong>Component Controls</strong></td><td>Per-component hide/show, visibility-group isolation &amp; restore, opacity (<code>10–100%</code>, step <code>&lt;= 10%</code>), multi-mesh atomic ops, disabled controls + tooltip reasons on text-only &amp; fused meshes</td><td class="nowrap"><code>TC-11–13, 32</code></td></tr>
    <tr><td><strong>Organ Study &amp; Tours</strong></td><td><code>"Study this organ"</code> entry points, 13 fixed sections (§6.2), linked mapped vs. text-only chips, one-action preset apply/revert, unscored 8-step tour &amp; state restore, coverage math (<code>8/13 = 62%</code>)</td><td class="nowrap"><code>TC-14–18</code></td></tr>
    <tr><td><strong>Personal Data &amp; Governance</strong></td><td><code>/users/me/*</code> IDOR prevention, <code>5,000</code>-char &amp; plain-text/XSS validation, PII banner, Surgical Anatomy metadata, incompatible model-version 3D gating, Draft→Published→Retired lifecycle &amp; <code>AuditEvent</code></td><td class="nowrap"><code>TC-19–21, 33</code></td></tr>
    <tr><td><strong>3D Asset Ingestion QA</strong></td><td>Provenance/checksums (<code>ASSET-001</code>), licensing/attribution (<code>002/003</code>), geometry/laterality QA (<code>004</code>), manifest mapping &amp; validation (<code>005–007</code>), Meshopt optimization parity (<code>008/009</code>), version pinning (<code>010</code>)</td><td class="nowrap"><code>TC-34</code></td></tr>
    <tr><td><strong>Non-Functional Quality</strong></td><td>Load/sync SLAs (<code>NFR-001–003</code>), <code>&gt;= 30 FPS</code> &amp; GPU disposal (<code>NFR-004</code>, <code>R-08</code>), WCAG 2.2 AA &amp; keyboard (<code>NFR-006</code>), OWASP/security (<code>NFR-007</code>), log redaction (<code>NFR-011</code>), browsers, responsive, backup/CDN, i18n</td><td class="nowrap"><code>TC-22, 23, 35–41</code></td></tr>
    <tr><td><strong>Compliance &amp; UAT</strong></td><td>Zero out-of-scope features (<code>§2.2</code>), persistent educational notices (<code>AC-13</code>), Clinical Reviewer accuracy audit, guided UAT with 3–5 users (<code>Gates A–E</code>)</td><td class="nowrap"><code>TC-24, 42</code></td></tr>
  </tbody>
</table>

<div class="two-col">
  <div class="callout callout-rose" style="margin:0">
    <div class="callout-title">2.3 Out-of-Scope Boundary (SRS §2.2 — Verified Absent)</div>
    Tests explicitly verify the <strong>complete absence</strong> of: surgical simulation/rehearsal/scoring; tissue cutting, suturing, cautery, bleeding, or deformable tissue; instrument/haptic/OR integration; MRI/CT/ultrasound/DICOM upload; patient-specific models, EHR, or PACS; AI diagnosis; intraoperative navigation; and live multi-user 3D sessions. The dev-only route <code>/dev/gpu-spike</code> is gated by <code>import.meta.env.DEV</code> and verified absent from production builds (<code>TC-24</code>).
  </div>
  <div class="callout callout-teal" style="margin:0">
    <div class="callout-title">2.4 Asset-Dependent Capability Rule (SRS §2.4 &amp; §7.3)</div>
    The validated asset <code>open-anatomy-3d-male v0.1.0-pv2</code> maps <strong>28 whole-organ structures</strong> across <strong>18 visibility groups</strong>. Sub-organ vessels, lobes, ducts, and plexuses (e.g., <em>hepatic portal vein</em>, <em>hepatic arteries</em>, <em>biliary tree</em>) are intentionally <strong>text-only</strong>. Component controls on mapped organs are verified in <code>TC-11</code>/<code>12</code>; text-only &amp; fused-mesh controls must stay disabled with reason <code>"Not separately modelled in this asset"</code> (<code>TC-13</code>).
  </div>
</div>

<!-- ============================= SECTION 03 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 03</div>
  <div class="section-bar"></div>
  <h1>Test Strategy, Levels &amp; Approach</h1>
  <p class="section-lead">Risk-based, feature-slice testing progression combining automated CI gates, 3D visual verification, and quantitative NFR benchmarking.</p>
</div>

<h2>3.1 Phased Feature-Slice Overlapping Strategy</h2>
<p>Testing advances bottom-up across eight complementary levels. To satisfy rigorous quality gating while completing cleanly inside the seven-working-day schedule (resolving the rigid waterfall vs. overlap tension in v1.0), <strong>level gates operate per feature slice and build</strong>:</p>
<ul>
  <li><strong>Hard CI Build Gate:</strong> Automated Unit tests (<code>pytest</code> with <code>&gt;= 80%</code> backend coverage + <code>Vitest</code>) and static checks (<code>ruff</code>, <code>tsc</code>, <code>eslint</code> with <code>jsx-a11y</code>) must pass 100% before any release candidate deploys to staging.</li>
  <li><strong>Controlled 1-Day Overlap:</strong> Once a feature slice clears Unit and API Contract checks, System (<code>TC-01</code>–<code>34</code>), 3D/Visual, and Non-Functional execution tracks overlap by one working day.</li>
  <li><strong>Priority-First Sequencing:</strong> High-priority cases execute first at every level so all critical defects surface by <strong>Wednesday 2 December 2026</strong>, reserving Thursday–Friday for UAT, defect verification, and full regression.</li>
</ul>

<div class="diagram-card">
  ${PYRAMID_SVG}
  <div class="diagram-caption">Figure 3.1 — PreOp Vision 8-Level Testing Pyramid, Verification Tools &amp; Continuous Regression Spine.</div>
</div>

<h2>3.2 Test Levels &amp; Tooling Matrix</h2>
<table>
  <thead>
    <tr><th style="width:15%">Level</th><th style="width:31%">What Is Tested</th><th style="width:25%">Approach &amp; Gate</th><th style="width:29%">Actual Project Tools</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>1. Unit</strong></td><td>Django models, services, validators, RBAC, log filters; React components, Zustand stores, <code>ModelAssetAdapter</code>, capabilities, coverage, GPU tiering</td><td>Automated TDD on every PR; <code>&gt;= 80%</code> backend line coverage (<code>fail_under = 80</code>)</td><td><code>pytest 9.1.1</code>, <code>pytest-django</code>, <code>pytest-cov</code>, <code>factory-boy</code>, <code>ruff</code>; <code>Vitest 5.1.0</code>, RTL, <code>jsdom</code>, <code>tsc</code>, <code>eslint</code></td></tr>
    <tr><td><strong>2. Integration &amp; Contract</strong></td><td>All <code>/api/v1/*</code> endpoints, DB constraints, OpenAPI 3.0 parity, frontend Zod/MSW contracts, viewer ↔ panel ↔ tree ↔ guide ↔ notch sync</td><td>Automated DRF API suite + Vitest/MSW contract tests + live staging verification</td><td><code>pytest + DRF APIClient</code>, <code>Vitest + MSW 3.0.4 + Zod 4</code>, OpenAPI validator</td></tr>
    <tr><td><strong>3. Asset &amp; Gov QA</strong></td><td>Provenance, licenses, SHA-256 integrity, Blender visual QA, GLB node-to-manifest parity, Meshopt compression, Draft→Published→Retired &amp; audit logs</td><td>Automated asset tests + manual Blender &amp; governance checklist (<code>100%</code> <code>ASSET-001</code>–<code>010</code>)</td><td><code>register_open_anatomy_model</code>, <code>prepare-open-anatomy.mjs</code>, Blender, <code>pytest</code> asset suite</td></tr>
    <tr><td><strong>4. System (Functional)</strong></td><td>End-to-end user journeys across all 12+2 pages (<code>TC-01</code>–<code>34</code>), lockout, search, study profiles, presets, tours, notes, negative failure injection</td><td>Automated Playwright E2E (mock &amp; <code>E2E_LIVE_BACKEND=1</code>) + scripted manual &amp; exploratory charters</td><td><code>Playwright 1.65.0</code>, structured Test Case Execution Sheet</td></tr>
    <tr><td><strong>5. 3D &amp; Visual</strong></td><td>Default framing, selection highlight clarity, hide/isolate/restore, opacity sorting, preset &amp; tour camera steps, responsive layout checks</td><td>Playwright screenshot diffs against approved reference renders + manual GPU visual QA</td><td>Playwright screenshots, Chrome DevTools Rendering &amp; WebGL tools</td></tr>
    <tr><td><strong>6. Non-Functional</strong></td><td>TTI <code>&lt;= 3 s</code>, model load <code>&lt;= 10 s</code>, sync <code>&lt;= 300 ms</code>, <code>&gt;= 30 FPS</code> &amp; GPU disposal (<code>R-08</code>), WCAG 2.2 AA, OWASP, exact 8 browsers, responsive, backup, i18n</td><td>Quantitative benchmarking against SRS §10 budgets + automated/manual audits</td><td>Lighthouse, Chrome Perf/Memory, <code>axe DevTools</code>, OWASP ZAP, Playwright matrix, <code>pg_dump/pg_restore</code></td></tr>
    <tr><td><strong>7. Acceptance (UAT)</strong></td><td>8-step organ study journey from learner &amp; clinician viewpoints; clinical review of terminology, laterality, relations &amp; disclaimers</td><td>Guided sessions with 3–5 representative users + Clinical Reviewer sign-off (<code>TC-42</code>)</td><td>UAT task scripts, clinical checklist, feedback forms, GitHub Issues</td></tr>
    <tr><td><strong>8. Regression</strong></td><td>All automated unit, API, and E2E suites plus targeted manual smoke after every defect fix and nightly</td><td>CI pipeline on every push + nightly schedule <em>(requires upgrading legacy <code>django.yml</code> per App. B)</em></td><td>GitHub Actions CI, Playwright smoke suite</td></tr>
  </tbody>
</table>

<h2>3.3 Test Design Techniques &amp; Automated Baseline Inventory</h2>
<p>Test cases systematically apply six black-box and white-box design techniques: <strong>Equivalence Partitioning</strong> (published/draft/retired; mapped/text-only/fused), <strong>Boundary Value Analysis</strong> (4 vs. 5 failed logins; opacity 10–100% step 10%; notes 5,000 vs. 5,001 chars; viewports 1280/1279/768/767/375 px), <strong>State Transition Testing</strong> (Content Lifecycle, <code>GuidedTourRunner</code>, Viewer Load), <strong>Decision Tables</strong> (6-actor RBAC matrix &amp; capability gating), <strong>Negative / Fault Injection</strong> (IDOR, XSS, network abort, unmapped mesh, disabled WebGL2), and <strong>Session-Based Exploratory Testing</strong> (45-min charters).</p>

<div class="kpi-strip cols-4">
  <div class="kpi-card"><div class="kpi-val">27</div><div class="kpi-lbl">Backend Unit (pytest)</div></div>
  <div class="kpi-card"><div class="kpi-val">35</div><div class="kpi-lbl">Backend Integration API</div></div>
  <div class="kpi-card"><div class="kpi-val">92</div><div class="kpi-lbl">Frontend Prod (Vitest)</div></div>
  <div class="kpi-card"><div class="kpi-val">4 × 3</div><div class="kpi-lbl">Playwright E2E × Browsers</div></div>
</div>
<p class="muted" style="font-size:8pt;margin-top:-4px"><strong>Baseline Note:</strong> The repository already contains <strong>158 production automated tests</strong> across 16 backend files (62 <code>pytest</code> tests), 18 frontend production files (92 <code>Vitest</code> tests; 2 additional dev-only spike tests excluded from production scope), and <code>frontend/e2e/journey.spec.ts</code> (4 tests configured across Chromium, Firefox, and WebKit).</p>

<!-- ============================= SECTION 04 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 04</div>
  <div class="section-bar"></div>
  <h1>Test Environment, Browser Matrix, Hardware &amp; Test Data</h1>
  <p class="section-lead">Isolated staging infrastructure, exact SRS §3.3 browser versions, hardware/GPU tiers, network benchmarks, and deterministic seed data.</p>
</div>

<h2>4.1 Dedicated Staging Server Configuration</h2>
<p>All test execution runs on a dedicated HTTPS staging environment that mirrors production architecture—never on live data:</p>
<ul>
  <li><strong>Backend &amp; Database:</strong> Python 3.12, Django 5.2 + DRF + SimpleJWT, PostgreSQL 16 test database reset and seeded fresh before every full test cycle via <code>manage.py migrate &amp;&amp; manage.py seed_preop_data</code>.</li>
  <li><strong>Frontend &amp; Asset Delivery:</strong> Production Vite build (<code>npm run build</code>, <code>DEV=false</code>, MSW and <code>/dev/gpu-spike</code> stripped) over HTTPS; GLB models served directly from static/CDN origin—never streamed via Django workers (<code>SRS §8.2</code>, <code>NFR-013</code>).</li>
  <li><strong>Mock vs. Live Modes:</strong> <code>npm run dev:mock</code> (MSW 3.0.4) supports rapid isolated frontend unit/contract checks; all system release sign-off tests run against the live Django API (<code>E2E_LIVE_BACKEND=1</code>).</li>
</ul>

<h2>4.2 Exact Supported Browser &amp; WebGL2 Matrix (SRS §3.3)</h2>
<p>Fulfilling SRS §3.3 (<em>"Exact versions are listed in the release test plan"</em>), the November 2026 release matrix covers the exact latest two stable desktop releases per browser family plus explicit negative baselines:</p>
<table>
  <thead>
    <tr><th style="width:19%">Browser Family</th><th style="width:24%">Exact Target Versions</th><th style="width:20%">OS Platforms</th><th style="width:12%">WebGL2</th><th style="width:25%">Execution Mode</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Google Chrome</strong></td><td><strong>155</strong>, <strong>156</strong> <em>(verified engine: 156.0.8078.4)</em></td><td>Windows 11, Linux, macOS</td><td>Required</td><td>Playwright Chromium + Manual</td></tr>
    <tr><td><strong>Microsoft Edge</strong></td><td><strong>155</strong>, <strong>156</strong></td><td>Windows 11</td><td>Required</td><td>Manual + Chromium channel</td></tr>
    <tr><td><strong>Mozilla Firefox</strong></td><td><strong>154</strong>, <strong>155</strong></td><td>Windows 11, Linux, macOS</td><td>Required</td><td>Playwright Firefox + Manual</td></tr>
    <tr><td><strong>Apple Safari</strong></td><td><strong>26.0</strong>, <strong>26.1</strong></td><td>macOS Sequoia / Tahoe</td><td>Required</td><td>Playwright WebKit + Manual macOS</td></tr>
    <tr><td><strong>Negative Checks</strong></td><td>Internet Explorer; Chromium <code>--disable-webgl2</code></td><td>Windows / Linux</td><td>Absent</td><td>Unsupported fallback check (<code>TC-31</code>)</td></tr>
  </tbody>
</table>

<h2>4.3 Reference Hardware, GPU Tiers &amp; Network Profiles (SRS §4.3, §10, D-07)</h2>
<table>
  <thead>
    <tr><th style="width:18%">Device Tier</th><th style="width:18%">Viewport / Res</th><th style="width:28%">Hardware &amp; GPU Baseline</th><th style="width:11%">DPR Cap</th><th style="width:25%">Verification Focus</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Reference Desktop</strong></td><td><code>1920×1080</code> (<code>&gt;= 1280px</code>)</td><td>6-core CPU, 16 GB RAM, Discrete GPU (RTX 3060 / RX 6600 — <code>high</code> tier)</td><td><code>1.75</code></td><td><code>NFR-001..004</code> SLAs, 60 FPS goal, 3-column layout, visual baselines</td></tr>
    <tr><td><strong>Minimum Laptop</strong></td><td><code>1440×900</code> / <code>1366×768</code></td><td>4-core CPU, 8 GB RAM, Integrated GPU (Intel UHD 620 <code>low</code>; Iris Xe / Apple M2 <code>balanced</code>)</td><td><code>1.0</code> / <code>1.35</code></td><td><code>gpuProfile</code> DPR capping, low-GPU risk (<code>R-03</code>), smooth orbit/opacity</td></tr>
    <tr><td><strong>Tablet</strong></td><td><code>1024×768</code> (<code>768–1279px</code>)</td><td>Tablet / emulated touch viewport</td><td>Capped</td><td>Collapsible drawers (<code>§4.3</code>), touch orbit &amp; pinch zoom</td></tr>
    <tr><td><strong>Mobile Phone</strong></td><td><code>375×812</code> (<code>&lt; 768px</code>)</td><td>Mobile browser / Playwright mobile</td><td>Capped</td><td>Single-column viewer + drawers/tabs, zero horizontal scroll (<code>TC-22</code>)</td></tr>
  </tbody>
</table>
<p><strong>Network Profiles:</strong> (1) <strong>50 Mbps / 20 ms RTT</strong> benchmark profile for <code>NFR-001</code> (<code>&lt;= 3 s</code> shell TTI) &amp; <code>NFR-002</code> (<code>&lt;= 10 s</code> p95 model load); (2) <strong>Slow 3G</strong> (400 kbps / 400 ms RTT) for loading progress (<code>FR-027</code>); (3) <strong>Mid-Load Abort / Offline</strong> for failure retry &amp; context preservation (<code>FR-028</code>, <code>TC-10</code>).</p>

<div class="page-break"></div>
<h2>4.4 Deterministic Test Data Specification (<code>seed_preop_data</code>)</h2>
<p>All staging data is seeded idempotently with <strong>zero real patient data</strong> (<code>NFR-008</code>):</p>
<table>
  <thead>
    <tr><th style="width:21%">Dataset Category</th><th style="width:79%">Seeded Staging Contents &amp; Purpose</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>7 Test Accounts (All 5 Roles)</strong></td><td><code>learner@preop.local</code> (fresh learner, zero history); <code>learner@example.org</code> (demo learner with Liver <code>8/13 = 62%</code> v2 progress, bookmarks, notes, 7-day time); <code>learner.progress@preop.local</code> (multi-organ progress); <code>clinician@preop.local</code> (Clinician); <code>educator@preop.local</code> (linked to learners for coverage view only); <code>content.admin@preop.local</code> (Content Admin); <code>system.admin@preop.local</code> (System Admin). Staging passwords stored strictly in environment config.</td></tr>
    <tr><td><strong>Anatomy Catalogue</strong></td><td>6 published body systems (<code>cardiovascular</code>, <code>respiratory</code>, <code>digestive</code>, <code>urinary</code>, <code>nervous</code>, <code>musculoskeletal</code>); <strong>65 structures</strong> (<strong>63 published</strong>, <strong>1 draft</strong>, <strong>1 retired</strong>); approved synonyms (<code>"portal vein"</code> → <code>hepatic-portal-vein</code>, <code>"hepar"</code> → <code>liver</code>), relations &amp; glossary terms.</td></tr>
    <tr><td><strong>3D Assets &amp; Negative Fixtures</strong></td><td><code>open-anatomy-3d-male v0.1.0-pv2</code> (CC BY 4.0, <strong>8.55 MB</strong>, SHA-256 <code>80b210fa…</code>, <strong>28 mapped structures</strong>, <strong>18 visibility groups</strong>); <code>fused_body_ref v1.1.0</code> (fused-mesh view-only asset for <code>TC-13</code>); broken manifest &amp; missing-license fixtures for <code>TC-34</code>.</td></tr>
    <tr><td><strong>Study Profiles &amp; Tours</strong></td><td><strong>7 published profiles:</strong> Liver (complete 13 sections, 8 presets including <code>Porta hepatis region</code>, 9 layers [5 mapped, 4 text-only], v2 studied vs. v3 published), Right kidney (deliberate empty sections for <code>FR-012</code>/<code>TC-07</code>), Heart, Stomach, Left lung, Gallbladder, Pancreas + incompatible model-version fixture (<code>TC-21</code>). <strong>3 unscored tours:</strong> Liver (8 steps), Kidney (7 steps), Pancreas (9 steps).</td></tr>
  </tbody>
</table>

<div class="callout callout-teal" style="margin-top:10px">
  <div class="callout-title">4.5 Environment Reset, Asset Checksum &amp; Data Hygiene Protocol</div>
  Before every full test pass, QA executes: (1) <code>python manage.py migrate &amp;&amp; python manage.py seed_preop_data</code> to restore the deterministic 65-structure / 7-account PostgreSQL state idempotently; (2) SHA-256 verification of <code>open-anatomy-3d-male-v0.1.0-pv2.glb</code> (<code>80b210faf3…8c100</code>) served from static/CDN storage; and (3) verification that zero real patient records or personally identifiable clinical fields exist in staging fixtures or logs (<code>NFR-008</code>, <code>NFR-011</code>).
</div>

<!-- ============================= SECTION 05 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 05</div>
  <div class="section-bar"></div>
  <h1>Pass/Fail, Entry, Exit, Suspension &amp; Resumption Criteria</h1>
  <p class="section-lead">Objective IEEE 829 / ISO 29119-3 decision gates governing test cycle start, stop-the-line suspension, resumption, and release sign-off.</p>
</div>

<h2>5.1 Test Case Status Definitions</h2>
<p>Every test case in <code>test-case-execution-sheet.csv</code> carries one of five mutually exclusive statuses: <code>Not run</code> (pre-execution baseline), <code>Pass</code> (all steps and assertions met with zero workarounds), <code>Fail</code> (any assertion violated or error raised; requires linked Defect ID), <code>Blocked</code> (cannot execute due to prerequisite defect or outage), or <code>Skipped</code> (deferred with Test Lead approval; prohibited for High-priority cases).</p>

<div class="two-col">
  <div>
    <h2>5.2 Entry Criteria</h2>
    <ol>
      <li>Release candidate deployed cleanly to the HTTPS staging server with pinned Git SHA.</li>
      <li>PostgreSQL staging DB migrated and freshly seeded via <code>seed_preop_data</code>.</li>
      <li><code>open-anatomy-3d-male v0.1.0-pv2</code> (verified SHA-256) and <code>fused_body_ref v1.1.0</code> served from static/CDN origin.</li>
      <li>Upgraded CI pipeline green: <code>pytest</code> (<code>&gt;= 80%</code> backend coverage), <code>Vitest</code> (100% pass), <code>ruff</code>, <code>tsc</code>, and <code>eslint</code> clean.</li>
      <li>Day-1 smoke pass succeeds (<code>/health/</code> 200, login, <code>/explorer</code> loads model cleanly).</li>
    </ol>
  </div>
  <div>
    <h2>5.3 Suspension Criteria (Stop-the-Line)</h2>
    <ol>
      <li>Staging deploy fails smoke test or backend returns persistent <code>HTTP 5xx</code> errors.</li>
      <li>Any <strong>Critical security/privacy defect</strong> occurs (cross-user note leak, RBAC bypass, token/note logged).</li>
      <li>Default 3D model fails to load or crashes WebGL2 on primary browsers, blocking <code>&gt; 20%</code> of High-priority TCs.</li>
      <li>Staging database corruption or asset CDN outage compromises test integrity.</li>
      <li>Any excluded SRS §2.2 feature (simulation, DICOM, patient upload) surfaces in production build.</li>
    </ol>
  </div>
</div>

<div class="callout callout-teal">
  <div class="callout-title">5.4 Resumption Criteria</div>
  Suspended execution resumes only after: (1) root cause is fixed, code-reviewed, and redeployed to staging under a new commit SHA; (2) automated CI unit and API integration suites pass 100% (<code>&gt;= 80%</code> backend coverage); and (3) QA re-executes smoke verification plus the specific blocking test cases and verifies them <strong>Pass</strong>.
</div>

<h2>5.5 Release Exit Criteria &amp; Mandatory Feasibility Gates (SRS §12.2 &amp; §13.1)</h2>
<table>
  <thead>
    <tr><th style="width:26%">Exit Gate Dimension</th><th style="width:44%">Quantitative Release Requirement</th><th style="width:30%">SRS Alignment</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>High-Priority Execution</strong></td><td><code>100%</code> of High-priority test cases (${highCount}/${highCount}) executed and <strong>Passed</strong></td><td>Release gate · All P0/P1 flows</td></tr>
    <tr><td><strong>Overall Pass Rate</strong></td><td><code>&gt;= 95%</code> of all 42 test cases Passed; <code>0</code> untriaged failures</td><td>Full suite completeness</td></tr>
    <tr><td><strong>Defect Gate</strong></td><td><code>0</code> open <strong>Critical</strong> defects; <code>0</code> open <strong>High</strong> defects</td><td>Section 10 SLA enforcement</td></tr>
    <tr><td><strong>Automated Code Coverage</strong></td><td><code>&gt;= 80%</code> backend line coverage (<code>pytest-cov</code>); <code>100%</code> Vitest/Playwright pass</td><td><code>NFR-010</code> · <code>pyproject.toml</code></td></tr>
    <tr><td><strong>Performance &amp; 3D SLAs</strong></td><td>Shell TTI <code>&lt;= 3 s</code>; GLB <code>&lt;= 80 MB</code> &amp; load <code>&lt;= 10 s</code> p95 (50 Mbps); sync <code>&lt;= 300 ms</code> p95; <code>&gt;= 30 FPS</code> at 1080p; zero GPU memory leak</td><td><code>NFR-001</code>–<code>004</code>, <code>R-08</code>, <code>AC-12</code>, <code>Gate D</code></td></tr>
    <tr><td><strong>Accessibility &amp; Matrix</strong></td><td><code>0</code> Critical/Serious <code>axe</code> violations, WCAG 2.2 AA contrast &amp; keyboard flow; all 8 exact browser versions &amp; 3 breakpoints pass</td><td><code>NFR-006</code>, <code>NFR-009</code>, <code>§3.3</code>, <code>§4.3</code>, <code>AC-12</code></td></tr>
    <tr><td><strong>Asset &amp; Scope Integrity</strong></td><td><code>100%</code> <code>ASSET-001</code>–<code>010</code> verified; <code>&gt;= 20</code> mapped structures synced (actual 28); <code>0</code> out-of-scope controls; notices visible</td><td><code>AC-01</code>, <code>AC-02</code>, <code>AC-13</code>, <code>Gate A</code>, <code>Gate B</code></td></tr>
    <tr><td><strong>UAT &amp; Clinical Sign-Off</strong></td><td>Guided UAT with 3–5 users complete; written Clinical Reviewer approval and Product Owner sign-off received</td><td><code>AC-07</code>, <code>Gate C</code>, <code>Gate E</code>, <code>TC-42</code></td></tr>
  </tbody>
</table>

<!-- ============================= SECTION 06 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 06</div>
  <div class="section-bar"></div>
  <h1>Comprehensive Test Case Specification (TC-01–TC-42)</h1>
  <p class="section-lead">Complete 42-case pre-execution specification organized into 8 functional and non-functional groups. All statuses initialized to <code>Not run</code>.</p>
</div>

<div class="kpi-strip cols-4">
  <div class="kpi-card"><div class="kpi-val">${tcRows.length}</div><div class="kpi-lbl">Total Test Cases</div></div>
  <div class="kpi-card"><div class="kpi-val" style="color:#991b1b">${highCount}</div><div class="kpi-lbl">High Priority</div></div>
  <div class="kpi-card"><div class="kpi-val" style="color:#92400e">${medCount}</div><div class="kpi-lbl">Medium Priority</div></div>
  <div class="kpi-card"><div class="kpi-val" style="color:#475569">${lowCount}</div><div class="kpi-lbl">Low Priority</div></div>
</div>

<div class="callout callout-teal">
  <div class="callout-title">ID Continuity &amp; Asset-Accuracy Upgrades from v1.0</div>
  Core IDs <code>TC-01</code>–<code>TC-24</code> remain 100% compatible with existing automated test annotations in <code>backend/tests/</code> and <code>frontend/src/</code>. Two factual discrepancies from v1.0 are corrected: <code>TC-11</code> targets mapped <strong>Gallbladder</strong> and <strong>Liver</strong> (because <em>hepatic portal vein</em> is text-only in <code>open-anatomy-3d-male v0.1.0-pv2</code> and is verified as disabled in <code>TC-13</code>), and <code>TC-16</code> uses the exact authored preset label <strong><code>Porta hepatis region</code></strong> (key <code>liver-portal-triad</code>). <code>TC-25</code>–<code>TC-42</code> close every remaining FR, ASSET, RBAC, Governance, and NFR requirement gap.
</div>

${renderGroupedTestCases(tcRows)}

<!-- ============================= SECTION 07 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 07</div>
  <div class="section-bar"></div>
  <h1>Requirement Traceability Matrix (RTM)</h1>
  <p class="section-lead">100% bi-directional traceability linking every SRS v2.0 requirement, acceptance criterion, and feasibility gate to explicit test cases and automated suites.</p>
</div>

<div class="kpi-strip cols-5">
  <div class="kpi-card"><div class="kpi-val">47 / 47</div><div class="kpi-lbl">Functional (100%)</div></div>
  <div class="kpi-card"><div class="kpi-val">10 / 10</div><div class="kpi-lbl">Asset Rules (100%)</div></div>
  <div class="kpi-card"><div class="kpi-val">14 / 14</div><div class="kpi-lbl">Non-Func (100%)</div></div>
  <div class="kpi-card"><div class="kpi-val">14 / 14</div><div class="kpi-lbl">Accept. Crit (100%)</div></div>
  <div class="kpi-card"><div class="kpi-val">5 / 5</div><div class="kpi-lbl">Feas. Gates (100%)</div></div>
</div>

${renderRtmTable('7.1 Functional Requirements (FR-001 through FR-047)', frRows)}
${renderRtmTable('7.2 Asset Ingestion Requirements (ASSET-001 through ASSET-010)', assetRows)}
${renderRtmTable('7.3 Non-Functional Requirements (NFR-001 through NFR-014)', nfrRows)}
${renderRtmTable('7.4 Release Acceptance Criteria (AC-01–AC-14) & Mandatory Feasibility Gates (A–E)', acGateRows)}

<!-- ============================= SECTION 08 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 08</div>
  <div class="section-bar"></div>
  <h1>Test Schedule &amp; Milestones</h1>
  <p class="section-lead">Consistent seven-working-day execution schedule from Thursday 26 November to Friday 4 December 2026 with priority-first risk burn-down.</p>
</div>

<div class="diagram-card">
  ${GANTT_SVG}
  <div class="diagram-caption">Figure 8.1 — PreOp Vision 7-Working-Day Test Schedule (Thu 26 Nov – Fri 4 Dec 2026; Weekend Shaded; Nightly CI Regression).</div>
</div>

<h2>8.1 Day-by-Day Execution Plan &amp; Milestones</h2>
<table>
  <thead>
    <tr><th style="width:10%">Day</th><th style="width:15%">Date</th><th style="width:48%">Planned Execution Activities &amp; Test Case Scope</th><th style="width:27%">Key Gate / Deliverable</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Day 1</strong></td><td class="nowrap">Thu 26 Nov 2026</td><td>Upgrade CI workflow, deploy &amp; seed staging DB, execute smoke test, run automated Unit suites (<code>pytest</code> + <code>Vitest</code>) &amp; Asset QA (<code>TC-34</code>)</td><td>Staging Entry Gate met; Unit &amp; Smoke green</td></tr>
    <tr><td><strong>Day 2</strong></td><td class="nowrap">Fri 27 Nov 2026</td><td>Verify <code>&gt;= 80%</code> backend coverage; start Integration, Auth/Lockout, RBAC &amp; Governance API suite (<code>TC-01</code>–<code>06</code>, <code>19</code>, <code>25</code>–<code>26</code>, <code>33</code>)</td><td>Coverage gate passed; Auth &amp; RBAC verified</td></tr>
    <tr><td class="muted"><em>Weekend</em></td><td class="nowrap muted"><em>Sat 28 – Sun 29 Nov</em></td><td class="muted"><em>No manual test execution — automated nightly CI regression runs only</em></td><td class="muted">—</td></tr>
    <tr><td><strong>Day 3</strong></td><td class="nowrap">Mon 30 Nov 2026</td><td>Finish API/Contract checks; deliver clinical content pack to Clinical Reviewer; launch High-priority System tests (<code>TC-01</code>–<code>17</code>, <code>24</code>)</td><td>API contract green; clinical review package sent</td></tr>
    <tr><td><strong>Day 4</strong></td><td class="nowrap">Tue 1 Dec 2026</td><td>Execute full System functional &amp; negative suite (<code>TC-01</code>–<code>21</code>, <code>24</code>–<code>34</code>) across all 12+2 pages; daily defect triage &amp; dev fixes</td><td>Core functional defects triaged within SLA</td></tr>
    <tr><td><strong>Day 5</strong></td><td class="nowrap">Wed 2 Dec 2026</td><td>Complete System tests + 3D/Visual render baselines (<code>TC-08</code>–<code>17</code>, <code>30</code>, <code>32</code>); start responsive &amp; cross-browser matrix (<code>TC-22</code>, <code>23</code>)</td><td><strong>Milestone:</strong> 100% High-priority results in</td></tr>
    <tr><td><strong>Day 6</strong></td><td class="nowrap">Thu 3 Dec 2026</td><td>Execute Non-Functional suite (<code>TC-22</code>, <code>23</code>, <code>31</code>, <code>35</code>–<code>41</code>: Perf/FPS/Memory, axe WCAG, OWASP ZAP, Backup drill); start UAT (<code>TC-42</code>) &amp; retests</td><td>All SRS §10 NFR budgets benchmarked</td></tr>
    <tr><td><strong>Day 7</strong></td><td class="nowrap">Fri 4 Dec 2026</td><td>Finish UAT &amp; Clinical Reviewer sign-off (<code>TC-42</code>), run full Regression &amp; final smoke pass, verify Exit Criteria, publish Final Report</td><td><strong>Final Milestone:</strong> Test Summary Report due</td></tr>
  </tbody>
</table>

<!-- ============================= SECTION 09 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 09</div>
  <div class="section-bar"></div>
  <h1>Roles, Responsibilities &amp; Communication</h1>
  <p class="section-lead">Clear accountability across engineering, QA, clinical governance, and representative UAT participants.</p>
</div>

<h2>9.1 RACI Responsibility Matrix</h2>
<p class="muted" style="font-size:8pt;margin-bottom:5px"><strong>R</strong> = Responsible · <strong>A</strong> = Accountable · <strong>C</strong> = Consulted · <strong>I</strong> = Informed</p>
<table>
  <thead>
    <tr>
      <th style="width:31%">Testing Activity</th>
      <th class="center">Test Lead</th>
      <th class="center">Backend Dev</th>
      <th class="center">FE / 3D Dev</th>
      <th class="center">QA Testers</th>
      <th class="center">Clinical Rev.</th>
      <th class="center">UAT (3–5)</th>
      <th class="center">Product Owner</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>Test plan, schedule &amp; daily status</td><td class="center"><strong>R / A</strong></td><td class="center">C</td><td class="center">C</td><td class="center">C</td><td class="center">I</td><td class="center">I</td><td class="center">I</td></tr>
    <tr><td>CI pipeline, unit &amp; API test maintenance</td><td class="center">C</td><td class="center"><strong>R / A</strong></td><td class="center"><strong>R / A</strong></td><td class="center">I</td><td class="center">I</td><td class="center">I</td><td class="center">I</td></tr>
    <tr><td>System, 3D, cross-browser &amp; regression</td><td class="center">A</td><td class="center">C</td><td class="center">C</td><td class="center"><strong>R</strong></td><td class="center">I</td><td class="center">I</td><td class="center">I</td></tr>
    <tr><td>Asset ingestion &amp; manifest QA (<code>TC-34</code>)</td><td class="center">A</td><td class="center">R</td><td class="center">R</td><td class="center">R</td><td class="center">C</td><td class="center">I</td><td class="center">I</td></tr>
    <tr><td>Performance, security &amp; WCAG audits</td><td class="center">A</td><td class="center">R</td><td class="center">R</td><td class="center"><strong>R</strong></td><td class="center">I</td><td class="center">I</td><td class="center">I</td></tr>
    <tr><td>Clinical content &amp; disclaimer QA (<code>Gate C</code>)</td><td class="center">I</td><td class="center">I</td><td class="center">I</td><td class="center">C</td><td class="center"><strong>R / A</strong></td><td class="center">I</td><td class="center">C</td></tr>
    <tr><td>Guided UAT study journey (<code>TC-42</code>)</td><td class="center">A</td><td class="center">I</td><td class="center">I</td><td class="center">C</td><td class="center">C</td><td class="center"><strong>R</strong></td><td class="center">C</td></tr>
    <tr><td>Defect triage &amp; release exit sign-off</td><td class="center"><strong>R</strong></td><td class="center">C</td><td class="center">C</td><td class="center">C</td><td class="center">C</td><td class="center">I</td><td class="center"><strong>A</strong></td></tr>
  </tbody>
</table>

<h2>9.2 Staffing Prerequisites &amp; Communication Cadence</h2>
<ul>
  <li><strong>Technical &amp; Clinical Readiness:</strong> QA testers must be fluent in Playwright traces, Chrome Performance/Memory/WebGL2 DevTools, <code>axe DevTools</code> (WCAG 2.2 AA), and OWASP ZAP API scanning. The appointed Clinical Reviewer must hold medical/anatomy credentials sufficient to validate terminology, laterality, relations, and surgical-note disclaimers.</li>
  <li><strong>Daily 09:30 QA/Dev Triage Stand-Up (15 min):</strong> Review overnight CI runs, High-priority execution burn-down, Critical/High defect ETAs, and staging blockers.</li>
  <li><strong>Daily 17:00 Status Update:</strong> Distributed by the Test Lead to all stakeholders reporting Executed / Passed / Failed / Blocked counts, open defects by Severity, and exit-gate trajectory.</li>
</ul>

<!-- ============================= SECTION 10 ============================= -->
<div class="section-head" style="margin-top:16px">
  <div class="section-eyebrow">SECTION 10</div>
  <div class="section-bar"></div>
  <h1>Defect Management, Triage &amp; Quality Metrics</h1>
  <p class="section-lead">Standardized defect lifecycle, mandatory report schema, Severity vs. Priority SLAs, and quantitative test KPIs.</p>
</div>

<div class="diagram-card">
  ${DEFECT_SVG}
  <div class="diagram-caption">Figure 10.1 — PreOp Vision Defect Lifecycle State Machine &amp; QA Verification Gate.</div>
</div>

<h2>10.1 Mandatory Defect Report Schema</h2>
<p>Every defect logged in GitHub Issues (and mirrored in <code>docs/testing/defect-log-template.csv</code>) must include: unique <strong>Defect ID</strong>, concise summary, linked <strong><code>TC-xx</code></strong> and <strong>SRS Req ID</strong>, <strong>Severity</strong> &amp; <strong>Priority</strong>, exact <strong>Environment</strong> (OS, browser version, GPU tier, viewport), <strong>Commit SHA</strong>, numbered reproduction steps, <strong>Expected vs. Actual</strong> result, and evidence (screenshot, Playwright trace, or redacted console/network log—never containing passwords, JWTs, or note text).</p>

<h2>10.2 Severity vs. Priority Matrix &amp; Fix SLAs</h2>
<p><strong>Severity</strong> captures technical or clinical impact; <strong>Priority</strong> governs developer scheduling urgency:</p>
<table>
  <thead>
    <tr><th style="width:12%">Severity</th><th style="width:52%">Definition &amp; PreOp Vision Examples</th><th style="width:16%">Default Priority</th><th style="width:20%">Target Fix SLA</th></tr>
  </thead>
  <tbody>
    <tr><td><span class="badge badge-high">Critical</span></td><td>Crash, cross-user data leak (notes/bookmarks visible to another user), RBAC bypass, wrong <code>anatomy_id</code> assigned to a 3D mesh, excluded simulation/patient-upload control present, default model fails to load</td><td><code>P0 — Immediate</code></td><td><strong>Same day</strong> (triage <code>&lt;= 4 h</code>)</td></tr>
    <tr><td><span class="badge badge-high" style="background:#ffedd5;color:#9a3412">High</span></td><td>Core feature broken without workaround: selection out of sync, preset or tour fails to revert state, 5-attempt lockout broken, fails <code>&lt; 30 FPS</code> or <code>&gt; 300 ms</code> sync SLA</td><td><code>P1 — High</code></td><td><strong>&lt;= 2 working days</strong></td></tr>
    <tr><td><span class="badge badge-med">Medium</span></td><td>Feature works with documented workaround, wrong fallback/tooltip message, non-blocking responsive defect, minor WCAG warning</td><td><code>P2 — Normal</code></td><td><strong>Within the 7-day cycle</strong></td></tr>
    <tr><td><span class="badge badge-low">Low</span></td><td>Cosmetic spacing/alignment, non-clinical copy typo, minor visual polish</td><td><code>P3 — Low</code></td><td><strong>Before release if time allows</strong></td></tr>
  </tbody>
</table>

<h2>10.3 Test Quality Metrics &amp; Reporting KPIs</h2>
<table>
  <thead>
    <tr><th style="width:24%">Metric / KPI</th><th style="width:48%">Formula / Measurement Method</th><th style="width:28%">Release Target</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Requirement Coverage</strong></td><td><code>(Requirements mapped to &gt;= 1 TC / 90 total SRS items) × 100</code></td><td><code>100%</code> (Verified at build time)</td></tr>
    <tr><td><strong>Test Execution Rate</strong></td><td><code>(Executed TCs / 42 Planned TCs) × 100</code></td><td><code>100%</code> High · <code>&gt;= 95%</code> overall</td></tr>
    <tr><td><strong>Test Pass Rate</strong></td><td><code>(Passed TCs / Executed TCs) × 100</code></td><td><code>100%</code> High · <code>&gt;= 95%</code> overall</td></tr>
    <tr><td><strong>Backend Line Coverage</strong></td><td><code>pytest --cov=apps</code> measured across all 7 backend apps</td><td><code>&gt;= 80%</code> (<code>fail_under = 80</code>)</td></tr>
    <tr><td><strong>Defect Density</strong></td><td><code>Confirmed Defects / Application Module (or 1,000 LOC)</code></td><td>Tracked per module for hotspots</td></tr>
    <tr><td><strong>Defect Reopen Rate</strong></td><td><code>(Reopened Defects / Total Fixed Defects) × 100</code></td><td><code>&lt; 10%</code></td></tr>
    <tr><td><strong>UAT Defect Leakage</strong></td><td><code>(Critical/High Defects found in UAT / Total Critical/High Defects) × 100</code></td><td><code>&lt; 5%</code></td></tr>
  </tbody>
</table>

<!-- ============================= SECTION 11 & 12 ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">SECTION 11</div>
  <div class="section-bar"></div>
  <h1>Risk Management &amp; Mitigation Plan</h1>
  <p class="section-lead">Unified register uniting SRS §15.1 product risks (<code>R-01</code>–<code>R-10</code>) with operational QA execution risks (<code>TR-01</code>–<code>TR-06</code>).</p>
</div>

<table>
  <thead>
    <tr><th style="width:9%">ID</th><th style="width:26%">Risk Description</th><th style="width:11%">Likelihood</th><th style="width:10%">Impact</th><th style="width:31%">Mitigation &amp; Contingency Plan</th><th style="width:13%">Owner</th></tr>
  </thead>
  <tbody>
    <tr><td><code>R-01</code></td><td>3D assets lack segmented fine vessels/nerves or arrive fused</td><td>High <em>(Known)</em></td><td><span class="badge badge-high">High</span></td><td>Manifest declares exact 28 mapped whole organs; unmapped parts strictly disabled with reason (<code>TC-13</code>, <code>15</code>); never fake controls</td><td>FE / Content Admin</td></tr>
    <tr><td><code>R-02</code></td><td>Incorrect anatomical names, laterality, or mesh-to-ID mappings</td><td>Medium</td><td><span class="badge badge-high">Critical</span></td><td>Automated GLB node parity check (<code>test_register_open_anatomy.py</code>) + Clinical Reviewer audit (<code>TC-34</code>, <code>42</code>)</td><td>Clinical / QA</td></tr>
    <tr><td><code>R-03</code></td><td>Low-end integrated GPUs render <code>&lt; 30 FPS</code> or slow load</td><td>Medium</td><td><span class="badge badge-high">High</span></td><td>Test early on <code>low</code>-tier iGPU laptop; verify <code>gpuProfile</code> DPR cap (<code>1.0</code>) and 8.55 MB Meshopt GLB (<code>TC-35</code>, <code>36</code>)</td><td>FE / 3D Lead</td></tr>
    <tr><td><code>R-04</code></td><td>Per-component opacity introduces z-sorting artifacts</td><td>Medium</td><td><span class="badge badge-med">Medium</span></td><td>Verify cloned material sorting across 10–100% opacity &amp; preset states against reference renders (<code>TC-12</code>, <code>16</code>, <code>30</code>)</td><td>FE / 3D Lead</td></tr>
    <tr><td class="nowrap"><code>R-05/06</code></td><td>Generic anatomy mistaken for patient-specific surgical plan</td><td>Low</td><td><span class="badge badge-high">Critical</span></td><td>Persistent educational-use notices (<code>AC-13</code>), zero patient/simulation features (<code>TC-24</code>), validated in UAT (<code>TC-42</code>)</td><td>PO / Clinical</td></tr>
    <tr><td><code>R-07</code></td><td>Study profiles/tours drift from immutable model version</td><td>Medium</td><td><span class="badge badge-med">Medium</span></td><td>Immutable <code>(model_id, model_version)</code> pinning (<code>ASSET-010</code>) + graceful 3D disable with readable text (<code>TC-21</code>)</td><td>Backend / Admin</td></tr>
    <tr><td><code>R-08</code></td><td>WebGL GPU memory leak after repeated model swaps</td><td>Medium</td><td><span class="badge badge-high">High</span></td><td>Explicit disposal in <code>ModelAssetAdapter</code> verified via 10× mount/unmount memory stress test (<code>TC-36</code>)</td><td>FE / 3D Lead</td></tr>
    <tr><td><code>R-09</code></td><td>Users enter patient-identifiable data into study notes</td><td>Medium</td><td><span class="badge badge-high">High</span></td><td>Prominent PII editor warning, plain text only, log redaction (<code>TC-20</code>, <code>39</code>), full wipe on account delete (<code>TC-27</code>)</td><td>Backend / FE</td></tr>
    <tr><td><code>R-10</code></td><td>Clinical content authoring exceeds schedule capacity</td><td>Medium</td><td><span class="badge badge-med">Medium</span></td><td>Prioritize launch organs (Liver full 13 sections + 6 profiles); show <code>FR-012</code> fallback on empty sections (<code>TC-07</code>)</td><td>Content Admin / PO</td></tr>
    <tr><td><code>TR-01</code></td><td>Legacy <code>.github/workflows/django.yml</code> (Python 3.7–3.9 stub) fails to run actual test suites</td><td>High <em>(Obs.)</em></td><td><span class="badge badge-high">High</span></td><td>Upgrade CI workflow before Day-1 Entry Gate to run Python 3.12 <code>pytest --cov</code>, Node 20+ <code>vitest</code>, and Playwright</td><td>Backend &amp; FE Leads</td></tr>
    <tr><td><code>TR-02</code></td><td>7-working-day window compresses fix retest buffer</td><td>High</td><td><span class="badge badge-high">High</span></td><td>1-day slice overlap, High-priority cases completed by Wed 2 Dec, nightly automated CI regression</td><td>Test Lead</td></tr>
    <tr><td><code>TR-03</code></td><td>Clinical Reviewer unavailability delays UAT sign-off</td><td>Medium</td><td><span class="badge badge-high">High</span></td><td>Confirm UAT booking before Day 1; deliver clinical review pack no later than Mon 30 Nov</td><td>Test Lead / PO</td></tr>
    <tr><td><code>TR-04</code></td><td>Software WebGL (SwiftShader) causes flaky CI visual runs</td><td>Medium</td><td><span class="badge badge-med">Medium</span></td><td>Single Playwright worker (<code>workers: 1</code>), <code>retries: 2</code> in CI, hardware-GPU manual sign-off for visual baselines</td><td>QA Testers</td></tr>
    <tr><td><code>TR-05</code></td><td>macOS Safari 26.x WebGL2 / viewport layout divergence</td><td>Medium</td><td><span class="badge badge-med">Medium</span></td><td>Run dedicated macOS Safari pass early on Days 5–6 (<code>TC-22</code>, <code>23</code>) rather than final day</td><td>QA Testers</td></tr>
    <tr><td><code>TR-06</code></td><td>Unconfirmed scope on <code>/learn</code> &amp; unbuilt Admin Console UI</td><td>Medium</td><td><span class="badge badge-low">Low</span></td><td>Test <code>/learn</code> per mockup while logging PO confirmation; verify 100% of Admin governance via REST API (<code>TC-26</code>, <code>33</code>, <code>34</code>)</td><td>PO / Test Lead</td></tr>
  </tbody>
</table>

<div class="section-head" style="margin-top:16px">
  <div class="section-eyebrow">SECTION 12</div>
  <div class="section-bar"></div>
  <h1>Test Deliverables &amp; Configuration Management</h1>
</div>

<table>
  <thead>
    <tr><th style="width:25%">Deliverable</th><th style="width:37%">Repository Path / Artifact</th><th style="width:16%">Owner</th><th style="width:22%">Due / Cadence</th></tr>
  </thead>
  <tbody>
    <tr><td><strong>Master Testing Plan (PDF)</strong></td><td><code>PreOp Vision — Software Testing Plan.pdf</code></td><td>Test Lead</td><td>Pre-execution baseline (24 Nov)</td></tr>
    <tr><td><strong>Editable Plan Source</strong></td><td><code>docs/testing/software-testing-plan.md</code></td><td>Test Lead</td><td>Updated per version revision</td></tr>
    <tr><td><strong>Requirement Traceability Matrix</strong></td><td><code>docs/testing/requirement-traceability-matrix.csv</code></td><td>Test Lead</td><td>100% maintained through Exit</td></tr>
    <tr><td><strong>Test Case Execution Sheet</strong></td><td><code>docs/testing/test-case-execution-sheet.csv</code></td><td>QA Testers</td><td>Updated daily during cycle</td></tr>
    <tr><td><strong>Defect Log &amp; Issue Tracker</strong></td><td><code>docs/testing/defect-log-template.csv</code> + GitHub Issues</td><td>QA Testers</td><td>Real-time on every failure</td></tr>
    <tr><td><strong>Automated Suites &amp; Reports</strong></td><td><code>backend/tests/</code>, <code>frontend/src/**/*.test.*</code>, <code>frontend/e2e/</code></td><td>Dev Team</td><td>Every push &amp; nightly CI</td></tr>
    <tr><td><strong>3D Visual Reference Renders</strong></td><td>Playwright baseline snapshots + Blender QA record</td><td>QA / 3D Lead</td><td>Locked prior to Day 5</td></tr>
    <tr><td><strong>Daily Status Updates</strong></td><td>Daily 17:00 summary report</td><td>Test Lead</td><td>Days 1–6 (26 Nov – 3 Dec)</td></tr>
    <tr><td><strong>Final Test Summary Report</strong></td><td>Pass/fail metrics, defect closure, UAT &amp; go/no-go decision</td><td>Test Lead</td><td><strong>Friday 4 December 2026</strong></td></tr>
  </tbody>
</table>
<p><strong>Configuration Control:</strong> Every test run pins the Git commit SHA, validates the immutable GLB checksum (<code>sha256:80b210faf3dea960fbadb4ebac077357e9caac680e1734352f421cc2d988c100</code>), and resets the PostgreSQL staging database via <code>seed_preop_data</code> before cycle start.</p>

<!-- ============================= APPENDICES ============================= -->
<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">APPENDIX A</div>
  <div class="section-bar"></div>
  <h1>Role-Based Access Control (RBAC) Verification Matrix</h1>
  <p class="section-lead">Authoritative decision table governing server-side permissions across Guest mode (D-01) and all five SRS §3.1 roles (<code>TC-25</code>, <code>TC-26</code>, <code>AC-11</code>).</p>
</div>

<table>
  <thead>
    <tr>
      <th style="width:35%">Capability / API Resource</th>
      <th class="center">Guest (D-01 Off)</th>
      <th class="center">Guest (D-01 On)</th>
      <th class="center">Learner</th>
      <th class="center">Clinician</th>
      <th class="center">Educator</th>
      <th class="center">Content Admin</th>
      <th class="center">System Admin</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>Public routes (<code>/</code>, <code>/help</code>, <code>/terms</code>, <code>/health/</code>, <code>/meta/</code>)</td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td></tr>
    <tr><td>Read published catalogue, manifests, profiles &amp; tours</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td></tr>
    <tr><td>View draft, in-review, or retired records (<code>FR-007</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-hide">Hidden</span></td><td class="center"><span class="badge badge-hide">Hidden</span></td><td class="center"><span class="badge badge-hide">Hidden</span></td><td class="center"><span class="badge badge-hide">Hidden</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-hide">Hidden</span></td></tr>
    <tr><td>Manage own progress, bookmarks &amp; notes (<code>/users/me/*</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-own">Own</span></td><td class="center"><span class="badge badge-own">Own</span></td><td class="center"><span class="badge badge-own">Own</span></td><td class="center"><span class="badge badge-own">Own</span></td><td class="center"><span class="badge badge-own">Own</span></td></tr>
    <tr><td>Access another user's notes or bookmarks (<code>FR-044</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">403/404</span></td><td class="center"><span class="badge badge-deny">403/404</span></td><td class="center"><span class="badge badge-deny">403/404</span></td><td class="center"><span class="badge badge-deny">403/404</span></td><td class="center"><span class="badge badge-deny">403/404</span></td></tr>
    <tr><td>Recommend profiles &amp; view learner coverage (<code>/educator/*</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td></tr>
    <tr><td>Author, review, publish or retire content (<code>/admin/*</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-deny">403</span></td></tr>
    <tr><td>Ingest, validate &amp; publish 3D assets (<code>/admin/models/*</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-deny">403</span></td></tr>
    <tr><td>Manage users, roles &amp; unlock accounts (<code>/admin/users/*</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-allow">Allow</span></td></tr>
    <tr><td>Inspect administrative audit trail (<code>/admin/audit-events/</code>)</td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">401</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-allow">Allow</span></td><td class="center"><span class="badge badge-allow">Allow</span></td></tr>
    <tr><td>Self-assign Admin role on <code>/auth/register/</code></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td><td class="center"><span class="badge badge-deny">403</span></td></tr>
  </tbody>
</table>

<div class="callout callout-teal" style="margin-top:12px">
  <div class="callout-title">RBAC Verification Notes (AC-11 &amp; FR-044)</div>
  Every cell above is enforced strictly <strong>server-side</strong> by Django REST Framework permission classes and queryset scoping (<code>/users/me/*</code> never accepts a client-supplied <code>user_id</code>). Educators may view linked learners' study coverage and send study recommendations, but private notes and bookmarks remain strictly inaccessible (<code>403/404</code>) to all other users—including Educators, Content Admins, and System Admins.
</div>

<div class="page-break"></div>
<div class="section-head first-on-page">
  <div class="section-eyebrow">APPENDIX B</div>
  <div class="section-bar"></div>
  <h1>Pre-Execution Readiness Checklist</h1>
  <p class="section-lead">Actionable pre-flight prerequisites identified during codebase audit to be cleared prior to Day 1 (Thursday 26 November 2026).</p>
</div>

<ul class="checklist">
  <li><span class="chk-box"></span><div><strong>CI Workflow Upgrade (<code>TR-01</code>):</strong> Replace the legacy <code>.github/workflows/django.yml</code> stub (currently targeting Python 3.7–3.9 and <code>manage.py test</code> at root) with a unified CI workflow running Python 3.12 <code>pytest --cov=apps</code> (<code>&gt;= 80%</code> gate), <code>ruff</code>, Node 20+ <code>npm run typecheck</code>, <code>npm run lint</code>, <code>npm test</code> (Vitest), <code>npm run build</code>, and Playwright E2E.</div></li>
  <li><span class="chk-box"></span><div><strong>Clinical Reviewer &amp; Content Sign-Off (<code>D-06</code> / <code>Gate C</code>):</strong> Confirm appointed Clinical Reviewer calendar slots before Day 1 and replace demo placeholder reviewer strings (<code>[Clinical reviewer]</code>) in mock/seed profiles with formally reviewed clinical copy prior to UAT (<code>TC-42</code>).</div></li>
  <li><span class="chk-box"></span><div><strong>Product Owner Baseline Decisions (SRS §15.2):</strong> Confirm written sign-off on <code>D-01</code> (Guest access default Off), <code>D-02</code> (<code>open-anatomy-3d-male v0.1.0-pv2</code> CC BY 4.0), <code>D-03</code>/<code>D-04</code> (6 launch systems &amp; 7 launch organ profiles), <code>D-07</code> (Reference desktop &amp; minimum iGPU laptop), <code>D-08</code> (Staging/Production CDN origin), and formal scope confirmation of the <code>/learn</code> page.</div></li>
  <li><span class="chk-box"></span><div><strong>Staging Server &amp; Tooling Verification:</strong> Confirm HTTPS/HSTS certificates, PostgreSQL 16 backup/restore permissions (<code>pg_dump</code>/<code>pg_restore</code>), auth/write rate-limiter rules, OWASP ZAP baseline profile, and test access to all 8 exact browser versions (Chrome 155–156, Edge 155–156, Firefox 154–155, macOS Safari 26.0–26.1).</div></li>
  <li><span class="chk-box"></span><div><strong>Production Bundle Boundary Check:</strong> Verify <code>npm run build</code> strips MSW mocks and the dev-only <code>/dev/gpu-spike</code> route prior to staging deployment so <code>TC-24</code> and <code>AC-01</code> pass cleanly.</div></li>
</ul>

<div class="callout callout-amber" style="margin-top:14px">
  <div class="callout-title">End of Master Software Testing Plan (PV-STP-2.0)</div>
  This document serves as the pre-execution verification baseline for PreOp Vision v2.0. Execution progress, daily status metrics, and defect closure evidence are tracked in the companion sheets under <code>docs/testing/</code> and consolidated into the Final Test Summary Report due <strong>Friday 4 December 2026</strong>.
</div>

</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Render PDF via Playwright Chromium & compute exact TOC page numbers
// ---------------------------------------------------------------------------
function resolveChromiumExecutable() {
  if (process.env.PW_CHROMIUM_PATH && fs.existsSync(process.env.PW_CHROMIUM_PATH)) {
    return process.env.PW_CHROMIUM_PATH;
  }
  const cacheDir = path.join(os.homedir(), '.cache/ms-playwright');
  if (fs.existsSync(cacheDir)) {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of entries) {
      const candidate = path.join(cacheDir, dir, 'chrome-linux64/chrome');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  for (const bin of ['/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/brave']) {
    if (fs.existsSync(bin)) return bin;
  }
  return undefined;
}

async function renderPdf(htmlString, outputPath) {
  fs.writeFileSync(HTML_OUT_PATH, htmlString, 'utf8');
  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    env: {
      ...process.env,
      XDG_CONFIG_HOME: '/tmp/pw-chromium-config',
      XDG_CACHE_HOME: '/tmp/pw-chromium-cache',
      HOME: '/tmp/pw-chromium-home',
    },
    args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
  });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(HTML_OUT_PATH).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: outputPath,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await browser.close();
  }
}

function detectSectionPages(pdfPath) {
  const raw = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  const pages = raw.split('\f');
  const found = {};
  for (const sec of TOC_SECTIONS) {
    for (let idx = 0; idx < pages.length; idx += 1) {
      // Skip cover (idx 0) and TOC page (idx 1)
      if (idx < 2) continue;
      if (pages[idx].includes(sec.marker)) {
        found[sec.marker] = idx + 1;
        break;
      }
    }
  }
  return { found, totalPages: pages.length - (pages[pages.length - 1].trim() === '' ? 1 : 0) };
}

async function main() {
  console.log('[pass 1] Rendering initial PDF to measure exact section page numbers...');
  await renderPdf(buildHtml({}), PDF_OUT_PATH);

  const { found, totalPages } = detectSectionPages(PDF_OUT_PATH);
  console.log(`[pass 1] Detected ${totalPages} pages:`, found);

  const missing = TOC_SECTIONS.filter((s) => !found[s.marker]);
  if (missing.length > 0) {
    throw new Error(`Could not detect page numbers for: ${missing.map((m) => m.marker).join(', ')}`);
  }

  console.log('[pass 2] Re-rendering final PDF with verified Table of Contents page numbers...');
  await renderPdf(buildHtml(found), PDF_OUT_PATH);

  const verify = detectSectionPages(PDF_OUT_PATH);
  for (const sec of TOC_SECTIONS) {
    if (verify.found[sec.marker] !== found[sec.marker]) {
      throw new Error(
        `TOC page shift detected on ${sec.marker}: pass1=${found[sec.marker]} pass2=${verify.found[sec.marker]}`,
      );
    }
  }
  console.log(
    `[done] Rendered verified ${verify.totalPages}-page PDF -> ${PDF_OUT_PATH} (${(
      fs.statSync(PDF_OUT_PATH).size / 1024
    ).toFixed(1)} KB)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
