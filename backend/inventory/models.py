from django.db import models
from django.contrib.auth.models import User
from django.core.validators import MinValueValidator


class Staff(models.Model):
    ROLE_CHOICES = (
        ('admin', 'Admin'),
        ('manager', 'Manager'),
        ('staff', 'Staff'),
    )
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='staff_profile')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='staff')
    phone = models.CharField(max_length=30, blank=True)
    position = models.CharField(max_length=100, blank=True)
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True)
    is_active_staff = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.get_full_name() or self.user.username} ({self.role})"


class RolePermission(models.Model):
    """Which actions each role is allowed to perform in each part of the app."""
    MODULE_CHOICES = (
        ('dashboard', 'Dashboard'),
        ('transaction', 'Transaction'),
        ('product', 'Product'),
        ('inventory', 'Inventory'),
        ('staff', 'Staff'),
        ('settings', 'Settings'),
        ('set_categories', 'Settings: Categories'),
        ('set_suppliers', 'Settings: Suppliers'),
        ('set_roles', 'Settings: Roles & Permissions'),
    )
    role = models.CharField(max_length=20, choices=Staff.ROLE_CHOICES)
    module = models.CharField(max_length=20, choices=MODULE_CHOICES)
    can_view = models.BooleanField(default=True)
    can_create = models.BooleanField(default=False)
    can_edit = models.BooleanField(default=False)
    can_delete = models.BooleanField(default=False)

    class Meta:
        unique_together = ('role', 'module')
        ordering = ['role', 'module']

    def __str__(self):
        return f"{self.role} / {self.module}"


class Category(models.Model):
    name = models.CharField(max_length=120, unique=True)

    class Meta:
        verbose_name_plural = 'Categories'

    def __str__(self):
        return self.name


class Supplier(models.Model):
    name = models.CharField(max_length=150)
    contact_person = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=255, blank=True)

    def __str__(self):
        return self.name


class Product(models.Model):
    sku = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=150)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name='products')
    supplier = models.ForeignKey(Supplier, on_delete=models.SET_NULL, null=True, blank=True, related_name='products')
    unit = models.CharField(max_length=30, default='pcs')
    cost_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    sale_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    quantity = models.IntegerField(default=0, validators=[MinValueValidator(0)])
    reorder_level = models.IntegerField(default=5)
    site = models.CharField(max_length=100, blank=True, default='Main Store')
    location = models.CharField(max_length=100, blank=True, default='')
    image = models.ImageField(upload_to='products/', blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def is_low_stock(self):
        return self.quantity <= self.reorder_level

    def __str__(self):
        return f"{self.sku} - {self.name}"


class Transaction(models.Model):
    TYPE_CHOICES = (
        ('RECEIVE', 'Receive'),
        ('SALE', 'Sale'),
    )
    reference_no = models.CharField(max_length=30, unique=True)
    type = models.CharField(max_length=10, choices=TYPE_CHOICES)
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='transactions')
    quantity = models.IntegerField(validators=[MinValueValidator(1)])
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    note = models.CharField(max_length=255, blank=True)
    batch_id = models.CharField(max_length=64, blank=True, default='', db_index=True)
    staff = models.ForeignKey(Staff, on_delete=models.SET_NULL, null=True, related_name='transactions')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    @property
    def total(self):
        return self.unit_price * self.quantity

    def __str__(self):
        return f"{self.reference_no} ({self.type})"


class InventoryLog(models.Model):
    """Audit trail of stock changes, written whenever a Transaction changes stock."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='inventory_logs')
    transaction = models.ForeignKey(Transaction, on_delete=models.SET_NULL, null=True, related_name='inventory_logs')
    change = models.IntegerField()
    quantity_after = models.IntegerField()
    reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.product.sku} {self.change:+d} -> {self.quantity_after}"