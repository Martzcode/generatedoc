import shutil
import tempfile

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import Organization

from .models import DocumentTemplate, GeneratedDocument
from .variables import (
    extract_variables,
    format_amount,
    format_date,
    is_amount_variable,
    is_date_variable,
    parse_amount,
    parse_date,
    render_content,
)

User = get_user_model()
MEDIA_ROOT = tempfile.mkdtemp()

CONTENT = "Je soussigné {{ nom_client }}, reconnais devoir {{montant}} euros à {{ nom_client }}."


class VariablesTests(SimpleTestCase):
    def test_extract_variables_unique_and_ordered(self):
        self.assertEqual(extract_variables(CONTENT), ["nom_client", "montant"])

    def test_extract_variables_ignores_invalid_names(self):
        self.assertEqual(extract_variables("{{ 1abc }} {{ a-b }} {{ ok }}"), ["ok"])

    def test_render_content(self):
        rendered = render_content(CONTENT, {"nom_client": "Alice", "montant": "100"})
        self.assertEqual(rendered, "Je soussigné Alice, reconnais devoir 100 euros à Alice.")

    def test_typed_variable_names(self):
        self.assertTrue(is_date_variable("date_echeance"))
        self.assertFalse(is_date_variable("update"))
        self.assertTrue(is_amount_variable("montant_ht"))
        self.assertFalse(is_amount_variable("montants"))

    def test_parse_and_format_values(self):
        self.assertEqual(parse_date("2027-02-30"), None)
        self.assertEqual(format_date(parse_date("15/01/2027")), "15/01/2027")
        self.assertEqual(parse_amount("12,345"), None)
        self.assertEqual(format_amount(parse_amount("15 000.5")), "15 000,50")


@override_settings(MEDIA_ROOT=MEDIA_ROOT)
class DocumentsApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org_a = Organization.objects.create(name="Cabinet A")
        cls.org_b = Organization.objects.create(name="Cabinet B")
        cls.user_a = User.objects.create_user("alice", password="pass-1234", organization=cls.org_a)
        cls.user_b = User.objects.create_user("bob", password="pass-1234", organization=cls.org_b)
        cls.template_a = DocumentTemplate.objects.create(
            organization=cls.org_a, owner=cls.user_a, name="Reconnaissance", content=CONTENT
        )

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA_ROOT, ignore_errors=True)

    def generate(self, values, template=None):
        template = template or self.template_a
        return self.client.post(
            f"/api/documents/templates/{template.pk}/generate/", {"values": values}, format="json"
        )

    def test_requires_authentication(self):
        response = self.client.get("/api/documents/templates/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_user_without_organization_is_forbidden(self):
        user = User.objects.create_user("orphan", password="pass-1234")
        self.client.force_authenticate(user)
        response = self.client.get("/api/documents/templates/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_create_template_sets_organization_and_owner(self):
        self.client.force_authenticate(self.user_b)
        response = self.client.post(
            "/api/documents/templates/",
            {"name": "Courrier", "content": "Bonjour {{ nom }}", "organization": self.org_a.pk},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["variables"], ["nom"])
        template = DocumentTemplate.objects.get(pk=response.data["id"])
        self.assertEqual(template.organization, self.org_b)
        self.assertEqual(template.owner, self.user_b)

    def test_create_template_rejects_blank_fields(self):
        self.client.force_authenticate(self.user_a)
        response = self.client.post("/api/documents/templates/", {"name": " ", "content": " "}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)
        self.assertIn("content", response.data)

    def test_list_only_returns_own_organization_templates(self):
        self.client.force_authenticate(self.user_b)
        response = self.client.get("/api/documents/templates/")
        self.assertEqual(response.data["count"], 0)

    def test_other_organization_template_is_not_found(self):
        self.client.force_authenticate(self.user_b)
        url = f"/api/documents/templates/{self.template_a.pk}/"
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.patch(url, {"name": "x"}).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.delete(url).status_code, status.HTTP_404_NOT_FOUND)
        response = self.generate({"nom_client": "x", "montant": "1"})
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_generate_creates_pdf_and_history(self):
        self.client.force_authenticate(self.user_a)
        response = self.generate({"nom_client": "Alice", "montant": "1500"})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        document = GeneratedDocument.objects.get(pk=response.data["id"])
        self.assertEqual(document.organization, self.org_a)
        self.assertEqual(document.generated_by, self.user_a)
        self.assertIn("Alice", document.rendered_content)
        with document.file_pdf.open("rb") as file:
            self.assertTrue(file.read(5).startswith(b"%PDF"))

    def test_generate_reports_missing_and_unknown_variables(self):
        self.client.force_authenticate(self.user_a)
        response = self.generate({"nom_client": "  ", "intrus": "x"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(response.data["values"]), {"nom_client", "montant", "intrus"})
        self.assertFalse(GeneratedDocument.objects.exists())

    def test_generate_formats_dates_and_amounts(self):
        self.client.force_authenticate(self.user_a)
        template = DocumentTemplate.objects.create(
            organization=self.org_a, name="Relance", content="{{ montant }} euros au {{ date_echeance }}"
        )
        response = self.generate({"montant": "15000.5", "date_echeance": "2027-01-15"}, template=template)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["values"], {"montant": "15 000,50", "date_echeance": "15/01/2027"})

        response = self.generate({"montant": "0", "date_echeance": "2027-01-15"}, template=template)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["values"]["montant"], "0,00")

    def test_generate_rejects_invalid_dates_and_amounts(self):
        self.client.force_authenticate(self.user_a)
        template = DocumentTemplate.objects.create(
            organization=self.org_a, name="Relance", content="{{ montant }} {{ prix }} {{ total }} {{ date }}"
        )
        response = self.generate(
            {"montant": "-5", "prix": "-0", "total": "12,345", "date": "2027-02-30"}, template=template
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        errors = response.data["values"]
        self.assertIn("négatif", errors["montant"][0])
        self.assertIn("négatif", errors["prix"][0])
        self.assertIn("deux décimales", errors["total"][0])
        self.assertIn("Date invalide", errors["date"][0])

    def test_history_and_download_are_isolated(self):
        self.client.force_authenticate(self.user_a)
        document_id = self.generate({"nom_client": "Alice", "montant": "10"}).data["id"]

        response = self.client.get(f"/api/documents/generated/{document_id}/download/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertIn("attachment", response["Content-Disposition"])

        self.client.force_authenticate(self.user_b)
        self.assertEqual(self.client.get("/api/documents/generated/").data["count"], 0)
        response = self.client.get(f"/api/documents/generated/{document_id}/download/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_history_filter_by_template(self):
        self.client.force_authenticate(self.user_a)
        self.generate({"nom_client": "Alice", "montant": "10"})
        other = DocumentTemplate.objects.create(organization=self.org_a, name="Autre", content="Texte fixe")
        self.generate({}, template=other)
        response = self.client.get(f"/api/documents/generated/?template={other.pk}")
        self.assertEqual(response.data["count"], 1)

    def test_history_kept_when_template_deleted(self):
        self.client.force_authenticate(self.user_a)
        self.generate({"nom_client": "Alice", "montant": "10"})
        self.client.delete(f"/api/documents/templates/{self.template_a.pk}/")
        response = self.client.get("/api/documents/generated/")
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["template_name"], "Reconnaissance")
