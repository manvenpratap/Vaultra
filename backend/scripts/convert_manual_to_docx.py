import os
import re
import docx
from docx.shared import Inches, Pt, RGBColor, Emu
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DOCS_DIR = os.path.join(BASE_DIR, 'docs')
MANUAL_PATH = os.path.join(DOCS_DIR, 'vaultra_product_capability_manual.md')
ASSETS_DIR = os.path.join(DOCS_DIR, 'assets')
OUTPUT_DOCX = os.path.join(DOCS_DIR, 'vaultra_product_capability_manual.docx')

# ── Color Palette ─────────────────────────────────────────────────────────────
COLOR_NAVY   = RGBColor(15, 23, 42)       # #0F172A  Primary Headings
COLOR_BLUE   = RGBColor(30, 58, 138)      # #1E3A8A  Secondary Headings
COLOR_AMBER  = RGBColor(217, 119, 6)      # #D97706  Accent / H3
COLOR_TEXT   = RGBColor(51, 65, 85)       # #334155  Body Text
COLOR_MUTED  = RGBColor(100, 116, 139)    # #64748B  Captions / Secondary
COLOR_WHITE  = RGBColor(255, 255, 255)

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

# ── XML Helpers ───────────────────────────────────────────────────────────────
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

def add_page_break(doc):
    doc.add_page_break()

def add_horizontal_rule(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run('─' * 85)
    r.font.color.rgb = RGBColor(203, 213, 225)
    r.font.size = Pt(8)

def add_spacer(doc, pts=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(pts)

# ── Alert / Callout Box ───────────────────────────────────────────────────────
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
    cell = tbl.cell(0, 0)
    set_cell_background(cell, bg)
    set_cell_margins(cell, top=140, bottom=140, left=220, right=220)
    set_left_cell_border(cell, border, sz="28")

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)

    r_label = p.add_run(label + "\n")
    r_label.bold = True
    r_label.font.name = 'Segoe UI'
    r_label.font.size = Pt(10.5)
    r_label.font.color.rgb = title_color

    body_text = ' '.join(body_lines).strip()
    if body_text:
        r_body = p.add_run(body_text)
        r_body.font.name = 'Segoe UI'
        r_body.font.size = Pt(10)
        r_body.font.color.rgb = COLOR_TEXT

    add_spacer(doc, 8)

# ── Image + Caption ───────────────────────────────────────────────────────────
def add_image_with_caption(doc, img_name, caption_text):
    img_path = os.path.join(ASSETS_DIR, img_name)
    if not os.path.exists(img_path):
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(4)
    p.add_run().add_picture(img_path, width=Inches(6.2))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_cap.paragraph_format.space_before = Pt(2)
    p_cap.paragraph_format.space_after = Pt(14)
    r_cap = p_cap.add_run(f"Figure: {caption_text}")
    r_cap.font.name = 'Segoe UI'
    r_cap.font.size = Pt(9)
    r_cap.font.italic = True
    r_cap.font.color.rgb = COLOR_MUTED

# ── Screenshot map: Part heading → screenshot file ────────────────────────────
PART_SCREENSHOTS = {
    "Part 1": [("screenshot_portfolio.png", "Vaultra Consolidated Portfolio HUD & Asset Table Density Controls")],
    "Part 2": [("diagram_c4_container.png", "System C4 Container Architecture — Component & Data Flow Blueprint")],
    "Part 3": [
        ("diagram_data_fetch_seq.png", "Consolidated Parallel Multi-Broker Data Fetch Sequence"),
        ("screenshot_ai_signals.png", "Long-Term AI Signals & Capex News Intelligence Feed"),
    ],
    "Part 4": [
        ("screenshot_accounts.png", "Zero-Cloud Local Credential Vault & SEBI Static IP Auto-Recovery"),
        ("diagram_session_lifecycle.png", "Automated Broker Session & Token Renewal State Machine"),
    ],
    "Part 5": [
        ("diagram_signal_guardrail.png", "200-SMA Structural Trend Signal Guardrail Architecture"),
        ("screenshot_risk_center.png", "Risk Center — HHI Matrix, Score Gauge & 12M Trajectory Projection"),
    ],
    "Part 6": [("screenshot_trading.png", "GTT Order Manager & Pre-Trade Exposure Calculator")],
    "Part 7": [("screenshot_profile_wizard.png", "Investment Profile Customization Wizard — 6-Step Questionnaire")],
    "Part 8": [("screenshot_reports.png", "Reports & Tax P&L Ledger — 5-Tab Tradebook Module")],
}

# ── Code Block Rendering ──────────────────────────────────────────────────────
def add_code_block(doc, code_lines, lang=""):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    set_cell_background(cell, "1E293B")
    set_cell_margins(cell, top=160, bottom=160, left=220, right=220)

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)

    for i, line in enumerate(code_lines):
        if i > 0:
            p.add_run('\n')
        r = p.add_run(line)
        r.font.name = 'Consolas'
        r.font.size = Pt(8.5)
        r.font.color.rgb = RGBColor(226, 232, 240)

    add_spacer(doc, 10)

