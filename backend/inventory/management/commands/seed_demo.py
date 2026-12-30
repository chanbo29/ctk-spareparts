import random
from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.utils import timezone

from inventory.models import Staff, Category, Supplier, Product, Transaction


class Command(BaseCommand):
    help = 'Seed the database with a demo admin user, categories, suppliers, products and transactions.'

    def handle(self, *args, **options):
        if not User.objects.filter(username='ctk_staff').exists():
            admin_user = User.objects.create_superuser('ctk_staff', 'admin@ctkspareparts.com', 'ctk12345')
            Staff.objects.create(user=admin_user, role='admin', position='System Admin')
            self.stdout.write(self.style.SUCCESS('Created admin user ctk_staff / ctk12345'))

        cat_names = ['Engine', 'Brakes', 'Suspension', 'Electrical', 'Body']
        cats = [Category.objects.get_or_create(name=n)[0] for n in cat_names]

        sup, _ = Supplier.objects.get_or_create(
            name='Kirisan Auto Parts Co.',
            defaults={'contact_person': 'Sok Dara', 'phone': '012345678', 'email': 'sales@kirisan.com'},
        )

        parts = [
            ('Brake Pad Set', 'Brakes', 8.50, 15.00),
            ('Oil Filter', 'Engine', 2.00, 5.00),
            ('Spark Plug', 'Engine', 1.50, 3.50),
            ('Shock Absorber', 'Suspension', 20.00, 35.00),
            ('Headlight Bulb', 'Electrical', 3.00, 7.00),
            ('Side Mirror', 'Body', 12.00, 22.00),
            ('Timing Belt', 'Engine', 15.00, 28.00),
            ('Battery 12V', 'Electrical', 30.00, 55.00),
        ]
        products = []
        for i, (name, cat_name, cost, price) in enumerate(parts, start=1):
            cat = next(c for c in cats if c.name == cat_name)
            p, _ = Product.objects.get_or_create(
                sku=f'CTK-{i:03d}',
                defaults=dict(
                    name=name, category=cat, supplier=sup, cost_price=cost, sale_price=price,
                    quantity=random.randint(2, 40), reorder_level=10,
                ),
            )
            products.append(p)

        staff = Staff.objects.first()
        if Transaction.objects.count() < 5:
            for i in range(15):
                p = random.choice(products)
                ttype = random.choice(['RECEIVE', 'SALE'])
                qty = random.randint(1, 6)
                t = Transaction.objects.create(
                    reference_no=f"{'RCV' if ttype == 'RECEIVE' else 'SAL'}-{i:04d}",
                    type=ttype, product=p, quantity=qty,
                    unit_price=p.cost_price if ttype == 'RECEIVE' else p.sale_price,
                    staff=staff,
                )
                t.created_at = timezone.now() - timedelta(days=random.randint(0, 6))
                t.save(update_fields=['created_at'])

        self.stdout.write(self.style.SUCCESS('Demo data seeded.'))
