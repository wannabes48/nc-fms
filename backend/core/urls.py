from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from congregations.views import (
    DistrictViewSet, LocalChurchViewSet, MemberProfileView, RequestOTPView, StaffMeView,
    StaffUserDetailView, StaffUserManagementView, StationViewSet, UpdateMemberChurchView,
    UpdateProfileView, VerifyOTPView,
)
from finance.views import (
    CategoryDetailView, CategoryListCreateView, MemberStatementPDFView, MemberSummaryView,
    TransactionDetailView, TransactionHistoryView,
)
from payments.views import (
    AnalyticsAPIView, InitiatePaymentView, PaystackWebhookView, ReceiptDownloadView,
    StaffTransactionDetailView, TransactionExportCSVView, TransactionListView, TransactionRecheckView,
    TransactionResolveView, TransactionStatusView,
)

admin.site.site_header = 'Nyamira Conference Treasury'
admin.site.site_title = 'NC-FMS admin'
admin.site.index_title = 'Data administration'

router = DefaultRouter()
router.register(r'stations', StationViewSet, basename='station')
router.register(r'districts', DistrictViewSet, basename='district')
router.register(r'churches', LocalChurchViewSet, basename='church')

urlpatterns = [
    path('admin/', admin.site.urls),

    # Member sign-in and profile (mobile app; phone OTP + token)
    path('api/auth/request-otp/', RequestOTPView.as_view(), name='request-otp'),
    path('api/auth/verify-otp/', VerifyOTPView.as_view(), name='verify-otp'),
    path('api/auth/profile/', MemberProfileView.as_view(), name='member-profile'),
    path('api/auth/update-profile/', UpdateProfileView.as_view(), name='update-profile'),
    path('api/auth/update-church/', UpdateMemberChurchView.as_view(), name='update-church'),

    # Organisation: stations > districts > churches
    path('api/', include(router.urls)),

    # Member giving
    path('api/categories/', CategoryListCreateView.as_view(), name='category-list'),
    path('api/categories/<int:pk>/', CategoryDetailView.as_view(), name='category-detail'),
    path('api/payments/initiate/', InitiatePaymentView.as_view(), name='initiate-payment'),
    path('api/payments/status/<str:reference>/', TransactionStatusView.as_view(), name='payment-status'),
    path('api/payments/receipt/<str:reference>/', ReceiptDownloadView.as_view(), name='download-receipt'),
    path('api/payments/webhook/', PaystackWebhookView.as_view(), name='paystack-webhook'),
    path('api/transactions/history/', TransactionHistoryView.as_view(), name='transaction-history'),
    path('api/transactions/history/<str:reference>/', TransactionDetailView.as_view(), name='transaction-detail'),
    path('api/me/summary/', MemberSummaryView.as_view(), name='member-summary'),
    path('api/me/statement/pdf/', MemberStatementPDFView.as_view(), name='member-statement-pdf'),

    # Staff (web dashboard; Supabase Auth bearer token)
    path('api/auth/me/', StaffMeView.as_view(), name='staff-me'),
    path('api/analytics/', AnalyticsAPIView.as_view(), name='dashboard-analytics'),
    path('api/transactions/', TransactionListView.as_view(), name='transaction-list'),
    path('api/transactions/export/', TransactionExportCSVView.as_view(), name='transaction-export'),
    path('api/transactions/<str:reference>/', StaffTransactionDetailView.as_view(), name='staff-transaction-detail'),
    path('api/transactions/<str:reference>/recheck/', TransactionRecheckView.as_view(), name='transaction-recheck'),
    path('api/transactions/<str:reference>/resolve/', TransactionResolveView.as_view(), name='transaction-resolve'),
    path('api/staff/', StaffUserManagementView.as_view(), name='staff-management'),
    path('api/staff/<int:pk>/', StaffUserDetailView.as_view(), name='staff-detail'),
]
