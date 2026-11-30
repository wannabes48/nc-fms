from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

# Hierarchy: Conference > Station > District > Local Church.
# The conference itself is the whole system, so it has no table.


class Station(models.Model):
    """A group of districts. All stations together make up the conference."""
    name = models.CharField(_('station name'), max_length=100, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _('Station')
        verbose_name_plural = _('Stations')
        ordering = ['name']

    def __str__(self):
        return self.name


class District(models.Model):
    """A group of local churches within a station."""
    name = models.CharField(_('district name'), max_length=100, unique=True)
    station = models.ForeignKey(
        Station,
        on_delete=models.PROTECT,
        related_name='districts',
        verbose_name=_('station'),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _('District')
        verbose_name_plural = _('Districts')
        ordering = ['station__name', 'name']

    def __str__(self):
        return self.name


class LocalChurch(models.Model):
    name = models.CharField(_('church name'), max_length=100)
    district = models.ForeignKey(
        District,
        on_delete=models.PROTECT,
        related_name='churches',
        verbose_name=_('district'),
    )
    is_active = models.BooleanField(_('is active'), default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _('Local Church')
        verbose_name_plural = _('Local Churches')
        unique_together = ['name', 'district']
        ordering = ['district__name', 'name']

    def __str__(self):
        return f"{self.name} - {self.district.name}"


class MemberProfile(models.Model):
    """A member's name and home church. The single source for a person's name."""
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    first_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100, blank=True)
    local_church = models.ForeignKey(
        'LocalChurch',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='members',
    )
    sms_receipts = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def __str__(self):
        return f"{self.user.phone_number} - {self.local_church.name if self.local_church else 'No Church'}"