# ── Markdown Table Rendering ──────────────────────────────────────────────────
def render_table(doc, table_lines):
    rows_data = []
    for t_line in table_lines:
        if re.match(r'^\|?\s*:?-+:?\s*\|', t_line):
            continue
        cols = [c.strip() for c in t_line.strip('|').split('|')]
        if cols:
            rows_data.append(cols)

    if not rows_data:
        return

    num_rows = len(rows_data)
    num_cols = max(len(r) for r in rows_data)
    doc_tbl = doc.add_table(rows=num_rows, cols=num_cols)
    doc_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(doc_tbl, color="CBD5E1")

    for r_idx, r_cols in enumerate(rows_data):
        for c_idx in range(num_cols):
            val = r_cols[c_idx].strip() if c_idx < len(r_cols) else ''
            # Strip markdown bold markers and backtick inline code markers
            val = re.sub(r'\*\*(.*?)\*\*', r'\1', val)
            val = re.sub(r'`(.*?)`', r'\1', val)
            cell = doc_tbl.cell(r_idx, c_idx)
            set_cell_margins(cell, top=90, bottom=90, left=120, right=120)
            p_c = cell.paragraphs[0]
            p_c.paragraph_format.space_before = Pt(0)
            p_c.paragraph_format.space_after = Pt(0)

            if r_idx == 0:
                set_cell_background(cell, HEX_NAVY)
                r_c = p_c.add_run(val)
                r_c.font.bold = True
                r_c.font.size = Pt(9.5)
                r_c.font.color.rgb = COLOR_WHITE
                r_c.font.name = 'Segoe UI'
            else:
                if r_idx % 2 == 0:
                    set_cell_background(cell, HEX_ALT_ROW)
                r_c = p_c.add_run(val)
                r_c.font.size = Pt(9)
                r_c.font.color.rgb = COLOR_TEXT
                r_c.font.name = 'Segoe UI'

    add_spacer(doc, 10)

# ── Inline Text Rendering (bold, code, plain) ─────────────────────────────────
def render_inline(p, text, base_size=10.5, base_color=None):
    if base_color is None:
        base_color = COLOR_TEXT
    # Pattern: **bold**, `code`, plain text
    parts = re.split(r'(\*\*.*?\*\*|`.*?`)', text)
    for part in parts:
        if part.startswith('**') and part.endswith('**'):
            r = p.add_run(part[2:-2])
            r.bold = True
            r.font.name = 'Segoe UI'
            r.font.size = Pt(base_size)
            r.font.color.rgb = COLOR_NAVY
        elif part.startswith('`') and part.endswith('`'):
            r = p.add_run(part[1:-1])
            r.font.name = 'Consolas'
            r.font.size = Pt(base_size - 1)
            r.font.color.rgb = COLOR_BLUE
        else:
            if part:
                r = p.add_run(part)
                r.font.name = 'Segoe UI'
                r.font.size = Pt(base_size)
                r.font.color.rgb = base_color


