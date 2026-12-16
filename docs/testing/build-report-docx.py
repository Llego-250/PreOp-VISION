#!/usr/bin/env python3
"""Generate a clean, minimal, publication-ready Software Testing Report (.docx)
for PreOp Vision based on real executed test results at commit d76940b.

Personal/student metadata fields are stored in `USER_DETAILS` at the top so
updating them and rebuilding takes one command:
    python3 docs/testing/build-report-docx.py
"""

from __future__ import annotations

import os
import zipfile
from pathlib import Path
from lxml import etree

ROOT = Path(__file__).resolve().parents[2]
OUT_DOCX = ROOT / "Software Testing Report Template.docx"

# ---------------------------------------------------------------------------
# User / Course Details — replace placeholders when user supplies details
# ---------------------------------------------------------------------------
USER_DETAILS = {
    "institution": "Rwanda Biomedical Board",
    "faculty": "Information Technology – Software Engineering",
    "programme": "Day",
    "course": "Software Testing Techniques",
    "project_title": "PreOp Vision — 3D Human Anatomy Study Workspace",
    "student_name_id": "Solide AZE – 27396",
    "lecturer": "Adonia Ndagijimana",
    "submission_date": "16 Dec 2026",
    "software_name": "PreOp Vision v2.1",
}

SIGNATURE_PNG = Path(__file__).resolve().parent / "signature.png"

# ---------------------------------------------------------------------------
# OOXML namespaces & minimal monochrome/slate palette
# ---------------------------------------------------------------------------
W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
PIC_NS = "http://schemas.openxmlformats.org/drawingml/2006/picture"
XML_NS = "http://www.w3.org/XML/1998/namespace"
W = f"{{{W_NS}}}"
XML = f"{{{XML_NS}}}"

INK_STRONG = "111827"  # near-black for headings & key labels
INK_BODY = "1F2937"    # dark charcoal for comfortable reading
INK_MUTED = "4B5563"   # medium gray for subtitles & captions
INK_SUBTLE = "6B7280"  # quiet gray for headers/footers
RULE_DARK = "374151"   # booktabs top/bottom table rule
RULE_LIGHT = "E5E7EB"  # hairline divider
RULE_HEAD = "CBD5E1"   # subtle rule under Chapter titles
TINT_HEAD = "F3F4F6"   # soft header shading
TINT_NOTE = "F9FAFB"   # quiet callout fill

PAGE_W = 11906  # A4 width in dxa
PAGE_H = 16838  # A4 height in dxa
MARGIN = 1440   # 1 inch all sides
CONTENT_W = PAGE_W - 2 * MARGIN  # 9026 dxa


def el(tag: str, attrib: dict[str, str] | None = None, text: str | None = None):
    node = etree.Element(f"{W}{tag}", {f"{W}{k}": v for k, v in (attrib or {}).items()})
    if text is not None:
        node.text = text
    return node


def sub(parent, tag: str, attrib: dict[str, str] | None = None, text: str | None = None):
    node = etree.SubElement(parent, f"{W}{tag}", {f"{W}{k}": v for k, v in (attrib or {}).items()})
    if text is not None:
        node.text = text
    return node


def add_run(
    p,
    text: str,
    *,
    bold: bool = False,
    italic: bool = False,
    code: bool = False,
    size_pt: float | None = None,
    color: str | None = None,
):
    r = sub(p, "r")
    rpr = sub(r, "rPr")
    if code:
        sub(rpr, "rFonts", {"ascii": "Consolas", "hAnsi": "Consolas", "cs": "Consolas"})
        sub(rpr, "sz", {"val": str(int((size_pt or 9.2) * 2))})
        sub(rpr, "szCs", {"val": str(int((size_pt or 9.2) * 2))})
        sub(rpr, "color", {"val": color or INK_STRONG})
    else:
        if size_pt is not None:
            sub(rpr, "sz", {"val": str(int(size_pt * 2))})
            sub(rpr, "szCs", {"val": str(int(size_pt * 2))})
        if color is not None:
            sub(rpr, "color", {"val": color})
    if bold:
        sub(rpr, "b")
    if italic:
        sub(rpr, "i")
    t = sub(r, "t", text=text)
    if text.startswith(" ") or text.endswith(" ") or "  " in text:
        t.set(f"{XML}space", "preserve")
    return r


def add_rich_runs(p, segments, default_size: float | None = None):
    """Accept plain string or list of tuples: (text, style_flags)
    where style_flags can contain 'b' (bold), 'i' (italic), 'c' (code), 'm' (muted).
    """
    if isinstance(segments, str):
        add_run(p, segments, size_pt=default_size)
        return
    for seg in segments:
        if isinstance(seg, str):
            add_run(p, seg, size_pt=default_size)
        else:
            txt, flags = seg
            add_run(
                p,
                txt,
                bold="b" in flags,
                italic="i" in flags,
                code="c" in flags,
                size_pt=default_size,
                color=INK_MUTED if "m" in flags else None,
            )


def add_p(
    body,
    content="",
    *,
    style: str = "Normal",
    space_before: int | None = None,
    space_after: int | None = None,
    align: str | None = None,
    keep_next: bool = False,
    page_break_before: bool = False,
    bottom_border: tuple[str, str] | None = None,
    left_bar: bool = False,
    size_pt: float | None = None,
):
    p = sub(body, "p")
    ppr = sub(p, "pPr")
    if style:
        sub(ppr, "pStyle", {"val": style})
    if page_break_before:
        sub(ppr, "pageBreakBefore")
    if keep_next:
        sub(ppr, "keepNext")
    if space_before is not None or space_after is not None:
        sp = {}
        if space_before is not None:
            sp["before"] = str(space_before)
        if space_after is not None:
            sp["after"] = str(space_after)
        sub(ppr, "spacing", sp)
    if align:
        sub(ppr, "jc", {"val": align})
    if bottom_border:
        b_color, b_sz = bottom_border
        pbdr = sub(ppr, "pBdr")
        sub(pbdr, "bottom", {"val": "single", "sz": b_sz, "space": "4", "color": b_color})
    if left_bar:
        pbdr = sub(ppr, "pBdr")
        sub(pbdr, "left", {"val": "single", "sz": "16", "space": "10", "color": RULE_DARK})
        sub(ppr, "shd", {"val": "clear", "color": "auto", "fill": TINT_NOTE})
        sub(ppr, "ind", {"left": "180", "right": "120"})
    if content:
        add_rich_runs(p, content, default_size=size_pt)
    return p


def add_h1(body, title: str, *, page_break: bool = True):
    return add_p(body, title, style="Heading1", page_break_before=page_break, keep_next=True)


def add_h2(body, title: str):
    return add_p(body, title, style="Heading2", keep_next=True)


def add_h3(body, title: str):
    return add_p(body, title, style="Heading3", keep_next=True)


def add_bullet(body, content):
    p = sub(body, "p")
    ppr = sub(p, "pPr")
    sub(ppr, "pStyle", {"val": "ListBullet"})
    numpr = sub(ppr, "numPr")
    sub(numpr, "ilvl", {"val": "0"})
    sub(numpr, "numId", {"val": "1"})
    add_rich_runs(p, content)
    return p


def add_note(body, title: str, text: str):
    p = add_p(
        body,
        [(f"{title}: ", "b"), text],
        space_before=100,
        space_after=140,
        left_bar=True,
        size_pt=9.5,
    )
    return p


def add_page_break(body):
    p = sub(body, "p")
    r = sub(p, "r")
    sub(r, "br", {"type": "page"})


def make_inline_image_run(rid: str, cx_emu: int, cy_emu: int, name: str = "Signature"):
    """Build a valid OOXML inline drawing run for an embedded PNG image."""
    drawing_xml = f"""
    <w:r xmlns:w="{W_NS}" xmlns:r="{R_NS}" xmlns:wp="{WP_NS}" xmlns:a="{A_NS}" xmlns:pic="{PIC_NS}">
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="{cx_emu}" cy="{cy_emu}"/>
          <wp:effectExtent l="0" t="0" r="0" b="0"/>
          <wp:docPr id="1" name="{name}" descr="{name}"/>
          <wp:cNvGraphicFramePr>
            <a:graphicFrameLocks noChangeAspect="1"/>
          </wp:cNvGraphicFramePr>
          <a:graphic>
            <a:graphicData uri="{PIC_NS}">
              <pic:pic>
                <pic:nvPicPr>
                  <pic:cNvPr id="0" name="{name}.png"/>
                  <pic:cNvPicPr/>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="{rid}"/>
                  <a:stretch><a:fillRect/></a:stretch>
                </pic:blipFill>
                <pic:spPr>
                  <a:xfrm>
                    <a:off x="0" y="0"/>
                    <a:ext cx="{cx_emu}" cy="{cy_emu}"/>
                  </a:xfrm>
                  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>"""
    return etree.fromstring(drawing_xml.encode("utf-8"))


def add_table(
    body,
    headers: list[str],
    rows: list[list],
    col_widths_pct: list[float],
    *,
    font_pt: float = 8.8,
    bold_last_row: bool = False,
    right_align_cols: set[int] | None = None,
    valign_center: bool = False,
):
    """Minimal booktabs-style Word table: clean top/bottom rules, soft header tint,
    no vertical borders, repeating headers, and non-splitting rows."""
    right_align_cols = right_align_cols or set()
    col_dxa = [int(round(CONTENT_W * pct / 100.0)) for pct in col_widths_pct]
    # adjust rounding remainder on last column
    col_dxa[-1] += CONTENT_W - sum(col_dxa)

    tbl = sub(body, "tbl")
    tblpr = sub(tbl, "tblPr")
    sub(tblpr, "tblW", {"w": str(CONTENT_W), "type": "dxa"})
    sub(tblpr, "tblLayout", {"type": "fixed"})

    borders = sub(tblpr, "tblBorders")
    sub(borders, "top", {"val": "single", "sz": "8", "space": "0", "color": RULE_DARK})
    sub(borders, "bottom", {"val": "single", "sz": "8", "space": "0", "color": RULE_DARK})
    sub(borders, "insideH", {"val": "single", "sz": "4", "space": "0", "color": RULE_LIGHT})
    sub(borders, "left", {"val": "none"})
    sub(borders, "right", {"val": "none"})
    sub(borders, "insideV", {"val": "none"})

    cell_mar = sub(tblpr, "tblCellMar")
    sub(cell_mar, "top", {"w": "80", "type": "dxa"})
    sub(cell_mar, "bottom", {"w": "80", "type": "dxa"})
    sub(cell_mar, "left", {"w": "100", "type": "dxa"})
    sub(cell_mar, "right", {"w": "100", "type": "dxa"})

    grid = sub(tbl, "tblGrid")
    for w in col_dxa:
        sub(grid, "gridCol", {"w": str(w)})

    # Header row
    tr = sub(tbl, "tr")
    trpr = sub(tr, "trPr")
    sub(trpr, "tblHeader")
    sub(trpr, "cantSplit")
    for idx, text in enumerate(headers):
        tc = sub(tr, "tc")
        tcpr = sub(tc, "tcPr")
        sub(tcpr, "tcW", {"w": str(col_dxa[idx]), "type": "dxa"})
        sub(tcpr, "shd", {"val": "clear", "color": "auto", "fill": TINT_HEAD})
        tcb = sub(tcpr, "tcBorders")
        sub(tcb, "bottom", {"val": "single", "sz": "6", "space": "0", "color": RULE_DARK})
        p = sub(tc, "p")
        ppr = sub(p, "pPr")
        sub(ppr, "spacing", {"before": "0", "after": "0", "line": "240", "lineRule": "auto"})
        if idx in right_align_cols:
            sub(ppr, "jc", {"val": "right"})
        add_run(p, text, bold=True, size_pt=font_pt, color=INK_STRONG)

    # Data rows
    for r_idx, row in enumerate(rows):
        is_total = bold_last_row and r_idx == len(rows) - 1
        tr = sub(tbl, "tr")
        trpr = sub(tr, "trPr")
        sub(trpr, "cantSplit")
        for c_idx, cell_val in enumerate(row):
            tc = sub(tr, "tc")
            tcpr = sub(tc, "tcPr")
            sub(tcpr, "tcW", {"w": str(col_dxa[c_idx]), "type": "dxa"})
            if valign_center:
                sub(tcpr, "vAlign", {"val": "center"})
            if is_total:
                sub(tcpr, "shd", {"val": "clear", "color": "auto", "fill": TINT_HEAD})
                tcb = sub(tcpr, "tcBorders")
                sub(tcb, "top", {"val": "single", "sz": "6", "space": "0", "color": RULE_DARK})
            p = sub(tc, "p")
            ppr = sub(p, "pPr")
            sub(ppr, "spacing", {"before": "0", "after": "0", "line": "255", "lineRule": "auto"})
            if c_idx in right_align_cols:
                sub(ppr, "jc", {"val": "right"})
            if isinstance(cell_val, etree._Element):
                p.append(cell_val)
            elif isinstance(cell_val, str):
                add_run(p, cell_val, bold=is_total, size_pt=font_pt, color=INK_STRONG if is_total else INK_BODY)
            else:
                add_rich_runs(p, cell_val, default_size=font_pt)

    # Small spacer after table
    add_p(body, "", space_before=0, space_after=80)
    return tbl


