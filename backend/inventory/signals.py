from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.db import transaction as db_transaction

from .models import Transaction, InventoryLog


@receiver(pre_save, sender=Transaction)
def stash_old_instance(sender, instance, **kwargs):
    if instance.pk:
        instance._old = Transaction.objects.get(pk=instance.pk)
    else:
        instance._old = None


@receiver(post_save, sender=Transaction)
def apply_stock_change(sender, instance, created, **kwargs):
    """Adjust product quantity whenever a transaction is created.
    RECEIVE adds stock, SALE removes stock. Only applied once, on creation,
    to keep the logic simple and auditable via InventoryLog.
    """
    if not created:
        return

    with db_transaction.atomic():
        product = instance.product
        change = instance.quantity if instance.type == 'RECEIVE' else -instance.quantity
        product.quantity = max(0, product.quantity + change)
        product.save(update_fields=['quantity', 'updated_at'])

        InventoryLog.objects.create(
            product=product,
            transaction=instance,
            change=change,
            quantity_after=product.quantity,
        )
