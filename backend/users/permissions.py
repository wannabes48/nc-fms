"""Role-based access for staff. Every admin query goes through scope_* here."""
from rest_framework import permissions

from .models import StaffRole

Role = StaffRole.Role


def get_role(user):
    """The staff role code for a user, or None for an ordinary member."""
    if not user or not user.is_authenticated:
        return None
    if user.is_superuser:
        return Role.CONFERENCE_ADMIN
    if not user.is_staff or not user.is_active:
        return None
    staff_role = getattr(user, 'staff_role', None)
    return staff_role.role if staff_role else None


def is_conference_level(user):
    return get_role(user) in StaffRole.CONFERENCE_ROLES


def scope_transactions(user, queryset):
    """Limit a Transaction queryset to what this staff member may see."""
    role = get_role(user)
    if role in StaffRole.CONFERENCE_ROLES:
        return queryset
    staff_role = getattr(user, 'staff_role', None)
    if role == Role.DISTRICT_PASTOR and staff_role.district_id:
        return queryset.filter(local_church__district_id=staff_role.district_id)
    if role == Role.LOCAL_CLERK and staff_role.church_id:
        return queryset.filter(local_church_id=staff_role.church_id)
    return queryset.none()


class IsStaffMember(permissions.BasePermission):
    message = 'This area is for conference staff only.'

    def has_permission(self, request, view):
        return get_role(request.user) is not None


class CanManageFunds(permissions.BasePermission):
    """Conference admin and treasurer can define offering categories."""
    message = 'Only the conference treasurer or admin can change offering categories.'

    def has_permission(self, request, view):
        return is_conference_level(request.user)


class IsConferenceAdmin(permissions.BasePermission):
    message = 'Only a conference admin can do this.'

    def has_permission(self, request, view):
        return get_role(request.user) == Role.CONFERENCE_ADMIN


class ReadOnlyOrConferenceAdmin(permissions.BasePermission):
    """Anyone may read (the church list is needed before sign-up); only admins write."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return get_role(request.user) == Role.CONFERENCE_ADMIN
