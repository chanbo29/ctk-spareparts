from django.contrib.auth.models import User
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Staff, Category, Supplier, Product, Transaction, InventoryLog, RolePermission


class MyTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        profile = getattr(self.user, 'staff_profile', None)
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'full_name': self.user.get_full_name(),
            'email': self.user.email,
            'role': profile.role if profile else 'staff',
        }
        return data


class UserMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'email']


class StaffSerializer(serializers.ModelSerializer):
    username = serializers.CharField(write_only=True)
    password = serializers.CharField(write_only=True, required=False)
    first_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    last_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    email = serializers.EmailField(write_only=True, required=False, allow_blank=True)
    user = UserMiniSerializer(read_only=True)

    class Meta:
        model = Staff
        fields = [
            'id', 'user', 'username', 'password', 'first_name', 'last_name', 'email',
            'role', 'phone', 'position', 'avatar', 'is_active_staff', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def create(self, validated_data):
        username = validated_data.pop('username')
        password = validated_data.pop('password', None) or User.objects.make_random_password()
        first_name = validated_data.pop('first_name', '')
        last_name = validated_data.pop('last_name', '')
        email = validated_data.pop('email', '')
        user = User.objects.create_user(
            username=username, password=password,
            first_name=first_name, last_name=last_name, email=email,
        )
        return Staff.objects.create(user=user, **validated_data)

    def update(self, instance, validated_data):
        for f in ['username', 'password', 'first_name', 'last_name', 'email']:
            validated_data.pop(f, None)
        return super().update(instance, validated_data)


class RolePermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = RolePermission
        fields = ['id', 'role', 'module', 'can_view', 'can_create', 'can_edit', 'can_delete']


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Category
        fields = ['id', 'name', 'product_count']


class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = ['id', 'name', 'contact_person', 'phone', 'email', 'address']


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    is_low_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = Product
        fields = [
            'id', 'sku', 'name', 'category', 'category_name', 'supplier', 'supplier_name',
            'unit', 'cost_price', 'sale_price', 'quantity', 'reorder_level', 'site', 'location',
            'image', 'is_active', 'is_low_stock', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']


class TransactionSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    product_unit = serializers.CharField(source='product.unit', read_only=True)
    staff_name = serializers.SerializerMethodField()
    total = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = Transaction
        fields = [
            'id', 'reference_no', 'type', 'product', 'product_name', 'product_sku', 'product_unit',
            'quantity', 'unit_price', 'total', 'note', 'batch_id', 'staff', 'staff_name', 'created_at',
        ]
        read_only_fields = ['id', 'reference_no', 'staff', 'created_at']

    def get_staff_name(self, obj):
        if obj.staff and obj.staff.user:
            return obj.staff.user.get_full_name() or obj.staff.user.username
        return None

    def validate(self, attrs):
        if attrs.get('type') == 'SALE':
            product = attrs.get('product') or getattr(self.instance, 'product', None)
            qty = attrs.get('quantity')
            if product and qty and qty > product.quantity:
                raise serializers.ValidationError(
                    f"Not enough stock for {product.name}: only {product.quantity} left."
                )
        return attrs

    def create(self, validated_data):
        import uuid
        prefix = 'RCV' if validated_data['type'] == 'RECEIVE' else 'SAL'
        validated_data['reference_no'] = f"{prefix}-{uuid.uuid4().hex[:8].upper()}"
        request = self.context.get('request')
        if request and hasattr(request.user, 'staff_profile'):
            validated_data['staff'] = request.user.staff_profile
        return super().create(validated_data)


class InventoryLogSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    transaction_type = serializers.CharField(source='transaction.type', read_only=True)

    class Meta:
        model = InventoryLog
        fields = [
            'id', 'product', 'product_name', 'product_sku', 'transaction',
            'transaction_type', 'change', 'quantity_after', 'created_at',
        ]