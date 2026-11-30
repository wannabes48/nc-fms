from django.core.management.base import BaseCommand

from payments.services import reconcile_pending


class Command(BaseCommand):
    help = 'Check every gift still PENDING with the payment gateway. Run every few minutes from cron.'

    def add_arguments(self, parser):
        parser.add_argument('--min-age', type=int, default=60, help='Only check gifts older than this many seconds.')
        parser.add_argument('--limit', type=int, default=200)

    def handle(self, *args, **options):
        counts = reconcile_pending(min_age_seconds=options['min_age'], limit=options['limit'])
        summary = ', '.join(f'{k}: {v}' for k, v in sorted(counts.items())) or 'nothing pending'
        self.stdout.write(self.style.SUCCESS(f'Reconciled. {summary}'))