def add_toc_field(body):
    """Insert a genuine Word automatic TOC field so right-click -> Update Field refreshes exact pages."""
    p = sub(body, "p")
    ppr = sub(p, "pPr")
    sub(ppr, "spacing", {"before": "60", "after": "100"})
    r1 = sub(p, "r")
    sub(r1, "fldChar", {"fldCharType": "begin"})
    r2 = sub(p, "r")
    instr = sub(r2, "instrText", text=' TOC \\o "1-2" \\h \\z \\u ')
    instr.set(f"{XML}space", "preserve")
    r3 = sub(p, "r")
    sub(r3, "fldChar", {"fldCharType": "separate"})
    r4 = sub(p, "r")
    rpr = sub(r4, "rPr")
    sub(rpr, "i")
    sub(rpr, "color", {"val": INK_SUBTLE})
    sub(rpr, "sz", {"val": "19"})
    sub(r4, "t", text="Right-click here in Microsoft Word or LibreOffice Writer and choose 'Update Field' to populate automatic page numbers.")
    r5 = sub(p, "r")
    sub(r5, "fldChar", {"fldCharType": "end"})


# ---------------------------------------------------------------------------
# Build full document content (plain, clear human English, 100% real data)
# ---------------------------------------------------------------------------
def build_document_xml() -> bytes:
    doc = etree.Element(f"{W}document", nsmap={"w": W_NS, "r": R_NS})
    body = sub(doc, "body")

    # ======================================================================
    # COVER / TITLE PAGE (Minimal, clean, generous whitespace)
    # ======================================================================
    add_p(body, "", space_before=360, space_after=0)
    add_p(
        body,
        [("SOFTWARE TESTING REPORT", "bm")],
        space_before=0,
        space_after=80,
        size_pt=9.5,
    )
    add_p(
        body,
        [("PreOp Vision", "b")],
        space_before=0,
        space_after=60,
        size_pt=26,
    )
    add_p(
        body,
        [("3D Human Anatomy Study Workspace & Open Appendectomy Simulator", "m")],
        space_before=0,
        space_after=240,
        bottom_border=(INK_STRONG, "12"),
        size_pt=12,
    )
    add_p(
        body,
        "A factual record of automated unit, functional, integration, end-to-end, and regression testing run against PreOp Vision v2.1.",
        space_before=100,
        space_after=360,
        size_pt=10.5,
    )

    add_table(
        body,
        ["Field", "Information"],
        [
            [[("Institution", "b")], USER_DETAILS["institution"]],
            [[("Faculty / Department", "b")], USER_DETAILS["faculty"]],
            [[("Programme", "b")], USER_DETAILS["programme"]],
            [[("Course", "b")], USER_DETAILS["course"]],
            [[("Project title", "b")], USER_DETAILS["project_title"]],
            [[("Student name and ID", "b")], USER_DETAILS["student_name_id"]],
            [[("Lecturer", "b")], USER_DETAILS["lecturer"]],
            [[("Submission date", "b")], USER_DETAILS["submission_date"]],
            [[("Software name & build", "b")], USER_DETAILS["software_name"]],
        ],
        [32, 68],
        font_pt=9.5,
    )

    add_p(body, "", space_before=160, space_after=0)
    add_p(
        body,
        [("Educational use only — generic reference anatomy, no real patient data.", "im")],
        space_before=0,
        space_after=0,
        size_pt=9,
    )

    # ======================================================================
    # DECLARATION
    # ======================================================================
    add_h1(body, "Declaration", page_break=True)
    add_p(
        body,
        "I declare that this report presents the testing activities performed on the stated software version (PreOp Vision v2.1) and that all results, coverage metrics, and defects are reported accurately from actual test runs. External sources, open-source datasets, and testing tools have been acknowledged according to institutional requirements.",
        space_after=240,
    )
    sig_cell = (
        make_inline_image_run("rId6", cx_emu=1051560, cy_emu=949004, name="Student Signature")
        if SIGNATURE_PNG.exists()
        else ""
    )
    add_table(
        body,
        ["Student Name and ID", "Signature", "Date"],
        [[USER_DETAILS["student_name_id"], sig_cell, USER_DETAILS["submission_date"]]],
        [40, 38, 22],
        font_pt=9.5,
        valign_center=True,
    )

    # ======================================================================
    # ABSTRACT / EXECUTIVE SUMMARY
    # ======================================================================
    add_h1(body, "Abstract / Executive Summary", page_break=False)
    add_p(
        body,
        "This report records the software testing carried out on PreOp Vision v2.1, a web-based 3D human anatomy study workspace with a proposed Open Appendectomy training simulator (SRS v2.0 and SRS v2.1 addendum). Built with Django 5.2 and Django REST Framework on the backend and React 19, TypeScript, and Three.js on the frontend, the software was tested to verify required features, check API and UI contracts, confirm zero regressions after simulator changes, and protect educational-use boundaries.",
    )
    add_p(
        body,
        "Testing followed a bottom-up order across unit, functional, integration, end-to-end, and regression levels. Across 228 unique planned tests (382 total runs including 154 core regression re-runs), all 212 automated backend and frontend tests passed: 68 pytest tests reached 91.87% combined coverage (94.30% statements, 80.04% branches), 144 Vitest tests passed, TypeScript and production builds succeeded, and all 154 SRS v2.0 regression checks passed with zero regressions.",
    )
    add_p(
        body,
        "However, 8 Playwright Chromium end-to-end tests failed in the headless environment: 3 failed from a mock-mode script bug where page.request.get() bypassed MSW, and 5 timed out under CPU software WebGL. Audits also found an outdated GitHub Actions workflow, 4 ruff import errors, 8 ESLint warnings, and a large Three.js chunk (1,064.94 kB). Eight staging, multi-browser, and clinical checks remain not run. PreOp Vision is recommended conditionally once those fixes and staging checks are completed.",
    )

    # ======================================================================
    # TABLE OF CONTENTS
    # ======================================================================
    add_h1(body, "Table of Contents", page_break=True)
    add_toc_field(body)
    add_table(
        body,
        ["Section", "Title"],
        [
            ["Front Matter", "Declaration & Abstract / Executive Summary"],
            ["Chapter 1", "Introduction"],
            ["Chapter 2", "Testing Methodology"],
            ["Chapter 3", "Unit Testing and White-Box Testing"],
            ["Chapter 4", "Functional Testing and Black-Box Testing"],
            ["Chapter 5", "Integration Testing"],
            ["Chapter 6", "Overall System Testing"],
            ["Chapter 7", "Regression Testing"],
            ["Chapter 8", "Defect Management"],
            ["Chapter 9", "Results and Discussion"],
            ["Chapter 10", "Conclusion and Recommendations"],
            ["Back Matter", "References & Appendices A–H"],
        ],
        [24, 76],
        font_pt=9,
    )

    # ======================================================================
    # CHAPTER 1. INTRODUCTION
    # ======================================================================
    add_h1(body, "Chapter 1. Introduction", page_break=True)

    add_h2(body, "1.1 Background")
    add_p(
        body,
        "PreOp Vision is a browser-based educational workspace built for medical students, educators, and clinicians to study generic human anatomy in 3D before taking part in a procedure. Users open an intact 3D reference body, explore structures by body system or search term, work through a 13-section organ study guide, apply camera presets, follow unscored guided tours, and save private study notes and bookmarks.",
    )
    add_p(
        body,
        "In addition to the SRS v2.0 study workspace, recent updates on 16 December 2026 introduced an optional lazy-loaded Open Appendectomy training simulator under a proposed SRS v2.1 addendum (SIM-001 to SIM-007). Both parts of the application follow one strict safety rule: only generic reference anatomy is used, no real patient data or medical scans are accepted, and no clinical diagnosis or patient survival prediction is ever produced.",
    )

    add_h2(body, "1.2 Purpose of Testing")
    add_p(
        body,
        "Testing was carried out to verify that PreOp Vision behaves reliably before acceptance review and deployment. Because the application handles anatomical labels, 3D mesh mappings, role-based permissions, and private learner notes, defects could cause wrong structure names to appear, expose one user's notes to another, or break 3D controls on student laptops. Testing also checked whether adding the v2.1 surgical simulator caused side effects in existing v2.0 anatomy study features.",
    )

    add_h2(body, "1.3 Testing Objectives")
    add_bullet(body, "Check that core SRS v2.0 functional requirements (FR-001 to FR-047), asset rules (ASSET-001 to ASSET-010), and SRS v2.1 simulator rules (SIM-001 to SIM-007) work as expected.")
    add_bullet(body, "Measure backend white-box statement and branch coverage against the project's 80.0% minimum threshold.")
    add_bullet(body, "Verify API contracts, role-based access control across all five user roles, and strict isolation of private user data under /api/v1/users/me/.")
    add_bullet(body, "Confirm that manifest-based 3D capability gating disables unmapped controls with a clear reason rather than guessing from mesh names.")
    add_bullet(body, "Run browser end-to-end flows, static type and lint checks, and production bundle builds to catch real defects before staging.")
    add_bullet(body, "Re-run all existing v2.0 test suites after the v2.1 simulator changes to confirm zero regressions.")

    add_h2(body, "1.4 Scope of Testing")
    add_table(
        body,
        ["In Scope", "Out of Scope / Not Covered in This Run"],
        [
            [
                "Django backend domain logic, permissions, serializers, and REST APIs across all 8 apps (accounts, anatomy, assets, common, governance, learning, simulation, study).",
                "Live HTTPS staging deployment, load/stress testing, and PostgreSQL pg_dump/pg_restore recovery drills (no staging server connected during local test execution).",
            ],
            [
                "React 19 frontend stores, capability gating, GPU tier classifier, 3D ModelAssetAdapter, coverage math, search matching, and 12 UI page/component suites.",
                "Cross-browser verification on Windows Microsoft Edge, Mozilla Firefox, and macOS Apple Safari (only headless Chromium 156 was installed in the local Linux environment).",
            ],
            [
                "SRS v2.1 Open Appendectomy simulator unit, rules, vitals, scoring, API persistence, and Chromium E2E checks.",
                "Hardware-GPU 1080p frame-rate profiling (NFR-004), 50 Mbps Lighthouse timing (NFR-001/002), live webcam MediaPipe hand tracking, and OWASP ZAP penetration scans.",
            ],
            [
                "Static analysis (manage.py check, ruff, tsc, eslint), production Vite build, OpenAPI 3.0 schema check, and out-of-scope boundary checks (TC-24).",
                "Human User Acceptance Testing (3–5 learners/clinicians) and formal medical accuracy sign-off by the appointed Clinical Reviewer (Gate C / TC-42).",
            ],
        ],
        [50, 50],
    )

    add_h2(body, "1.5 Software Overview")
    add_p(
        body,
        "PreOp Vision uses a decoupled client-server architecture. The backend (backend/) is built with Python 3.12, Django 5.2.18, Django REST Framework 3.18.3, SimpleJWT 5.5.1, and drf-spectacular 0.30.0. It manages authentication, five RBAC roles (Learner, Clinician, Educator, Content Admin, System Admin), the anatomy catalogue (6 body systems, 65 structures), 3D asset manifests, organ study profiles (13 ordered sections), guided tours, private study progress/bookmarks/notes, audit logs, and formative simulation runs.",
    )
    add_p(
        body,
        "The frontend (frontend/) is built with React 19.3, TypeScript 6.0, Vite 8.3, Three.js 0.187, React Three Fiber 9.8, Zustand 5.1, TanStack Query 5.107, Zod 4.6, and react-i18next. Three.js scene objects live inside imperative adapters (ModelAssetAdapter and SimulatorSceneAdapter) rather than React state. The active reference 3D model is open-anatomy-3d-male v0.1.0-pv2 (CC BY 4.0, 8.55 MB, 28 mapped organs across 18 visibility groups), and the appendectomy simulator uses appendectomy-field-v1.glb (599.7 KB). Both GLB assets are served as static files rather than streamed through Django workers.",
    )

    add_h2(body, "1.6 Constraints and Assumptions")
    add_bullet(body, "Environment constraint: Testing ran inside a local Linux workstation environment without a dedicated hardware GPU available to headless Chromium, so browser WebGL fell back to CPU SwiftShader rendering.")
    add_bullet(body, "Database assumption: Backend automated tests ran against Django's isolated SQLite test database (config.settings.testing), assuming PostgreSQL 16 compatibility will be confirmed on staging.")
    add_bullet(body, "Clinical content assumption: Seeded organ study guides contain placeholder demo text and reviewer names pending clinical approval (D-06).")
    add_bullet(body, "Governance assumption: The SRS v2.1 simulation addendum is currently marked 'Proposed' awaiting formal Supervisor / Product-Owner approval, and the Admin Console has API endpoints only (no admin UI screens built yet).")

    # ======================================================================
    # CHAPTER 2. TESTING METHODOLOGY
    # ======================================================================
    add_h1(body, "Chapter 2. Testing Methodology", page_break=True)

    add_h2(body, "2.1 Overall Testing Strategy")
    add_p(
        body,
        "Testing followed a bottom-up sequence. First, isolated unit tests checked core rules, calculations, validators, and state stores without network dependencies. Next, black-box functional tests checked user-facing React screens and forms. Third, integration tests checked REST API endpoints, database rules, OpenAPI contracts, and manifest-to-GLB node parity. Fourth, full browser end-to-end tests exercised complete user journeys in Chromium. Finally, after recent simulator updates, all existing SRS v2.0 suites were re-run as a regression check to confirm that core features stayed intact.",
    )

    add_h2(body, "2.2 Testing Levels and Techniques")
    add_p(
        body,
        "It is important to distinguish testing levels from test design approaches. Unit, functional, integration, overall system, and regression testing describe the scope or stage of testing, whereas white-box and black-box describe how test inputs and expected outcomes are designed.",
    )
    add_table(
        body,
        ["Testing Level", "Purpose", "Technique(s) Applied", "Reason for Selection"],
        [
            [
                "Unit testing",
                "Verify isolated functions, models, stores, validators, and simulation rules.",
                "White-box (statement, branch, and exception-path testing) plus boundary checks.",
                "Catches logic errors early and measures backend statement and branch coverage directly.",
            ],
            [
                "Functional testing",
                "Check user-facing UI features, forms, validation messages, and capability gating.",
                "Black-box (equivalence partitioning, boundary values, state transitions, error guessing).",
                "Verifies visible behavior against SRS requirements from the user's point of view.",
            ],
            [
                "Integration testing",
                "Verify Django API routes, database queries, RBAC permissions, Zod/MSW contracts, and GLB node parity.",
                "Interface testing, decision-table RBAC testing, and contract testing.",
                "Confirms that backend services, frontend schemas, and 3D manifests exchange valid data.",
            ],
            [
                "Overall system testing",
                "Evaluate complete end-to-end user journeys, responsive layout, production bundle, and non-functional targets.",
                "End-to-end use-case testing, viewport boundary checks, and static/build checks.",
                "Tests the assembled application in a real browser environment rather than mocked components.",
            ],
            [
                "Regression testing",
                "Confirm that recent simulator and UI updates did not break previously working SRS v2.0 features.",
                "Full re-execution of automated SRS v2.0 unit, functional, and integration suites.",
                "Low cost to run automatically (~34s combined) and gives broad protection against side effects.",
            ],
        ],
        [17, 27, 28, 28],
    )

    add_h2(body, "2.3 Test Environment")
    add_table(
        body,
        ["Environment Element", "Specification / Version / Configuration"],
        [
            ["Hardware / device", "Intel Core i7-8665U @ 1.90 GHz (8 logical CPUs), 14 GiB RAM; headless Chromium ran on software WebGL (SwiftShader)"],
            ["Operating system", "Arch Linux (kernel 7.3.6-arch1-1, x86_64)"],
            ["Runtime / browser / frameworks", "Python 3.12.15, Django 5.2.18, DRF 3.18.3; Node.js v24.15.0, npm 11.12.1, React 19.3.1, TypeScript 6.0.3, Vite 8.3.7, Three.js 0.187.0; Google Chrome for Testing 156.0.8078.4"],
            ["Database / storage", "SQLite in-memory/test DB via Django config.settings.testing (production target: PostgreSQL 16); local static GLB assets"],
            ["Network / connectivity", "Local loopback (127.0.0.1:4179 for Vite mock E2E server); no external network dependencies"],
            ["Application build / version", "PreOp Vision v2.1 (main release baseline, 16 December 2026)"],
            ["Testing tools", "pytest 9.1.1, pytest-django 4.8.0, pytest-cov 5.0.0, ruff 0.17.2; Vitest 5.1.0, React Testing Library 16.3.3, MSW 3.0.4, jsdom 31.0.0, ESLint 9.39.5, Playwright 1.65.0"],
            ["Other configuration", "Backend coverage gate fail_under = 80; Playwright single worker (workers: 1) against Vite dev server with VITE_API_MOCKING=enabled"],
        ],
        [28, 72],
    )

    add_h2(body, "2.4 Test Data and Test Case Design")
    add_p(
        body,
        "Test data was generated automatically through pytest fixtures (backend/tests/conftest.py), the idempotent Django seed command (manage.py seed_preop_data), and isolated frontend MSW mock datasets (frontend/src/mocks/). No real patient data appears anywhere in the fixtures.",
    )
    add_p(
        body,
        "Seeded data covers 7 accounts across all 5 SRS roles (fresh learner, demo learner with 8/13 = 62% Liver progress on v2 while v3 is published, learner with multi-organ progress, clinician, educator, content admin, system admin), 6 body systems, 65 structures (63 published, 1 draft, 1 retired), approved synonyms such as 'portal vein' -> hepatic-portal-vein, the validated 28-node open-anatomy-3d-male GLB, a deliberately fused view-only model (fused_body_ref v1.1.0), 7 organ study profiles (including Right kidney with intentional empty sections for FR-012), and 3 unscored guided tours (8, 7, and 9 steps). Test cases cover valid inputs, invalid inputs, boundary edges (4 vs. 5 failed logins, 5,000 vs. 5,001-char notes, 10–100% opacity, 1440/1024/375 px widths), state machines, and error paths.",
    )

    add_h2(body, "2.5 Entry and Exit Criteria")
    add_table(
        body,
        ["Entry Criteria", "Exit Criteria"],
        [
            [
                "Code checked out at the PreOp Vision v2.1 baseline with Python 3.12 virtual environment and Node 24 dependencies installed.",
                "All planned automated unit, functional, and integration tests executed with pass rates and coverage recorded accurately.",
            ],
            [
                "Django system check (manage.py check) passes with zero configuration issues and deterministic seed/mock fixtures are ready.",
                "Backend statement/branch coverage meets or exceeds the 80.0% project gate (achieved: 91.87%).",
            ],
            [
                "3D reference GLB assets (open-anatomy-3d-male v0.1.0-pv2 and appendectomy-field-v1.glb) exist locally and match manifest hashes.",
                "All discovered defects are logged with reproduction steps, severity, priority, and status, and any untested areas are reported openly.",
            ],
        ],
        [50, 50],
    )

    add_h2(body, "2.6 Risks and Limitations")
    add_p(
        body,
        "Three practical limits affect how these results should be read. First, headless browser E2E tests ran on software WebGL rather than a hardware GPU, causing slow 3D shader compilation and timeouts that do not reflect typical desktop GPU speed. Second, browser testing covered Chromium 156 only; Edge, Firefox, and macOS Safari were not available in this test environment. Third, automated API tests ran on SQLite rather than PostgreSQL 16, and no human UAT or clinical content review took place during this cycle.",
    )

    # ======================================================================
    # CHAPTER 3. UNIT TESTING AND WHITE-BOX TESTING
    # ======================================================================
    add_h1(body, "Chapter 3. Unit Testing and White-Box Testing", page_break=True)

    add_h2(body, "3.1 Objectives and Scope")
    add_p(
        body,
        "Unit testing checked individual backend domain services, models, validators, RBAC permissions, and logging filters (7 files, 27 tests in backend/tests/unit/), alongside isolated frontend logic modules: coverage calculation, search ranking, Zustand stores, manifest capability gating, Three.js ModelAssetAdapter, GPU tier classification, XPBD soft-rope physics, and the SRS v2.1 simulator engines (12 files, 80 tests in frontend/src/). In total, 107 unit tests were planned and executed.",
    )

    add_h2(body, "3.2 White-Box Techniques Applied")
    add_bullet(body, "Statement and branch testing: Measured directly on backend/apps/ using pytest-cov (--cov=apps --cov-branch), exercising both valid flows and error branches across 3,332 statements and 566 conditional branches.")
    add_bullet(body, "Decision and boundary path testing: Exercised threshold logic such as the 5-attempt login lockout (4th vs. 5th failure and expiry recovery), 5,000 vs. 5,001 character note limits, 10–100% opacity clamping in 10% steps, ATLS haemorrhage Class I–IV blood-loss thresholds, and assisted-step score deduction.")
    add_bullet(body, "Exception and negative-path testing: Triggered domain errors for missing asset licenses (ASSET-003), broken GLB mesh references, fused-mesh advertised capabilities, illegal content lifecycle jumps (e.g., Draft directly to Published), self-referential structure relations, and unmapped mesh clicks.")

    add_h2(body, "3.3 Test Cases and Execution Results")
    add_p(
        body,
        "All 107 unit tests (27 backend pytest + 80 frontend Vitest) passed with zero failures. Table 3.1 summarizes representative unit test cases across each major module; full suite counts appear in Appendix A.",
    )
    add_table(
        body,
        ["Test ID", "Unit / Component", "Test Condition / Objective", "Expected Result", "Actual Result", "Status", "Evidence"],
        [
            ["UT-01", "accounts/services.py", "5 failed login attempts lock account for 15 min; recovery after expiry (TC-02)", "Attempts 1–4 raise 401; 5th raises 423 ACCOUNT_LOCKED; login works post-expiry", "Matched expected behavior exactly", "Pass", "test_accounts.py"],
            ["UT-02", "accounts/services.py", "Self-registration blocks content_admin and system_admin roles", "Raises 403 ROLE_NOT_SELF_ASSIGNABLE", "403 raised as expected", "Pass", "test_accounts.py"],
            ["UT-03", "common/logging.py", "SensitiveDataLogFilter redacts passwords, tokens, notes, and search text (NFR-011)", "All sensitive fields replaced with redacted placeholders", "All sensitive values scrubbed cleanly", "Pass", "test_common.py"],
            ["UT-04", "assets/validators.py", "Reject missing license (ASSET-003), broken nodes, duplicates, and fused-mesh flags", "Validation fails with stable error codes; publication blocked", "All negative asset fixtures rejected", "Pass", "test_assets.py"],
            ["UT-05", "governance/services.py", "Content lifecycle allows only valid state transitions and writes AuditEvent", "Illegal Draft->Published jump blocked; valid transitions logged", "Invalid jump raised DomainError; audit logged", "Pass", "test_governance.py"],
            ["UT-06", "learning/services.py & coverage.ts", "Coverage rounding (8 of 13 sections) and 5,000-char plain-text note validator", "8/13 rounds to 62%; 5,001 chars or HTML rejected", "Returned 62%; oversized and HTML notes rejected", "Pass", "test_learning.py; coverage.test.ts"],
            ["UT-07", "viewer/capabilities.ts", "Manifest-only mesh resolution, >=20 mapped organs (AC-02), opacity clamp 10–100%", "28 mapped organs; unmapped returns null; text-only controls disabled with reason", "All 8 capability assertions passed", "Pass", "capabilities.test.ts"],
            ["UT-08", "viewer/ModelAssetAdapter.ts", "Multi-mesh ID mapping, opaque unmapped click rejection (TC-09), clone disposal (R-08)", "Ops apply to all mapped meshes; unmapped click ignored; materials disposed", "All 6 adapter tests passed", "Pass", "ModelAssetAdapter.test.ts"],
            ["UT-09", "viewer/gpuProfile.ts", "Classify Intel UHD 620 / SwiftShader (low), Iris Xe / M2 (balanced), discrete (high)", "Correct GPU tier and DPR cap assigned (1.0 / 1.35 / 1.75)", "All 5 classifier cases passed", "Pass", "gpuProfile.test.ts"],
            ["UT-10", "stores/stores.test.ts", "Hide/isolate restore, Restore Full Body (AC-14), preset revert, mid-tour exit (TC-16/17)", "Exact prior selection, camera, visibility, and opacity restored in one action", "All 9 store state tests passed", "Pass", "stores.test.ts"],
            ["UT-11", "simulator/procedureRules.ts", "8-step Open Appendectomy order, unligated artery bleed, wrong tool warnings (SIM-002)", "Valid steps advance; cutting unligated artery triggers bleed; clamp stops bleed", "All 28 procedure rule tests passed", "Pass", "procedureRules.test.ts"],
            ["UT-12", "simulator/vitals & scoring", "ATLS Class I–IV blood-loss curves, Heidelberg 5 sub-scores, assisted-step deduction", "Deterministic vitals and 0–100 scores; 8/8 assisted steps yield score 0", "10/10 engine tests + 5 store tests passed", "Pass", "vitalsEngine.test.ts; scoringEngine.test.ts"],
        ],
        [8, 16, 22, 19, 14, 7, 14],
        font_pt=8.1,
    )

    add_h2(body, "3.4 Coverage Results")
    add_p(
        body,
        "Backend code coverage was measured using pytest-cov 5.0.0 (--cov=apps --cov-branch) across all 8 Django apps (migrations, tests, and admin.py excluded per backend/pyproject.toml). Overall combined coverage reached 91.87%, comfortably above the 80.0% minimum gate. Frontend coverage was not measured numerically because @vitest/coverage-v8 is not installed in frontend/package.json.",
    )
    add_table(
        body,
        ["Unit / Component", "Coverage Measure", "Total Items", "Covered Items", "Coverage (%)", "Comments"],
        [
            ["backend/apps/* (all 8 apps)", "Statement", "3,332", "3,142", "94.30%", "190 missed lines, mainly fallback error branches and rare admin validation paths."],
            ["backend/apps/* (all 8 apps)", "Branch", "566", "453", "80.04%", "113 partial branches; lowest in apps/assets/validators.py (77%) and apps/common/exceptions.py (74%)."],
            ["backend/apps/* (all 8 apps)", "Combined (pytest-cov)", "—", "—", "91.87%", "Exceeds pyproject.toml fail_under = 80.0% gate."],
            ["apps/governance & apps/simulation", "Statement / Branch", "269 / 26", "262 / 22", "97.4% / 84.6%", "Highest per-app coverage across lifecycle state machine and simulation run storage."],
            ["frontend/src/* (unit modules)", "Statement / Branch", "Not measured", "Not measured", "N/A", "@vitest/coverage-v8 package not configured; 80/80 unit assertions passed."],
        ],
        [24, 15, 11, 12, 12, 26],
        font_pt=8.3,
    )
    add_note(
        body,
        "Interpreting coverage",
        "High statement and branch coverage confirms that most backend code paths were executed during testing, but it does not prove the absence of defects. Uncovered lines sit mainly in secondary exception handlers (apps/common/exceptions.py lines 47–91) and less common manifest validation edge cases (apps/assets/validators.py). Full file-by-file coverage appears in Appendix B.",
    )

    add_h2(body, "3.5 Unit Testing Findings")
    add_p(
        body,
        "All 107 unit tests passed without code errors, confirming that core business rules (lockout policy, 13-section order, coverage math, manifest capability gating, and appendectomy procedure rules) are solid. However, running ruff on the backend flagged 4 static lint issues (unsorted imports and 2 unused imports in seed_preop_data.py, plus unsorted imports in test_register_open_anatomy.py; logged as DEF-05), and Vitest printed a deprecation warning for CommonJS require('three') (DEF-04).",
    )

    # ======================================================================
    # CHAPTER 4. FUNCTIONAL TESTING AND BLACK-BOX TESTING
    # ======================================================================
    add_h1(body, "Chapter 4. Functional Testing and Black-Box Testing", page_break=True)

    add_h2(body, "4.1 Objectives and Scope")
    add_p(
        body,
        "Functional testing evaluated PreOp Vision's user-facing pages and interactive workflows from the user's perspective without inspecting internal code paths. Twelve frontend feature test suites (57 test cases in Vitest with React Testing Library and MSW) checked Landing, Sign In, Sign Up, Dashboard, Anatomy Explorer (Body, 3D Organ Viewer, Study Guide views), Organ Overview, Search & Library, Learn, Bookmarks & Notes, Profile & Settings, Help/Terms pages, AppShell navigation, and the Open Appendectomy Simulator UI.",
    )

    add_h2(body, "4.2 Black-Box Techniques Applied")
    add_bullet(body, "Equivalence Partitioning: Separated valid vs. invalid login/registration inputs, published vs. unpublished/retired anatomy structures, and mapped 3D organs vs. text-only unmapped structures.")
    add_bullet(body, "Boundary Value Analysis: Checked exact limits including 4 vs. 5 wrong passwords (TC-02), 5,000 vs. 5,001-character notes (TC-20), 8/13 = 62% coverage rounding (TC-18), and 0 vs. 8 assisted steps in the simulator.")
    add_bullet(body, "State Transition Testing: Checked transitions across workspace views (Body -> Organ Viewer -> Study Guide on one /explorer route), guided tour steps (Next/Previous/Exit), preset apply/revert, and simulator modes (Assessed vs. Guided Demo).")
    add_bullet(body, "Error Guessing & Negative Testing: Tested off-site open redirect attempts (?next=https://evil.example), duplicate email registration, wrong current password on password change, unconfirmed account deletion, and missing approved study content (FR-012).")

    add_h2(body, "4.3 Functional Test Execution Results")
    add_p(
        body,
        "All 57 black-box functional UI tests passed in 15.05s (combined Vitest run). Table 4.1 records key requirement-linked functional outcomes.",
    )
    add_table(
        body,
        ["Test ID", "Requirement ID", "Scenario / Condition", "Expected Result", "Actual Result", "Status", "Evidence"],
        [
            ["FT-01 (TC-01)", "Auth; §3.1", "Register learner with valid data & terms consent; reject duplicate email or unchecked terms", "Valid sign-up redirects to /dashboard; invalid shows clear field errors", "All 4 sign-up cases behaved as expected", "Pass", "auth.test.tsx"],
            ["FT-02 (TC-02)", "Auth; §11.2", "Sign in with wrong password 5 times; test off-site ?next= redirect", "Error on attempts 1–4; lockout notice on 5th; off-site redirect ignored", "Lockout shown on 5th; external URL blocked", "Pass", "auth.test.tsx"],
            ["FT-03 (TC-04/06)", "FR-003/004/008/021", "Select Liver in tree/search and check StatusNotch, info panel, and tree sync", "All workspace regions synchronize to canonical ID 'liver'", "Notch, panel, tree, and guide synced cleanly", "Pass", "ExplorerPage.test.tsx"],
            ["FT-04 (TC-05)", "FR-006; FR-007", "Search 'portal vein' (synonym) and search an unpublished structure in Library", "Synonym returns Hepatic portal vein; unpublished hidden", "Synonym match shown; draft excluded", "Pass", "LibraryPage.test.tsx"],
            ["FT-05 (TC-07)", "FR-012", "Open a study section that has no approved medical content", "Exact message 'Not provided in this content set' shown", "Exact fallback string rendered", "Pass", "ExplorerPage.test.tsx"],
            ["FT-06 (TC-13)", "FR-034; §2.4", "Select unmapped structure (text-only) in Explorer and inspect 3D controls", "Controls stay focusable (aria-disabled) with reason tooltip", "Disabled controls exposed reason cleanly", "Pass", "ExplorerPage.test.tsx"],
            ["FT-07 (TC-14/15)", "FR-036–039", "Open Liver profile (13 sections in fixed order) and click mapped vs. unmapped chips", "13 sections in §6.2 order; mapped highlight in 3D; unmapped text-only", "Section order and chip behavior matched", "Pass", "OrganOverviewPage.test.tsx; ExplorerPage.test.tsx"],
            ["FT-08 (TC-18)", "FR-043", "Mark Liver section reviewed and verify coverage updates across UI", "Coverage displays reviewed/total and rounded % consistently", "Updated immediately and matched calculation", "Pass", "ExplorerPage.test.tsx; DashboardPage.test.tsx"],
            ["FT-09 (TC-20)", "FR-045", "Save 5,001-char note in Bookmarks/Notes with PII warning visible", "Oversized note rejected with message; patient-data warning shown", "Rejected with clear error; warning visible", "Pass", "BookmarksPage.test.tsx"],
            ["FT-10 (TC-21)", "FR-046; FR-047", "Open profile pinned to older model version; view Surgical anatomy metadata", "Reviewer, date, version, notice shown; 3D disabled while text stays readable", "Text remained readable; 3D disabled with reason", "Pass", "ExplorerPage.test.tsx; OrganOverviewPage.test.tsx"],
            ["FT-11 (TC-24)", "§2.2; AC-13", "Check Landing, Help, and Terms pages for notices, credits, and zero patient upload", "Educational notice & CC BY 4.0 credits shown; no DICOM/patient upload", "All notices and credits verified", "Pass", "LandingPage.test.tsx; InfoPages.test.tsx"],
            ["FT-12 (SIM)", "SIM-001–006", "Run SimulatorPage in assessed mode (with assist credit deduction) and guided demo", "Assessed run deducts assisted steps and saves; guided demo is unscored", "All 5 SimulatorPage UI tests passed", "Pass", "SimulatorPage.test.tsx"],
        ],
        [10, 12, 22, 20, 16, 6, 14],
        font_pt=8.0,
    )

    add_h2(body, "4.4 Functional Testing Analysis")
    add_p(
        body,
        "Every black-box component suite passed (57/57, 100%). Validation messages, disabled-control tooltips, 13-section study ordering, and educational notices worked cleanly under simulated user interaction. Note that ESLint flagged 8 non-blocking warnings across component files (7 react-refresh export warnings and 1 unused eslint-disable comment in AnatomyModulePanel.tsx; logged as DEF-06), none of which affected runtime behavior.",
    )

    # ======================================================================
    # CHAPTER 5. INTEGRATION TESTING
    # ======================================================================
    add_h1(body, "Chapter 5. Integration Testing", page_break=True)

    add_h2(body, "5.1 Objectives and Integration Scope")
    add_p(
        body,
        "Integration testing checked the interfaces between Django REST API views, serializers, domain services, the relational database, real 3D GLB files on disk, OpenAPI 3.0 schemas, and frontend Zod API parsers. In total, 48 integration tests ran: 41 backend DRF API/DB/GLB integration tests (across 10 files in backend/tests/integration/) and 7 frontend API contract tests (frontend/src/api/contract.test.ts).",
    )

    add_h2(body, "5.2 Bottom-Up Integration Approach")
    add_p(
        body,
        "Integration followed the project's dependency order from lowest layer upward: (1) database models and seed_preop_data idempotency, (2) authentication, JWT token rotation/blacklist, and RBAC permission classes across all 5 roles, (3) anatomy catalogue, governance reviews, and immutable AuditEvent writes, (4) 3D model asset ingestion and live GLB scene-graph node verification against open-anatomy-3d-male-v0.1.0-pv2.glb, (5) study profiles, tours, private /users/me/* learning endpoints, and simulation run persistence, and (6) frontend-to-backend payload contract validation via test_frontend_contract.py and MSW/Zod contract.test.ts.",
    )

    add_h2(body, "5.3 Integration Test Cases and Results")
    add_p(
        body,
        "All 48 integration tests (41 backend + 7 frontend contract) passed (100%). Key interface checks are listed below.",
    )
    add_table(
        body,
        ["Test ID", "Components / Interface", "Interaction Tested", "Expected Result", "Actual Result", "Status", "Defect ID"],
        [
            ["IT-01", "accounts API <-> JWT & DB", "Register, 5-attempt lockout, JWT refresh rotation, logout blacklist, System Admin user endpoints", "401/423 lockout enforced; rotated tokens work; revoked rejected; non-admin gets 403", "All 7 tests in test_accounts_api.py passed", "Pass", "None"],
            ["IT-02", "anatomy API <-> DB & permissions", "Guest flag D-01, synonym search, draft/retired exclusion, immutable ID enforcement", "Guest blocked unless enabled; synonyms resolve; unpublished hidden; non-admin 403", "All 4 tests in test_anatomy_api.py passed", "Pass", "None"],
            ["IT-03", "assets API <-> GLB binary file", "Manifest contract (§7.2), /resolve-mesh on unmapped mesh (TC-09), GLB node parity check", "Every manifest node exists in open-anatomy-3d-male GLB; unmapped resolves to None", "All 7 tests (assets_api + register_open_anatomy) passed", "Pass", "None"],
            ["IT-04", "governance API <-> AuditEvent DB", "Non-admin 403 block on reviews/audits; Content Admin review recording & audit reads", "Strict RBAC separation; immutable AuditEvent records created", "Both tests in test_governance_api.py passed", "Pass", "None"],
            ["IT-05", "study API <-> model_version pin", "Published-only profiles/tours, Surgical anatomy metadata, older model version gating (TC-21)", "Incompatible 3D steps flagged disabled with reason; text returned cleanly", "All 4 tests in test_study_api.py passed", "Pass", "None"],
            ["IT-06", "learning API <-> /users/me/* scoping", "Progress 8/13 = 62% + v2->v3 notice, private notes IDOR block (TC-19), cascade delete, Educator coverage", "User B blocked (403/404); Educator sees coverage only (no notes); account delete wipes notes", "All 4 tests in test_learning_api.py passed", "Pass", "None"],
            ["IT-07", "simulation API <-> SimulationRun DB", "Auth gate on /simulation/config/ & /benchmarks/, run CRUD user isolation, assisted_steps validation (SIM-007)", "401 anon; cross-user delete 404; assisted_steps > completed_steps rejected (400)", "All 6 tests in test_simulation.py passed", "Pass", "None"],
            ["IT-08", "Backend <-> Frontend Contract & OpenAPI", "Live Django seeded responses vs. frontend API expectations, OpenAPI 3.0 schema, seed idempotency, TC-24 check", "Valid OpenAPI 3.0; zero forbidden patient/DICOM/survival routes; double-seeding idempotent", "All 7 tests (compliance + frontend_contract) + 7 MSW Zod tests passed", "Pass", "None"],
        ],
        [8, 17, 23, 21, 16, 7, 8],
        font_pt=8.1,
    )

    add_h2(body, "5.4 Integration Findings")
    add_p(
        body,
        "Backend-to-database and frontend-to-API JSON contracts agreed across every tested endpoint. In particular, test_mapping_only_references_nodes_present_in_the_glb confirmed that all 28 manifest components match real node names inside the compiled open-anatomy-3d-male-v0.1.0-pv2.glb file, and test_tc24_ac01_no_out_of_scope_routes_or_model_fields_exist confirmed zero DICOM, patient-record, MRI/CT, diagnosis, or survival-prediction routes or fields exist across all 8 Django apps.",
    )
    add_p(
        body,
        "Two integration gaps remain outside this test run: (1) live PostgreSQL 16 database migrations and queries were not exercised locally because pytest uses Django's testing SQLite backend, and (2) running Playwright E2E against the live Django server (E2E_LIVE_BACKEND=1) was not executed during this session.",
    )

    # ======================================================================
    # CHAPTER 6. OVERALL SYSTEM TESTING
    # ======================================================================
    add_h1(body, "Chapter 6. Overall System Testing", page_break=True)

    add_h2(body, "6.1 Objectives and System Scope")
    add_p(
        body,
        "Overall system testing evaluated PreOp Vision as an assembled web application through browser-level Playwright end-to-end tests, production bundle compilation, and non-functional quality checks. Sixteen system-level test activities were planned: 8 automated Playwright Chromium E2E tests (4 in e2e/journey.spec.ts and 4 in e2e/simulator.spec.ts) plus 8 staging/hardware/UAT checks.",
    )

    add_h2(body, "6.2 End-to-End Functional Testing")
    add_p(
        body,
        "All 8 Playwright tests were run in headless Chromium 156 against Vite mock mode (port 4179). Every single one of the 8 tests exited with status Failed, revealing two distinct root causes: 3 deterministic test-script failures (DEF-01) and 5 software-WebGL timeout failures (DEF-03). None of the 8 staging/manual checks were run yet.",
    )
    add_table(
        body,
        ["Test ID", "Workflow / Scenario", "Expected Result", "Actual Result", "Status", "Defect ID"],
        [
            ["ST-01", "e2e/journey.spec.ts: Login -> search Liver -> explorer -> 3D preset -> 8-step tour -> reviewed -> note -> reload", "Full study flow completes within 30s timeout and persists 9/13 progress after reload", "Progressed through model load (21%->66%->100%), preset apply/revert, and tour step 3/8, then timed out at 30s under software WebGL", "Fail", "DEF-03"],
            ["ST-02", "e2e/journey.spec.ts: Zero horizontal scroll at 1440 px across 8 routes (TC-22)", "scrollWidth <= innerWidth on every route", "Failed at line 85: SyntaxError parsing '<!doctype' because page.request.get() bypassed MSW and got index.html", "Fail", "DEF-01"],
            ["ST-03", "e2e/journey.spec.ts: Zero horizontal scroll at 1024 px across 8 routes (TC-22)", "scrollWidth <= innerWidth on every route", "Same deterministic page.request.get() -> HTML SyntaxError", "Fail", "DEF-01"],
            ["ST-04", "e2e/journey.spec.ts: Zero horizontal scroll at 375 px across 8 routes (TC-22)", "scrollWidth <= innerWidth on every route", "Same deterministic page.request.get() -> HTML SyntaxError", "Fail", "DEF-01"],
            ["ST-05", "e2e/simulator.spec.ts: Assessed keyboard run completes all 8 appendectomy steps & saves", "Score >= 70 with zero assists/errors; saves run", "Timed out at 120s during step 3 under CPU software WebGL rendering", "Fail", "DEF-03"],
            ["ST-06", "e2e/simulator.spec.ts: Cutting unligated appendicular artery triggers bleed; clamp stops it", "Haemorrhage warning appears and clears after clamp", "Timed out at 120s waiting on toolbar press during software WebGL frame stall", "Fail", "DEF-03"],
            ["ST-07", "e2e/simulator.spec.ts: Every assisted step (8/8) removes credit -> score 0", "Debrief shows 8 of 8 assisted and score 0", "Completed 6 of 8 steps before hitting 120s software WebGL timeout", "Fail", "DEF-03"],
            ["ST-08", "e2e/simulator.spec.ts: Guided demo runs 8 steps, unscored and unsaved", "Debrief shows Guided demo — not scored, no Save button", "Completed 6 of 8 steps before hitting 120s software WebGL timeout", "Fail", "DEF-03"],
            ["ST-09..16", "8 staging/manual checks: Edge/Firefox/Safari matrix, hardware 1080p FPS, 50 Mbps Lighthouse, axe WCAG, OWASP ZAP, DB backup drill, WebGL2 off, UAT", "All SRS §10 and §13.1 acceptance criteria pass on staging", "Not executed locally (require live HTTPS staging, target OS browsers, hardware GPU, and UAT participants)", "Not run", "—"],
        ],
        [9, 27, 20, 27, 8, 9],
        font_pt=8.0,
    )

    add_h2(body, "6.3 Non-Functional Testing")
    add_p(
        body,
        "Only quality checks actually measured on PreOp Vision v2.1 are listed with observed metrics below; characteristics requiring staging or dedicated hardware are marked Not run.",
    )
    add_table(
        body,
        ["Quality Characteristic", "Test Method / Conditions", "Target / Acceptance Criterion", "Observed Result", "Conclusion"],
        [
            [
                "Performance (Asset & Bundle Size)",
                "File size check on GLB assets and Vite production build (npm run build)",
                "Default full-body GLB <= 80 MB (NFR-002); clean code-split production build (NFR-001)",
                "open-anatomy-3d-male GLB = 8.55 MB (8,548,068 bytes); appendectomy GLB = 599.7 KB; Vite built in 1.72s; warning: three chunk = 1,064.94 kB (281.91 kB gzip) > 500 kB",
                "Partial pass (GLB well under 80 MB; chunk warning logged as DEF-04; 50 Mbps TTI & 30 FPS hardware checks not run)",
            ],
            [
                "Security & Privacy",
                "Automated API/unit security suite (lockout, JWT rotation/revocation, RBAC, IDOR, log redaction, TC-24 scan)",
                "Server-side RBAC (AC-11), strict /users/me isolation (AC-10), zero secrets/notes in logs (NFR-011), zero patient data (NFR-008)",
                "All automated auth, RBAC, IDOR, XSS/plain-text, and SensitiveDataLogFilter tests passed; OWASP ZAP scan not run",
                "Automated controls pass; live HTTPS / OWASP ZAP scan pending on staging",
            ],
            [
                "Reliability & Maintainability",
                "Django check, ruff, tsc, eslint, OpenAPI 3.0 schema check, seed idempotency, CI workflow inspection",
                "Zero lint/type errors; valid OpenAPI 3.0; automated CI running unit, API, and E2E suites",
                "manage.py check, tsc, OpenAPI, and seed idempotency passed; ruff found 4 import errors (DEF-05); eslint had 0 errors / 8 warnings (DEF-06); .github/workflows/django.yml is an outdated Python 3.7–3.9 stub (DEF-02)",
                "Needs fixes (DEF-02 and DEF-05 open; PostgreSQL backup/restore drill not run)",
            ],
            [
                "Compatibility",
                "Playwright Chromium 156 headless run; static check of WebGL2 fallback i18n strings",
                "Pass Chrome 155–156, Edge 155–156, Firefox 154–155, Safari 26.0–26.1 with WebGL2 (SRS §3.3)",
                "Chromium 156 E2E failed due to DEF-01 and software WebGL timeouts (DEF-03); Edge, Firefox, Safari not run",
                "Not yet met; requires DEF-01 fix and hardware-GPU cross-browser run",
            ],
            [
                "Accessibility & Usability",
                "eslint-plugin-jsx-a11y static lint + RTL accessible role queries across 57 UI tests",
                "Keyboard accessible, visible focus, WCAG 2.2 AA contrast (NFR-006)",
                "0 jsx-a11y lint errors (1 unused disable directive warning); full axe DevTools audit and UAT sessions not run",
                "Automated static baseline clean; manual axe & UAT pending",
            ],
        ],
        [15, 21, 21, 27, 16],
        font_pt=8.0,
    )

    add_h2(body, "6.4 System Testing Findings")
    add_p(
        body,
        "Running the real browser suite proved valuable because unit and component tests alone could not catch two system-level problems: the mock-mode mismatch in e2e/journey.spec.ts (DEF-01) and severe main-thread contention under software WebGL (DEF-03). In addition, inspecting the repository CI configuration revealed that .github/workflows/django.yml would fail on push because it still targets Python 3.7–3.9 at the root folder instead of backend/ on Python 3.12 (DEF-02). Production bundling succeeded cleanly in 1.72s and correctly stripped dev-only routes.",
    )

    # ======================================================================
    # CHAPTER 7. REGRESSION TESTING
    # ======================================================================
    add_h1(body, "Chapter 7. Regression Testing", page_break=True)

    add_h2(body, "7.1 Changes That Triggered Regression Testing")
    add_p(
        body,
        "Regression testing was triggered by five recent changes leading up to PreOp Vision v2.1:",
    )
    add_bullet(body, "CHG-01 (25 Nov 2026 — Open Anatomy 3D migration): Updated anatomy study profiles, tours, and assets to use the Open Anatomy 3D male model (open-anatomy-3d-male v0.1.0-pv2).")
    add_bullet(body, "CHG-02 (16 Dec 2026 — Public info pages): Updated application footer links and public /help and /terms pages.")
    add_bullet(body, "CHG-03 (16 Dec 2026 — Code structure cleanup): Refactored frontend and backend modules for readability and maintainability.")
    add_bullet(body, "CHG-04 (16 Dec 2026 — Surgical simulator core): Added backend apps/simulation, frontend /simulator route, ATLS vitals engine, scoring engine, and updated TC-24 compliance checks under the SRS v2.1 addendum.")
    add_bullet(body, "CHG-05 (16 Dec 2026 — Open Appendectomy rules): Added 8-step procedure rules, assisted-step score deduction, updated API schemas, and removed unused WebXR hand GLB files.")

    add_h2(body, "7.2 Regression Test Selection Strategy")
    add_p(
        body,
        "Because the full automated SRS v2.0 baseline runs quickly (under 35 seconds total across backend and frontend), a 'retest-all' strategy was chosen for the automated core suites rather than picking only a tiny subset. All 62 pre-existing backend tests (covering accounts, anatomy, assets, governance, learning, study, compliance, and frontend contract) and all 92 pre-existing frontend core tests (covering landing, auth, explorer, 3D adapter, capabilities, stores, study profiles, library, bookmarks, settings, and info pages) were re-executed on PreOp Vision v2.1 — 154 regression tests in total.",
    )

    add_h2(body, "7.3 Regression Execution Results")
    add_table(
        body,
        ["Reg. ID", "Change Ref", "Selected Test Suite", "Reason Selected", "Previous Result", "Current Result", "Status"],
        [
            ["REG-01", "CHG-04; CHG-05", "Backend core unit suite (27 tests)", "Verify shared auth, anatomy, asset, governance, and study models stayed intact after adding apps/simulation", "27/27 Pass", "27/27 Pass", "Pass"],
            ["REG-02", "CHG-04; CHG-05", "Backend core integration suite (35 tests)", "Check URL routing, OpenAPI 3.0 schema, TC-24 compliance, and seed idempotency", "35/35 Pass", "35/35 Pass", "Pass"],
            ["REG-03", "CHG-01; CHG-05", "Frontend 3D viewer & store suites (28 tests)", "Confirm ModelAssetAdapter, capability gating, gpuProfile, and Zustand stores were unaffected by SimulatorSceneAdapter", "28/28 Pass", "28/28 Pass", "Pass"],
            ["REG-04", "CHG-02; CHG-05", "Frontend core UI & contract suites (64 tests)", "Confirm router, AppShell, auth, explorer, study, library, bookmarks, settings, and /help /terms pages still pass", "64/64 Pass", "64/64 Pass", "Pass"],
        ],
        [9, 13, 21, 26, 11, 11, 9],
        font_pt=8.1,
    )

    add_h2(body, "7.4 Retesting and Regression Analysis")
    add_p(
        body,
        "We separated feature verification of the new simulator (58 new tests: 6 backend test_simulation.py + 52 frontend simulator/spike tests, all 58 passing) from regression checks on existing features (154 pre-existing tests, all 154 passing). Zero regressions appeared in any existing backend API or frontend study workflow. The main regression gap is automated CI execution itself: because .github/workflows/django.yml (DEF-02) is broken, these regression checks only run manually today instead of automatically on every Git push.",
    )

    # ======================================================================
    # CHAPTER 8. DEFECT MANAGEMENT
    # ======================================================================
    add_h1(body, "Chapter 8. Defect Management", page_break=True)

    add_h2(body, "8.1 Defect Recording and Classification")
    add_p(
        body,
        "Every issue found during execution or code/configuration review was recorded with a unique ID, linked test case, reproduction steps, expected vs. actual result, and environment details. Severity reflects technical or operational impact (Critical = crash/data leak/security breach; High = broken core check or pipeline; Medium = workaround exists or non-blocking quality issue; Low = cosmetic or warning). Priority reflects fix urgency (P0 Immediate, P1 High, P2 Normal, P3 Low). Because this testing pass evaluated PreOp Vision v2.1 as a fixed release snapshot without modifying application code, all found defects remain Open or Deferred for the next development sprint.",
    )

    add_h2(body, "8.2 Defect Summary")
    add_table(
        body,
        ["Defect ID", "Short Description", "Severity", "Priority", "Status", "Related Test ID"],
        [
            ["DEF-01", "e2e/journey.spec.ts TC-22 responsive tests fail in mock mode because page.request.get() bypasses MSW and receives HTML", "High", "P1 — High", "Open / New", "ST-02, ST-03, ST-04"],
            ["DEF-02", "Legacy .github/workflows/django.yml targets Python 3.7–3.9 at repo root with manage.py test; does not run pytest, Vitest, or Playwright", "High", "P1 — High", "Open / New", "CI / Regression"],
            ["DEF-03", "Playwright Chromium E2E tests (journey Test 1 and simulator Tests 5–8) time out at 30s/120s under headless CPU software WebGL", "Medium", "P2 — Normal", "Open / New", "ST-01, ST-05..08"],
            ["DEF-04", "Vite production build warns three chunk is 1,064.94 kB (> 500 kB); Vitest logs THREE_CJS_DEPRECATED warning", "Medium", "P2 — Normal", "Open / New", "Build / Unit"],
            ["DEF-05", "ruff check reports 4 lint errors (2 unsorted import blocks, 2 unused imports in seed_preop_data.py and test_register_open_anatomy.py)", "Medium", "P2 — Normal", "Open / New", "Static QA"],
            ["DEF-06", "eslint reports 8 warnings (7 react-refresh/only-export-components warnings + 1 unused eslint-disable in AnatomyModulePanel.tsx)", "Low", "P3 — Low", "Open / New", "Static QA"],
            ["DEF-07", "Seeded organ study text uses placeholder demo copy ([Clinical reviewer]); SRS v2.1 addendum awaits formal PO/Supervisor sign-off", "Medium", "P2 — Normal", "Deferred / accepted risk", "Gate C / TC-42"],
        ],
        [10, 42, 10, 12, 13, 13],
        font_pt=8.1,
    )

    add_h2(body, "8.3 Defect Status Analysis")
    add_table(
        body,
        ["Status", "Number of Defects"],
        [
            ["Open / New", "6"],
            ["In progress", "0"],
            ["Fixed – awaiting verification", "0"],
            ["Closed after successful retest", "0"],
            ["Reopened", "0"],
            ["Deferred / accepted risk", "1"],
            ["Rejected / duplicate", "0"],
            ["TOTAL", "7"],
        ],
        [72, 28],
        bold_last_row=True,
        right_align_cols={1},
    )

    add_h2(body, "8.4 Significant Defect Descriptions")
    add_p(
        body,
        [("DEF-01 (High / P1 — Playwright TC-22 Mock Failure): ", "b"), "In frontend/e2e/journey.spec.ts lines 84–85, the three responsive overflow tests (1440 px, 1024 px, 375 px) call page.request.get('/api/v1/study-profiles/?structure=liver'). Because Playwright's page.request API runs in Node.js outside the browser page, it bypasses the MSW Service Worker used by npm run test:e2e (dev:mock). Vite serves index.html instead of JSON, causing SyntaxError: Unexpected token '<', \"<!doctype \"... is not valid JSON. Fix: fetch the profile ID inside page.evaluate(() => fetch(...)) or fall back cleanly when content-type is not JSON."],
    )
    add_p(
        body,
        [("DEF-02 (High / P1 — Broken CI Workflow): ", "b"), "The repository workflow at .github/workflows/django.yml configures a Python 3.7/3.8/3.9 matrix and runs pip install -r requirements.txt and python manage.py test from the repository root. The actual backend lives under backend/ on Python 3.12 with pytest, and the frontend has no CI job at all. Impact: automated regression tests cannot guard pull requests until the workflow is replaced."],
    )
    add_p(
        body,
        [("DEF-03 (Medium / P2 — Headless Software-WebGL Timeouts): ", "b"), "When running Playwright Chromium in a headless container without hardware GPU pass-through, SwiftShader CPU rendering caused open-anatomy-3d-male shader compilation to fluctuate around 28–36 seconds (exceeding the 30s timeout in journey.spec.ts) and slowed simulator interactions so 8-step runs reached step 6–7 before the 120s ceiling. Fix: run browser E2E on a GPU-enabled runner or add a lightweight software-WebGL test profile with reduced shader cost in CI."],
    )
    add_p(
        body,
        [("DEF-05 (Medium / P2 — Backend Ruff Lint Failures): ", "b"), "Running .venv/bin/ruff check apps config tests returned exit code 1 with 4 auto-fixable errors: unsorted imports (I001) and unused imports mark_manual_interaction_tested and derived_glb_path (F401) in apps/common/management/commands/seed_preop_data.py, plus unsorted imports in tests/integration/test_register_open_anatomy.py. Fix: run ruff check --fix apps config tests."],
    )

    add_h2(body, "8.5 Outstanding Defects and Risks")
    add_p(
        body,
        "Zero Critical security, crash, or data-leak defects were found. Six defects remain Open (2 High: DEF-01, DEF-02; 3 Medium: DEF-03, DEF-04, DEF-05; 1 Low: DEF-06) and 1 governance item (DEF-07) is tracked as Deferred pending clinical and supervisor review. Leaving DEF-01 and DEF-02 unresolved would keep automated CI and responsive E2E checks failing, so both should be resolved before staging acceptance.",
    )

    # ======================================================================
    # CHAPTER 9. RESULTS AND DISCUSSION
    # ======================================================================
    add_h1(body, "Chapter 9. Results and Discussion", page_break=True)

    add_h2(body, "9.1 Overall Test Execution Summary")
    add_table(
        body,
        ["Testing Activity", "Planned", "Passed", "Failed", "Blocked", "Not Run", "Pass Rate"],
        [
            ["Unit testing (27 backend + 80 frontend)", "107", "107", "0", "0", "0", "100.0%"],
            ["Functional testing (12 frontend black-box UI suites)", "57", "57", "0", "0", "0", "100.0%"],
            ["Integration testing (41 backend API/DB/GLB + 7 MSW/Zod)", "48", "48", "0", "0", "0", "100.0%"],
            ["Overall system testing (8 Playwright E2E + 8 staging/UAT)", "16", "0", "8", "0", "8", "0.0%"],
            ["Regression testing (core SRS v2.0 re-runs post-v2.1)", "154", "154", "0", "0", "0", "100.0%"],
            ["TOTAL (All Recorded Executions)", "382", "366", "8", "0", "8", "97.86%"],
        ],
        [42, 9, 9, 9, 9, 10, 12],
        bold_last_row=True,
        right_align_cols={1, 2, 3, 4, 5, 6},
        font_pt=8.4,
    )
    add_p(
        body,
        "Pass rate formula: Pass rate = Passed / (Passed + Failed) x 100. Across all 374 executed test runs (denominator = 366 passed + 8 failed; 0 blocked and 8 not run excluded from denominator), the overall pass rate is 97.86%. Counting unique test cases only (excluding the 154 regression re-runs to avoid double-counting), 228 unique tests were planned: 212 passed, 8 failed, and 8 were not run, giving a unique executed pass rate of 212 / 220 = 96.36%.",
        size_pt=9.2,
    )

    add_h2(body, "9.2 Results by Testing Level")
    add_p(
        body,
        "Unit (100%), functional component (100%), integration (100%), and regression (100%) layers all passed without a single failure. Every runtime failure occurred at the Overall System Testing layer (Playwright Chromium E2E: 0/8 passed). This pattern is common in 3D web applications: mocked JSDOM and DRF API tests verify logic and contracts reliably, whereas full browser runs expose environment-sensitive issues such as Service Worker routing boundaries (DEF-01) and WebGL shader compilation time on software GPUs (DEF-03).",
    )

    add_h2(body, "9.3 Defect Analysis")
    add_p(
        body,
        "Seven defects were recorded: 0 Critical, 2 High (28.6%), 4 Medium (57.1%), and 1 Low (14.3%). Two clear root-cause themes stood out: (1) Test infrastructure and CI drift (DEF-01, DEF-02, DEF-03) — automated test tooling fell slightly behind rapid feature work, and (2) Code hygiene and bundle warnings (DEF-04, DEF-05, DEF-06) — minor import and chunk-size warnings accumulated during the v2.1 simulator updates. Importantly, zero defects were found in security enforcement, access control, data isolation, or anatomical ID mapping.",
    )

    add_h2(body, "9.4 Coverage and Requirement Traceability")
    add_p(
        body,
        "Backend automated tests covered 94.30% of statements (3,142 / 3,332) and 80.04% of branches (453 / 566), yielding 91.87% combined coverage. Every SRS v2.0 requirement (47 FRs, 10 ASSETs, 14 NFRs, 14 ACs, 5 Feasibility Gates) and SRS v2.1 simulator requirement (SIM-001 to SIM-007) is linked to planned tests in docs/testing/requirement-traceability-matrix.csv. Table 9.2 summarizes traceability status by requirement group.",
    )
    add_table(
        body,
        ["Requirement Group", "Summary", "Linked Test Suites / IDs", "Latest Status", "Outstanding Issue"],
        [
            ["Auth, RBAC & Privacy (§3.1, FR-044/045, AC-10/11)", "Login, 5-attempt lockout, JWT rotation/revocation, 5 roles, private notes/bookmarks, cascade delete", "test_accounts*, test_learning*, auth.test.tsx, BookmarksPage.test.tsx", "Passed (automated)", "Live HTTPS & OWASP ZAP scan pending"],
            ["Workspace, Catalogue & Study (FR-001–043, 046–047)", "Single-route Explorer, synonym search, 13 sections, chips, presets, 8-step tour, coverage math", "test_anatomy*, test_study*, ExplorerPage, LibraryPage, OrganOverview, stores", "Passed (unit/int); Partial (E2E)", "ST-01 timed out under software WebGL (DEF-03); Gate C clinical review open (DEF-07)"],
            ["3D Assets & Capabilities (ASSET-001–010, FR-023–035)", "Provenance, licenses, manifest-only hit test, 28-node GLB parity, disabled text-only/fused controls", "test_assets*, test_register_open_anatomy, ModelAssetAdapter, capabilities", "Passed (automated)", "Manual Blender visual sign-off record pending"],
            ["SRS v2.1 Open Appendectomy Simulator (SIM-001–007)", "Lazy /simulator route, 8-step rules, ATLS vitals, Heidelberg scoring, assisted-step deduction, API runs", "test_simulation.py, procedureRules, scoringEngine, vitalsEngine, SimulatorPage", "Passed (unit/int); Fail (E2E)", "ST-05..08 timed out on headless CPU SwiftShader (DEF-03); PO sign-off pending (DEF-07)"],
            ["Non-Functional & Scope (§2.2, §3.3, §4.3, NFR-001–014)", "Performance budgets, GPU tiers, responsive 1440/1024/375, exact browsers, WCAG, logging, TC-24", "test_compliance*, test_common, gpuProfile, journey.spec.ts, Vite build", "Partial", "TC-22 E2E broken in mock mode (DEF-01); Edge/Firefox/Safari, FPS, Lighthouse, axe, backup drill not run"],
        ],
        [18, 25, 22, 13, 22],
        font_pt=8.0,
    )

    add_h2(body, "9.5 Interpretation and Quality Assessment")
    add_p(
        body,
        "The core backend and frontend engineering of PreOp Vision is in strong shape: 212 out of 212 automated unit, functional, and integration tests pass with 91.87% backend coverage, strict privacy isolation, clean TypeScript compilation, and zero regressions after adding the v2.1 simulator. However, the product is not yet ready for unconditional production release because end-to-end browser verification, CI automation, multi-browser checks, hardware-GPU profiling, and clinical review remain incomplete.",
    )

    add_h2(body, "9.6 Threats to Validity / Limitations")
    add_bullet(body, "Headless software WebGL: CPU SwiftShader rendering in the local container is far slower than a student laptop GPU, causing E2E timeouts that limit confidence in browser-level 3D flows until tested on real GPUs.")
    add_bullet(body, "Single browser engine: Only Chromium 156 was executed locally; Safari 26.x, Firefox 154–155, and Edge 155–156 remain untested.")
    add_bullet(body, "Mock vs. live backend gap: Frontend component and E2E tests used MSW mocks rather than a live PostgreSQL-backed Django staging instance.")
    add_bullet(body, "Missing frontend coverage tool: Statement and branch percentages were measured for Django only, not for TypeScript/React files.")
    add_bullet(body, "No human clinical or usability testing yet: Clinical Reviewer approval (Gate C) and 3–5 participant UAT sessions (TC-42) are still pending.")

    # ======================================================================
    # CHAPTER 10. CONCLUSION AND RECOMMENDATIONS
    # ======================================================================
    add_h1(body, "Chapter 10. Conclusion and Recommendations", page_break=True)

    add_h2(body, "10.1 Conclusion")
    add_p(
        body,
        "Testing met its core verification goals for backend logic, API contracts, frontend component behavior, code coverage (91.87% vs. 80.0% target), and regression safety (154/154 core SRS v2.0 tests passed after v2.1 simulator changes). At the same time, system-level execution uncovered 6 actionable open defects (2 High, 3 Medium, 1 Low) and confirmed that 8 staging, cross-browser, performance, and clinical acceptance checks have not yet been run. PreOp Vision therefore partially meets release acceptance criteria today and requires targeted fixes and staging sign-off before production launch.",
    )

    add_h2(body, "10.2 Recommendations")
    add_bullet(body, "Fix DEF-01 immediately: Update e2e/journey.spec.ts (TC-22) to fetch the Liver profile ID through browser fetch() (or fall back safely when MSW is active) so npm run test:e2e passes cleanly in both mock and live modes.")
    add_bullet(body, "Fix DEF-02 immediately: Replace .github/workflows/django.yml with a unified CI workflow running Python 3.12 pytest (--cov=apps, >= 80%), ruff check, Node 20+ tsc, eslint, Vitest, Vite build, and Playwright.")
    add_bullet(body, "Clean up code hygiene (DEF-04, DEF-05, DEF-06): Run ruff check --fix on backend, resolve the 8 ESLint warnings, remove CommonJS require('three') in tests, and split or tune Three.js vendor chunking.")
    add_bullet(body, "Complete staging and hardware-GPU testing (ST-09 to ST-16 & DEF-03): Run Playwright E2E against a live PostgreSQL staging server (E2E_LIVE_BACKEND=1) on hardware GPUs across Chrome, Edge, Firefox, and macOS Safari, plus Lighthouse (50 Mbps), axe DevTools WCAG 2.2 AA, OWASP ZAP, and PostgreSQL backup/restore tests.")
    add_bullet(body, "Complete governance sign-offs (DEF-07): Obtain formal Supervisor / Product-Owner approval on the SRS v2.1 simulation addendum and complete Clinical Reviewer approval and 3–5 user UAT sessions before release.")
    add_bullet(body, "Add frontend coverage tracking: Install @vitest/coverage-v8 so frontend statement and branch coverage are tracked alongside backend pytest-cov.")

    add_h2(body, "10.3 Overall Testing Recommendation")
    add_note(
        body,
        "Selected Recommendation",
        "Recommended conditionally, subject to specified actions and accepted risks.",
    )
    add_p(
        body,
        "PreOp Vision v2.1 is recommended conditionally to advance to the staging and User Acceptance Testing stage once DEF-01 (Playwright TC-22 mock bug), DEF-02 (CI workflow), and DEF-05 (ruff errors) are fixed. Production release should wait until hardware-GPU Playwright E2E, cross-browser checks, OWASP/WCAG audits, and Clinical Reviewer / Product-Owner sign-offs (DEF-07) are completed.",
    )

    # ======================================================================
    # REFERENCES
    # ======================================================================
    add_h1(body, "References", page_break=True)
    add_bullet(body, "PreOp Vision Software Requirements Specification (SRS), Version 2.0, 24 November 2026 (PreOp_Vision_SRS_v1.0.pdf).")
    add_bullet(body, "PreOp Vision — SRS v2.1 Scope-Change Addendum: Educational Surgical Training Simulator, 16 December 2026 (docs/SRS-v2.1-simulation-addendum.md).")
    add_bullet(body, "PreOp Vision Master Software Testing Plan (PV-STP-2.0), Version 2.0, 24 November 2026 (PreOp Vision — Software Testing Plan.pdf; docs/testing/requirement-traceability-matrix.csv).")
    add_bullet(body, "IEEE Std 829-2008, IEEE Standard for Software and System Test Documentation.")
    add_bullet(body, "ISO/IEC/IEEE 29119-3:2021, Software and systems engineering — Software testing — Part 3: Test documentation.")
    add_bullet(body, "Open Anatomy 3D (anatomy-male.glb v0.1.0, CC BY 4.0), adapted from BodyParts3D (DBCLS), HuBMAP Human Reference Atlas, and MakeHuman (backend/apps/assets/data/open_anatomy_3d_male.json).")
    add_bullet(body, "Django 5.2, Django REST Framework 3.18, pytest 9.1, pytest-cov 5.0, Vitest 5.1, React Testing Library 16.3, and Playwright 1.65 official documentation.")

    # ======================================================================
    # APPENDICES (A–H — concise, concrete, real evidence)
    # ======================================================================
    add_h1(body, "Appendices", page_break=True)

    add_h2(body, "Appendix A – Detailed Test Suite Breakdown")
    add_p(body, "Summary of all 43 automated test files executed on PreOp Vision v2.1 (212 passed in pytest/Vitest; 8 failed in headless Playwright):")
    add_table(
        body,
        ["Layer / Location", "Test Files", "Count", "Outcome"],
        [
            ["Backend Unit (backend/tests/unit/)", "test_accounts (5), test_anatomy (3), test_assets (4), test_common (7), test_governance (2), test_learning (2), test_study (4)", "27", "27 Passed (100%)"],
            ["Backend Integration (backend/tests/integration/)", "test_accounts_api (7), test_anatomy_api (4), test_assets_api (3), test_compliance_and_seeding (5), test_frontend_contract (2), test_governance_api (2), test_learning_api (4), test_register_open_anatomy (4), test_simulation (6), test_study_api (4)", "41", "41 Passed (100%)"],
            ["Frontend Unit (frontend/src/)", "coverage (3), searchMatch (2), stores (9), simulatorStore (5), ModelAssetAdapter (6), capabilities (8), gpuProfile (5), procedureRules (28), scoringEngine (7), vitalsEngine (3), handGesture (2), xpbdRope (2)", "80", "80 Passed (100%)"],
            ["Frontend Functional UI (frontend/src/)", "AppShell (3), auth (10), BookmarksPage (6), DashboardPage (2), ExplorerPage (11), InfoPages (3), LandingPage (2), LearnPage (3), LibraryPage (4), SettingsPage (6), SimulatorPage (5), OrganOverviewPage (2)", "57", "57 Passed (100%)"],
            ["Frontend API Contract (frontend/src/api/)", "contract.test.ts (7)", "7", "7 Passed (100%)"],
            ["Playwright E2E (frontend/e2e/)", "journey.spec.ts (4), simulator.spec.ts (4)", "8", "0 Passed / 8 Failed (DEF-01, DEF-03)"],
        ],
        [24, 48, 9, 19],
        font_pt=8.0,
    )

    add_h2(body, "Appendix B – White-Box Coverage by Backend App (pytest-cov)")
    add_table(
        body,
        ["Django App", "Statements", "Covered", "Stmt %", "Branches", "Full Br.", "Branch %"],
        [
            ["apps/accounts", "453", "426", "94.0%", "48", "37", "77.1%"],
            ["apps/anatomy", "517", "480", "92.8%", "58", "44", "75.9%"],
            ["apps/assets", "564", "519", "92.0%", "150", "111", "74.0%"],
            ["apps/common", "393", "378", "96.2%", "106", "96", "90.6%"],
            ["apps/governance", "117", "115", "98.3%", "6", "6", "100.0%"],
            ["apps/learning", "484", "452", "93.4%", "60", "47", "78.3%"],
            ["apps/simulation", "152", "147", "96.7%", "20", "16", "80.0%"],
            ["apps/study", "652", "625", "95.9%", "118", "96", "81.4%"],
            ["TOTAL (combined pytest-cov: 91.87%)", "3,332", "3,142", "94.30%", "566", "453", "80.04%"],
        ],
        [34, 11, 11, 11, 11, 11, 11],
        bold_last_row=True,
        right_align_cols={1, 2, 3, 4, 5, 6},
        font_pt=8.2,
    )

    add_h2(body, "Appendix C – Black-Box Boundary & Partition Records")
    add_table(
        body,
        ["Input / Rule", "Valid Partition / Boundary", "Invalid / Negative Boundary", "Verified Outcome"],
        [
            ["Failed sign-ins (TC-02)", "Attempts 1–4 -> HTTP 401; retry after unlock/expiry succeeds", "Attempt 5 -> HTTP 423 ACCOUNT_LOCKED (900 s)", "Passed (backend + frontend)"],
            ["Study note text (TC-20)", "0 to 5,000 plain-text characters", "5,001 chars (NOTE_TOO_LONG); <script>/HTML tags (HTML_NOT_ALLOWED)", "Passed (backend + frontend)"],
            ["Component opacity (TC-12)", "10% to 100%, step <= 10%, default 100%", "0%, negative, or > 100% rejected/clamped", "Passed (backend + frontend)"],
            ["Simulator assisted steps", "0 <= assisted_steps <= completed_steps (8/8 -> score 0)", "assisted_steps > completed_steps -> HTTP 400", "Passed (test_simulation + scoringEngine)"],
            ["Responsive widths (TC-22)", "1440 px (3-col), 1024 px (drawers), 375 px (1-col)", "scrollWidth > innerWidth", "Failed in mock E2E due to DEF-01"],
        ],
        [22, 28, 30, 20],
        font_pt=8.1,
    )

    add_h2(body, "Appendix D – Integration & System Evidence Summary")
    add_bullet(body, "Backend pytest command: .venv/bin/pytest --cov=apps --cov-branch --cov-report=term-missing -v -> 68 passed in 18.60s (91.87% total coverage).")
    add_bullet(body, "Frontend Vitest command: npm test -- --reporter=verbose -> 25 passed (25 files), 144 passed (144 tests) in 15.05s.")
    add_bullet(body, "Frontend build command: npm run typecheck && npm run build -> tsc clean; Vite built production dist/ in 1.72s (largest chunk: three-Bje3dsbY.js 1,064.94 kB / 281.91 kB gzip).")
    add_bullet(body, "Playwright command: npx playwright test --project=chromium (Vite dev:mock on port 4179) -> 8 failed (3 deterministic DEF-01 SyntaxError, 5 software-WebGL timeouts DEF-03).")

    add_h2(body, "Appendix E – Regression Change Trace")
    add_p(body, "Core SRS v2.0 regression suite (154 automated tests) re-verified cleanly on PreOp Vision v2.1 following changes CHG-01 through CHG-05. Companion execution workbook and RTM files live in docs/testing/test-case-execution-sheet.csv and docs/testing/requirement-traceability-matrix.csv.")

    add_h2(body, "Appendix F – Detailed Defect Log Reference")
    add_p(body, "Full structured defect log schema and tracking file: docs/testing/defect-log-template.csv. Open defects for sprint backlog: DEF-01 (journey.spec.ts line 85), DEF-02 (.github/workflows/django.yml), DEF-03 (software-WebGL E2E timeouts), DEF-04 (Vite three chunk size & THREE_CJS_DEPRECATED), DEF-05 (ruff 4 import errors), DEF-06 (eslint 8 warnings), and DEF-07 (clinical & PO sign-offs).")

    add_h2(body, "Appendix G – Redacted Log & Privacy Hygiene Check")
    add_p(body, "All logs and command outputs collected during testing were checked for sensitive data. No passwords, JWT tokens, email credentials, or private study note contents appear in this report. Unit test test_sensitive_data_log_filter_redacts_secrets_notes_and_search_input confirmed server-side redaction.")

    add_h2(body, "Appendix H – Environment & Version Snapshot")
    add_p(body, "Host: Arch Linux 7.3.6-arch1-1 x86_64 · CPU: Intel Core i7-8665U (8 threads) · RAM: 14 GiB · Python 3.12.15 · Django 5.2.18 · Node v24.15.0 · npm 11.12.1 · Chrome for Testing 156.0.8078.4 · Software version: PreOp Vision v2.1 · Primary 3D model: open-anatomy-3d-male v0.1.0-pv2 (CC BY 4.0, 8.55 MB).")

    # ======================================================================
    # Section properties (A4, 1" margins, header/footer refs, titlePg)
    # ======================================================================
    sectpr = sub(body, "sectPr")
    hdr_ref = sub(sectpr, "headerReference", {"type": "default"})
    hdr_ref.set(f"{{{R_NS}}}id", "rId2")
    ftr_ref = sub(sectpr, "footerReference", {"type": "default"})
    ftr_ref.set(f"{{{R_NS}}}id", "rId3")
    sub(sectpr, "pgSz", {"w": str(PAGE_W), "h": str(PAGE_H)})
    sub(
        sectpr,
        "pgMar",
        {
            "top": str(MARGIN),
            "right": str(MARGIN),
            "bottom": str(MARGIN),
            "left": str(MARGIN),
            "header": "720",
            "footer": "720",
            "gutter": "0",
        },
    )
    sub(sectpr, "titlePg")

    return etree.tostring(doc, xml_declaration=True, encoding="UTF-8", standalone=True)


