import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from users.audit import AuditedModelMixin, record, snapshot
from users.authentication import issue_token
from users.models import StaffRole
from users.permissions import IsConferenceAdmin, IsStaffMember, ReadOnlyOrConferenceAdmin, get_role
from users.phone import InvalidPhoneNumber, format_phone_local, normalize_phone
from users.supabase import SupabaseAdminError, create_auth_user, set_auth_user_banned

from .models import District, LocalChurch, MemberProfile, Station
from .serializers import DistrictSerializer, LocalChurchSerializer, StationSerializer

logger = logging.getLogger('users')
User = get_user_model()


# ---------- Member sign-in (OTP) ----------

class RequestOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp_request'

    def post(self, request):
        try:
            phone = normalize_phone(request.data.get('phone_number'))
        except InvalidPhoneNumber as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        user, created = User.objects.get_or_create(phone_number=phone)
        if created:
            user.set_unusable_password()
            user.save()
        if not user.is_active:
            return Response({'error': 'This account has been disabled. Contact your church clerk.'}, status=status.HTTP_403_FORBIDDEN)

        # No SMS provider yet: every code is settings.OTP_TEST_CODE.
        logger.info('OTP requested for %s', phone)
        return Response({'message': 'Code sent', 'phone_number': phone, 'is_new': created})


class VerifyOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'otp_verify'

    def post(self, request):
        try:
            phone = normalize_phone(request.data.get('phone_number'))
        except InvalidPhoneNumber as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if str(request.data.get('otp', '')).strip() != settings.OTP_TEST_CODE:
            return Response({'error': "That code didn't match. Try again."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(phone_number=phone, is_active=True).first()
        if not user:
            return Response({'error': 'Request a new code first.'}, status=status.HTTP_400_BAD_REQUEST)

        if not user.is_verified:
            user.is_verified = True
            user.save(update_fields=['is_verified'])
        profile, _ = MemberProfile.objects.get_or_create(user=user)
        token = issue_token(user)
        return Response({
            'token': token.key,
            'needs_name': not profile.full_name,
            'needs_church': profile.local_church_id is None,
        })


# ---------- Member profile ----------

def profile_payload(profile):
    church = profile.local_church
    return {
        'first_name': profile.first_name,
        'last_name': profile.last_name,
        'email': profile.user.email or '',
        'phone_number': profile.user.phone_number,
        'phone_display': format_phone_local(profile.user.phone_number),
        'local_church_id': church.id if church else None,
        'local_church_name': church.name if church else None,
        'district_name': church.district.name if church else None,
        'station_name': church.district.station.name if church else None,
        'sms_receipts': profile.sms_receipts,
    }


class ProfileUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(required=False, max_length=100, allow_blank=False, trim_whitespace=True)
    last_name = serializers.CharField(required=False, max_length=100, allow_blank=False, trim_whitespace=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    local_church_id = serializers.IntegerField(required=False)
    sms_receipts = serializers.BooleanField(required=False)

    def validate_local_church_id(self, value):
        church = LocalChurch.objects.filter(id=value, is_active=True).first()
        if not church:
            raise serializers.ValidationError('That church was not found.')
        return church


def apply_profile_update(user, data):
    s = ProfileUpdateSerializer(data=data, partial=True)
    s.is_valid(raise_exception=True)
    v = s.validated_data
    profile, _ = MemberProfile.objects.get_or_create(user=user)
    for field in ('first_name', 'last_name', 'sms_receipts'):
        if field in v:
            setattr(profile, field, v[field])
    if 'local_church_id' in v:
        profile.local_church = v['local_church_id']
    profile.save()
    if 'email' in v:
        user.email = v['email']
        user.save(update_fields=['email'])
    return profile


class MemberProfileView(APIView):
    def get(self, request):
        profile, _ = MemberProfile.objects.select_related('local_church__district__station', 'user').get_or_create(user=request.user)
        return Response(profile_payload(profile))

    def patch(self, request):
        profile = apply_profile_update(request.user, request.data)
        return Response(profile_payload(profile))


class UpdateProfileView(APIView):
    """Kept for the web member pages. Same as PATCH /api/auth/profile/."""

    def patch(self, request):
        profile = apply_profile_update(request.user, request.data)
        return Response({'message': 'Profile updated successfully', **profile_payload(profile)})


class UpdateMemberChurchView(APIView):
    def patch(self, request):
        if not request.data.get('local_church_id'):
            return Response({'error': 'Local church ID is required'}, status=status.HTTP_400_BAD_REQUEST)
        profile = apply_profile_update(request.user, {'local_church_id': request.data.get('local_church_id')})
        return Response({'message': 'Local church updated successfully', 'church_name': profile.local_church.name})


# ---------- Organisation (Station > District > Church) ----------

class StationViewSet(AuditedModelMixin, viewsets.ModelViewSet):
    queryset = Station.objects.all().order_by('name')
    serializer_class = StationSerializer
    permission_classes = [ReadOnlyOrConferenceAdmin]
    pagination_class = None


class DistrictViewSet(AuditedModelMixin, viewsets.ModelViewSet):
    queryset = District.objects.select_related('station').order_by('name')
    serializer_class = DistrictSerializer
    permission_classes = [ReadOnlyOrConferenceAdmin]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        station_id = self.request.query_params.get('station_id')
        if station_id:
            qs = qs.filter(station_id=station_id)
        return qs


class LocalChurchViewSet(AuditedModelMixin, viewsets.ModelViewSet):
    """GET /api/churches/?q=nyam&district_id=&station_id= — the full list, for search-as-you-type."""
    queryset = LocalChurch.objects.select_related('district__station').order_by('name')
    serializer_class = LocalChurchSerializer
    permission_classes = [ReadOnlyOrConferenceAdmin]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if get_role(self.request.user) is None:
            qs = qs.filter(is_active=True)
        if params.get('district_id'):
            qs = qs.filter(district_id=params['district_id'])
        if params.get('station_id'):
            qs = qs.filter(district__station_id=params['station_id'])
        if params.get('q'):
            q = params['q'].strip()
            qs = qs.filter(Q(name__icontains=q) | Q(district__name__icontains=q) | Q(district__station__name__icontains=q))
        return qs


# ---------- Staff ----------

def staff_payload(user):
    """Who a staff member is and what part of the conference they can see."""
    staff_role = getattr(user, 'staff_role', None)
    profile = getattr(user, 'profile', None)
    church = staff_role.church if staff_role and staff_role.church_id else None
    district = staff_role.district if staff_role and staff_role.district_id else (church.district if church else None)
    return {
        'id': user.id,
        'email': user.email,
        'phone_number': user.phone_number,
        'first_name': profile.first_name if profile else '',
        'last_name': profile.last_name if profile else '',
        'name': (profile.full_name if profile else '') or user.email or user.phone_number,
        'role': get_role(user) or 'NONE',
        'scope_name': staff_role.scope_name if staff_role else settings.CONFERENCE_NAME,
        'church_id': church.id if church else None,
        'church_name': church.name if church else None,
        'district_id': district.id if district else None,
        'district_name': district.name if district else None,
        'station_id': district.station_id if district else None,
        'is_active': user.is_active,
        'web_login_linked': user.supabase_uid is not None,
    }


class StaffMeView(APIView):
    """GET /api/auth/me/ - the signed-in staff member's role and scope (used by the web dashboard)."""
    permission_classes = [IsStaffMember]

    def get(self, request):
        return Response({**staff_payload(request.user), 'conference_name': settings.CONFERENCE_NAME})


class StaffCreateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=100)
    last_name = serializers.CharField(max_length=100)
    email = serializers.EmailField()
    phone_number = serializers.CharField()
    password = serializers.CharField(min_length=8, write_only=True)
    role = serializers.ChoiceField(choices=StaffRole.Role.choices)
    church_id = serializers.IntegerField(required=False, allow_null=True)
    district_id = serializers.IntegerField(required=False, allow_null=True)

    def to_internal_value(self, data):
        # The admin form sends "" for scope fields that don't apply to the role.
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        for key in ('church_id', 'district_id'):
            if data.get(key) == '':
                data[key] = None
        return super().to_internal_value(data)

    def validate_phone_number(self, value):
        try:
            return normalize_phone(value)
        except InvalidPhoneNumber as exc:
            raise serializers.ValidationError(str(exc))

    def validate(self, attrs):
        attrs['church_id'], attrs['district_id'] = resolve_scope(attrs['role'], attrs.get('church_id'), attrs.get('district_id'))
        if User.objects.filter(email__iexact=attrs['email']).exclude(phone_number=attrs['phone_number']).exists():
            raise serializers.ValidationError({'email': 'Another account already uses this email.'})
        return attrs


def resolve_scope(role, church_id, district_id):
    """Check the church/district a role needs and drop the ones it doesn't."""
    church_id, district_id = church_id or None, district_id or None
    if role == StaffRole.Role.LOCAL_CLERK:
        if not church_id or not LocalChurch.objects.filter(id=church_id).exists():
            raise serializers.ValidationError({'church_id': 'Choose the church this clerk serves.'})
        return church_id, None
    if role == StaffRole.Role.DISTRICT_PASTOR:
        if not district_id or not District.objects.filter(id=district_id).exists():
            raise serializers.ValidationError({'district_id': 'Choose the district this pastor serves.'})
        return None, district_id
    return None, None


class StaffUpdateSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=100, required=False)
    last_name = serializers.CharField(max_length=100, required=False)
    role = serializers.ChoiceField(choices=StaffRole.Role.choices, required=False)
    church_id = serializers.IntegerField(required=False, allow_null=True)
    district_id = serializers.IntegerField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        for key in ('church_id', 'district_id'):
            if data.get(key) == '':
                data[key] = None
        return super().to_internal_value(data)


class StaffUserManagementView(APIView):
    """GET/POST /api/staff/ - conference admins list and add staff."""
    permission_classes = [IsConferenceAdmin]

    def get(self, request):
        staff = User.objects.filter(is_staff=True).select_related(
            'profile', 'staff_role__church__district', 'staff_role__district'
        ).order_by('-is_active', '-is_superuser', 'email')
        return Response([staff_payload(s) for s in staff])

    def post(self, request):
        s = StaffCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        try:
            account = create_auth_user(v['email'], v['password'], f"{v['first_name']} {v['last_name']}")
        except SupabaseAdminError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        with transaction.atomic():
            user, _ = User.objects.get_or_create(phone_number=v['phone_number'])
            user.email = v['email']
            user.is_staff = True
            user.is_active = True
            user.is_superuser = v['role'] == StaffRole.Role.CONFERENCE_ADMIN
            # Lets conference admins also use the Django admin site at /admin/.
            user.set_password(v['password'])
            if account.uid:
                user.supabase_uid = account.uid
            user.save()

            profile, _ = MemberProfile.objects.get_or_create(user=user)
            profile.first_name, profile.last_name = v['first_name'], v['last_name']
            if v['church_id'] and not profile.local_church_id:
                profile.local_church_id = v['church_id']
            profile.save()

            staff_role, _ = StaffRole.objects.update_or_create(
                user=user,
                defaults={'role': v['role'], 'church_id': v['church_id'], 'district_id': v['district_id']},
            )
            record(request.user, 'create', staff_role, after=snapshot(staff_role))
        return Response(
            {'message': 'Staff created successfully', 'id': user.id, 'auth_account': account.status},
            status=status.HTTP_201_CREATED,
        )


class StaffUserDetailView(APIView):
    """PATCH /api/staff/<id>/ - change a staff member's role, scope or name, or deactivate them."""
    permission_classes = [IsConferenceAdmin]

    def patch(self, request, pk):
        user = User.objects.filter(pk=pk, is_staff=True).select_related('profile', 'staff_role').first()
        if not user:
            return Response({'error': 'Staff member not found.'}, status=status.HTTP_404_NOT_FOUND)
        s = StaffUpdateSerializer(data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        if user == request.user and (
            v.get('is_active') is False
            or v.get('role', StaffRole.Role.CONFERENCE_ADMIN) != StaffRole.Role.CONFERENCE_ADMIN
        ):
            return Response({'error': 'You cannot remove your own admin access.'}, status=status.HTTP_400_BAD_REQUEST)

        staff_role = getattr(user, 'staff_role', None)
        before = {**(snapshot(staff_role) if staff_role else {}), 'is_active': str(user.is_active)}
        with transaction.atomic():
            if {'role', 'church_id', 'district_id'} & v.keys():
                role = v.get('role') or (staff_role.role if staff_role else None)
                if not role:
                    raise serializers.ValidationError({'role': 'Choose a role.'})
                church_id, district_id = resolve_scope(
                    role,
                    v.get('church_id', staff_role.church_id if staff_role else None),
                    v.get('district_id', staff_role.district_id if staff_role else None),
                )
                staff_role, _ = StaffRole.objects.update_or_create(
                    user=user, defaults={'role': role, 'church_id': church_id, 'district_id': district_id},
                )
                user.is_superuser = role == StaffRole.Role.CONFERENCE_ADMIN
            if 'is_active' in v:
                user.is_active = v['is_active']
            user.save()
            if 'first_name' in v or 'last_name' in v:
                profile, _ = MemberProfile.objects.get_or_create(user=user)
                profile.first_name = v.get('first_name', profile.first_name)
                profile.last_name = v.get('last_name', profile.last_name)
                profile.save()
            if staff_role:
                record(request.user, 'update', staff_role, before=before,
                       after={**snapshot(staff_role), 'is_active': str(user.is_active)})
        if 'is_active' in v and user.supabase_uid:
            set_auth_user_banned(str(user.supabase_uid), banned=not user.is_active)
        user.refresh_from_db()
        return Response(staff_payload(user))
