from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    CategoryViewSet, SupplierViewSet, ProductViewSet,
    StaffViewSet, TransactionViewSet, InventoryLogViewSet, DashboardView, RolePermissionViewSet,
    MyPermissionsView, ChangeMyPasswordView,
)

router = DefaultRouter()
router.register('categories', CategoryViewSet)
router.register('suppliers', SupplierViewSet)
router.register('products', ProductViewSet)
router.register('staff', StaffViewSet)
router.register('transactions', TransactionViewSet)
router.register('inventory-logs', InventoryLogViewSet)
router.register('permissions', RolePermissionViewSet)

urlpatterns = [
    path('dashboard/', DashboardView.as_view(), name='dashboard'),
    path('auth/change-password/', ChangeMyPasswordView.as_view(), name='change-password'),
    path('my-permissions/', MyPermissionsView.as_view(), name='my-permissions'),
    path('', include(router.urls)),
]