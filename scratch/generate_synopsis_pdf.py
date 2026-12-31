import os
import sys
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Times-Roman", 9)
        self.setFillColor(colors.HexColor("#4A5568"))

        # Running header (pages > 1)
        if self._pageNumber > 1:
            self.drawString(54, 792 - 36, "Campus Cafe System — Project Synopsis | St Agnes College (Autonomous)")
            self.setStrokeColor(colors.HexColor("#CBD5E1"))
            self.setLineWidth(0.5)
            self.line(54, 792 - 42, 612 - 54, 792 - 42)

        # Running footer
        page_text = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(612 - 54, 36, page_text)
        self.drawString(54, 36, "Confidential — Academic Project Synopsis — MCA / Computer Applications")
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.5)
        self.line(54, 48, 612 - 54, 48)

        self.restoreState()

def build_synopsis_pdf(output_path):
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    doc = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54
    )

    styles = getSampleStyleSheet()

    # Font Times New Roman formatting per user strict requirements:
    # Main Headings: 16pt (bold)
    # Sub Headings: 14pt (bold)
    # Body text: 12pt with 1.5 line spacing (12 * 1.5 = 18pt leading)
    
    title_style = ParagraphStyle(
        'DocTitle',
        fontName='Times-Bold',
        fontSize=18,
        leading=24,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#0F291E")
    )

    institution_style = ParagraphStyle(
        'InstitutionStyle',
        fontName='Times-Bold',
        fontSize=13,
        leading=18,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#176B50")
    )

    dept_style = ParagraphStyle(
        'DeptStyle',
        fontName='Times-Roman',
        fontSize=11,
        leading=15,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#2D3748")
    )

    h1_style = ParagraphStyle(
        'Heading1Custom',
        fontName='Times-Bold',
        fontSize=16,
        leading=22,
        alignment=TA_LEFT,
        textColor=colors.HexColor("#0F291E"),
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True
    )

    h2_style = ParagraphStyle(
        'Heading2Custom',
        fontName='Times-Bold',
        fontSize=14,
        leading=20,
        alignment=TA_LEFT,
        textColor=colors.HexColor("#176B50"),
        spaceBefore=10,
        spaceAfter=4,
        keepWithNext=True
    )

    body_style = ParagraphStyle(
        'BodyCustom',
        fontName='Times-Roman',
        fontSize=12,
        leading=18,  # Exactly 1.5 line spacing for 12pt font
        alignment=TA_JUSTIFY,
        spaceBefore=4,
        spaceAfter=6,
        textColor=colors.HexColor("#1A202C")
    )

    bullet_style = ParagraphStyle(
        'BulletCustom',
        fontName='Times-Roman',
        fontSize=12,
        leading=18,
        alignment=TA_JUSTIFY,
        leftIndent=18,
        firstLineIndent=-12,
        spaceBefore=3,
        spaceAfter=3,
        textColor=colors.HexColor("#1A202C")
    )

    table_header_style = ParagraphStyle(
        'TableHeader',
        fontName='Times-Bold',
        fontSize=11,
        leading=15,
        alignment=TA_LEFT,
        textColor=colors.HexColor("#FFFFFF")
    )

    table_cell_style = ParagraphStyle(
        'TableCell',
        fontName='Times-Roman',
        fontSize=11,
        leading=15,
        alignment=TA_LEFT,
        textColor=colors.HexColor("#1A202C")
    )

    story = []

    # Title & Institutional Header
    story.append(Paragraph("PROJECT SYNOPSIS", title_style))
    story.append(Spacer(1, 4))
    story.append(Paragraph("<b>CAMPUS CAFE SYSTEM</b>", title_style))
    story.append(Paragraph("<i>A Multi-Outlet Dining, Pre-Ordering & Queue Optimization Platform</i>", ParagraphStyle('Sub', fontName='Times-Italic', fontSize=12, leading=16, alignment=TA_CENTER, textColor=colors.HexColor("#4A5568"))))
    story.append(Spacer(1, 8))
    
    story.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor("#176B50"), spaceBefore=4, spaceAfter=8))
    
    story.append(Paragraph("<b>ST AGNES COLLEGE (AUTONOMOUS)</b>", institution_style))
    story.append(Paragraph("<b>DEPARTMENT OF COMPUTER APPLICATIONS</b>", institution_style))
    story.append(Paragraph("Mangalore – 575004, Karnataka, India", dept_style))
    story.append(Spacer(1, 10))

    # Project Team Metadata Table
    team_data = [
        [Paragraph("<b>Project Title:</b>", table_cell_style), Paragraph("<b>Campus Cafe System (CCS)</b> — Enterprise Web Application", table_cell_style)],
        [Paragraph("<b>Academic Department:</b>", table_cell_style), Paragraph("<b>Department of Computer Applications</b>", table_cell_style)],
        [Paragraph("<b>Institution:</b>", table_cell_style), Paragraph("<b>St Agnes College (Autonomous), Mangalore – 575004</b>", table_cell_style)],
        [Paragraph("<b>Project Team Members:</b>", table_cell_style), Paragraph("1. <b>Prajwal S Joshi K</b> (Register No.: <b>2584204</b>)<br/>2. <b>Thushar</b> (Register No.: <b>2584247</b>)", table_cell_style)],
        [Paragraph("<b>Technology Stack:</b>", table_cell_style), Paragraph("<b>React 19, Vite, Tailwind CSS, Google Firebase / Cloud Firestore, Python FastAPI</b>", table_cell_style)]
    ]

    t_team = Table(team_data, colWidths=[150, 354])
    t_team.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#CBD5E1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(t_team)
    story.append(Spacer(1, 14))

    # 1. Introduction & Executive Summary
    story.append(Paragraph("1. Executive Summary & Problem Statement", h1_style))
    story.append(Paragraph(
        "In collegiate institutions, campus cafeterias and kiosks encounter substantial overcrowding during brief intermissions and lunch recesses. Long queue congestion leads to delayed order turnarounds, lost instructional hours, inaccurate physical cash tracking, and food wastage. Conventional commercial food-delivery applications are ill-suited for gated campuses as they lack <b>on-campus GPS geofencing</b>, cannot distinguish between <b>teaching faculty priority queues</b> and student traffic, and enforce hefty aggregator commissions. The <b>Campus Cafe System (CCS)</b> is engineered as a bespoke, full-stack digital dining solution specifically for <b>St Agnes College (Autonomous)</b>. CCS unifies all on-campus food courts under a single unified dashboard, providing <b>instant cashless pre-ordering</b>, <b>secure 4-digit pickup OTP verification</b>, and <b>direct-to-bank UPI settlement</b>.",
        body_style
    ))

    # 2. Objectives of the Project
    story.append(Paragraph("2. Project Objectives", h1_style))
    story.append(Paragraph("• <b>Eliminate Counter Queue Congestion:</b> Enable students and faculty members to browse live menus and place pre-orders before arriving at food courts.", bullet_style))
    story.append(Paragraph("• <b>Mandatory Campus Geofencing:</b> Enforce a strict <b>1-kilometer GPS geofence</b> boundary centered at St Agnes College so orders are accepted only from legitimate on-campus patrons.", bullet_style))
    story.append(Paragraph("• <b>Dual-Class Academic Routing & Faculty Priority:</b> Automatically prioritize orders placed by <b>Teaching Faculty and Non-Teaching Staff</b> in kitchen preparation pipelines to honor tight lecture schedules.", bullet_style))
    story.append(Paragraph("• <b>Direct Bank-to-Bank UPI Payment:</b> Route student payments straight to the <b>official bank account UPI ID</b> of individual cafe outlets without intermediary aggregator cuts or physical QR friction.", bullet_style))
    story.append(Paragraph("• <b>Cryptographic 4-Digit Pickup Handshake:</b> Issue a unique, tamper-proof <b>4-digit pickup OTP token</b> upon payment, validated through the cafe owner's real-time verification console.", bullet_style))
    story.append(Paragraph("• <b>Institutional Bulk & Event Catering:</b> Provide customized catering packages for college fests, academic seminars, and symposiums with segregated cafe owner cost and margin analytics.", bullet_style))
    story.append(Paragraph("• <b>24/7 Administrative Directorate:</b> Provide college administrators comprehensive oversight, audit retention, and cafe decommissioning governance.", bullet_style))

    story.append(Spacer(1, 8))

    # 3. System Architecture & Key Modules
    story.append(Paragraph("3. System Architecture & Key Modules", h1_style))

    story.append(Paragraph("3.1 Student & Staff Dining Portal", h2_style))
    story.append(Paragraph(
        "The client portal features responsive menu browsing with <b>dynamic dietary segregation (100% Pure Veg and Non-Veg filters)</b>, real-time live stock indicators, and instant cart management. The registration module strictly classifies accounts into <b>Student</b> (validated against legitimate 7-digit St Agnes Register Numbers) and <b>Staff</b> (classified into Teaching Faculty by Department or Non-Teaching Staff). Authentication supports both Google OAuth and credentials with strict password enforcement.",
        body_style
    ))

    story.append(Paragraph("3.2 Bank-Direct UPI Settlement & Still-Tick Verification", h2_style))
    story.append(Paragraph(
        "To provide a checkout experience comparable to leading consumer platforms, the checkout module links to the <b>official bank account UPI ID (VPA)</b> registered by each cafe outlet. Users can launch their installed banking apps (<b>Google Pay, PhonePe, Paytm, BHIM</b>) via deep-linking protocols. Upon settlement confirmation, a <b>still green tick verification logo</b> confirms successful counter credit before generating the official order token and printable invoice bill.",
        body_style
    ))

    story.append(Paragraph("3.3 Kitchen Display System & 4-Digit Pickup Handshake", h2_style))
    story.append(Paragraph(
        "Cafe owners manage order lifecycles across a real-time 3-stage kitchen board (<b>Orders in Queue</b>, <b>Food in Preparation</b>, and <b>Ready for Pickup</b>). Counter handover is secured through an interactive <b>4-digit OTP numpad verification dialog</b> that permanently seals the order, issues automated WhatsApp notifications, and prints compliant purchase receipts.",
        body_style
    ))

    story.append(Paragraph("3.4 Outlet Governance & Formal Decommissioning Flow", h2_style))
    story.append(Paragraph(
        "Cafe owners configure daily operating hours, custom catering combos, and live stock. To safeguard financial integrity, cafe owners cannot unilaterally delete an outlet; they must trigger a formal <b>Cafe Deletion Request</b> with dual confirmation. Once accepted by the Campus Admin, the outlet is permanently excluded from student view while <b>all historical sales, audit logs, and accounting reports remain preserved</b> in the database.",
        body_style
    ))

    story.append(Paragraph("3.5 Enterprise Security & 30-Day Account Governance", h2_style))
    story.append(Paragraph(
        "User registration and admin cafe creation enforce a rigorous <b>4-point password complexity standard</b> (minimum 8 characters, at least one uppercase letter, one lowercase letter, one numeric digit, and one special symbol). Accounts scheduled for deletion enter a protected <b>30-day grace period</b>, permitting immediate account restoration upon relogin while preventing data pollution.",
        body_style
    ))

    story.append(Spacer(1, 8))

    # 4. Technical Specifications Table
    story.append(Paragraph("4. Technical Stack & Environmental Specifications", h1_style))

    tech_data = [
        [Paragraph("<b>Component Layer</b>", table_header_style), Paragraph("<b>Technologies / Tools Utilized</b>", table_header_style), Paragraph("<b>Role in Campus Cafe System</b>", table_header_style)],
        [Paragraph("<b>Frontend Framework</b>", table_cell_style), Paragraph("React 19.0, Vite 7.0, JavaScript (ES2024)", table_cell_style), Paragraph("Ultra-fast SPA rendering, reactive state management", table_cell_style)],
        [Paragraph("<b>UI & Styling</b>", table_cell_style), Paragraph("Tailwind CSS v4, Lucide Icons, Canvas API", table_cell_style), Paragraph("St Agnes emerald/cream design system, mobile responsive", table_cell_style)],
        [Paragraph("<b>Backend & API</b>", table_cell_style), Paragraph("Python 3.13, FastAPI, Uvicorn, RESTful API", table_cell_style), Paragraph("Asynchronous order routing, token hashing, data validation", table_cell_style)],
        [Paragraph("<b>Cloud Database</b>", table_cell_style), Paragraph("Google Firebase Firestore, Auth, Hosting", table_cell_style), Paragraph("Real-time distributed sync, secure document storage", table_cell_style)],
        [Paragraph("<b>Geolocation</b>", table_cell_style), Paragraph("W3C Geolocation API, Haversine Distance Formula", table_cell_style), Paragraph("1.0 km radius on-campus geofence boundary validation", table_cell_style)],
        [Paragraph("<b>Payments</b>", table_cell_style), Paragraph("Unified Payments Interface (UPI 2.0 Deep Linking)", table_cell_style), Paragraph("Direct account-to-account zero-commission settlement", table_cell_style)]
    ]

    t_tech = Table(tech_data, colWidths=[120, 184, 200])
    t_tech.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#176B50")),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#176B50")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
    ]))
    story.append(t_tech)
    story.append(Spacer(1, 10))

    # 5. Expected Outcomes & Impact
    story.append(Paragraph("5. Expected Impact & Conclusion", h1_style))
    story.append(Paragraph(
        "The deployment of the <b>Campus Cafe System</b> at <b>St Agnes College (Autonomous)</b> will modernize collegiate food logistics. Key anticipated benefits include a <b>70% reduction in counter wait times</b>, elimination of manual cash handling discrepancies, guaranteed priority service for faculty members, and complete operational transparency for college administrators. By blending <b>direct bank UPI payments</b>, <b>geofenced ordering integrity</b>, and <b>cryptographic OTP pickup security</b>, CCS sets a gold standard for digital campus infrastructure.",
        body_style
    ))

    story.append(Spacer(1, 16))

    # Signatures block
    sig_data = [
        [
            Paragraph("<b>Prajwal S Joshi K</b><br/>Reg No: <b>2584204</b><br/>Student Candidate", table_cell_style),
            Paragraph("<b>Thushar</b><br/>Reg No: <b>2584247</b><br/>Student Candidate", table_cell_style),
            Paragraph("<b>Head of Department</b><br/>Dept. of Computer Applications<br/>St Agnes College (Autonomous)", table_cell_style)
        ]
    ]
    t_sig = Table(sig_data, colWidths=[168, 168, 168])
    t_sig.setStyle(TableStyle([
        ('LINEABOVE', (0, 0), (-1, 0), 1, colors.HexColor("#A0AEC0")),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
    ]))
    story.append(KeepTogether([t_sig]))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"Successfully generated PDF: {output_path}")

if __name__ == '__main__':
    target = os.path.join(os.getcwd(), "Campus_Cafe_System_Synopsis.pdf")
    build_synopsis_pdf(target)
