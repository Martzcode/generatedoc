from io import BytesIO
from xml.sax.saxutils import escape

from django.utils import timezone
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def _paragraphs(text):
    """Paragraphes coupés aux lignes vides, retours à la ligne gardés."""
    blocks = [block.strip() for block in text.replace("\r\n", "\n").split("\n\n")]
    return [escape(block).replace("\n", "<br/>") for block in blocks if block]


def build_pdf(title, text, organization_name=""):
    """PDF A4, renvoie les octets."""
    buffer = BytesIO()
    styles = getSampleStyleSheet()
    body_style = ParagraphStyle("Body", parent=styles["BodyText"], fontSize=11, leading=16)
    meta_style = ParagraphStyle("Meta", parent=styles["BodyText"], fontSize=8, textColor="#767c8c")

    story = [Paragraph(escape(title), styles["Title"]), Spacer(1, 0.6 * cm)]
    for paragraph in _paragraphs(text):
        story += [Paragraph(paragraph, body_style), Spacer(1, 0.3 * cm)]
    generated_at = timezone.localtime().strftime("%d/%m/%Y %H:%M")
    story += [Spacer(1, 1 * cm), Paragraph(escape(f"{organization_name} · {generated_at}"), meta_style)]

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        title=title,
        leftMargin=2.5 * cm,
        rightMargin=2.5 * cm,
        topMargin=2.5 * cm,
        bottomMargin=2.5 * cm,
    )
    document.build(story)
    return buffer.getvalue()
