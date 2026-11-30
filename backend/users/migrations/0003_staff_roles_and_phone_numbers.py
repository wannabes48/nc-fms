import re

from django.db import migrations


def _normalize(raw):
    digits = re.sub(r'\D', '', raw or '')
    if digits.startswith('254') and len(digits) == 12:
        national = digits[3:]
    elif digits.startswith('0') and len(digits) == 10:
        national = digits[1:]
    elif len(digits) == 9:
        national = digits
    else:
        return None
    if national[0] not in ('7', '1'):
        return None
    return '254' + national


def forwards(apps, schema_editor):
    User = apps.get_model('users', 'CustomUser')
    StaffRole = apps.get_model('users', 'StaffRole')
    MemberProfile = apps.get_model('congregations', 'MemberProfile')

    # 1. Store every phone number as 2547XXXXXXXX. Numbers that would collide with
    #    an existing account, or that are not valid Kenyan mobiles, are left alone.
    taken = set(User.objects.values_list('phone_number', flat=True))
    for user in User.objects.all():
        canonical = _normalize(user.phone_number)
        if canonical and canonical != user.phone_number and canonical not in taken:
            taken.discard(user.phone_number)
            taken.add(canonical)
            user.phone_number = canonical
            user.save(update_fields=['phone_number'])

    # 2. Give existing staff an explicit role. Superusers become conference admins;
    #    other staff become clerks of their profile's church.
    for user in User.objects.filter(is_staff=True):
        if StaffRole.objects.filter(user=user).exists():
            continue
        if user.is_superuser:
            StaffRole.objects.create(user=user, role='CONFERENCE_ADMIN')
            continue
        profile = MemberProfile.objects.filter(user=user).first()
        if profile and profile.local_church_id:
            StaffRole.objects.create(user=user, role='LOCAL_CLERK', church_id=profile.local_church_id)

    # Members flagged as clerks without staff access also get the clerk role.
    for profile in MemberProfile.objects.filter(is_clerk=True, local_church__isnull=False):
        if not StaffRole.objects.filter(user_id=profile.user_id).exists():
            StaffRole.objects.create(user_id=profile.user_id, role='LOCAL_CLERK', church_id=profile.local_church_id)
            User.objects.filter(pk=profile.user_id).update(is_staff=True)


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0002_staffrole_auditlog'),
        ('congregations', '0006_station_required_and_protect'),
    ]

    operations = [
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
