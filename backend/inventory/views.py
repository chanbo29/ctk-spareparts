from datetime import timedelta

from django.db.models import Sum, Q, Count
from django.utils import timezone
from rest_framework import viewsets, filters, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, BasePermission, SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.pagination import PageNumberPagination
from django_filters.rest_framework import DjangoFilterBackend

from .models import Staff, Category, Supplier, Product, Transaction, InventoryLog, RolePermission
from .serializers import (
    MyTokenObtainPairSerializer, StaffSerializer, CategorySerializer,
    SupplierSerializer, ProductSerializer, TransactionSerializer, InventoryLogSerializer,
    RolePermissionSerializer,
)


class ModulePermission(BasePermission):
    """
    Checks the requesting user's role against the RolePermission matrix for
    whichever module the view declares (view.module). Admins always pass,
    regardless of what the matrix says, so a misconfigured matrix can never
    lock an admin out of fixing it. A user with no Staff profile (or no
    matching RolePermission row) is denied by default — permissions are
    opt-in, not opt-out.
    """

    def has_permission(self, request, view):
        module = getattr(view, 'module', None)
        if not module:
            return True  # view didn't opt into module checks
        # A view can map one of its custom actions onto a specific permission column.
        action_perm = getattr(view, 'action_perm', {}).get(getattr(view, 'action', None))
        staff = getattr(request.user, 'staff_profile', None)
        if not staff:
            return False
        if staff.role == 'admin':
            return True
        try:
            perm = RolePermission.objects.get(role=staff.role, module=module)
        except RolePermission.DoesNotExist:
            return False
        if action_perm:
            return getattr(perm, action_perm)
        if request.method in SAFE_METHODS:
            return perm.can_view
        if request.method == 'POST':
            return perm.can_create
        if request.method in ('PUT', 'PATCH'):
            return perm.can_edit
        if request.method == 'DELETE':
            return perm.can_delete
        return False


class MyTokenObtainPairView(TokenObtainPairView):
    serializer_class = MyTokenObtainPairSerializer


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.annotate(product_count=Count('products')).order_by('name')
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'set_categories'


class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all().order_by('name')
    serializer_class = SupplierSerializer
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'set_suppliers'


class ProductPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 5000


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related('category', 'supplier').all().order_by('-created_at')
    serializer_class = ProductSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['sku', 'name']
    ordering_fields = ['id', 'created_at', 'name', 'quantity', 'reorder_level']
    ordering = ['-id']
    pagination_class = ProductPagination
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'product'

    def get_queryset(self):
        qs = super().get_queryset()
        low_stock = self.request.query_params.get('low_stock')
        if low_stock == 'true':
            qs = qs.filter(quantity__lte=models_f())
        elif low_stock == 'false':
            qs = qs.filter(quantity__gt=models_f())
        category = self.request.query_params.get('category')
        if category:
            qs = qs.filter(category_id=category)
        supplier = self.request.query_params.get('supplier')
        if supplier:
            qs = qs.filter(supplier_id=supplier)
        site = self.request.query_params.get('site')
        if site:
            qs = qs.filter(site=site)
        in_stock = self.request.query_params.get('in_stock')
        if in_stock == 'true':
            qs = qs.filter(quantity__gt=0)
        return qs

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        tx_count = instance.transactions.count()
        if tx_count > 0:
            return Response(
                {'detail': f"Can't delete \"{instance.name}\" — it has {tx_count} linked transaction{'s' if tx_count != 1 else ''}. Remove those transactions first, or keep the product and set its quantity to 0 instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


def models_f():
    from django.db.models import F
    return F('reorder_level')


class StaffViewSet(viewsets.ModelViewSet):
    queryset = Staff.objects.select_related('user').all().order_by('-created_at')
    serializer_class = StaffSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['user__username', 'user__first_name', 'user__last_name']
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'staff'

    @action(detail=True, methods=['post'], url_path='set-password')
    def set_password(self, request, pk=None):
        """Admin-only: set a new password for a staff member's login."""
        me = getattr(request.user, 'staff_profile', None)
        if not (request.user.is_superuser or (me and me.role == 'admin')):
            return Response({'detail': 'Only an admin can change other users\' passwords.'}, status=status.HTTP_403_FORBIDDEN)
        new_password = request.data.get('new_password') or ''
        if len(new_password) < 6:
            return Response({'detail': 'Password must be at least 6 characters.'}, status=status.HTTP_400_BAD_REQUEST)
        staff = self.get_object()
        staff.user.set_password(new_password)
        staff.user.save(update_fields=['password'])
        return Response({'detail': f'Password updated for {staff.user.username}.'})


class RolePermissionViewSet(viewsets.ModelViewSet):
    queryset = RolePermission.objects.all()
    serializer_class = RolePermissionSerializer
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'set_roles'
    action_perm = {'bulk': 'can_edit'}  # saving the matrix needs Edit, not Create
    pagination_class = None  # the matrix is small and the UI needs every row of every role at once

    def list(self, request, *args, **kwargs):
        # Make sure every role x module combination has a row, so the frontend
        # always gets a complete matrix even before anything has been saved.
        existing = set(RolePermission.objects.values_list('role', 'module'))
        to_create = []
        for role, _ in Staff.ROLE_CHOICES:
            for module, _ in RolePermission.MODULE_CHOICES:
                if (role, module) not in existing:
                    to_create.append(RolePermission(role=role, module=module, can_view=True))
        if to_create:
            RolePermission.objects.bulk_create(to_create)
        return super().list(request, *args, **kwargs)

    @action(detail=False, methods=['post'])
    def bulk(self, request):
        """Upsert a batch of {role, module, can_view, can_create, can_edit, can_delete} rows at once."""
        rows = request.data if isinstance(request.data, list) else request.data.get('rows', [])
        saved = []
        for row in rows:
            obj, _ = RolePermission.objects.update_or_create(
                role=row.get('role'), module=row.get('module'),
                defaults={
                    'can_view': bool(row.get('can_view')),
                    'can_create': bool(row.get('can_create')),
                    'can_edit': bool(row.get('can_edit')),
                    'can_delete': bool(row.get('can_delete')),
                },
            )
            saved.append(obj)
        return Response(RolePermissionSerializer(saved, many=True).data)


class TransactionViewSet(viewsets.ModelViewSet):
    queryset = Transaction.objects.select_related('product', 'staff__user').all().order_by('-created_at')
    serializer_class = TransactionSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['type', 'product']
    search_fields = ['reference_no', 'product__name', 'product__sku']
    ordering_fields = ['id', 'created_at', 'quantity', 'unit_price']
    ordering = ['-id']
    pagination_class = ProductPagination
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'transaction'

    def get_queryset(self):
        qs = super().get_queryset()
        days = self.request.query_params.get('days')
        if days:
            since = timezone.now() - timedelta(days=int(days))
            qs = qs.filter(created_at__gte=since)
        return qs

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        reason = (request.data.get('reason') or '').strip()
        if not reason:
            return Response({'detail': 'A reason is required to delete a transaction.'}, status=status.HTTP_400_BAD_REQUEST)

        product = instance.product
        # Reverse whatever stock effect this transaction originally applied.
        change = -instance.quantity if instance.type == 'RECEIVE' else instance.quantity
        product.quantity = max(0, product.quantity + change)
        product.save(update_fields=['quantity', 'updated_at'])

        InventoryLog.objects.create(
            product=product,
            transaction=None,
            change=change,
            quantity_after=product.quantity,
            reason=f"Deleted {instance.reference_no} ({instance.type}, qty {instance.quantity}): {reason}",
        )

        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InventoryLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = InventoryLog.objects.select_related('product', 'transaction').all().order_by('-created_at')
    serializer_class = InventoryLogSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ['product']
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'inventory'


class DashboardView(APIView):
    """Aggregated stats for the dashboard: counts + a per-day receive/sale series."""
    permission_classes = [IsAuthenticated, ModulePermission]
    module = 'dashboard'
    permission_classes = [IsAuthenticated]

    def get(self, request):
        days = int(request.query_params.get('days', 7))
        since = timezone.now() - timedelta(days=days - 1)
        since_date = since.date()

        total_products = Product.objects.filter(is_active=True).count()
        low_stock = Product.objects.filter(is_active=True, quantity__lte=models_f()).count()
        tx_qs = Transaction.objects.filter(created_at__date__gte=since_date)
        total_transactions = tx_qs.count()

        series = []
        for i in range(days):
            day = since_date + timedelta(days=i)
            day_tx = tx_qs.filter(created_at__date=day)
            receive = day_tx.filter(type='RECEIVE').aggregate(q=Sum('quantity'))['q'] or 0
            sale = day_tx.filter(type='SALE').aggregate(q=Sum('quantity'))['q'] or 0
            series.append({'date': day.strftime('%d/%m'), 'receive': receive, 'sale': sale})

        receive_total = tx_qs.filter(type='RECEIVE').aggregate(q=Sum('quantity'))['q'] or 0
        sale_total = tx_qs.filter(type='SALE').aggregate(q=Sum('quantity'))['q'] or 0

        recent = TransactionSerializer(tx_qs.order_by('-created_at')[:8], many=True).data

        return Response({
            'product_count': total_products,
            'low_stock_count': low_stock,
            'transaction_count': total_transactions,
            'receive_total': receive_total,
            'sale_total': sale_total,
            'series': series,
            'recent_transactions': recent,
        }, status=status.HTTP_200_OK)


class ChangeMyPasswordView(APIView):
    """Any signed-in user can change their own password (must confirm the current one)."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        current = request.data.get('current_password') or ''
        new_password = request.data.get('new_password') or ''
        if not request.user.check_password(current):
            return Response({'detail': 'Current password is incorrect.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(new_password) < 6:
            return Response({'detail': 'New password must be at least 6 characters.'}, status=status.HTTP_400_BAD_REQUEST)
        if new_password == current:
            return Response({'detail': 'New password must be different from the current one.'}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(new_password)
        request.user.save(update_fields=['password'])
        return Response({'detail': 'Password changed.'})


class MyPermissionsView(APIView):
    """
    What the CURRENT user is allowed to do, keyed by module. Unlike the
    /permissions/ matrix endpoint (which is itself gated behind 'settings'
    access, since only admins should browse/edit the whole matrix), this
    endpoint is open to any authenticated user so the frontend can decide
    what to show them — you always need to be able to find out your own
    permissions, even if you can't see anyone else's.
    """
    def get(self, request):
        staff = getattr(request.user, 'staff_profile', None)
        modules = [m for m, _ in RolePermission.MODULE_CHOICES]

        if not staff:
            return Response({m: {'can_view': False, 'can_create': False, 'can_edit': False, 'can_delete': False} for m in modules})

        if staff.role == 'admin':
            return Response({m: {'can_view': True, 'can_create': True, 'can_edit': True, 'can_delete': True} for m in modules})

        rows = {p.module: p for p in RolePermission.objects.filter(role=staff.role)}
        result = {}
        for m in modules:
            p = rows.get(m)
            result[m] = {
                'can_view': p.can_view if p else False,
                'can_create': p.can_create if p else False,
                'can_edit': p.can_edit if p else False,
                'can_delete': p.can_delete if p else False,
            }
        return Response(result)