# ── Cover Page ────────────────────────────────────────────────────────────────
def build_cover(doc):
    add_spacer(doc, 60)

    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after = Pt(8)
    r_t = p_title.add_run("Vaultra")
    r_t.font.name = 'Segoe UI'
    r_t.font.size = Pt(42)
    r_t.font.bold = True
    r_t.font.color.rgb = COLOR_NAVY

    p_sub1 = doc.add_paragraph()
    p_sub1.paragraph_format.space_before = Pt(0)
    p_sub1.paragraph_format.space_after = Pt(4)
    r_s1 = p_sub1.add_run("Product Capability Manual")
    r_s1.font.name = 'Segoe UI'
    r_s1.font.size = Pt(22)
    r_s1.font.bold = True
    r_s1.font.color.rgb = COLOR_BLUE

    p_sub2 = doc.add_paragraph()
    p_sub2.paragraph_format.space_before = Pt(0)
    p_sub2.paragraph_format.space_after = Pt(28)
    r_s2 = p_sub2.add_run("Institutional Multi-Broker Algorithmic Trading & Consolidated Wealth Management Cockpit")
    r_s2.font.name = 'Segoe UI'
    r_s2.font.size = Pt(12)
    r_s2.font.color.rgb = COLOR_AMBER
    r_s2.font.bold = True

    # Amber accent rule
    p_bar = doc.add_paragraph()
    p_bar.paragraph_format.space_after = Pt(30)
    r_bar = p_bar.add_run('━' * 72)
    r_bar.font.color.rgb = COLOR_AMBER
    r_bar.font.size = Pt(10)

    # Metadata table
    tbl_meta = doc.add_table(rows=5, cols=2)
    tbl_meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl_meta, color="E2E8F0")
    meta_items = [
        ("System Version:",           "v1.0.0 — Production Core & Vite React HUD"),
        ("Document Classification:",  "Technical & Operational Blueprint (Confidential)"),
        ("Broker Integrations:",      "Zerodha Kite Connect v3 · Upstox API v2 · Mutual Fund Folios"),
        ("Operating Model:",          "Zero-Cloud Local Encryption & Multi-Account Execution"),
        ("Last Updated:",             "August 2026"),
    ]
    for idx, (label, val) in enumerate(meta_items):
        cl = tbl_meta.cell(idx, 0)
        cv = tbl_meta.cell(idx, 1)
        set_cell_background(cl, HEX_LIGHT_BG)
        set_cell_margins(cl, top=90, bottom=90, left=140, right=140)
        set_cell_margins(cv, top=90, bottom=90, left=140, right=140)
        rl = cl.paragraphs[0].add_run(label)
        rl.bold = True
        rl.font.size = Pt(9.5)
        rl.font.color.rgb = COLOR_NAVY
        rl.font.name = 'Segoe UI'
        rv = cv.paragraphs[0].add_run(val)
        rv.font.size = Pt(9.5)
        rv.font.color.rgb = COLOR_TEXT
        rv.font.name = 'Segoe UI'

    add_page_break(doc)


# ── Footer with Page Numbers ──────────────────────────────────────────────────
def add_footer(doc):
    for section in doc.sections:
        footer = section.footer
        p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
        p.clear()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r1 = p.add_run("Vaultra Product Capability Manual  ·  v1.0.0  ·  Confidential   ")
        r1.font.name = 'Segoe UI'
        r1.font.size = Pt(8)
        r1.font.color.rgb = COLOR_MUTED
        # Page number field
        fldChar1 = OxmlElement('w:fldChar')
        fldChar1.set(qn('w:fldCharType'), 'begin')
        instrText = OxmlElement('w:instrText')
        instrText.text = 'PAGE'
        fldChar2 = OxmlElement('w:fldChar')
        fldChar2.set(qn('w:fldCharType'), 'end')
        r_page = p.add_run()
        r_page._r.append(fldChar1)
        r_page._r.append(instrText)
        r_page._r.append(fldChar2)
        r_page.font.size = Pt(8)
        r_page.font.color.rgb = COLOR_MUTED


