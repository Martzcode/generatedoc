import django_filters

from .models import GeneratedDocument


class GeneratedDocumentFilter(django_filters.FilterSet):
    template = django_filters.NumberFilter(field_name="template_id")
    generated_by = django_filters.NumberFilter(field_name="generated_by_id")
    created_after = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    created_before = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = GeneratedDocument
        fields = ("template", "generated_by", "created_after", "created_before")
