"""Create (or promote) a conference admin who signs in to the web dashboard.

    python manage.py create_staff_admin --email treasurer@example.org --phone 0712345678 \
        --first-name Jane --last-name Doe

Prompts for a password. With SUPABASE_SERVICE_ROLE_KEY set, the Supabase sign-in
account is created too; otherwise create a user with the same email in the
Supabase dashboard and it links on first sign-in.
"""
import getpass

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from congregations.models import MemberProfile
from users.models import CustomUser, StaffRole
from users.phone import InvalidPhoneNumber, normalize_phone
from users.supabase import SupabaseAdminError, create_auth_user


class Command(BaseCommand):
    help = 'Create or promote a conference admin with a web dashboard sign-in.'

    def add_arguments(self, parser):
        parser.add_argument('--email', required=True)
        parser.add_argument('--phone', required=True)
        parser.add_argument('--first-name', default='')
        parser.add_argument('--last-name', default='')
        parser.add_argument('--role', default=StaffRole.Role.CONFERENCE_ADMIN,
                            choices=[StaffRole.Role.CONFERENCE_ADMIN, StaffRole.Role.CONFERENCE_TREASURER])

    def handle(self, *args, **opts):
        try:
            phone = normalize_phone(opts['phone'])
        except InvalidPhoneNumber as exc:
            raise CommandError(str(exc))
        email = opts['email'].strip()
        if CustomUser.objects.filter(email__iexact=email).exclude(phone_number=phone).exists():
            raise CommandError('Another account already uses this email.')

        password = getpass.getpass('Password (min 8 characters): ')
        if len(password) < 8 or password != getpass.getpass('Repeat password: '):
            raise CommandError('Passwords must match and be at least 8 characters.')

        name = f"{opts['first_name']} {opts['last_name']}".strip()
        try:
            account = create_auth_user(email, password, name)
        except SupabaseAdminError as exc:
            raise CommandError(str(exc))

        with transaction.atomic():
            user, _ = CustomUser.objects.get_or_create(phone_number=phone)
            user.email = email
            user.is_staff = user.is_active = True
            user.is_superuser = opts['role'] == StaffRole.Role.CONFERENCE_ADMIN
            user.set_password(password)  # also allows the Django admin at /admin/
            if account.uid:
                user.supabase_uid = account.uid
            user.save()
            profile, _ = MemberProfile.objects.get_or_create(user=user)
            if opts['first_name'] or opts['last_name']:
                profile.first_name, profile.last_name = opts['first_name'], opts['last_name']
                profile.save()
            StaffRole.objects.update_or_create(user=user, defaults={'role': opts['role'], 'church': None, 'district': None})

        self.stdout.write(self.style.SUCCESS(f'{email} is now {opts["role"]}.'))
        if account.status == 'not_configured':
            self.stdout.write('SUPABASE_SERVICE_ROLE_KEY is not set: add this email under Supabase > Authentication > Users.')
        elif account.status == 'exists':
            self.stdout.write('A Supabase account with this email already exists; it links on first sign-in.')
