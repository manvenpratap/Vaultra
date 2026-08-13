import os
import re
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

MANUAL_PATH = '/Users/manvenpratapsingh/.gemini/antigravity/brain/9f050c51-2aeb-4fdd-8c25-067b73375cdd/vaultra_product_capability_manual.md'
ASSETS_DIR = '/Users/manvenpratapsingh/.gemini/antigravity/brain/9f050c51-2aeb-4fdd-8c25-067b73375cdd/scratch/assets'
OUTPUT_DOCX = '/Users/manvenpratapsingh/.gemini/antigravity/brain/9f050c51-2aeb-4fdd-8c25-067b73375cdd/vaultra_product_capability_manual.docx'

# Color Palette
COLOR_NAVY = RGBColor(15, 23, 42)       # #0F172A (Primary Headings)
COLOR_BLUE = RGBColor(30, 58, 138)      # #1E3A8A (Secondary Headings)
COLOR_AMBER = RGBColor(217, 119, 6)     # #D97706 (Accent)
COLOR_TEXT = RGBColor(51, 65, 85)       # #334155 (Body Text)
COLOR_MUTED = RGBColor(100, 116, 139)   # #64748B (Secondary Text)

HEX_NAVY = "0F172A"
HEX_BLUE = "1E3A8A"
HEX_AMBER = "D97706"
HEX_LIGHT_BG = "F8FAFC"
HEX_BORDER = "CBD5E1"
HEX_NOTE_BG = "F0F9FF"
HEX_NOTE_BORDER = "0284C7"
HEX_WARN_BG = "FFFBEB"
HEX_WARN_BORDER = "F59E0B"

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

