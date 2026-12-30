from django.db import migrations, models

NEW = ['set_categories', 'set_suppliers', 'set_roles']
CHOICES = [('dashboard', 'Dashboard'), ('transaction', 'Transaction'), ('product', 'Product'), ('inventory', 'Inventory'), ('staff', 'Staff'), ('settings', 'Settings'), ('set_categories', 'Settings: Categories'), ('set_suppliers', 'Settings: Suppliers'), ('set_roles', 'Settings: Roles & Permissions'), ('password', 'Change Password'), ('scan', 'Scan Barcode')]


def copy_settings_permissions(apps, schema_editor):
    """Each role keeps exactly the Settings access it has today, now per tab."""
    RolePermission = apps.get_model('inventory', 'RolePermission')
    for row in RolePermission.objects.filter(module='settings'):
        for module in NEW:
            RolePermission.objects.get_or_create(
                role=row.role, module=module,
                defaults={'can_view': row.can_view, 'can_create': row.can_create,
                          'can_edit': row.can_edit, 'can_delete': row.can_delete},
            )


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0006_rolepermission_more_modules'),
    ]

    operations = [
        migrations.AlterField(
            model_name='rolepermission',
            name='module',
            field=models.CharField(choices=CHOICES, max_length=20),
        ),
        migrations.RunPython(copy_settings_permissions, migrations.RunPython.noop),
    ]
