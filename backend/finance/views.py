from decimal import Decimal

from django.db.models import Count, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics, permissions
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from users.audit import AuditedModelMixin
from users.audit import record, snapshot
from users.permissions import CanManageFunds, get_role

from .models import OfferingCategory, Transaction
from .serializers import AdminCategorySerializer, MemberCategorySerializer, TransactionSerializer

Status = Transaction.TransactionStatus


def member_church(user):
    profile = getattr(user, 'profile', None)
    return profile.local_church if profile else None


# ---------- Categories ----------

class CategoryListCreateView(AuditedModelMixin, generics.ListCreateAPIView):
    """GET: members see the funds open to their church today; staff see every fund
    (read-only unless treasurer/admin). POST: treasurer/admin only."""
    pagination_class = None

    def get_permissions(self):
        if self.request.method == 'POST':
            return [CanManageFunds()]
        return [permissions.IsAuthenticated()]

    def _staff_view(self):
        return get_role(self.request.user) is not None and self.request.query_params.get('view') != 'member'

    def get_serializer_class(self):
        if self.request.method == 'POST' or self._staff_view():
            return AdminCategorySerializer
        return MemberCategorySerializer

    def get_queryset(self):
        if self._staff_view():
            return OfferingCategory.objects.select_related('station', 'district', 'church').all()
        return OfferingCategory.objects.available_for(member_church(self.request.user))


class CategoryDetailView(AuditedModelMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = OfferingCategory.objects.all()
    serializer_class = AdminCategorySerializer
    permission_classes = [CanManageFunds]

    def perform_destroy(self, instance):
        # A category that has received money is retired, not deleted, so history stays intact.
        if instance.allocations.exists():
            before = snapshot(instance)
            instance.is_active = False
            instance.save(update_fields=['is_active', 'updated_at'])
            record(self.request.user, 'update', instance, before=before, after=snapshot(instance))
            return
        super().perform_destroy(instance)


# ---------- A member's own giving ----------

def own_transactions(user):
    return (
        Transaction.objects.filter(user=user)
        .select_related('local_church__district__station', 'user__profile')
        .prefetch_related('allocations__category')
    )


class TransactionHistoryView(generics.ListAPIView):
    """GET /api/transactions/history/?year=2026&kind=TITHE|OFFERING&status=COMPLETED
    Only ever the signed-in member's own gifts (staff use /api/transactions/)."""
    serializer_class = TransactionSerializer

    def get_queryset(self):
        qs = own_transactions(self.request.user)
        p = self.request.query_params
        if p.get('year', '').isdigit():
            qs = qs.filter(created_at__year=int(p['year']))
        if p.get('status'):
            qs = qs.filter(status=p['status'])
        kind = p.get('kind')
        if kind == 'TITHE':
            qs = qs.filter(allocations__category__kind='TITHE').distinct()
        elif kind == 'OFFERING':
            qs = qs.exclude(allocations__category__kind='TITHE').distinct()
        return qs.order_by('-created_at')


class TransactionDetailView(APIView):
    def get(self, request, reference):
        tx = own_transactions(request.user).filter(paystack_reference=reference).first()
        if not tx:
            raise NotFound('Gift not found.')
        return Response(TransactionSerializer(tx).data)


def build_summary(user, year):
    completed = Transaction.objects.filter(user=user, status=Status.COMPLETED, created_at__year=year)
    from .models import TransactionAllocation
    allocs = TransactionAllocation.objects.filter(transaction__in=completed)
    by_category = list(
        allocs.values('category_id', 'category__name', 'category__kind')
        .annotate(total=Sum('amount'))
        .order_by('-total')
    )
    total = completed.aggregate(t=Sum('total_amount'))['t'] or Decimal('0')
    tithe = sum((c['total'] for c in by_category if c['category__kind'] == 'TITHE'), Decimal('0'))
    return {
        'year': year,
        'total': total,
        'tithe': tithe,
        'offerings': total - tithe,
        'count': completed.count(),
        'by_category': [
            {'id': c['category_id'], 'name': c['category__name'], 'kind': c['category__kind'], 'total': c['total']}
            for c in by_category
        ],
        'years': sorted(
            {d.year for d in Transaction.objects.filter(user=user, status=Status.COMPLETED).dates('created_at', 'year')}
            | {timezone.localdate().year},
            reverse=True,
        ),
    }


class MemberSummaryView(APIView):
    """GET /api/me/summary/?year=2026 — totals for the home card and the statement screen."""

    def get(self, request):
        year = request.query_params.get('year', '')
        year = int(year) if year.isdigit() else timezone.localdate().year
        s = build_summary(request.user, year)
        return Response({
            **s,
            'total': str(s['total']),
            'tithe': str(s['tithe']),
            'offerings': str(s['offerings']),
            'by_category': [{**c, 'total': str(c['total'])} for c in s['by_category']],
        })


class MemberStatementPDFView(APIView):
    """GET /api/me/statement/pdf/?year=2026"""

    def get(self, request):
        from payments.pdf import render_statement
        year = request.query_params.get('year', '')
        year = int(year) if year.isdigit() else timezone.localdate().year
        summary = build_summary(request.user, year)
        txs = own_transactions(request.user).filter(status=Status.COMPLETED, created_at__year=year).order_by('created_at')
        pdf = render_statement(request.user, year, summary, txs)
        response = HttpResponse(pdf, content_type='application/pdf')
        response['Content-Disposition'] = f'inline; filename="NC_Statement_{year}.pdf"'
        return response
