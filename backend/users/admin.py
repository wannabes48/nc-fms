from django.contrib import admin

from .models import AuditLog, CustomUser, StaffRole


@admin.register(CustomUser)
class CustomUserAdmin(admin.ModelAdmin):
    list_display = ('phone_number', 'email', 'is_staff', 'is_superuser', 'is_active', 'has_web_login', 'date_joined')
    list_filter = ('is_staff', 'is_superuser', 'is_active')
    search_fields = ('phone_number', 'email', 'profile__first_name', 'profile__last_name')
    exclude = ('password', 'first_name', 'last_name', 'groups', 'user_permissions')
    readonly_fields = ('last_login', 'date_joined', 'supabase_uid')

    @admin.display(boolean=True, description='Web login linked')
    def has_web_login(self, obj):
        return obj.supabase_uid is not None


@admin.register(StaffRole)
class StaffRoleAdmin(admin.ModelAdmin):
    list_display = ('user', 'role', 'district', 'church', 'updated_at')
    list_filter = ('role', 'district')
    search_fields = ('user__phone_number', 'user__email')
    autocomplete_fields = ('user',)


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'actor', 'action', 'object_type', 'object_repr')
    list_filter = ('action', 'object_type')
    search_fields = ('object_repr', 'actor__phone_number', 'actor__email')

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
