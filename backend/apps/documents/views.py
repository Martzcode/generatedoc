from django.http import FileResponse
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .filters import GeneratedDocumentFilter
from .models import DocumentTemplate, GeneratedDocument
from .permissions import HasOrganization
from .serializers import (
    DocumentTemplateSerializer,
    GenerateDocumentSerializer,
    GeneratedDocumentSerializer,
    build_file_name,
)
from .services import generate_document


class DocumentTemplateViewSet(viewsets.ModelViewSet):
    """CRUD modèles de l'organisation."""

    serializer_class = DocumentTemplateSerializer
    permission_classes = [IsAuthenticated, HasOrganization]
    search_fields = ("name", "category", "content")
    ordering_fields = ("name", "category", "created_at", "updated_at")
    filterset_fields = ("category",)

    def get_queryset(self):
        """Modèles de l'organisation uniquement."""
        return DocumentTemplate.objects.filter(
            organization_id=self.request.user.organization_id
        ).select_related("owner")

    def perform_create(self, serializer):
        """Lie modèle à l'utilisateur et son organisation."""
        serializer.save(organization=self.request.user.organization, owner=self.request.user)

    @action(detail=True, methods=["post"])
    def generate(self, request, pk=None):
        """Génère PDF depuis modèle + valeurs."""
        template = self.get_object()
        serializer = GenerateDocumentSerializer(data=request.data, context={"template": template})
        serializer.is_valid(raise_exception=True)
        document = generate_document(template, serializer.validated_data["values"], request.user)
        output = GeneratedDocumentSerializer(document, context=self.get_serializer_context())
        return Response(output.data, status=status.HTTP_201_CREATED)


class GeneratedDocumentViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Historique des documents de l'organisation."""

    serializer_class = GeneratedDocumentSerializer
    permission_classes = [IsAuthenticated, HasOrganization]
    filterset_class = GeneratedDocumentFilter
    search_fields = ("template_name",)
    ordering_fields = ("created_at", "template_name")

    def get_queryset(self):
        """Documents de l'organisation uniquement."""
        return GeneratedDocument.objects.filter(
            organization_id=self.request.user.organization_id
        ).select_related("generated_by")

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        """PDF en pièce jointe."""
        document = self.get_object()
        if not document.file_pdf or not document.file_pdf.storage.exists(document.file_pdf.name):
            raise NotFound("Le fichier de ce document est introuvable.")
        return FileResponse(
            document.file_pdf.open("rb"),
            as_attachment=True,
            filename=build_file_name(document),
            content_type="application/pdf",
        )
