from django.db import migrations


def set_kinds(apps, schema_editor):
    """Categories used to be recognised by name. Record that as an explicit kind."""
    OfferingCategory = apps.get_model('finance', 'OfferingCategory')
    for order, category in enumerate(OfferingCategory.objects.order_by('id'), start=1):
        name = category.name.lower()
        if 'tithe' in name:
            category.kind = 'TITHE'
            category.sort_order = 10
        elif name.strip() in ('other', 'others') or name.startswith('other'):
            category.kind = 'OTHER'
            category.sort_order = 900
        else:
            category.kind = 'OFFERING'
            category.sort_order = 100 + order
        category.save(update_fields=['kind', 'sort_order'])


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0006_alter_offeringcategory_options_and_more'),
    ]

    operations = [
        migrations.RunPython(set_kinds, migrations.RunPython.noop),
    ]
