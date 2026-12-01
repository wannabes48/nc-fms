import csv
import logging
from datetime import datetime, timedelta
from decimal import Decimal

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncWeek
from django.http import HttpResponse, StreamingHttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import permissions, status
from rest_framework.generics import ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from finance.models import Transaction, TransactionAllocation
from finance.serializers import InitiateGiftSerializer, TransactionSerializer
from finance.views import member_church
from rest_framework.exceptions import NotFound

from users.audit import record, snapshot
from users.permissions import CanManageFunds, IsStaffMember, scope_transactions

from . import services
from .pdf import render_receipt
from .providers import get_provider

logger = logging.getLogger('payments')
Status = Transaction.TransactionStatus


# ---------- Giving (members) ----------

class InitiatePaymentView(APIView):
    def post(self, request):
        church = member_church(request.user)
        serializer = InitiateGiftSerializer(data=request.data, context={'church': church})
        if not serializer.is_valid():
            errors = serializer.errors
            first = next(iter(errors.values()))
            message = first[0] if isinstance(first, list) and first else str(first)
            if isinstance(message, dict):
                message = next(iter(message.values()))[0]
            return Response({'error': str(message), 'errors': errors}, status=status.HTTP_400_BAD_REQUEST)

        v = serializer.validated_data
        tx, created = services.create_gift(
            user=request.user,
            church=church,
            phone=v.get('phone') or request.user.phone_number,
            lines=v['lines'],
            idempotency_key=v.get('idempotency_key') or None,
            email=request.user.email or None,
        )
        if created:
            result = services.start_payment(tx)
            if not result.ok:
                return Response(
                    {'error': tx.failure_reason, 'reference': tx.paystack_reference, 'status': tx.status},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
        return Response({
            'message': 'STK Push sent successfully',
            'reference': tx.paystack_reference,
            'status': tx.status,
            'amount': str(tx.total_amount),
            'phone_number': tx.phone_number,
        })


class TransactionStatusView(APIView):
    def get(self, request, reference):
        tx = Transaction.objects.filter(paystack_reference=reference, user=request.user).first()
        if not tx:
            return Response({'error': 'Transaction not found'}, status=status.HTTP_404_NOT_FOUND)
        tx = services.maybe_verify_pending(tx)
        return Response({
            'status': tx.status,
            'reference': tx.paystack_reference,
            'mpesa_receipt_number': tx.mpesa_receipt_number,
            'failure_reason': tx.failure_reason,
            'paid_at': tx.paid_at,
        })


class ReceiptDownloadView(APIView):
    def get(self, request, reference):
        tx = (
            Transaction.objects.select_related('local_church__district', 'user__profile')
            .filter(paystack_reference=reference, user=request.user)
            .first()
        )
        if not tx:
            return HttpResponse('Transaction not found', status=404)
        if tx.status != Status.COMPLETED:
            return HttpResponse('Transaction not completed', status=400)
        response = HttpResponse(render_receipt(tx), content_type='application/pdf')
        response['Content-Disposition'] = f'inline; filename="NC_Receipt_{reference}.pdf"'
        return response


@method_decorator(csrf_exempt, name='dispatch')
class PaystackWebhookView(APIView):
    """The gateway calls this. We check the signature, then re-read the true state
    with the gateway's verify API before changing anything."""
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        reference = get_provider('paystack').webhook_reference(request)
        if reference is None:
            return Response({'error': 'Invalid signature'}, status=status.HTTP_400_BAD_REQUEST)
        tx = Transaction.objects.filter(paystack_reference=reference).first()
        if not tx:
            logger.warning('Webhook for unknown reference %s', reference)
            return Response(status=status.HTTP_200_OK)
        services.verify_and_apply(tx)
        return Response(status=status.HTTP_200_OK)


# ---------- Staff: filters shared by list, export and analytics ----------

def staff_transactions(request, default_status=None, apply_dates=True):
    qs = scope_transactions(request.user, Transaction.objects.all())
    p = request.query_params

    status_param = p.get('status') or default_status
    if status_param and status_param != 'ALL':
        qs = qs.filter(status=status_param)

    search = (p.get('search') or '').strip()
    if search:
        qs = qs.filter(
            Q(paystack_reference__icontains=search)
            | Q(mpesa_receipt_number__icontains=search)
            | Q(phone_number__icontains=search)
            | Q(user__profile__first_name__icontains=search)
            | Q(user__profile__last_name__icontains=search)
        )

    for key, field in (('church_id', 'local_church_id'), ('district_id', 'local_church__district_id'), ('station_id', 'local_church__district__station_id')):
        if p.get(key, '').isdigit():
            qs = qs.filter(**{field: int(p[key])})

    if p.get('category_id', '').isdigit():
        qs = qs.filter(allocations__category_id=int(p['category_id'])).distinct()

    if not apply_dates:
        return qs
    date_from, date_to = parse_date(p.get('date_from') or ''), parse_date(p.get('date_to') or '')
    if date_from:
        qs = qs.filter(created_at__date__gte=date_from)
    if date_to:
        qs = qs.filter(created_at__date__lte=date_to)
    return qs


class StaffPagination(PageNumberPagination):
    page_size = 10  # the admin table computes pages from this
    page_size_query_param = 'page_size'
    max_page_size = 100


ORDERING = {
    'created_at': 'created_at', '-created_at': '-created_at',
    'amount': 'total_amount', '-amount': '-total_amount',
}


class TransactionListView(ListAPIView):
    """GET /api/transactions/?page=&page_size=&ordering=-created_at|created_at|-amount|amount
    plus the filters in staff_transactions(). Paginated on the server; scoped to the caller's role."""
    serializer_class = TransactionSerializer
    permission_classes = [IsStaffMember]
    pagination_class = StaffPagination

    def get_queryset(self):
        ordering = ORDERING.get(self.request.query_params.get('ordering', ''), '-created_at')
        return (
            staff_transactions(self.request)
            .select_related('local_church__district__station', 'user__profile')
            .prefetch_related('allocations__category')
            .order_by(ordering, '-id')
        )


def scoped_transaction(request, reference):
    tx = (
        scope_transactions(request.user, Transaction.objects.all())
        .select_related('local_church__district__station', 'user__profile')
        .prefetch_related('allocations__category')
        .filter(paystack_reference=reference)
        .first()
    )
    if not tx:
        raise NotFound('Transaction not found.')
    return tx


class StaffTransactionDetailView(APIView):
    """GET /api/transactions/<reference>/ - one transaction, if it is in the caller's scope."""
    permission_classes = [IsStaffMember]

    def get(self, request, reference):
        tx = scoped_transaction(request, reference)
        return Response({**TransactionSerializer(tx).data, 'provider': tx.provider,
                         'provider_reference': tx.provider_reference, 'last_checked_at': tx.last_checked_at})


class TransactionRecheckView(APIView):
    """POST /api/transactions/<reference>/recheck/ - ask the gateway for the true state now."""
    permission_classes = [IsStaffMember]

    def post(self, request, reference):
        tx = scoped_transaction(request, reference)
        tx = services.verify_and_apply(tx)
        return Response({'status': tx.status, 'mpesa_receipt_number': tx.mpesa_receipt_number,
                         'failure_reason': tx.failure_reason, 'last_checked_at': tx.last_checked_at})


class TransactionResolveView(APIView):
    """POST /api/transactions/<reference>/resolve/ {"status": "COMPLETED"|"FAILED", "note": "..."}

    Settles a gift in REVIEW (money arrived but did not match). Treasurer/admin only, audited."""
    permission_classes = [CanManageFunds]

    def post(self, request, reference):
        new_status = request.data.get('status')
        note = (request.data.get('note') or '').strip()
        if new_status not in (Status.COMPLETED, Status.FAILED):
            return Response({'error': 'Choose COMPLETED or FAILED.'}, status=status.HTTP_400_BAD_REQUEST)
        if not note:
            return Response({'error': 'Add a note explaining the decision.'}, status=status.HTTP_400_BAD_REQUEST)
        tx = scoped_transaction(request, reference)
        if tx.status != Status.REVIEW:
            return Response({'error': 'Only transactions that need review can be resolved.'}, status=status.HTTP_400_BAD_REQUEST)
        before = snapshot(tx, fields=['status', 'failure_reason'])
        tx.status = new_status
        tx.failure_reason = f'Resolved: {note}'[:255]
        tx.gateway_response = {**(tx.gateway_response or {}), 'resolution': {
            'by': request.user.pk, 'at': timezone.now().isoformat(), 'status': new_status, 'note': note,
        }}
        tx.save(update_fields=['status', 'failure_reason', 'gateway_response', 'updated_at'])
        record(request.user, 'update', tx, before=before, after=snapshot(tx, fields=['status', 'failure_reason']))
        return Response({'status': tx.status, 'failure_reason': tx.failure_reason})


EXPORT_HEADER = [
    'Reference', 'M-Pesa code', 'Created', 'Paid at', 'Member', 'Phone',
    'Church', 'District', 'Station', 'Fund', 'Fund kind', 'Accounting code', 'Description',
    'Fund amount (KES)', 'Transaction total (KES)', 'Status',
]


def export_rows(qs):
    allocations = (
        TransactionAllocation.objects.filter(transaction__in=qs)
        .select_related('category', 'transaction__local_church__district__station', 'transaction__user__profile')
        .order_by('-transaction__created_at', 'transaction_id', 'id')
    )
    for a in allocations.iterator(chunk_size=500):
        t = a.transaction
        church = t.local_church
        profile = getattr(t.user, 'profile', None) if t.user else None
        yield [
            t.paystack_reference,
            t.mpesa_receipt_number,
            timezone.localtime(t.created_at).strftime('%Y-%m-%d %H:%M'),
            timezone.localtime(t.paid_at).strftime('%Y-%m-%d %H:%M') if t.paid_at else '',
            profile.full_name if profile else '',
            t.phone_number,
            church.name if church else '',
            church.district.name if church else '',
            church.district.station.name if church else '',
            a.category.name,
            a.category.kind,
            a.category.accounting_code,
            a.custom_description or '',
            a.amount,
            t.total_amount,
            t.status,
        ]


class _Echo:
    def write(self, value):
        return value


class TransactionExportCSVView(APIView):
    """GET /api/transactions/export/?format=csv|xlsx&status=&search=&date_from=&date_to=
    One row per fund allocation, so totals per fund add up in a spreadsheet."""
    permission_classes = [IsStaffMember]

    def get(self, request):
        qs = staff_transactions(request)
        fmt = request.query_params.get('file', request.query_params.get('format', 'csv'))
        stamp = timezone.localtime().strftime('%Y%m%d-%H%M')

        if fmt == 'xlsx':
            from openpyxl import Workbook
            wb = Workbook(write_only=True)
            ws = wb.create_sheet('Transactions')
            ws.append(EXPORT_HEADER)
            for row in export_rows(qs):
                ws.append([float(c) if isinstance(c, Decimal) else c for c in row])
            from io import BytesIO
            buf = BytesIO()
            wb.save(buf)
            response = HttpResponse(buf.getvalue(), content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            response['Content-Disposition'] = f'attachment; filename="transactions-{stamp}.xlsx"'
            return response

        writer = csv.writer(_Echo())
        def stream():
            yield '﻿'  # so Excel opens it as UTF-8
            yield writer.writerow(EXPORT_HEADER)
            for row in export_rows(qs):
                yield writer.writerow(row)
        response = StreamingHttpResponse(stream(), content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = f'attachment; filename="transactions-{stamp}.csv"'
        return response

    # DRF would otherwise treat ?format= as a renderer choice.
    def perform_content_negotiation(self, request, force=False):
        return super().perform_content_negotiation(request, force=True)


# ---------- Staff: dashboard ----------

class AnalyticsAPIView(APIView):
    """GET /api/analytics/?date_from=&date_to=&station_id=&district_id=&church_id="""
    permission_classes = [IsStaffMember]

    def get(self, request):
        completed = staff_transactions(request, default_status=Status.COMPLETED).filter(status=Status.COMPLETED)
        allocations = TransactionAllocation.objects.filter(transaction__in=completed)

        total = completed.aggregate(t=Sum('total_amount'))['t'] or Decimal('0')
        tithe = allocations.filter(category__kind='TITHE').aggregate(t=Sum('amount'))['t'] or Decimal('0')
        givers = completed.values('user').distinct().count()

        # Growth: this period against the same-length period just before it.
        p = request.query_params
        date_to = parse_date(p.get('date_to') or '') or timezone.localdate()
        date_from = parse_date(p.get('date_from') or '') or (date_to - timedelta(days=29))
        span = (date_to - date_from).days + 1
        base = scope_transactions(request.user, Transaction.objects.filter(status=Status.COMPLETED))
        current = base.filter(created_at__date__range=(date_from, date_to)).aggregate(t=Sum('total_amount'))['t'] or Decimal('0')
        previous = base.filter(
            created_at__date__range=(date_from - timedelta(days=span), date_from - timedelta(days=1))
        ).aggregate(t=Sum('total_amount'))['t'] or Decimal('0')
        growth = round(float((current - previous) / previous * 100), 1) if previous else 0

        fund_breakdown = [
            {'name': r['name'], 'value': float(r['value'])}
            for r in allocations.values(name=F('category__name')).annotate(value=Sum('amount')).order_by('-value')
        ]

        def breakdown(field_id, field_name, limit=None):
            rows = (
                completed.values(group_id=F(field_id), group_name=F(field_name))
                .annotate(value=Sum('total_amount'), gifts=Count('id'))
                .order_by('-value')
            )
            rows = rows[:limit] if limit else rows
            return [{'id': r['group_id'], 'name': r['group_name'] or 'Unassigned', 'value': float(r['value']), 'gifts': r['gifts']} for r in rows]

        # Weekly trend for the last 8 weeks, whatever period the KPIs cover
        # (same scope and church/district/station filters, no date filter).
        start = timezone.now() - timedelta(weeks=8)
        all_completed = staff_transactions(request, default_status=Status.COMPLETED, apply_dates=False).filter(status=Status.COMPLETED)
        weekly = (
            TransactionAllocation.objects.filter(transaction__in=all_completed, transaction__created_at__gte=start)
            .annotate(week=TruncWeek('transaction__created_at'))
            .values('week', 'category__kind')
            .annotate(total=Sum('amount'))
        )
        weeks = {}
        for row in weekly:
            key = row['week'].date() if isinstance(row['week'], datetime) else row['week']
            bucket = weeks.setdefault(key, {'tithe': 0.0, 'offering': 0.0})
            bucket['tithe' if row['category__kind'] == 'TITHE' else 'offering'] += float(row['total'])
        weekly_data = []
        first_monday = (timezone.localdate() - timedelta(days=timezone.localdate().weekday())) - timedelta(weeks=7)
        for i in range(8):
            wk = first_monday + timedelta(weeks=i)
            bucket = weeks.get(wk, {'tithe': 0.0, 'offering': 0.0})
            weekly_data.append({'time': f"W{wk.isocalendar()[1]}", 'week_start': wk.isoformat(), **bucket})

        return Response({
            'kpis': {
                'total': float(total),
                'tithe': float(tithe),
                'offerings': float(total - tithe),
                'members': givers,
                'growth': growth,
            },
            'fund_breakdown': fund_breakdown,
            'weekly_data': weekly_data,
            'station_breakdown': breakdown('local_church__district__station_id', 'local_church__district__station__name'),
            'district_breakdown': breakdown('local_church__district_id', 'local_church__district__name'),
            'church_breakdown': breakdown('local_church_id', 'local_church__name', limit=20),
            'pending_count': staff_transactions(request, default_status='ALL').filter(status=Status.PENDING).count(),
            'review_count': staff_transactions(request, default_status='ALL').filter(status=Status.REVIEW).count(),
        })
