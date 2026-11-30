from decimal import Decimal, InvalidOperation

from django.conf import settings
from rest_framework import serializers

from users.phone import InvalidPhoneNumber, format_phone_local, normalize_phone

from .models import OfferingCategory, Transaction, TransactionAllocation


# ---------- Categories ----------

class MemberCategorySerializer(serializers.ModelSerializer):
    requires_description = serializers.BooleanField(read_only=True)

    class Meta:
        model = OfferingCategory
        fields = ['id', 'name', 'description', 'kind', 'requires_description', 'ends_on', 'is_active']


class AdminCategorySerializer(serializers.ModelSerializer):
    requires_description = serializers.BooleanField(read_only=True)
    scope_label = serializers.CharField(read_only=True)

    class Meta:
        model = OfferingCategory
        fields = [
            'id', 'name', 'description', 'kind', 'is_active', 'sort_order',
            'starts_on', 'ends_on', 'station', 'district', 'church',
            'accounting_code', 'requires_description', 'scope_label',
        ]

    def validate(self, attrs):
        get = lambda k: attrs.get(k, getattr(self.instance, k, None))
        if sum(1 for k in ('station', 'district', 'church') if get(k)) > 1:
            raise serializers.ValidationError('Limit a category to one station, district or church, not several.')
        starts, ends = get('starts_on'), get('ends_on')
        if starts and ends and ends < starts:
            raise serializers.ValidationError({'ends_on': 'The end date must be after the start date.'})
        return attrs


# ---------- Transactions ----------

class AllocationSerializer(serializers.ModelSerializer):
    category_id = serializers.IntegerField(source='category.id', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_kind = serializers.CharField(source='category.kind', read_only=True)

    class Meta:
        model = TransactionAllocation
        fields = ['category_id', 'category_name', 'category_kind', 'amount', 'custom_description']


class TransactionSerializer(serializers.ModelSerializer):
    """A transaction as shown to the member who made it and to staff."""
    reference = serializers.CharField(source='paystack_reference', read_only=True)
    allocations = AllocationSerializer(many=True, read_only=True)
    member_name = serializers.SerializerMethodField()
    church_name = serializers.CharField(source='local_church.name', read_only=True, default=None)
    district_name = serializers.CharField(source='local_church.district.name', read_only=True, default=None)
    station_name = serializers.CharField(source='local_church.district.station.name', read_only=True, default=None)
    phone_display = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = [
            'id', 'reference', 'paystack_reference', 'phone_number', 'phone_display',
            'member_name', 'church_name', 'district_name', 'station_name',
            'total_amount', 'currency', 'status', 'failure_reason', 'mpesa_receipt_number',
            'created_at', 'paid_at', 'allocations',
        ]

    def get_member_name(self, obj):
        profile = getattr(obj.user, 'profile', None) if obj.user else None
        return profile.full_name if profile and profile.full_name else 'Member'

    def get_phone_display(self, obj):
        return format_phone_local(obj.phone_number)


# ---------- Giving ----------

def _to_amount(value):
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise serializers.ValidationError('Enter a valid amount.')
    if amount != amount.quantize(Decimal('1')):
        raise serializers.ValidationError('Use whole shillings only.')
    return amount.quantize(Decimal('0.01'))


class GiftLineSerializer(serializers.Serializer):
    category_id = serializers.IntegerField()
    amount = serializers.CharField()
    description = serializers.CharField(required=False, allow_blank=True, max_length=255)

    def validate_amount(self, value):
        amount = _to_amount(value)
        if amount <= 0:
            raise serializers.ValidationError('Each amount must be more than zero.')
        return amount


class InitiateGiftSerializer(serializers.Serializer):
    """POST /api/payments/initiate/

    New format:   {"allocations": [{"category_id": 1, "amount": "3000"}], "phone": "0712...", "idempotency_key": "..."}
    Old format:   {"amount": 4500, "allocations": {"1": {"amount": 3000, "custom": ""}}, "phone": "..."}
    The total is always computed on the server. If "amount" is sent it must match.
    """
    allocations = serializers.JSONField()
    amount = serializers.CharField(required=False)
    phone = serializers.CharField(required=False, allow_blank=True)
    idempotency_key = serializers.CharField(required=False, allow_blank=True, max_length=64)

    def validate_phone(self, value):
        if not value:
            return ''
        try:
            return normalize_phone(value)
        except InvalidPhoneNumber as exc:
            raise serializers.ValidationError(str(exc))

    def validate_allocations(self, value):
        if isinstance(value, dict):  # old format
            value = [
                {
                    'category_id': cat_id,
                    'amount': item.get('amount') if isinstance(item, dict) else item,
                    'description': (item.get('custom') or '') if isinstance(item, dict) else '',
                }
                for cat_id, item in value.items()
            ]
            value = [line for line in value if line['amount'] not in (None, '', 0, '0')]
        if not isinstance(value, list) or not value:
            raise serializers.ValidationError('Choose at least one fund and enter an amount.')
        lines = GiftLineSerializer(data=value, many=True)
        lines.is_valid(raise_exception=True)
        return lines.validated_data

    def validate(self, attrs):
        church = self.context['church']
        if church is None:
            raise serializers.ValidationError({'church': 'Choose your church in Profile before giving.'})

        lines = attrs['allocations']
        ids = [line['category_id'] for line in lines]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError({'allocations': 'Each fund can only appear once.'})

        available = {c.id: c for c in OfferingCategory.objects.available_for(church).filter(id__in=ids)}
        missing = [i for i in ids if i not in available]
        if missing:
            raise serializers.ValidationError({'allocations': 'One of the funds you chose is no longer open. Please refresh and try again.'})

        resolved = []
        for line in lines:
            category = available[line['category_id']]
            description = (line.get('description') or '').strip()
            if category.requires_description and not description:
                raise serializers.ValidationError({'allocations': f'Tell us what the "{category.name}" gift is for.'})
            resolved.append((category, line['amount'], description))

        total = sum((amount for _, amount, _ in resolved), Decimal('0'))
        if total < settings.GIFT_MIN_AMOUNT:
            raise serializers.ValidationError({'amount': f'The smallest gift is KES {settings.GIFT_MIN_AMOUNT}.'})
        if total > settings.GIFT_MAX_AMOUNT:
            raise serializers.ValidationError({'amount': f'The largest single M-Pesa gift is KES {settings.GIFT_MAX_AMOUNT:,}.'})
        if attrs.get('amount') not in (None, ''):
            if _to_amount(attrs['amount']) != total:
                raise serializers.ValidationError({'amount': 'The total does not match the amounts for each fund.'})

        attrs['lines'] = resolved
        attrs['total'] = total
        return attrs
