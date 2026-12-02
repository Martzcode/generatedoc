from django.core.files.base import ContentFile
from django.db import transaction

from .models import GeneratedDocument
from .pdf import build_pdf
from .variables import render_content


@transaction.atomic
def generate_document(template, values, user):
    """Remplit modèle, crée PDF et historique."""
    rendered = render_content(template.content, values)
    pdf_bytes = build_pdf(template.name, rendered, template.organization.name)
    document = GeneratedDocument(
        organization=template.organization,
        template=template,
        template_name=template.name,
        generated_by=user,
        values=values,
        rendered_content=rendered,
    )
    document.file_pdf.save("document.pdf", ContentFile(pdf_bytes), save=False)
    document.save()
    return document
