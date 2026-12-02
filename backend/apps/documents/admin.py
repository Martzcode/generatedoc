from django.contrib import admin

from .models import DocumentTemplate, GeneratedDocument


@admin.register(DocumentTemplate)
class DocumentTemplateAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "organization", "owner", "updated_at")
    list_filter = ("organization", "category")
    search_fields = ("name", "content")


@admin.register(GeneratedDocument)
class GeneratedDocumentAdmin(admin.ModelAdmin):
    list_display = ("template_name", "organization", "generated_by", "created_at")
    list_filter = ("organization",)
    search_fields = ("template_name",)
    readonly_fields = ("values", "rendered_content", "file_pdf", "created_at")
