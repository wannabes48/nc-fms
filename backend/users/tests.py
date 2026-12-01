import time
import uuid
from decimal import Decimal
from unittest import mock

import jwt
from django.test import override_settings
from rest_framework.test import APIClient

from finance.models import Transaction
from payments.providers import ProviderStatus, VerifyResult
from payments.tests import Fixtures
from users.models import AuditLog, StaffRole

SUPABASE_URL = 'https://proj.supabase.co'
JWT_SECRET = 'test-jwt-secret-that-is-long-enough-for-hs256'
Status = Transaction.TransactionStatus


def supabase_token(email, sub=None, **overrides):
    claims = {
        'sub': sub or str(uuid.uuid4()),
        'email': email,
        'aud': 'authenticated',
        'role': 'authenticated',
        'iss': f'{SUPABASE_URL}/auth/v1',
        'exp': int(time.time()) + 3600,
        **overrides,
    }
    return jwt.encode(claims, JWT_SECRET, algorithm='HS256')


def bearer(token):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
    return client


@override_settings(SUPABASE_URL=SUPABASE_URL, SUPABASE_JWT_SECRET=JWT_SECRET, SUPABASE_SERVICE_ROLE_KEY='')
class SupabaseAuthTests(Fixtures):
    def test_staff_linked_by_email_then_by_uid(self):
        pastor = self.make_staff('254700000001', StaffRole.Role.DISTRICT_PASTOR, district=self.district, email='pastor@x.org')
        uid = str(uuid.uuid4())
        r = bearer(supabase_token('Pastor@X.org', sub=uid)).get('/api/auth/me/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['role'], 'DISTRICT_PASTOR')
        self.assertEqual(r.data['scope_name'], 'Nyamira District')
        self.assertEqual(r.data['district_id'], self.district.id)
        pastor.refresh_from_db()
        self.assertEqual(str(pastor.supabase_uid), uid)

        # Later sign-ins match the stored id even if the email changes in Supabase.
        r = bearer(supabase_token('new-address@x.org', sub=uid)).get('/api/auth/me/')
        self.assertEqual(r.status_code, 200)

    def test_clerk_me_includes_church_and_district(self):
        self.make_staff('254700000002', StaffRole.Role.LOCAL_CLERK, church=self.church, email='clerk@x.org')
        r = bearer(supabase_token('clerk@x.org')).get('/api/auth/me/')
        self.assertEqual(r.data['church_id'], self.church.id)
        self.assertEqual(r.data['district_id'], self.district.id)
        self.assertEqual(r.data['station_id'], self.station.id)

    def test_unknown_or_member_account_rejected(self):
        self.assertEqual(bearer(supabase_token('nobody@x.org')).get('/api/auth/me/').status_code, 401)
        self.member.email = 'grace@x.org'
        self.member.save()
        # A member (not staff) is never linked by email.
        self.assertEqual(bearer(supabase_token('grace@x.org')).get('/api/auth/me/').status_code, 401)

    def test_bad_tokens_rejected(self):
        self.make_staff('254700000003', StaffRole.Role.CONFERENCE_TREASURER, email='t@x.org')
        for token in (
            supabase_token('t@x.org', exp=int(time.time()) - 3600),
            supabase_token('t@x.org', aud='other'),
            supabase_token('t@x.org', iss='https://evil.example/auth/v1'),
            supabase_token('t@x.org', role='anon'),
            jwt.encode({'sub': 'x', 'email': 't@x.org'}, 'wrong-secret-wrong-secret-wrong-secret', algorithm='HS256'),
            'not-a-jwt',
        ):
            self.assertEqual(bearer(token).get('/api/auth/me/').status_code, 401, token)

    def test_deactivated_staff_rejected(self):
        user = self.make_staff('254700000004', StaffRole.Role.CONFERENCE_TREASURER, email='t2@x.org')
        user.is_active = False
        user.save()
        self.assertEqual(bearer(supabase_token('t2@x.org')).get('/api/auth/me/').status_code, 401)

    def test_clerk_scope_applies_through_supabase(self):
        self.make_tx(self.member, self.church, '100')
        self.make_tx(self.far_member, self.church2, '200')
        self.make_staff('254700000005', StaffRole.Role.LOCAL_CLERK, church=self.church, email='c2@x.org')
        r = bearer(supabase_token('c2@x.org')).get('/api/transactions/')
        self.assertEqual(r.data['count'], 1)

    def test_member_token_auth_still_works(self):
        self.assertEqual(self.client_for(self.member).get('/api/auth/profile/').status_code, 200)


@override_settings(SUPABASE_URL=SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY='service-key')
class StaffManagementTests(Fixtures):
    def setUp(self):
        self.admin = self.make_staff('254700000011', StaffRole.Role.CONFERENCE_ADMIN)

    def _post_staff(self, **extra):
        return self.client_for(self.admin).post('/api/staff/', {
            'first_name': 'Ann', 'last_name': 'Bosibori', 'email': 'ann@x.org', 'phone_number': '0711000222',
            'password': 'longpassword1', 'role': 'DISTRICT_PASTOR', 'district_id': self.district.id, **extra,
        }, format='json')

    def test_create_staff_creates_supabase_account(self):
        uid = str(uuid.uuid4())
        response = mock.Mock(status_code=200, json=lambda: {'id': uid})
        with mock.patch('users.supabase.requests.post', return_value=response) as post:
            r = self._post_staff()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['auth_account'], 'created')
        self.assertTrue(post.call_args.args[0].endswith('/auth/v1/admin/users'))
        self.assertEqual(post.call_args.kwargs['json']['email_confirm'], True)
        staff = self.client_for(self.admin).get('/api/staff/').data
        ann = next(s for s in staff if s['email'] == 'ann@x.org')
        self.assertTrue(ann['web_login_linked'])
        self.assertEqual(ann['district_name'], 'Nyamira')

    def test_existing_supabase_account_is_fine(self):
        response = mock.Mock(status_code=422, json=lambda: {'error_code': 'email_exists', 'msg': 'already registered'})
        with mock.patch('users.supabase.requests.post', return_value=response):
            r = self._post_staff()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data['auth_account'], 'exists')

    def test_supabase_refusal_creates_nothing(self):
        response = mock.Mock(status_code=400, json=lambda: {'msg': 'Password should be at least 12 characters'})
        with mock.patch('users.supabase.requests.post', return_value=response):
            r = self._post_staff()
        self.assertEqual(r.status_code, 502)
        self.assertIn('12 characters', r.data['error'])
        self.assertFalse(StaffRole.objects.filter(user__email='ann@x.org').exists())

    def test_change_role_scope_and_deactivate(self):
        clerk = self.make_staff('254700000012', StaffRole.Role.LOCAL_CLERK, church=self.church)
        client = self.client_for(self.admin)
        r = client.patch(f'/api/staff/{clerk.id}/', {'role': 'DISTRICT_PASTOR', 'district_id': self.district2.id}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['role'], 'DISTRICT_PASTOR')
        self.assertIsNone(r.data['church_id'])
        self.assertEqual(r.data['district_id'], self.district2.id)

        r = client.patch(f'/api/staff/{clerk.id}/', {'role': 'LOCAL_CLERK'}, format='json')
        self.assertEqual(r.status_code, 400)  # a clerk needs a church

        r = client.patch(f'/api/staff/{clerk.id}/', {'is_active': False}, format='json')
        self.assertFalse(r.data['is_active'])
        self.assertEqual(client.get('/api/transactions/').status_code, 200)
        self.assertEqual(self.client_for(clerk).get('/api/transactions/').status_code, 401)
        self.assertTrue(AuditLog.objects.filter(object_type='users.StaffRole', action='update').exists())

    def test_admin_cannot_lock_themselves_out(self):
        r = self.client_for(self.admin).patch(f'/api/staff/{self.admin.id}/', {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_only_admin_manages_staff(self):
        treasurer = self.make_staff('254700000013', StaffRole.Role.CONFERENCE_TREASURER)
        self.assertEqual(self.client_for(treasurer).patch(f'/api/staff/{self.admin.id}/', {}, format='json').status_code, 403)


class StaffTransactionTests(Fixtures):
    def setUp(self):
        self.mine = self.make_tx(self.member, self.church, '1000', ref='NC-MINE')
        self.far = self.make_tx(self.far_member, self.church2, '45', status=Status.REVIEW, ref='NC-FAR')
        self.treasurer = self.make_staff('254700000021', StaffRole.Role.CONFERENCE_TREASURER)
        self.clerk = self.make_staff('254700000022', StaffRole.Role.LOCAL_CLERK, church=self.church)

    def test_detail_is_scoped(self):
        self.assertEqual(self.client_for(self.clerk).get('/api/transactions/NC-MINE/').status_code, 200)
        self.assertEqual(self.client_for(self.clerk).get('/api/transactions/NC-FAR/').status_code, 404)
        r = self.client_for(self.treasurer).get('/api/transactions/NC-FAR/')
        self.assertEqual(r.data['church_name'], 'Nyaramba')

    def test_list_ordering_page_size_and_fund_filter(self):
        client = self.client_for(self.treasurer)
        r = client.get('/api/transactions/?status=ALL&ordering=amount&page_size=1')
        self.assertEqual(r.data['count'], 2)
        self.assertEqual(r.data['results'][0]['reference'], 'NC-FAR')
        r = client.get(f'/api/transactions/?status=ALL&category_id={self.combined.id}')
        self.assertEqual(r.data['count'], 0)

    def test_resolve_review(self):
        client = self.client_for(self.treasurer)
        self.assertEqual(client.post('/api/transactions/NC-FAR/resolve/', {'status': 'COMPLETED'}, format='json').status_code, 400)
        r = client.post('/api/transactions/NC-FAR/resolve/', {'status': 'COMPLETED', 'note': 'Member confirmed by phone'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.far.refresh_from_db()
        self.assertEqual(self.far.status, Status.COMPLETED)
        self.assertEqual(self.far.gateway_response['resolution']['note'], 'Member confirmed by phone')
        # Already settled
        self.assertEqual(client.post('/api/transactions/NC-FAR/resolve/', {'status': 'FAILED', 'note': 'x'}, format='json').status_code, 400)
        # Clerks cannot resolve
        self.assertEqual(self.client_for(self.clerk).post('/api/transactions/NC-MINE/resolve/', {'status': 'FAILED', 'note': 'x'}, format='json').status_code, 403)

    def test_recheck_asks_gateway(self):
        pending = self.make_tx(self.member, self.church, '500', status=Status.PENDING, ref='NC-PEND')
        result = VerifyResult(status=ProviderStatus.SUCCESS, amount=Decimal('500'), currency='KES', receipt_number='QWE123')
        with mock.patch('payments.providers.paystack.PaystackProvider.verify', return_value=result):
            r = self.client_for(self.clerk).post('/api/transactions/NC-PEND/recheck/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['status'], Status.COMPLETED)
        pending.refresh_from_db()
        self.assertEqual(pending.mpesa_receipt_number, 'QWE123')

    def test_staff_see_all_categories_read_only(self):
        r = self.client_for(self.clerk).get('/api/categories/')
        self.assertIn('Old Appeal', [c['name'] for c in r.data])
        self.assertIn('scope_label', r.data[0])
        self.assertEqual(self.client_for(self.clerk).patch(f'/api/categories/{self.tithe.id}/', {'is_active': False}, format='json').status_code, 403)


class AnalyticsTests(Fixtures):
    def test_weekly_trend_ignores_kpi_period(self):
        from datetime import timedelta
        from django.utils import timezone
        old = self.make_tx(self.member, self.church, '700', ref='NC-OLD')
        Transaction.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=30))
        treasurer = self.make_staff('254700000031', StaffRole.Role.CONFERENCE_TREASURER)
        today = timezone.localdate()
        r = self.client_for(treasurer).get(f'/api/analytics/?date_from={today - timedelta(days=6)}&date_to={today}')
        self.assertEqual(r.data['kpis']['total'], 0.0)  # outside the 7-day KPI period
        self.assertEqual(sum(w['tithe'] for w in r.data['weekly_data']), 700.0)  # but inside the 8-week trend
