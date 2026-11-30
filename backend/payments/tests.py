import hashlib
import hmac
import json
from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from congregations.models import District, LocalChurch, MemberProfile, Station
from finance.models import OfferingCategory, Transaction, TransactionAllocation
from payments.providers import InitiateResult, ProviderStatus, VerifyResult
from users.models import AuditLog, StaffRole
from users.phone import InvalidPhoneNumber, normalize_phone

User = get_user_model()
Status = Transaction.TransactionStatus
SECRET = 'sk_test_secret'


class Fixtures(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.station = Station.objects.create(name='Nyamira Station')
        cls.station2 = Station.objects.create(name='Keroka Station')
        cls.district = District.objects.create(name='Nyamira', station=cls.station)
        cls.district2 = District.objects.create(name='Keroka', station=cls.station2)
        cls.church = LocalChurch.objects.create(name='Nyamira Central', district=cls.district)
        cls.church_b = LocalChurch.objects.create(name='Nyamira Township', district=cls.district)
        cls.church2 = LocalChurch.objects.create(name='Nyaramba', district=cls.district2)

        cls.tithe = OfferingCategory.objects.create(name='Tithe', kind='TITHE', sort_order=1)
        cls.combined = OfferingCategory.objects.create(name='Combined Offering', kind='OFFERING')
        cls.other = OfferingCategory.objects.create(name='Other', kind='OTHER')
        cls.inactive = OfferingCategory.objects.create(name='Old Appeal', is_active=False)
        cls.local_only = OfferingCategory.objects.create(name='Keroka Building', church=cls.church2)

        cls.member = cls.make_member('254712345678', 'Grace', 'Moraa', cls.church)
        cls.other_member = cls.make_member('254722000111', 'John', 'Ondieki', cls.church_b)
        cls.far_member = cls.make_member('254733000222', 'Mary', 'Kerubo', cls.church2)

    @staticmethod
    def make_member(phone, first, last, church):
        user = User.objects.create_user(phone_number=phone)
        MemberProfile.objects.create(user=user, first_name=first, last_name=last, local_church=church)
        return user

    @staticmethod
    def make_staff(phone, role, church=None, district=None, email=None):
        user = User.objects.create_user(phone_number=phone, email=email or f'{phone}@x.org', password='longpassword1', is_staff=True,
                                        is_superuser=role == StaffRole.Role.CONFERENCE_ADMIN)
        StaffRole.objects.create(user=user, role=role, church=church, district=district)
        return user

    def client_for(self, user):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Token {Token.objects.get_or_create(user=user)[0].key}')
        return client

    def make_tx(self, user, church, amount='1000', status=Status.COMPLETED, category=None, **kw):
        tx = Transaction.objects.create(
            user=user, local_church=church, total_amount=Decimal(amount), phone_number=user.phone_number,
            paystack_reference=kw.pop('ref', f'NC-{Transaction.objects.count() + 1:06d}'), status=status, **kw,
        )
        TransactionAllocation.objects.create(transaction=tx, category=category or self.tithe, amount=Decimal(amount))
        return tx


class PhoneTests(TestCase):
    def test_formats_normalise_to_one_value(self):
        for raw in ['0712345678', '+254712345678', '254 712 345 678', '712345678', '0712-345-678']:
            self.assertEqual(normalize_phone(raw), '254712345678')
        self.assertEqual(normalize_phone('0110123456'), '254110123456')

    def test_invalid_numbers_rejected(self):
        for raw in ['', '12345', '0812345678', '25471234567']:
            with self.assertRaises(InvalidPhoneNumber):
                normalize_phone(raw)


class AuthTests(Fixtures):
    def test_otp_flow_creates_member_and_returns_token(self):
        client = APIClient()
        r = client.post('/api/auth/request-otp/', {'phone_number': '0799 888 777'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['phone_number'], '254799888777')
        r = client.post('/api/auth/verify-otp/', {'phone_number': '+254799888777', 'otp': '1234'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data['needs_name'] and r.data['needs_church'])
        self.assertTrue(User.objects.get(phone_number='254799888777').is_verified)

    def test_same_member_with_different_formats(self):
        client = APIClient()
        client.post('/api/auth/request-otp/', {'phone_number': '0712345678'}, format='json')
        self.assertEqual(User.objects.filter(phone_number__endswith='712345678').count(), 1)

    def test_wrong_code_rejected(self):
        r = APIClient().post('/api/auth/verify-otp/', {'phone_number': '0712345678', 'otp': '0000'}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_invalid_phone_rejected(self):
        r = APIClient().post('/api/auth/request-otp/', {'phone_number': '12'}, format='json')
        self.assertEqual(r.status_code, 400)

    @override_settings(TOKEN_TTL_HOURS=1)
    def test_expired_token_refused(self):
        token = Token.objects.create(user=self.member)
        Token.objects.filter(pk=token.pk).update(created=timezone.now() - timedelta(hours=2))
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
        self.assertEqual(client.get('/api/auth/profile/').status_code, 401)

    def test_profile_update_and_payload(self):
        client = self.client_for(self.member)
        r = client.patch('/api/auth/profile/', {'first_name': 'Grace A', 'email': 'g@example.com', 'local_church_id': self.church_b.id}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['local_church_name'], 'Nyamira Township')
        self.assertEqual(r.data['station_name'], 'Nyamira Station')
        self.assertEqual(r.data['email'], 'g@example.com')

    def test_staff_login_returns_role(self):
        self.make_staff('254700000001', StaffRole.Role.DISTRICT_PASTOR, district=self.district, email='pastor@x.org')
        r = APIClient().post('/api/auth/staff-login/', {'email': 'pastor@x.org', 'password': 'longpassword1'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['role'], 'DISTRICT_PASTOR')
        self.assertEqual(r.data['church'], 'Nyamira District')

    def test_member_cannot_staff_login(self):
        self.member.email = 'm@x.org'
        self.member.set_password('longpassword1')
        self.member.save()
        r = APIClient().post('/api/auth/staff-login/', {'email': 'm@x.org', 'password': 'longpassword1'}, format='json')
        self.assertEqual(r.status_code, 401)


@override_settings(PAYSTACK_SECRET_KEY=SECRET)
class GiftTests(Fixtures):
    def initiate(self, payload, user=None, ok=True):
        result = InitiateResult(ok=ok, provider_reference='999', message='' if ok else 'Declined', raw={'status': ok})
        with mock.patch('payments.providers.paystack.PaystackProvider.initiate', return_value=result) as m:
            r = self.client_for(user or self.member).post('/api/payments/initiate/', payload, format='json')
        return r, m

    def test_valid_gift_saved_before_push(self):
        r, m = self.initiate({'allocations': [{'category_id': self.tithe.id, 'amount': '3000'}, {'category_id': self.combined.id, 'amount': 1500}]})
        self.assertEqual(r.status_code, 200, r.data)
        tx = Transaction.objects.get(paystack_reference=r.data['reference'])
        self.assertEqual(tx.total_amount, Decimal('4500.00'))
        self.assertEqual(tx.local_church, self.church)
        self.assertEqual(tx.allocations.count(), 2)
        # The provider was called with a transaction that already existed in the database.
        self.assertTrue(Transaction.objects.filter(pk=m.call_args[0][0].pk).exists())

    def test_old_dict_format_still_accepted(self):
        r, _ = self.initiate({'amount': 500, 'allocations': {str(self.tithe.id): {'amount': 500, 'custom': ''}}})
        self.assertEqual(r.status_code, 200, r.data)

    def test_total_mismatch_rejected(self):
        r, m = self.initiate({'amount': 9999, 'allocations': [{'category_id': self.tithe.id, 'amount': '100'}]})
        self.assertEqual(r.status_code, 400)
        m.assert_not_called()
        self.assertFalse(Transaction.objects.exists())

    def test_unknown_inactive_and_out_of_scope_categories_rejected(self):
        for cat_id in (987654, self.inactive.id, self.local_only.id):
            r, m = self.initiate({'allocations': [{'category_id': cat_id, 'amount': '100'}]})
            self.assertEqual(r.status_code, 400)
            m.assert_not_called()

    def test_other_needs_description(self):
        r, _ = self.initiate({'allocations': [{'category_id': self.other.id, 'amount': '100'}]})
        self.assertEqual(r.status_code, 400)
        r, _ = self.initiate({'allocations': [{'category_id': self.other.id, 'amount': '100', 'description': 'Choir uniforms'}]})
        self.assertEqual(r.status_code, 200)

    def test_limits_and_whole_shillings(self):
        for amount in ('5', '300000', '100.50', '-10'):
            r, _ = self.initiate({'allocations': [{'category_id': self.tithe.id, 'amount': amount}]})
            self.assertEqual(r.status_code, 400, amount)

    def test_member_without_church_cannot_give(self):
        user = User.objects.create_user(phone_number='254744000333')
        r, m = self.initiate({'allocations': [{'category_id': self.tithe.id, 'amount': '100'}]}, user=user)
        self.assertEqual(r.status_code, 400)
        m.assert_not_called()

    def test_gateway_failure_marks_failed(self):
        r, _ = self.initiate({'allocations': [{'category_id': self.tithe.id, 'amount': '100'}]}, ok=False)
        self.assertEqual(r.status_code, 502)
        tx = Transaction.objects.get()
        self.assertEqual(tx.status, Status.FAILED)
        self.assertEqual(tx.failure_reason, 'Declined')

    def test_idempotency_key_prevents_double_charge(self):
        payload = {'allocations': [{'category_id': self.tithe.id, 'amount': '100'}], 'idempotency_key': 'abc-123'}
        r1, m1 = self.initiate(payload)
        r2, m2 = self.initiate(payload)
        self.assertEqual(r1.data['reference'], r2.data['reference'])
        m2.assert_not_called()
        self.assertEqual(Transaction.objects.count(), 1)

    def test_custom_phone_number_normalised(self):
        r, _ = self.initiate({'allocations': [{'category_id': self.tithe.id, 'amount': '100'}], 'phone': '0722 000 999'})
        self.assertEqual(Transaction.objects.get().phone_number, '254722000999')


@override_settings(PAYSTACK_SECRET_KEY=SECRET, PAYMENT_VERIFY_AFTER_SECONDS=0, PAYMENT_RECHECK_INTERVAL=0)
class PaymentStateTests(Fixtures):
    def setUp(self):
        self.tx = self.make_tx(self.member, self.church, '4500', status=Status.PENDING, ref='NC-ABC')

    def verify_with(self, result):
        return mock.patch('payments.providers.paystack.PaystackProvider.verify', return_value=result)

    def webhook(self, body, signature=None):
        raw = json.dumps(body).encode()
        sig = signature or hmac.new(SECRET.encode(), raw, hashlib.sha512).hexdigest()
        return APIClient().post('/api/payments/webhook/', raw, content_type='application/json', HTTP_X_PAYSTACK_SIGNATURE=sig)

    def test_webhook_bad_signature_rejected(self):
        with self.verify_with(VerifyResult(status=ProviderStatus.SUCCESS, amount=Decimal('4500'), currency='KES')) as v:
            r = self.webhook({'event': 'charge.success', 'data': {'reference': 'NC-ABC'}}, signature='nope')
        self.assertEqual(r.status_code, 400)
        v.assert_not_called()
        self.tx.refresh_from_db()
        self.assertEqual(self.tx.status, Status.PENDING)

    def test_webhook_success_verifies_and_completes(self):
        with self.verify_with(VerifyResult(status=ProviderStatus.SUCCESS, amount=Decimal('4500'), currency='KES', receipt_number='TKP7H2LQ9X')):
            r = self.webhook({'event': 'charge.success', 'data': {'reference': 'NC-ABC'}})
        self.assertEqual(r.status_code, 200)
        self.tx.refresh_from_db()
        self.assertEqual(self.tx.status, Status.COMPLETED)
        self.assertEqual(self.tx.mpesa_receipt_number, 'TKP7H2LQ9X')
        self.assertIsNotNone(self.tx.paid_at)

    def test_amount_mismatch_goes_to_review(self):
        with self.verify_with(VerifyResult(status=ProviderStatus.SUCCESS, amount=Decimal('45'), currency='KES')):
            self.webhook({'event': 'charge.success', 'data': {'reference': 'NC-ABC'}})
        self.tx.refresh_from_db()
        self.assertEqual(self.tx.status, Status.REVIEW)
        self.assertIn('expected', self.tx.failure_reason)

    def test_failed_payment_recorded(self):
        with self.verify_with(VerifyResult(status=ProviderStatus.FAILED, message='User cancelled')):
            self.webhook({'event': 'charge.failed', 'data': {'reference': 'NC-ABC'}})
        self.tx.refresh_from_db()
        self.assertEqual(self.tx.status, Status.FAILED)
        self.assertEqual(self.tx.failure_reason, 'User cancelled')

    def test_completed_never_downgraded(self):
        Transaction.objects.filter(pk=self.tx.pk).update(status=Status.COMPLETED)
        with self.verify_with(VerifyResult(status=ProviderStatus.FAILED)):
            self.webhook({'event': 'charge.failed', 'data': {'reference': 'NC-ABC'}})
        self.tx.refresh_from_db()
        self.assertEqual(self.tx.status, Status.COMPLETED)

    def test_status_poll_checks_gateway(self):
        with self.verify_with(VerifyResult(status=ProviderStatus.SUCCESS, amount=Decimal('4500'), currency='KES')):
            r = self.client_for(self.member).get('/api/payments/status/NC-ABC/')
        self.assertEqual(r.data['status'], 'COMPLETED')

    def test_status_of_someone_elses_gift_hidden(self):
        r = self.client_for(self.other_member).get('/api/payments/status/NC-ABC/')
        self.assertEqual(r.status_code, 404)

    @override_settings(PAYMENT_EXPIRE_MINUTES=1)
    def test_reconcile_expires_stale_pending(self):
        from payments.services import reconcile_pending
        Transaction.objects.filter(pk=self.tx.pk).update(created_at=timezone.now() - timedelta(minutes=5))
        with self.verify_with(VerifyResult(status=ProviderStatus.NOT_FOUND)):
            counts = reconcile_pending(min_age_seconds=0)
        self.assertEqual(counts, {'FAILED': 1})


class PrivacyAndScopeTests(Fixtures):
    def setUp(self):
        self.mine = self.make_tx(self.member, self.church, '1000')
        self.neighbour = self.make_tx(self.other_member, self.church_b, '2000')
        self.far = self.make_tx(self.far_member, self.church2, '3000')

    def test_member_blocked_from_staff_endpoints(self):
        client = self.client_for(self.member)
        for url in ('/api/transactions/', '/api/analytics/', '/api/transactions/export/', '/api/staff/'):
            self.assertEqual(client.get(url).status_code, 403, url)

    def test_history_is_only_own(self):
        r = self.client_for(self.member).get('/api/transactions/history/')
        refs = [t['reference'] for t in r.data['results']]
        self.assertEqual(refs, [self.mine.paystack_reference])

    def test_staff_history_is_also_only_own(self):
        admin = self.make_staff('254700000009', StaffRole.Role.CONFERENCE_ADMIN)
        r = self.client_for(admin).get('/api/transactions/history/')
        self.assertEqual(r.data['count'], 0)

    def test_clerk_sees_one_church(self):
        clerk = self.make_staff('254700000002', StaffRole.Role.LOCAL_CLERK, church=self.church)
        r = self.client_for(clerk).get('/api/transactions/')
        self.assertEqual([t['reference'] for t in r.data['results']], [self.mine.paystack_reference])

    def test_pastor_sees_district(self):
        pastor = self.make_staff('254700000003', StaffRole.Role.DISTRICT_PASTOR, district=self.district)
        r = self.client_for(pastor).get('/api/transactions/')
        self.assertEqual(r.data['count'], 2)

    def test_treasurer_sees_all_and_breakdowns(self):
        treasurer = self.make_staff('254700000004', StaffRole.Role.CONFERENCE_TREASURER)
        r = self.client_for(treasurer).get('/api/analytics/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['kpis']['total'], 6000.0)
        self.assertEqual(r.data['kpis']['tithe'], 6000.0)
        self.assertEqual({s['name'] for s in r.data['station_breakdown']}, {'Nyamira Station', 'Keroka Station'})
        self.assertEqual(len(r.data['weekly_data']), 8)

    def test_staff_without_role_has_no_access(self):
        user = User.objects.create_user(phone_number='254700000005', is_staff=True)
        self.assertEqual(self.client_for(user).get('/api/transactions/').status_code, 403)


class ExportReceiptTests(Fixtures):
    def setUp(self):
        self.tx = self.make_tx(self.member, self.church, '1500', mpesa_receipt_number='TKP7H2LQ9X', ref='NC-EXP')
        TransactionAllocation.objects.create(transaction=self.tx, category=self.combined, amount=Decimal('500'))
        self.treasurer = self.make_staff('254700000006', StaffRole.Role.CONFERENCE_TREASURER)

    def test_csv_one_row_per_allocation(self):
        r = self.client_for(self.treasurer).get('/api/transactions/export/?status=ALL')
        self.assertEqual(r.status_code, 200)
        body = b''.join(r.streaming_content).decode('utf-8-sig')
        lines = [l for l in body.strip().splitlines() if l]
        self.assertEqual(len(lines), 3)  # header + 2 allocations
        self.assertIn('TKP7H2LQ9X', body)
        self.assertIn('Nyamira Station', body)

    def test_xlsx_export(self):
        r = self.client_for(self.treasurer).get('/api/transactions/export/?format=xlsx')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'PK'))

    def test_receipt_uses_church_at_time_of_giving(self):
        profile = self.member.profile
        profile.local_church = self.church2
        profile.save()
        with mock.patch('payments.pdf._render', return_value=b'%PDF') as render:
            r = self.client_for(self.member).get('/api/payments/receipt/NC-EXP/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(render.call_args[0][1]['church_name'], 'Nyamira Central')

    def test_receipt_pdf_renders(self):
        r = self.client_for(self.member).get('/api/payments/receipt/NC-EXP/')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'%PDF'))

    def test_pending_receipt_refused(self):
        self.make_tx(self.member, self.church, '10', status=Status.PENDING, ref='NC-PEND')
        self.assertEqual(self.client_for(self.member).get('/api/payments/receipt/NC-PEND/').status_code, 400)

    def test_summary_and_statement(self):
        client = self.client_for(self.member)
        r = client.get('/api/me/summary/')
        self.assertEqual(Decimal(r.data['total']), Decimal('1500'))
        self.assertEqual(Decimal(r.data['tithe']), Decimal('1500'))
        r = client.get('/api/me/statement/pdf/')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'%PDF'))


class CategoryAndStaffTests(Fixtures):
    def test_member_sees_only_available_categories(self):
        r = self.client_for(self.member).get('/api/categories/')
        names = [c['name'] for c in r.data]
        self.assertEqual(names[0], 'Tithe')
        self.assertNotIn('Old Appeal', names)
        self.assertNotIn('Keroka Building', names)
        r = self.client_for(self.far_member).get('/api/categories/')
        self.assertIn('Keroka Building', [c['name'] for c in r.data])

    def test_campaign_dates_respected(self):
        today = timezone.localdate()
        OfferingCategory.objects.create(name='Ended', kind='CAMPAIGN', ends_on=today - timedelta(days=1))
        OfferingCategory.objects.create(name='Running', kind='CAMPAIGN', starts_on=today, ends_on=today + timedelta(days=5))
        names = [c['name'] for c in self.client_for(self.member).get('/api/categories/').data]
        self.assertIn('Running', names)
        self.assertNotIn('Ended', names)

    def test_only_treasurer_or_admin_manage_funds(self):
        clerk = self.make_staff('254700000007', StaffRole.Role.LOCAL_CLERK, church=self.church)
        self.assertEqual(self.client_for(clerk).post('/api/categories/', {'name': 'X'}, format='json').status_code, 403)
        treasurer = self.make_staff('254700000008', StaffRole.Role.CONFERENCE_TREASURER)
        r = self.client_for(treasurer).post('/api/categories/', {'name': 'Camp Meeting', 'kind': 'OFFERING'}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertTrue(AuditLog.objects.filter(object_type='finance.OfferingCategory', action='create').exists())

    def test_used_category_is_retired_not_deleted(self):
        self.make_tx(self.member, self.church, '100', category=self.combined)
        admin = self.make_staff('254700000010', StaffRole.Role.CONFERENCE_ADMIN)
        r = self.client_for(admin).delete(f'/api/categories/{self.combined.id}/')
        self.assertEqual(r.status_code, 204)
        self.combined.refresh_from_db()
        self.assertFalse(self.combined.is_active)

    def test_create_staff_for_existing_member(self):
        admin = self.make_staff('254700000011', StaffRole.Role.CONFERENCE_ADMIN)
        r = self.client_for(admin).post('/api/staff/', {
            'first_name': 'Grace', 'last_name': 'Moraa', 'email': 'grace@x.org', 'phone_number': '0712345678',
            'password': 'longpassword1', 'role': 'LOCAL_CLERK', 'church_id': self.church.id, 'district_id': '',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.member.refresh_from_db()
        self.assertTrue(self.member.is_staff)
        self.assertEqual(self.member.staff_role.church, self.church)
        self.assertEqual(MemberProfile.objects.filter(user=self.member).count(), 1)

    def test_church_search_is_unpaginated_and_public(self):
        r = APIClient().get('/api/churches/?q=nyam')
        self.assertEqual(r.status_code, 200)
        self.assertEqual({c['name'] for c in r.data}, {'Nyamira Central', 'Nyamira Township'})
        self.assertEqual(r.data[0]['station_name'], 'Nyamira Station')

    def test_member_cannot_write_organisation(self):
        r = self.client_for(self.member).post('/api/stations/', {'name': 'New'}, format='json')
        self.assertEqual(r.status_code, 403)
