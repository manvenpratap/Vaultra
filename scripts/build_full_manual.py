#!/usr/bin/env python3
"""
scripts/build_full_manual.py
Generates the comprehensive Vaultra Product Capability Manual & System Specification
both as Markdown (docs/vaultra_product_capability_manual.md) and compiled
Microsoft Word document (docs/vaultra_product_capability_manual.docx) with executive
formatting, 21 embedded screenshots and diagrams, tables, callouts, and code blocks.
"""
import os
import re
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DOCS_DIR = os.path.join(BASE_DIR, 'docs')
MANUAL_PATH = os.path.join(DOCS_DIR, 'vaultra_product_capability_manual.md')
ASSETS_DIR = os.path.join(DOCS_DIR, 'assets')
OUTPUT_DOCX = os.path.join(DOCS_DIR, 'vaultra_product_capability_manual.docx')

# ── Color Palette ─────────────────────────────────────────────────────────────
COLOR_NAVY   = RGBColor(15, 23, 42)       # #0F172A Primary Headings & Table Headers
COLOR_BLUE   = RGBColor(30, 58, 138)      # #1E3A8A Secondary Headings
COLOR_AMBER  = RGBColor(217, 119, 6)      # #D97706 Accent / Subheadings
COLOR_TEXT   = RGBColor(51, 65, 85)       # #334155 Body Prose
COLOR_MUTED  = RGBColor(100, 116, 139)    # #64748B Captions / Meta
COLOR_WHITE  = RGBColor(255, 255, 255)
COLOR_EMERALD= RGBColor(16, 185, 129)

HEX_NAVY       = "0F172A"
HEX_BLUE       = "1E3A8A"
HEX_AMBER      = "D97706"
HEX_LIGHT_BG   = "F8FAFC"
HEX_ALT_ROW    = "F1F5F9"
HEX_BORDER     = "CBD5E1"
HEX_NOTE_BG    = "EFF6FF"
HEX_NOTE_BORD  = "3B82F6"
HEX_TIP_BG     = "F0FDF4"
HEX_TIP_BORD   = "10B981"
HEX_WARN_BG    = "FFFBEB"
HEX_WARN_BORD  = "F59E0B"
HEX_CRIT_BG    = "FFF1F2"
HEX_CRIT_BORD  = "EF4444"
HEX_CODE_BG    = "1E293B"