# ---------------------------------------------------------------------------
# Supporting OOXML parts (minimal styles, numbering, header, footer, rels)
# ---------------------------------------------------------------------------
STYLES_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="{W_NS}">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:color w:val="{INK_BODY}"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
        <w:lang w:val="en-US"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="120" w:line="276" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>

  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:keepLines/>
      <w:pBdr>
        <w:bottom w:val="single" w:sz="6" w:space="4" w:color="{RULE_HEAD}"/>
      </w:pBdr>
      <w:spacing w:before="200" w:after="140"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="{INK_STRONG}"/>
      <w:sz w:val="29"/>
      <w:szCs w:val="29"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:keepLines/>
      <w:spacing w:before="220" w:after="80"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="{INK_STRONG}"/>
      <w:sz w:val="23"/>
      <w:szCs w:val="23"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="160" w:after="60"/>
      <w:outlineLvl w:val="2"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="{RULE_DARK}"/>
      <w:sz w:val="21"/>
      <w:szCs w:val="21"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="ListBullet">
    <w:name w:val="List Bullet"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="70" w:line="264" w:lineRule="auto"/>
      <w:ind w:left="360" w:hanging="220"/>
    </w:pPr>
  </w:style>
</w:styles>
""".encode("utf-8")

NUMBERING_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="{W_NS}">
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="•"/>
      <w:lvlJc w:val="left"/>
      <w:pPr><w:ind w:left="360" w:hanging="200"/></w:pPr>
      <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="{INK_MUTED}"/></w:rPr>
    </w:lvl>
  </w:abstractNum>
  <w:num w:numId="1">
    <w:abstractNumId w:val="0"/>
  </w:num>
</w:numbering>
""".encode("utf-8")

