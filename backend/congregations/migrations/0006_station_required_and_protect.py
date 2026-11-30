import django.db.models.deletion
from django.db import migrations, models


def assign_unplaced_districts(apps, schema_editor):
    """Districts saved before stations existed go under 'Unassigned Station'
    so the station can be made required. Admins can move them afterwards."""
    District = apps.get_model('congregations', 'District')
    Station = apps.get_model('congregations', 'Station')
    orphans = District.objects.filter(station__isnull=True)
    if orphans.exists():
        station, _ = Station.objects.get_or_create(name='Unassigned Station')
        orphans.update(station=station)


class Migration(migrations.Migration):

    dependencies = [
        ('congregations', '0005_alter_memberprofile_options_and_more'),
    ]

    operations = [
        migrations.RunPython(assign_unplaced_districts, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='district',
            name='station',
            field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='districts', to='congregations.station', verbose_name='station'),
        ),
        migrations.AlterField(
            model_name='localchurch',
            name='district',
            field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='churches', to='congregations.district', verbose_name='district'),
        ),
        migrations.AddField(
            model_name='memberprofile',
            name='sms_receipts',
            field=models.BooleanField(default=True),
        ),
    ]
