from django.conf import settings
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _


class CustomUserManager(BaseUserManager):
    def create_user(self, phone_number, password=None, **extra_fields):
        if not phone_number:
            raise ValueError(_('The Phone Number field must be set'))
        user = self.model(phone_number=phone_number, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, phone_number, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(phone_number, password, **extra_fields)


class CustomUser(AbstractUser):
    """A person, identified by phone number (stored as 2547XXXXXXXX).

    Names live on congregations.MemberProfile; the first_name/last_name columns
    inherited from AbstractUser are not used.
    """
    username = None
    phone_number = models.CharField(_('phone number'), max_length=15, unique=True)
    is_verified = models.BooleanField(default=False)
    # Set once a staff member signs in to the web dashboard through Supabase Auth.
    supabase_uid = models.UUIDField(_('Supabase user id'), null=True, blank=True, unique=True, editable=False)

    USERNAME_FIELD = 'phone_number'
    REQUIRED_FIELDS = []

    objects = CustomUserManager()

    def __str__(self):
        return self.phone_number


class StaffRole(models.Model):
    """What a staff member may see and do, and over which part of the conference.

    Conference roles see everything. A district pastor sees the churches in their
    district. A local clerk sees one church.
    """

    class Role(models.TextChoices):
        CONFERENCE_ADMIN = 'CONFERENCE_ADMIN', _('Conference Admin')
        CONFERENCE_TREASURER = 'CONFERENCE_TREASURER', _('Conference Treasurer')
        DISTRICT_PASTOR = 'DISTRICT_PASTOR', _('District Pastor')
        LOCAL_CLERK = 'LOCAL_CLERK', _('Local Church Clerk')

    CONFERENCE_ROLES = (Role.CONFERENCE_ADMIN, Role.CONFERENCE_TREASURER)

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='staff_role')
    role = models.CharField(max_length=32, choices=Role.choices)
    district = models.ForeignKey('congregations.District', on_delete=models.PROTECT, null=True, blank=True, related_name='staff_roles')
    church = models.ForeignKey('congregations.LocalChurch', on_delete=models.PROTECT, null=True, blank=True, related_name='staff_roles')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _('Staff role')
        verbose_name_plural = _('Staff roles')

    def clean(self):
        if self.role == self.Role.DISTRICT_PASTOR and not self.district_id:
            raise ValidationError({'district': _('A district pastor needs a district.')})
        if self.role == self.Role.LOCAL_CLERK and not self.church_id:
            raise ValidationError({'church': _('A local clerk needs a church.')})

    @property
    def scope_name(self):
        if self.role == self.Role.DISTRICT_PASTOR and self.district:
            return f'{self.district.name} District'
        if self.role == self.Role.LOCAL_CLERK and self.church:
            return self.church.name
        return settings.CONFERENCE_NAME

    def __str__(self):
        return f'{self.user} · {self.get_role_display()} · {self.scope_name}'


class AuditLog(models.Model):
    """Who changed what in the conference set-up, and when."""
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='audit_entries')
    action = models.CharField(max_length=20)  # create / update / delete
    object_type = models.CharField(max_length=60)
    object_id = models.CharField(max_length=40)
    object_repr = models.CharField(max_length=200)
    changes = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['object_type', 'object_id'])]

    def __str__(self):
        return f'{self.created_at:%Y-%m-%d %H:%M} {self.actor} {self.action} {self.object_type} {self.object_repr}'
