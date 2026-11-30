from io import BytesIO

from django.conf import settings
from django.template.loader import get_template
from django.utils import timezone
from xhtml2pdf import pisa

from users.phone import format_phone_local


def amount_in_words(amount):
    try:
        from num2words import num2words
        whole = int(amount)
        return num2words(whole, lang='en').capitalize() + ' shillings only'
    except Exception:
        return f'{amount:,.2f} shillings'


def _logo():
    path = settings.RECEIPT_LOGO_PATH
    return str(path) if path and path.exists() else None


def _render(template_name, context):
    html = get_template(template_name).render({
        'logo_path': _logo(),
        'conference_name': settings.CONFERENCE_NAME,
        'conference_address': settings.CONFERENCE_ADDRESS,
        **context,
    })
    out = BytesIO()
    result = pisa.CreatePDF(html, dest=out, encoding='utf-8')
    if result.err:
        raise RuntimeError('Could not generate PDF')
    return out.getvalue()


def render_receipt(tx):
    profile = getattr(tx.user, 'profile', None) if tx.user else None
    church = tx.local_church  # the church at the time of giving
    return _render('receipts/receipt_template.html', {
        'tx': tx,
        'member_name': (profile.full_name if profile else '') or 'Member',
        'church_name': church.name if church else 'Unassigned',
        'district_name': church.district.name if church else '',
        'phone': format_phone_local(tx.phone_number),
        'allocations': tx.allocations.select_related('category').all(),
        'amount_words': amount_in_words(tx.total_amount),
        'date': timezone.localtime(tx.paid_at or tx.created_at),
    })


def render_statement(user, year, summary, transactions):
    profile = getattr(user, 'profile', None)
    church = profile.local_church if profile else None
    return _render('receipts/statement_template.html', {
        'year': year,
        'member_name': (profile.full_name if profile else '') or 'Member',
        'phone': format_phone_local(user.phone_number),
        'church_name': church.name if church else 'Unassigned',
        'summary': summary,
        'transactions': transactions,
        'generated_at': timezone.localtime(),
    })
