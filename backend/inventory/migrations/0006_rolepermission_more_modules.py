from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0005_rolepermission'),
    ]

    operations = [
        migrations.AlterField(
            model_name='rolepermission',
            name='module',
            field=models.CharField(choices=[('dashboard', 'Dashboard'), ('transaction', 'Transaction'), ('product', 'Product'), ('inventory', 'Inventory'), ('staff', 'Staff'), ('settings', 'Settings'), ('password', 'Change Password'), ('scan', 'Scan Barcode')], max_length=20),
        ),
    ]
