from django.db import migrations, models

CHOICES = [('dashboard', 'Dashboard'), ('transaction', 'Transaction'), ('product', 'Product'), ('inventory', 'Inventory'), ('staff', 'Staff'), ('settings', 'Settings'), ('set_categories', 'Settings: Categories'), ('set_suppliers', 'Settings: Suppliers'), ('set_roles', 'Settings: Roles & Permissions')]


def drop_rows(apps, schema_editor):
    apps.get_model('inventory', 'RolePermission').objects.filter(module__in=['password', 'scan']).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0007_settings_tab_permissions'),
    ]

    operations = [
        migrations.RunPython(drop_rows, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='rolepermission',
            name='module',
            field=models.CharField(choices=CHOICES, max_length=20),
        ),
    ]