# ── Main Builder ──────────────────────────────────────────────────────────────
def build_docx():
    print("Building Document: Vaultra Product Capability Manual...")
    doc = docx.Document()

    # Margins
    for s in doc.sections:
        s.top_margin    = Inches(1.0)
        s.bottom_margin = Inches(0.9)
        s.left_margin   = Inches(1.1)
        s.right_margin  = Inches(1.1)

    # Base Normal style
    ns = doc.styles['Normal']
    ns.font.name  = 'Segoe UI'
    ns.font.size  = Pt(10.5)
    ns.font.color.rgb = COLOR_TEXT

    # Cover Page
    build_cover(doc)

    # Footer
    add_footer(doc)

    # Read markdown
    with open(MANUAL_PATH, 'r', encoding='utf-8') as f:
        md_lines = f.read().splitlines()

    # ── State machine parser ───────────────────────────────────────────────────
    in_table     = False
    table_lines  = []
    in_code      = False
    code_lines   = []
    code_lang    = ""
    in_alert     = False
    alert_type   = "NOTE"
    alert_body   = []

    def flush_table():
        nonlocal in_table, table_lines
        if table_lines:
            render_table(doc, table_lines)
        in_table = False
        table_lines = []

    def flush_alert():
        nonlocal in_alert, alert_type, alert_body
        if alert_body is not None:
            add_callout_box(doc, alert_body, alert_type)
        in_alert = False
        alert_body = []

    for line in md_lines:
        raw = line

        # ── Code block toggle ──────────────────────────────────────────────
        if raw.strip().startswith('```'):
            if in_table: flush_table()
            if in_alert: flush_alert()
            if not in_code:
                in_code = True
                code_lang = raw.strip()[3:].strip()
                code_lines = []
            else:
                # End code block — skip mermaid (it becomes a diagram image)
                if code_lang.lower() not in ('mermaid',):
                    add_code_block(doc, code_lines, code_lang)
                in_code = False
                code_lines = []
                code_lang = ""
            continue

        if in_code:
            code_lines.append(raw)
            continue

        # ── Alert / callout lines ──────────────────────────────────────────
        if raw.strip().startswith('> [!'):
            if in_table: flush_table()
            if in_alert: flush_alert()
            m = re.match(r'>\s*\[!(\w+)\]', raw.strip())
            alert_type = m.group(1).upper() if m else "NOTE"
            in_alert = True
            alert_body = []
            continue

        if in_alert:
            stripped = raw.strip()
            if stripped.startswith('> '):
                alert_body.append(stripped[2:].strip())
                continue
            elif stripped == '>':
                continue
            else:
                flush_alert()
                # Fall through to process this line normally

        # ── Table lines ────────────────────────────────────────────────────
        if raw.strip().startswith('|'):
            in_table = True
            table_lines.append(raw.strip())
            continue

        if in_table:
            flush_table()

        line_s = raw.strip()

        # ── Skip document title / subtitle on first occurrence ─────────────
        if line_s.startswith('# Vaultra') or line_s.startswith('**Institutional Multi-Broker'):
            continue

        # ── Horizontal rule ────────────────────────────────────────────────
        if line_s == '---':
            add_horizontal_rule(doc)
            continue

        # ── Headings ───────────────────────────────────────────────────────
        if line_s.startswith('## '):
            h_text = line_s[3:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(20)
            p_h.paragraph_format.space_after  = Pt(6)
            p_h.paragraph_format.keep_with_next = True
            r_h = p_h.add_run(h_text)
            r_h.font.name  = 'Segoe UI'
            r_h.font.size  = Pt(16)
            r_h.font.bold  = True
            r_h.font.color.rgb = COLOR_NAVY

            # Insert screenshots/diagrams AFTER the heading
            for part_key, assets in PART_SCREENSHOTS.items():
                if part_key in h_text:
                    for img_file, caption in assets:
                        add_image_with_caption(doc, img_file, caption)
            continue

        if line_s.startswith('### '):
            h_text = line_s[4:].strip()
            p_h = doc.add_paragraph()
            p_h.paragraph_format.space_before = Pt(14)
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
            p_h.paragraph_format.space_before = Pt(10)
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
            # Skip LaTeX display math delimiters ($$...$$)
            if line_s.startswith('$$') or line_s.startswith('\\[') or line_s.startswith('\\]'):
                continue
            # Skip pure math lines (they only appear in markdown, not easily renderable in docx)
            if line_s.startswith('\\') or (line_s.startswith('$') and line_s.endswith('$') and len(line_s) > 2):
                continue

            p_text = doc.add_paragraph()
            p_text.paragraph_format.space_before = Pt(0)
            p_text.paragraph_format.space_after  = Pt(5)
            render_inline(p_text, line_s)

    # Flush any remaining state
    if in_table:
        flush_table()
    if in_alert:
        flush_alert()

    doc.save(OUTPUT_DOCX)
    print(f"Successfully generated DOCX manual: {OUTPUT_DOCX}")


if __name__ == '__main__':
    build_docx()
