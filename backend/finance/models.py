import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from congregations.models import District, LocalChurch, Station


class OfferingCategoryQuerySet(models.QuerySet):
    def available_for(self, church, on_date=None):
        """Active categories a member of `church` can give to today."""
        on_date = on_date or timezone.localdate()
        qs = self.filter(is_active=True).filter(
            Q(starts_on__isnull=True) | Q(starts_on__lte=on_date),
            Q(ends_on__isnull=True) | Q(ends_on__gte=on_date),
        )
        conference_wide = Q(station__isnull=True, district__isnull=True, church__isnull=True)
        if church is None:
            return qs.filter(conference_wide)
        return qs.filter(
            conference_wide
            | Q(church=church)
            | Q(district_id=church.district_id)
            | Q(station_id=church.district.station_id)
        )


class OfferingCategory(models.Model):
    """A fund members can give to: tithe, an offering, or a time-limited campaign.

    With no station/district/church set, it is open to the whole conference.
    """

    class Kind(models.TextChoices):
        TITHE = 'TITHE', _('Tithe')
        OFFERING = 'OFFERING', _('Offering')
        CAMPAIGN = 'CAMPAIGN', _('Campaign')
        OTHER = 'OTHER', _('Other (member describes)')

    name = models.CharField(_('category name'), max_length=100, unique=True)
    description = models.TextField(_('description'), blank=True, null=True)
    kind = models.CharField(_('kind'), max_length=20, choices=Kind.choices, default=Kind.OFFERING)
    is_active = models.BooleanField(_('is active'), default=True)
    sort_order = models.PositiveIntegerField(_('sort order'), default=100)
    starts_on = models.DateField(_('starts on'), null=True, blank=True)
    ends_on = models.DateField(_('ends on'), null=True, blank=True)
    station = models.ForeignKey(Station, on_delete=models.PROTECT, null=True, blank=True, related_name='categories')
    district = models.ForeignKey(District, on_delete=models.PROTECT, null=True, blank=True, related_name='categories')
    church = models.ForeignKey(LocalChurch, on_delete=models.PROTECT, null=True, blank=True, related_name='categories')
    accounting_code = models.CharField(_('accounting code'), max_length=40, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = OfferingCategoryQuerySet.as_manager()

    class Meta:
        verbose_name = _('Offering Category')
        verbose_name_plural = _('Offering Categories')
        ordering = ['sort_order', 'name']

    @property
    def requires_description(self):
        return self.kind == self.Kind.OTHER

    @property
    def scope_label(self):
        if self.church_id:
            return self.church.name
        if self.district_id:
            return f'{self.district.name} District'
        if self.station_id:
            return f'{self.station.name} Station'
        return 'Conference-wide'

    def __str__(self):
        return self.name


class Transaction(models.Model):
    """One M-Pesa payment, split across funds by its allocations."""

    class TransactionStatus(models.TextChoices):
        PENDING = 'PENDING', _('Pending')
        COMPLETED = 'COMPLETED', _('Completed')
        FAILED = 'FAILED', _('Failed')
        # Money was received but something did not match (e.g. amount). A treasurer must look.
        REVIEW = 'REVIEW', _('Needs review')

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='transactions',
        verbose_name=_('user'),
    )
    # Saved at the time of giving, so moving church later does not rewrite history.
    local_church = models.ForeignKey(
        LocalChurch,
        on_delete=models.SET_NULL,
        null=True,
        related_name='transactions',
        verbose_name=_('local church'),
    )
    total_amount = models.DecimalField(_('total amount'), max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default='KES')
    phone_number = models.CharField(_('payment phone number'), max_length=15)
    # Our own reference, sent to the gateway. (Column name kept for compatibility.)
    paystack_reference = models.CharField(_('reference'), max_length=100, unique=True, default=uuid.uuid4)
    provider = models.CharField(_('payment provider'), max_length=20, default='paystack')
    provider_reference = models.CharField(_('provider reference'), max_length=100, blank=True)
    mpesa_receipt_number = models.CharField(_('M-Pesa receipt'), max_length=40, blank=True, db_index=True)
    idempotency_key = models.CharField(max_length=64, null=True, blank=True, unique=True)
    failure_reason = models.CharField(_('failure reason'), max_length=255, blank=True)
    gateway_response = models.JSONField(default=dict, blank=True)
    email = models.EmailField(_('email'), blank=True, null=True)
    status = models.CharField(
        _('status'),
        max_length=20,
        choices=TransactionStatus.choices,
        default=TransactionStatus.PENDING,
    )
    paid_at = models.DateTimeField(_('paid at'), null=True, blank=True)
    last_checked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _('Transaction')
        verbose_name_plural = _('Transactions')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['local_church', 'created_at']),
            models.Index(fields=['user', 'created_at']),
            models.Index(fields=['status', 'created_at']),
        ]

    @property
    def reference(self):
        return self.paystack_reference

    def __str__(self):
        return f"{self.mpesa_receipt_number or self.paystack_reference} - {self.currency} {self.total_amount}"


class TransactionAllocation(models.Model):
    """The part of one transaction that goes to one fund."""
    transaction = models.ForeignKey(
        Transaction,
        on_delete=models.CASCADE,
        related_name='allocations',
        verbose_name=_('transaction'),
    )
    category = models.ForeignKey(
        OfferingCategory,
        on_delete=models.PROTECT,
        related_name='allocations',
        verbose_name=_('offering category'),
    )
    amount = models.DecimalField(_('amount'), max_digits=10, decimal_places=2)
    custom_description = models.CharField(max_length=255, blank=True, null=True)

    class Meta:
        verbose_name = _('Transaction Allocation')
        verbose_name_plural = _('Transaction Allocations')

    def __str__(self):
        return f"{self.category.name}: KES {self.amount}"
