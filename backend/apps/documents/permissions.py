from rest_framework.permissions import BasePermission


class HasOrganization(BasePermission):
    """Utilisateur avec organisation uniquement."""

    message = "Votre compte n'est rattaché à aucune organisation."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.organization_id)