HEADER_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="{W_NS}">
  <w:p>
    <w:pPr>
      <w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="{RULE_LIGHT}"/></w:pBdr>
      <w:jc w:val="right"/>
      <w:spacing w:after="0"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="{INK_SUBTLE}"/><w:sz w:val="17"/></w:rPr>
      <w:t>PreOp Vision — Software Testing Report</w:t>
    </w:r>
  </w:p>
</w:hdr>
""".encode("utf-8")

FOOTER_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="{W_NS}">
  <w:p>
    <w:pPr>
      <w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="{RULE_LIGHT}"/></w:pBdr>
      <w:tabs><w:tab w:val="right" w:pos="{CONTENT_W}"/></w:tabs>
      <w:spacing w:after="0"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="{INK_SUBTLE}"/><w:sz w:val="17"/></w:rPr>
      <w:t xml:space="preserve">PreOp Vision v2.1 · Educational Use Only\tPage </w:t>
    </w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:color w:val="{INK_SUBTLE}"/><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="{INK_SUBTLE}"/><w:sz w:val="17"/></w:rPr>
      <w:t xml:space="preserve"> of </w:t>
    </w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:color w:val="{INK_SUBTLE}"/><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>
""".encode("utf-8")

SETTINGS_XML = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="{W_NS}">
  <w:updateFields w:val="true"/>
  <w:defaultTabStop w:val="720"/>
