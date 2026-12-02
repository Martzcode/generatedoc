import uuid

from django.conf import settings
from django.db import models

from apps.organizations.models import Organization

from .variables import extract_variables


def generated_file_path(instance, filename):
    """Fichier rangé par organisation, nom aléatoire."""
    return f"generated/{instance.organization_id}/{uuid.uuid4().hex}.pdf"


class DocumentTemplate(models.Model):
    """Texte réutilisable avec {{ variables }}."""

    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="templates"
    )
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="document_templates",
    )
    name = models.CharField(max_length=255)
    category = models.CharField(max_length=100, blank=True)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["organization", "-updated_at"])]

    def __str__(self):
        return self.name

    @property
    def variables(self):
        """Variables du contenu."""
        return extract_variables(self.content)


class GeneratedDocument(models.Model):
    """PDF généré, gardé en historique."""

    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="generated_documents"
    )
    template = models.ForeignKey(
        DocumentTemplate,
        on_delete=models.SET_NULL,
        null=True,
        related_name="generated_documents",
    )
    template_name = models.CharField(max_length=255)
    generated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="generated_documents",
    )
    values = models.JSONField(default=dict)
    rendered_content = models.TextField()
    file_pdf = models.FileField(upload_to=generated_file_path)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["organization", "-created_at"])]

    def __str__(self):
        return f"{self.template_name} ({self.created_at:%Y-%m-%d %H:%M})"
