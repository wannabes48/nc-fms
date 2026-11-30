from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from congregations.views import (
    DistrictViewSet, LocalChurchViewSet, MemberProfileView, RequestOTPView, StaffLoginView,
    StaffUserManagementView, StationViewSet, UpdateMemberChurchView, UpdateProfileView, VerifyOTPView,
)
from finance.views import (
    CategoryDetailView, CategoryListCreateView, MemberStatementPDFView, MemberSummaryView,
    TransactionDetailView, TransactionHistoryView,
)
from payments.views import (
    AnalyticsAPIView, InitiatePaymentView, PaystackWebhookView, ReceiptDownloadView,
    TransactionExportCSVView, TransactionListView, TransactionStatusView,
)

router = DefaultRouter()
router.register(r'stations', StationViewSet, basename='station')
router.register(r'districts', DistrictViewSet, basename='district')
router.register(r'churches', LocalChurchViewSet, basename='church')

urlpatterns = [
    path('admin/', admin.site.urls),

    # Member sign-in and profile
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

    # Staff
    path('api/auth/staff-login/', StaffLoginView.as_view(), name='staff-login'),
    path('api/analytics/', AnalyticsAPIView.as_view(), name='dashboard-analytics'),
    path('api/transactions/', TransactionListView.as_view(), name='transaction-list'),
    path('api/transactions/export/', TransactionExportCSVView.as_view(), name='transaction-export'),
    path('api/staff/', StaffUserManagementView.as_view(), name='staff-management'),
]