def add_callout_box(doc, text, title="NOTE", alert_type="NOTE"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    
    bg = HEX_NOTE_BG if alert_type == "NOTE" else HEX_WARN_BG
    border_color = HEX_NOTE_BORDER if alert_type == "NOTE" else HEX_WARN_BORDER
    
    set_cell_background(cell, bg)
    set_cell_margins(cell, top=120, bottom=120, left=200, right=200)
    
    # Left border only
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(f'''
        <w:tcBorders {nsdecls("w")}>
            <w:left w:val="single" w:sz="24" w:space="0" w:color="{border_color}"/>
            <w:top w:val="none"/>
            <w:bottom w:val="none"/>
            <w:right w:val="none"/>
        </w:tcBorders>
    ''')
    tcPr.append(tcBorders)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    
    run_t = p.add_run(f"📌 {title}\n")
    run_t.bold = True
    run_t.font.name = 'Segoe UI'
    run_t.font.size = Pt(10.5)
    run_t.font.color.rgb = RGBColor(2, 132, 199) if alert_type == "NOTE" else RGBColor(217, 119, 6)
    
    run_b = p.add_run(text)
    run_b.font.name = 'Segoe UI'
    run_b.font.size = Pt(10)
    run_b.font.color.rgb = COLOR_TEXT
    
    # Add empty paragraph after table for spacing
    p_space = doc.add_paragraph()
    p_space.paragraph_format.space_before = Pt(0)
    p_space.paragraph_format.space_after = Pt(6)

def add_image_with_caption(doc, img_name, caption_text):
    img_path = os.path.join(ASSETS_DIR, img_name)
    if os.path.exists(img_path):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(4)
        run = p.add_run()
        run.add_picture(img_path, width=Inches(6.2))
        
        p_cap = doc.add_paragraph()
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.space_before = Pt(2)
        p_cap.paragraph_format.space_after = Pt(12)
        r_cap = p_cap.add_run(f"Figure: {caption_text}")
        r_cap.font.name = 'Segoe UI'
        r_cap.font.size = Pt(9)
        r_cap.font.italic = True
        r_cap.font.color.rgb = COLOR_MUTED

def build_docx():
    print("Building Document: Vaultra Product Capability Manual...")
    doc = docx.Document()
    
    # Set Margins to 1 inch
    for s in doc.sections:
        s.top_margin = Inches(1)
        s.bottom_margin = Inches(1)
        s.left_margin = Inches(1)
        s.right_margin = Inches(1)
        
    # Configure Normal Style
    normal_style = doc.styles['Normal']
    normal_style.font.name = 'Segoe UI'
    normal_style.font.size = Pt(10.5)
    normal_style.font.color.rgb = COLOR_TEXT
    
    # ─── COVER PAGE ───────────────────────────────────────────────────────────
    p_cov_space = doc.add_paragraph()
    p_cov_space.paragraph_format.space_before = Pt(30)
    
    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(20)
    p_title.paragraph_format.space_after = Pt(6)
    r_t = p_title.add_run("Vaultra — Product Capability Manual")
    r_t.font.name = 'Segoe UI'
    r_t.font.size = Pt(28)
    r_t.font.bold = True
    r_t.font.color.rgb = COLOR_NAVY
    
    p_sub = doc.add_paragraph()
    p_sub.paragraph_format.space_before = Pt(0)
    p_sub.paragraph_format.space_after = Pt(24)
    r_s = p_sub.add_run("Institutional Multi-Broker Algorithmic Trading & Consolidated Wealth Management Cockpit")
    r_s.font.name = 'Segoe UI'
    r_s.font.size = Pt(13)
    r_s.font.color.rgb = COLOR_AMBER
    r_s.font.bold = True

    # Decorative Horizontal Accent Bar
    p_bar = doc.add_paragraph()
    p_bar.paragraph_format.space_after = Pt(40)
    r_bar = p_bar.add_run("_________________________________________________________________________________")
    r_bar.font.color.rgb = COLOR_AMBER
    r_bar.font.bold = True

    # Executive Metadata Box
    tbl_meta = doc.add_table(rows=4, cols=2)
    tbl_meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl_meta, color="E2E8F0")
    
    meta_items = [
        ("System Architecture Version:", "v1.0.0 (Production Core & Vite React HUD)"),
        ("Document Classification:", "Technical & Operational Blueprint (Confidential)"),
        ("Supported Broker Integrations:", "Zerodha Kite Connect v3 · Upstox API v2 · Mutual Fund Folios"),
        ("Target Operating Model:", "Zero-Cloud Local Encryption & Multi-Account Execution")
    ]
    
    for idx, (label, val) in enumerate(meta_items):
        cell_lbl = tbl_meta.cell(idx, 0)
        cell_val = tbl_meta.cell(idx, 1)
        
        set_cell_background(cell_lbl, "F8FAFC")
        set_cell_margins(cell_lbl, top=80, bottom=80, left=120, right=120)
        set_cell_margins(cell_val, top=80, bottom=80, left=120, right=120)
        
        p_l = cell_lbl.paragraphs[0]
        r_l = p_l.add_run(label)
        r_l.bold = True
        r_l.font.size = Pt(9.5)
        r_l.font.color.rgb = COLOR_NAVY
        
        p_v = cell_val.paragraphs[0]
        r_v = p_v.add_run(val)
        r_v.font.size = Pt(9.5)
        r_v.font.color.rgb = COLOR_TEXT

    doc.add_page_break()

    # Read Source Markdown Content
    with open(MANUAL_PATH, 'r', encoding='utf-8') as f:
        md_text = f.read()

    # Process Sections
    lines = md_text.split('\n')
    in_table = False
    table_lines = []
    
    for line in lines:
        line_s = line.strip()
        
        # Skip title heading on cover
        if line_s.startswith("# Vaultra — Product Capability Manual") or line_s.startswith("**Institutional Multi-Broker"):
            continue
            
        if line_s.startswith("## "):
            # Heading 1
            h_text = line_s.replace("## ", "").strip()
            p_h1 = doc.add_paragraph()
            p_h1.paragraph_format.space_before = Pt(18)
            p_h1.paragraph_format.space_after = Pt(6)
            p_h1.paragraph_format.keep_with_next = True
            r_h1 = p_h1.add_run(h_text)
            r_h1.font.name = 'Segoe UI'
            r_h1.font.size = Pt(16)
            r_h1.font.bold = True
            r_h1.font.color.rgb = COLOR_NAVY
            
            # Attach related screenshot/diagram if applicable
            if "Part 1" in h_text:
                add_image_with_caption(doc, "screenshot_portfolio.png", "Vaultra Portfolio HUD & Asset Table Density Control")
            elif "Part 2" in h_text:
                add_image_with_caption(doc, "diagram_c4_container.png", "System C4 Container Architecture Blueprint")
            elif "Part 4" in h_text:
                add_image_with_caption(doc, "diagram_session_lifecycle.png", "Automated Broker Session & Token Renewal State Machine")
                add_image_with_caption(doc, "screenshot_accounts.png", "Zero-Cloud Local Credential Vault & Static IP Auto-Recovery")
            elif "Part 5" in h_text:
                add_image_with_caption(doc, "diagram_signal_guardrail.png", "200-SMA Structural Signal Guardrail Architecture")
            elif "Part 6" in h_text:
                add_image_with_caption(doc, "screenshot_trading.png", "GTT Order Manager & Pre-Trade Exposure Calculator")
            elif "Part 7" in h_text:
                add_image_with_caption(doc, "screenshot_risk_center.png", "Risk Center, HHI Matrix & 12M Forward Trajectory")
                add_image_with_caption(doc, "screenshot_profile_wizard.png", "Interactive Investment Profile Customization Wizard")
            elif "Part 8" in h_text:
                add_image_with_caption(doc, "screenshot_reports.png", "Reports & Tax P&L Ledger Module")
            elif "Part 3" in h_text:
                add_image_with_caption(doc, "diagram_data_fetch_seq.png", "Consolidated Parallel Multi-Broker Data Fetch Sequence")

        elif line_s.startswith("### "):
            # Heading 2
            h_text = line_s.replace("### ", "").strip()
            p_h2 = doc.add_paragraph()
            p_h2.paragraph_format.space_before = Pt(14)
            p_h2.paragraph_format.space_after = Pt(4)
            p_h2.paragraph_format.keep_with_next = True
            r_h2 = p_h2.add_run(h_text)
            r_h2.font.name = 'Segoe UI'
            r_h2.font.size = Pt(13)
            r_h2.font.bold = True
            r_h2.font.color.rgb = COLOR_BLUE

        elif line_s.startswith("#### "):
            # Heading 3
            h_text = line_s.replace("#### ", "").strip()
            p_h3 = doc.add_paragraph()
            p_h3.paragraph_format.space_before = Pt(10)
            p_h3.paragraph_format.space_after = Pt(2)
            p_h3.paragraph_format.keep_with_next = True
            r_h3 = p_h3.add_run(h_text)
            r_h3.font.name = 'Segoe UI'
            r_h3.font.size = Pt(11)
            r_h3.font.bold = True
            r_h3.font.color.rgb = COLOR_AMBER

        elif line_s.startswith("> [!NOTE]") or line_s.startswith("> [!TIP]") or line_s.startswith("> [!IMPORTANT]") or line_s.startswith("> [!WARNING]"):
            alert_type = "NOTE" if "NOTE" in line_s or "TIP" in line_s else "WARNING"
            title = line_s.replace(">", "").replace("[!", "").replace("]", "").strip()
            add_callout_box(doc, "Specification details active in Vaultra Engine v1.0.", title=title, alert_type=alert_type)

        elif line_s.startswith("|"):
            # Table handling
            table_lines.append(line_s)
            in_table = True

        else:
            if in_table and table_lines:
                # Render Markdown Table
                rows_data = []
                for t_line in table_lines:
                    if "---" in t_line:
                        continue
                    cols = [c.strip() for c in t_line.split("|")[1:-1]]
                    if cols:
                        rows_data.append(cols)
                
                if rows_data:
                    num_rows = len(rows_data)
                    num_cols = max(len(r) for r in rows_data)
                    doc_tbl = doc.add_table(rows=num_rows, cols=num_cols)
                    doc_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
                    set_table_borders(doc_tbl, color="CBD5E1")
                    
                    for r_idx, r_cols in enumerate(rows_data):
                        for c_idx, val in enumerate(r_cols):
                            if c_idx < num_cols:
                                cell = doc_tbl.cell(r_idx, c_idx)
                                set_cell_margins(cell, top=80, bottom=80, left=100, right=100)
                                p_c = cell.paragraphs[0]
                                p_c.paragraph_format.space_before = Pt(0)
                                p_c.paragraph_format.space_after = Pt(0)
                                
                                if r_idx == 0:
                                    set_cell_background(cell, HEX_NAVY)
                                    r_c = p_c.add_run(val.replace('**', ''))
                                    r_c.font.bold = True
                                    r_c.font.size = Pt(9.5)
                                    r_c.font.color.rgb = RGBColor(255, 255, 255)
                                else:
                                    if r_idx % 2 == 1:
                                        set_cell_background(cell, HEX_LIGHT_BG)
                                    r_c = p_c.add_run(val.replace('**', '').replace('\\(', '').replace('\\)', ''))
                                    r_c.font.size = Pt(9)
                                    r_c.font.color.rgb = COLOR_TEXT
                
                table_lines = []
                in_table = False

            if line_s and not line_s.startswith("```") and not line_s.startswith("---"):
                # Standard Paragraph
                p_text = doc.add_paragraph()
                p_text.paragraph_format.space_before = Pt(0)
                p_text.paragraph_format.space_after = Pt(4)
                
                # Parse bold or inline formatting
                parts = re.split(r'(\*\*.*?\*\*|\`.*?\`|\(.*?\))', line_s)
                for part in parts:
                    if part.startswith('**') and part.endswith('**'):
                        r = p_text.add_run(part[2:-2])
                        r.bold = True
                        r.font.color.rgb = COLOR_NAVY
                    elif part.startswith('`') and part.endswith('`'):
                        r = p_text.add_run(part[1:-1])
                        r.font.name = 'Consolas'
                        r.font.size = Pt(9.5)
                        r.font.color.rgb = COLOR_BLUE
                    else:
                        p_text.add_run(part)

    # Save Generated DOCX
    doc.save(OUTPUT_DOCX)
    print(f"Successfully generated DOCX manual: {OUTPUT_DOCX}")

if __name__ == '__main__':
    build_docx()
