"""Kenyan phone number handling.

Every phone number is stored in one canonical form, 2547XXXXXXXX or 2541XXXXXXXX,
so "0712 345 678", "+254712345678" and "712345678" are all the same member.
"""
import re


class InvalidPhoneNumber(ValueError):
    pass


def normalize_phone(raw) -> str:
    digits = re.sub(r'\D', '', str(raw or ''))
    if digits.startswith('254') and len(digits) == 12:
        national = digits[3:]
    elif digits.startswith('0') and len(digits) == 10:
        national = digits[1:]
    elif len(digits) == 9:
        national = digits
    else:
        raise InvalidPhoneNumber('Enter a valid Kenyan phone number, e.g. 0712 345 678.')

    if national[0] not in ('7', '1'):
        raise InvalidPhoneNumber('Enter a valid Kenyan mobile number starting with 07 or 01.')
    return '254' + national


def format_phone_local(canonical: str) -> str:
    """2547XXXXXXXX -> 07XX XXX XXX for display."""
    if canonical and canonical.startswith('254') and len(canonical) == 12:
        n = '0' + canonical[3:]
        return f'{n[:4]} {n[4:7]} {n[7:]}'
    return canonical or ''
