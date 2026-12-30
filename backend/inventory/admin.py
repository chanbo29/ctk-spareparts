from django.contrib import admin
from .models import Staff, Category, Supplier, Product, Transaction, InventoryLog

admin.site.register(Staff)
admin.site.register(Category)
admin.site.register(Supplier)
admin.site.register(Product)
admin.site.register(Transaction)
admin.site.register(InventoryLog)