</w:settings>
""".encode("utf-8")

CONTENT_TYPES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
""".encode("utf-8")

ROOT_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
""".encode("utf-8")

DOC_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
  <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signature.png"/>
</Relationships>
""".encode("utf-8")

CORE_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:dcterms="http://purl.org/dc/terms/"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>PreOp Vision — Software Testing Report</dc:title>
  <dc:subject>Software Testing Techniques</dc:subject>
  <dc:creator>Solide AZE</dc:creator>
</cp:coreProperties>
""".encode("utf-8")

APP_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>PreOp Vision Report Builder</Application>
</Properties>
""".encode("utf-8")


def main() -> None:
    doc_xml = build_document_xml()
    with zipfile.ZipFile(OUT_DOCX, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES_XML)
        z.writestr("_rels/.rels", ROOT_RELS_XML)
        z.writestr("word/document.xml", doc_xml)
        z.writestr("word/_rels/document.xml.rels", DOC_RELS_XML)
        z.writestr("word/styles.xml", STYLES_XML)
        z.writestr("word/numbering.xml", NUMBERING_XML)
        z.writestr("word/settings.xml", SETTINGS_XML)
        z.writestr("word/header1.xml", HEADER_XML)
        z.writestr("word/footer1.xml", FOOTER_XML)
        if SIGNATURE_PNG.exists():
            z.writestr("word/media/signature.png", SIGNATURE_PNG.read_bytes())
        z.writestr("docProps/core.xml", CORE_XML)
        z.writestr("docProps/app.xml", APP_XML)

    size_kb = os.path.getsize(OUT_DOCX) / 1024
    print(f"[done] Built minimal professional DOCX -> {OUT_DOCX} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
