from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.reverse import reverse

from .models import DocumentTemplate, GeneratedDocument
from .variables import (
    format_amount,
    format_date,
    is_amount_variable,
    is_date_variable,
    parse_amount,
    parse_date,
)

MAX_VALUE_LENGTH = 2000


class DocumentTemplateSerializer(serializers.ModelSerializer):
    variables = serializers.ListField(child=serializers.CharField(), read_only=True)
    owner_name = serializers.CharField(source="owner.username", read_only=True, default=None)

    class Meta:
        model = DocumentTemplate
        fields = (
            "id",
            "name",
            "category",
            "content",
            "variables",
            "owner_name",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_name(self, value):
        """Nom vide refusé."""
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Le nom est obligatoire.")
        return value

    def validate_content(self, value):
        """Contenu vide refusé."""
        if not value.strip():
            raise serializers.ValidationError("Le contenu est obligatoire.")
        return value


class GenerateDocumentSerializer(serializers.Serializer):
    values = serializers.DictField(child=serializers.CharField(allow_blank=True, trim_whitespace=True))

    def validate_values(self, values):
        """Variables obligatoires, inconnues refusées, dates et montants formatés."""
        variables = self.context["template"].variables
        cleaned, errors = {}, {}
        for name in variables:
            try:
                cleaned[name] = clean_value(name, values.get(name, ""))
            except serializers.ValidationError as error:
                errors[name] = error.detail
        for name in values.keys() - set(variables):
            errors[name] = ["Variable inconnue pour ce modèle."]
        if errors:
            raise serializers.ValidationError(errors)
        return cleaned


class GeneratedDocumentSerializer(serializers.ModelSerializer):
    generated_by_name = serializers.CharField(source="generated_by.username", read_only=True, default=None)
    file_name = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = GeneratedDocument
        fields = (
            "id",
            "template",
            "template_name",
            "generated_by_name",
            "values",
            "file_name",
            "download_url",
            "created_at",
        )
        read_only_fields = fields

    def get_file_name(self, obj):
        """Nom de fichier à télécharger."""
        return build_file_name(obj)

    def get_download_url(self, obj):
        """URL de téléchargement authentifiée."""
        return reverse("generated-document-download", args=[obj.pk], request=self.context.get("request"))


def clean_value(name, value):
    """Valide et formate une valeur."""
    if not value:
        raise serializers.ValidationError("Ce champ est obligatoire.")
    if len(value) > MAX_VALUE_LENGTH:
        raise serializers.ValidationError(f"{MAX_VALUE_LENGTH} caractères maximum.")
    if is_date_variable(name):
        date = parse_date(value)
        if date is None:
            raise serializers.ValidationError("Date invalide (format AAAA-MM-JJ ou JJ/MM/AAAA).")
        return format_date(date)
    if is_amount_variable(name):
        amount = parse_amount(value)
        if amount is None:
            raise serializers.ValidationError("Montant invalide : deux décimales maximum (ex. 1500,50).")
        if amount.is_signed():
            raise serializers.ValidationError("Le montant ne peut pas être négatif.")
        return format_amount(amount)
    return value


def build_file_name(document):
    """Nom de fichier : modèle + date."""
    base = slugify(document.template_name) or "document"
    return f"{base}-{document.created_at:%Y%m%d-%H%M%S}.pdf"