# ── XML & Formatting Helpers ──────────────────────────────────────────────────
def set_cell_background(cell, hex_color):
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m_name, m_val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m_name}')
        node.set(qn('w:w'), str(m_val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def set_table_borders(table, color="CBD5E1", sz="4", val="single"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideV w:val="none"/>
            <w:left w:val="none"/>
            <w:right w:val="none"/>
        </w:tblBorders>
    ''')
    tblPr.append(borders)

def set_left_cell_border(cell, hex_color, sz="24"):
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(f'''
        <w:tcBorders {nsdecls("w")}>
            <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{hex_color}"/>
            <w:top w:val="none"/>
            <w:bottom w:val="none"/>
            <w:right w:val="none"/>
        </w:tcBorders>
    ''')
    tcPr.append(tcBorders)

def add_spacer(doc, pts=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(pts)

# ── Alert Box Styles ──────────────────────────────────────────────────────────
ALERT_STYLES = {
    "NOTE":      (HEX_NOTE_BG,  HEX_NOTE_BORD,  RGBColor(30, 64, 175),   "ℹ️  NOTE"),
    "TIP":       (HEX_TIP_BG,   HEX_TIP_BORD,   RGBColor(4, 120, 87),    "💡 TIP"),
    "IMPORTANT": (HEX_NOTE_BG,  HEX_NOTE_BORD,  RGBColor(30, 64, 175),   "📌 IMPORTANT"),
    "WARNING":   (HEX_WARN_BG,  HEX_WARN_BORD,  RGBColor(180, 83, 9),    "⚠️  WARNING"),
    "CAUTION":   (HEX_CRIT_BG,  HEX_CRIT_BORD,  RGBColor(185, 28, 28),   "🚨 CAUTION"),
}

def add_callout_box(doc, body_lines, alert_type="NOTE"):
    style = ALERT_STYLES.get(alert_type.upper(), ALERT_STYLES["NOTE"])
    bg, border, title_color, label = style

    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False

    cell = tbl.cell(0, 0)
    cell.width = Inches(6.5)
    set_cell_background(cell, bg)
    set_cell_margins(cell, top=120, bottom=120, left=180, right=180)
    set_left_cell_border(cell, border, sz="28")

    # Title paragraph
    p_title = cell.paragraphs[0]
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after  = Pt(3)
    r_title = p_title.add_run(label)
    r_title.font.name  = 'Segoe UI'
    r_title.font.size  = Pt(9.5)
    r_title.font.bold  = True
    r_title.font.color.rgb = title_color

    # Body paragraphs
    for line in body_lines:
        p_body = cell.add_paragraph()
        p_body.paragraph_format.space_before = Pt(1)
        p_body.paragraph_format.space_after  = Pt(2)
        render_inline(p_body, line)

    add_spacer(doc, pts=4)

# ── Code Block ────────────────────────────────────────────────────────────────
def add_code_block(doc, code_lines):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False

    cell = tbl.cell(0, 0)
    cell.width = Inches(6.5)
    set_cell_background(cell, HEX_CODE_BG)
    set_cell_margins(cell, top=100, bottom=100, left=150, right=150)

    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(f'''
        <w:tcBorders {nsdecls("w")}>
            <w:left w:val="single" w:sz="16" w:space="0" w:color="00F5D4"/>
            <w:top w:val="none"/>
            <w:bottom w:val="none"/>
            <w:right w:val="none"/>
        </w:tcBorders>
    ''')
    tcPr.append(tcBorders)

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after  = Pt(0)
    p.paragraph_format.line_spacing = Pt(13)

    code_text = '\n'.join(code_lines)
    r = p.add_run(code_text)
    r.font.name = 'Consolas'
    r.font.size = Pt(8.5)
    r.font.color.rgb = RGBColor(226, 232, 240)

    add_spacer(doc, pts=4)

# ── Image with Caption ────────────────────────────────────────────────────────
def add_image_with_caption(doc, img_rel_path, caption_text):
    full_path = os.path.join(DOCS_DIR, img_rel_path)
    if not os.path.exists(full_path):
        full_path = os.path.join(BASE_DIR, img_rel_path)
    if not os.path.exists(full_path):
        print(f"Warning: Image asset not found: {img_rel_path}")
        return

    add_spacer(doc, pts=4)
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(4)
    p_img.paragraph_format.space_after  = Pt(3)
    p_img.paragraph_format.keep_with_next = True

    try:
        run = p_img.add_run()
        run.add_picture(full_path, width=Inches(6.3))
    except Exception as e:
        print(f"Error adding picture {full_path}: {e}")
        return

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after  = Pt(10)
    r_cap = p_cap.add_run(f"Figure: {caption_text}")
    r_cap.font.name  = 'Segoe UI'
    r_cap.font.size  = Pt(8.5)
    r_cap.font.italic = True
    r_cap.font.color.rgb = COLOR_MUTED

# ── Inline Formatting Parser ──────────────────────────────────────────────────
def render_inline(paragraph, text):
    pattern = re.compile(r'(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)')
    parts = pattern.split(text)
    for part in parts:
        if not part:
            continue
        if part.startswith('**') and part.endswith('**'):
            r = paragraph.add_run(part[2:-2])
            r.font.bold = True
            r.font.name = 'Segoe UI'
            r.font.size = Pt(10)
            r.font.color.rgb = COLOR_TEXT
        elif part.startswith('*') and part.endswith('*'):
            r = paragraph.add_run(part[1:-1])
            r.font.italic = True
            r.font.name = 'Segoe UI'
            r.font.size = Pt(10)
            r.font.color.rgb = COLOR_TEXT
        elif part.startswith('`') and part.endswith('`'):
            r = paragraph.add_run(part[1:-1])
            r.font.name = 'Consolas'
            r.font.size = Pt(9)
            r.font.color.rgb = RGBColor(194, 65, 12)
        else:
            r = paragraph.add_run(part)
            r.font.name = 'Segoe UI'
            r.font.size = Pt(10)
            r.font.color.rgb = COLOR_TEXT

# ── Dynamic Header & Footer ───────────────────────────────────────────────────
def setup_document_header_footer(doc):
    section = doc.sections[0]
    section.top_margin    = Inches(0.85)
    section.bottom_margin = Inches(0.85)
    section.left_margin   = Inches(0.85)
    section.right_margin  = Inches(0.85)

    # Header
    header = section.header
    p_hdr = header.paragraphs[0]
    p_hdr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r_hdr = p_hdr.add_run("VAULTRA · PRODUCT CAPABILITY MANUAL & ARCHITECTURE SPECIFICATION")
    r_hdr.font.name = 'Segoe UI'
    r_hdr.font.size = Pt(8)
    r_hdr.font.bold = True
    r_hdr.font.color.rgb = COLOR_MUTED

    # Footer
    footer = section.footer
    p_ftr_tbl = footer.add_table(rows=1, cols=2, width=Inches(6.8))
    p_ftr_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    c_left = p_ftr_tbl.cell(0, 0)
    c_right = p_ftr_tbl.cell(0, 1)
    c_left.width = Inches(4.5)
    c_right.width = Inches(2.3)

    p_l = c_left.paragraphs[0]
    p_l.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r_l = p_l.add_run("Confidential · Institutional Multi-Broker Trading Cockpit")
    r_l.font.name = 'Segoe UI'
    r_l.font.size = Pt(8)
    r_l.font.color.rgb = COLOR_MUTED

    p_r = c_right.paragraphs[0]
    p_r.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r_r = p_r.add_run("Page ")
    r_r.font.name = 'Segoe UI'
    r_r.font.size = Pt(8)
    r_r.font.color.rgb = COLOR_MUTED

    fld1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls('w'))
    instr = parse_xml(r'<w:instrText %s xml:space="preserve"> PAGE </w:instrText>' % nsdecls('w'))
    fld2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls('w'))
    fld3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls('w'))
    r_r._r.append(fld1)
    r_r._r.append(instr)
    r_r._r.append(fld2)
    r_r._r.append(fld3)

    r_of = p_r.add_run(" of ")
    r_of.font.name = 'Segoe UI'
    r_of.font.size = Pt(8)
    r_of.font.color.rgb = COLOR_MUTED

    fld4 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls('w'))
    instr2 = parse_xml(r'<w:instrText %s xml:space="preserve"> NUMPAGES </w:instrText>' % nsdecls('w'))
    fld5 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls('w'))
    fld6 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls('w'))
    r_of._r.append(fld4)
    r_of._r.append(instr2)
    r_of._r.append(fld5)
    r_of._r.append(fld6)

# ── Executive Cover Page ──────────────────────────────────────────────────────
def render_cover_page(doc):
    add_spacer(doc, pts=20)

    # Super-title badge
    p_tag = doc.add_paragraph()
    r_tag = p_tag.add_run("INSTITUTIONAL QUANTITATIVE WORKSTATION · PRODUCTION SPECIFICATION")
    r_tag.font.name = 'Segoe UI'
    r_tag.font.size = Pt(9.5)
    r_tag.font.bold = True
    r_tag.font.color.rgb = COLOR_AMBER
    p_tag.paragraph_format.space_after = Pt(8)

    # Main Title
    p_title = doc.add_paragraph()
    r_title = p_title.add_run("VAULTRA")
    r_title.font.name = 'Segoe UI'
    r_title.font.size = Pt(36)
    r_title.font.bold = True
    r_title.font.color.rgb = COLOR_NAVY
    p_title.paragraph_format.space_after = Pt(4)

    # Subtitle
    p_sub = doc.add_paragraph()
    r_sub = p_sub.add_run("Product Capability Manual & Architecture Specification")
    r_sub.font.name = 'Segoe UI'
    r_sub.font.size = Pt(17)
    r_sub.font.bold = True
    r_sub.font.color.rgb = COLOR_BLUE
    p_sub.paragraph_format.space_after = Pt(6)

    # Tertiary descriptor
    p_desc = doc.add_paragraph()
    r_desc = p_desc.add_run(
        "Consolidated Multi-Broker Family Trading Workstation · Zero-Cloud Credential Vault · "
        "Market-Lab 515-Stock Quant Engine · Awesome-Quant Institutional Analytics · 36 Statutory Tax Sieves · Cross-Platform Mobile Apps"
    )
    r_desc.font.name = 'Segoe UI'
    r_desc.font.size = Pt(10)
    r_desc.font.color.rgb = COLOR_TEXT
    p_desc.paragraph_format.space_after = Pt(14)

    # Amber Divider Bar
    p_hr = doc.add_paragraph()
    r_hr = p_hr.add_run("━" * 60)
    r_hr.font.color.rgb = COLOR_AMBER
    r_hr.font.size = Pt(12)
    r_hr.font.bold = True
    p_hr.paragraph_format.space_after = Pt(18)

    # Metadata Block Table
    meta_table = doc.add_table(rows=6, cols=2)
    meta_table.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta_table.autofit = False
    set_table_borders(meta_table, color="CBD5E1", sz="4")

    rows_data = [
        ("System Release", "Vaultra Institutional Workstation v3.0.0"),
        ("Classification", "Technical Specification & Architecture Reference"),
        ("Security Standard", "Hardware-Bound AES-256-CBC (Fernet) Local Vault · Zero-Cloud Storage"),
        ("Supported Brokers", "Zerodha (Kite Connect v3 / TOTP) & Upstox (Developer API v2/v3)"),
        ("Target Workflows", "Multi-Broker SOR/VPIN, Dual Quant Cockpit, SABR/SVI Vol Smile, HRP/GJR-GARCH, 27 Backtest Models & 36 Tax Sieves"),
        ("Documentation Date", "December 2026 · Confidential & Proprietary"),
    ]

    for i, (k, v) in enumerate(rows_data):
        row = meta_table.rows[i]
        c0 = row.cells[0]
        c1 = row.cells[1]
        c0.width = Inches(2.2)
        c1.width = Inches(4.3)
        set_cell_background(c0, HEX_ALT_ROW)
        set_cell_background(c1, HEX_LIGHT_BG if i % 2 == 0 else "FFFFFF")
        set_cell_margins(c0, top=70, bottom=70, left=120, right=120)
        set_cell_margins(c1, top=70, bottom=70, left=120, right=120)

        p0 = c0.paragraphs[0]
        p0.paragraph_format.space_before = Pt(0)
        p0.paragraph_format.space_after = Pt(0)
        r0 = p0.add_run(k)
        r0.font.name = 'Segoe UI'
        r0.font.size = Pt(9.5)
        r0.font.bold = True
        r0.font.color.rgb = COLOR_NAVY

        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_before = Pt(0)
        p1.paragraph_format.space_after = Pt(0)
        r1 = p1.add_run(v)
        r1.font.name = 'Segoe UI'
        r1.font.size = Pt(9.5)
        r1.font.color.rgb = COLOR_TEXT

    add_spacer(doc, pts=16)

    # Highlight Banner Callout
    callout_lines = [
        "Vaultra operates entirely on the client host environment without uploading credentials, API keys, or family folio data to external SaaS aggregators.",
        "Built under strict SEBI compliance with approval-first order validation, Hamilton pro-rata lot distribution, and hardware-accelerated streaming telemetry."
    ]
    add_callout_box(doc, callout_lines, alert_type="IMPORTANT")

    doc.add_page_break()

# ── Part Screenshots Mapping ──────────────────────────────────────────────────
PART_ASSETS = {
    "Part 1": [
        ("assets/screenshot_dashboard.png", "Vaultra Consolidated Family Wealth Cockpit & Real-time MTM Dashboard"),
    ],
    "Part 2": [
        ("assets/diagram_c4_container.png", "C4 Container Architecture: Component & Data Flow Blueprint"),
        ("assets/archify_architecture.png", "Archify Core System Architecture & Micro-Component Interconnects"),
        ("assets/archify_workflow.png", "Archify Quantitative Workflow & Intraday Execution Lifecycle"),
    ],
    "Part 3": [
        ("assets/screenshot_quantlab_cockpit.png", "Dual Workspace Cockpit: SMC Scanner + Option Clock Matrix Side-by-Side"),
        ("assets/screenshot_smc_scatter.png", "Cartesian Dispersion Map: Momentum vs Zone Distance with Smart Focus-10 Labels"),
        ("assets/screenshot_options_smile.png", "Black-76 Vollib IV Inversion, Hagan 2002 SABR / Gatheral SVI Volatility Smile & 2nd-Order Greeks"),
        ("assets/screenshot_pairs_johansen.png", "State-Space Kalman Dynamic Hedge Beta & 3-Leg Johansen Trace Cointegration Baskets"),
    ],
    "Part 4": [
        ("assets/screenshot_algo_marketplace.png", "12-Algo Quantitative Portfolio: Ledoit-Wolf HRP, GJR-GARCH Kelly & Paper Blotter"),
        ("assets/screenshot_backtest_robustness.png", "Institutional 8-Test Robustness Battery: CPCV/PBO, Romano-Wolf & Rulelint Causal Audit"),
    ],
    "Part 5": [
        ("assets/screenshot_trading.png", "Trading Terminal: Charting, Level-2 Depth Matrix & Order Execution Router"),
        ("assets/diagram_data_fetch_seq.png", "Parallel Multi-Broker WebSocket Tick Proxy & Aggregation Sequence"),
    ],
    "Part 6": [
        ("assets/archify_sequence.png", "Archify Multi-Broker Proportional Order Dispatch Sequence"),
        ("assets/diagram_gtt_order_flow.png", "GTT OCO Order Trigger & Trailing Stop Ratchet Engine"),
    ],
    "Part 7": [
        ("assets/diagram_encryption.png", "Zero-Cloud Local Credential Vault & AES-256 Storage Architecture"),
        ("assets/diagram_session_lifecycle.png", "Automated Session Token Renewal & Headless 2FA TOTP Engine"),
        ("assets/archify_lifecycle.png", "Archify Broker Authentication & Session Token Lifecycle"),
    ],
    "Part 8": [
        ("assets/screenshot_risk_center.png", "Risk Center: Herfindahl-Hirschman Concentration & Drawdown Circuit Breaker"),
        ("assets/diagram_signal_guardrail.png", "200-SMA Structural Trend Signal Guardrail Architecture"),
    ],
    "Part 9": [
        ("assets/screenshot_portfolio.png", "Family Portfolio Management: Consolidated Table & Capital Rebalancing Spectra"),
        ("assets/archify_dataflow.png", "Archify Multi-Vault Dataflow & Real-Time MTM Streaming Engine"),
    ],
    "Part 10": [
        ("assets/screenshot_accounts.png", "Accounts & Vaults Management: Multi-Broker Session Health Diagnostics"),
        ("assets/screenshot_mobile_qr_modal.png", "Desktop Header QR Code Scanner for Instant iPhone Safari Launch"),
    ],
    "Part 11": [
        ("assets/screenshot_reports.png", "Reports & Tax P&L Ledger: Capital Gains STCG/LTCG & Dividend Yield"),
        ("assets/screenshot_tax_harvesting_consolidated.png", "36-Module Statutory Tax Hub, Schedule 112A & Formula Excel Workbook"),
    ],
}

# ── Main Parser & Builder ─────────────────────────────────────────────────────
def build_docx_from_md(md_file_path, output_docx_path):
    print(f"Reading markdown source from {md_file_path}...")
    with open(md_file_path, 'r', encoding='utf-8') as f:
        md_text = f.read()

    doc = docx.Document()
    setup_document_header_footer(doc)
    render_cover_page(doc)

    lines = md_text.splitlines()
    in_code = False
    code_block_lines = []
    in_table = False
    table_rows_data = []
    in_alert = False
    alert_type = 'NOTE'
    alert_lines = []
    in_mermaid = False

    def flush_table():
        nonlocal in_table, table_rows_data
        if not table_rows_data:
            in_table = False
            return

        # Calculate max columns
        num_cols = max(len(r) for r in table_rows_data)
        if num_cols == 0:
            in_table = False
            table_rows_data = []
            return

        tbl = doc.add_table(rows=len(table_rows_data), cols=num_cols)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        set_table_borders(tbl, color="CBD5E1", sz="4")

        col_width = Inches(6.5 / num_cols)

        for r_idx, row_data in enumerate(table_rows_data):
            row = tbl.rows[r_idx]
            is_header = (r_idx == 0)

            for c_idx in range(num_cols):
                cell = row.cells[c_idx]
                cell.width = col_width
                cell_text = row_data[c_idx].strip() if c_idx < len(row_data) else ""

                if is_header:
                    set_cell_background(cell, HEX_NAVY)
                    set_cell_margins(cell, top=80, bottom=80, left=100, right=100)
                    p = cell.paragraphs[0]
                    p.paragraph_format.space_before = Pt(0)
                    p.paragraph_format.space_after  = Pt(0)
                    r = p.add_run(cell_text)
                    r.font.name  = 'Segoe UI'
                    r.font.size  = Pt(9.5)
                    r.font.bold  = True
                    r.font.color.rgb = COLOR_WHITE
                else:
                    bg = HEX_ALT_ROW if r_idx % 2 == 1 else "FFFFFF"
                    set_cell_background(cell, bg)
                    set_cell_margins(cell, top=60, bottom=60, left=100, right=100)
                    p = cell.paragraphs[0]
                    p.paragraph_format.space_before = Pt(0)
                    p.paragraph_format.space_after  = Pt(0)
                    render_inline(p, cell_text)

        add_spacer(doc, pts=6)
        in_table = False
        table_rows_data = []

    def flush_alert():
        nonlocal in_alert, alert_lines, alert_type
        if alert_lines:
            add_callout_box(doc, alert_lines, alert_type=alert_type)
        in_alert = False
        alert_lines = []
        alert_type = 'NOTE'

    for line in lines:
        line_s = line.strip()

        # ── Mermaid Blocks (Handled via embedded diagrams) ────────────────
        if line_s.startswith('```mermaid'):
            in_mermaid = True
            continue
        if in_mermaid:
            if line_s.startswith('```'):
                in_mermaid = False
            continue

        # ── Standard Code Blocks ──────────────────────────────────────────
        if line_s.startswith('```'):
            if in_code:
                in_code = False
                add_code_block(doc, code_block_lines)
                code_block_lines = []
            else:
                in_code = True
                code_block_lines = []
            continue

        if in_code:
            code_block_lines.append(line)
            continue

        # ── Alert Callout Handling ────────────────────────────────────────
        if line_s.startswith('> [!'):
            if in_alert:
                flush_alert()
            m = re.match(r'>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]', line_s, re.IGNORECASE)
            alert_type = m.group(1).upper() if m else 'NOTE'
            in_alert = True
            alert_lines = []
            continue

        if in_alert:
            if line_s.startswith('>'):
                body_content = line_s[1:].strip()
                if body_content:
                    alert_lines.append(body_content)
                continue
            else:
                flush_alert()

        # ── Table Handling ────────────────────────────────────────────────
        if line_s.startswith('|') and line_s.endswith('|'):
            if '---' in line_s:
                continue # Skip markdown delimiter row
            parts = [c.strip() for c in line_s.split('|')[1:-1]]
            if not in_table:
                in_table = True
                table_rows_data = []
            table_rows_data.append(parts)
            continue
        else:
            if in_table:
                flush_table()

        # ── Horizontal Rules ──────────────────────────────────────────────
        if line_s == '---':
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(4)
            r = p.add_run('─' * 80)
            r.font.color.rgb = RGBColor(203, 213, 225)
            r.font.size = Pt(8)
            continue

        # ── Headings ───────────────────────────────────────────────────────
        if line_s.startswith('## '):
            h_text = line_s[3:].strip()

            # Add page break before major Parts (except Part 1 which already follows cover)
            if h_text.startswith('Part') and not h_text.startswith('Part 1:'):
                doc.add_page_break()

            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(18)
            p_h.paragraph_format.space_after  = Pt(6)
            p_h.paragraph_format.keep_with_next = True
            r_h = p_h.add_run(h_text)
            r_h.font.name  = 'Segoe UI'
            r_h.font.size  = Pt(16)
            r_h.font.bold  = True
            r_h.font.color.rgb = COLOR_NAVY

            # Insert screenshots/diagrams mapped to this Part
            for part_key, assets in PART_ASSETS.items():
                if h_text.startswith(f"{part_key}:"):
                    for img_file, caption in assets:
                        add_image_with_caption(doc, img_file, caption)
            continue

        if line_s.startswith('### '):
            h_text = line_s[4:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(13)
            p_h.paragraph_format.space_after  = Pt(4)
            p_h.paragraph_format.keep_with_next = True
            r_h = p_h.add_run(h_text)
            r_h.font.name  = 'Segoe UI'
            r_h.font.size  = Pt(13)
            r_h.font.bold  = True
            r_h.font.color.rgb = COLOR_BLUE
            continue

        if line_s.startswith('#### '):
            h_text = line_s[5:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(9)
            p_h.paragraph_format.space_after  = Pt(2)
            p_h.paragraph_format.keep_with_next = True
            r_h = p_h.add_run(h_text)
            r_h.font.name  = 'Segoe UI'
            r_h.font.size  = Pt(11)
            r_h.font.bold  = True
            r_h.font.color.rgb = COLOR_AMBER
            continue

        # ── Numbered list ──────────────────────────────────────────────────
        m_num = re.match(r'^(\d+)\.\s+(.*)', line_s)
        if m_num:
            p_li = doc.add_paragraph()
            p_li.paragraph_format.space_before = Pt(1)
            p_li.paragraph_format.space_after  = Pt(3)
            p_li.paragraph_format.left_indent  = Inches(0.25)
            render_inline(p_li, f"{m_num.group(1)}.  {m_num.group(2)}")
            continue

        # ── Bullet list ────────────────────────────────────────────────────
        m_bul = re.match(r'^[-*]\s+(.*)', line_s)
        if m_bul:
            p_li = doc.add_paragraph()
            p_li.paragraph_format.space_before = Pt(1)
            p_li.paragraph_format.space_after  = Pt(3)
            p_li.paragraph_format.left_indent  = Inches(0.25)
            render_inline(p_li, f"•  {m_bul.group(1)}")
            continue

        # ── Checklist items ────────────────────────────────────────────────
        m_chk = re.match(r'^-\s+\[[ x]\]\s+(.*)', line_s)
        if m_chk:
            p_li = doc.add_paragraph()
            p_li.paragraph_format.space_before = Pt(1)
            p_li.paragraph_format.space_after  = Pt(3)
            p_li.paragraph_format.left_indent  = Inches(0.25)
            render_inline(p_li, f"☐  {m_chk.group(1)}")
            continue

        # ── Standard paragraph ─────────────────────────────────────────────
        if line_s:
            if line_s.startswith('$$') or line_s.startswith('\\[') or line_s.startswith('\\]'):
                continue
            if line_s.startswith('\\') or (line_s.startswith('$') and line_s.endswith('$') and len(line_s) > 2):
                continue

            p_text = doc.add_paragraph()
            p_text.paragraph_format.space_before = Pt(0)
            p_text.paragraph_format.space_after  = Pt(5)
            render_inline(p_text, line_s)

    # Flush remaining state
    if in_table:
        flush_table()
    if in_alert:
        flush_alert()

    print(f"Saving compiled DOCX to {output_docx_path}...")
    doc.save(output_docx_path)
    file_size_mb = os.path.getsize(output_docx_path) / (1024 * 1024)
    print(f"Successfully generated DOCX manual ({file_size_mb:.2f} MB): {output_docx_path}")

if __name__ == '__main__':
    build_docx_from_md(MANUAL_PATH, OUTPUT_DOCX)
