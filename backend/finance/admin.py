from django.contrib import admin

from .models import OfferingCategory, Transaction, TransactionAllocation


@admin.register(OfferingCategory)
class OfferingCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'kind', 'is_active', 'sort_order', 'starts_on', 'ends_on', 'scope_label', 'accounting_code')
    list_filter = ('kind', 'is_active')
    search_fields = ('name', 'accounting_code')


class TransactionAllocationInline(admin.TabularInline):
    model = TransactionAllocation
    extra = 0
    readonly_fields = ('category', 'amount', 'custom_description')
    can_delete = False


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ('paystack_reference', 'mpesa_receipt_number', 'user', 'local_church', 'total_amount', 'status', 'created_at')
    list_filter = ('status', 'provider', 'local_church__district__station', 'local_church__district')
    search_fields = ('paystack_reference', 'mpesa_receipt_number', 'phone_number', 'user__phone_number')
    readonly_fields = [f.name for f in Transaction._meta.fields]
    inlines = [TransactionAllocationInline]

    # Financial records are never created or deleted by hand.
    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
