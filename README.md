# CTK Spare Parts

Full-stack spare parts inventory system: Dashboard, Transaction, Product, Inventory, Staff.

Stack: **React (Vite) + Django REST Framework + MySQL**, JWT auth.

## Project structure
```
ctk-spareparts/
  backend/    Django REST API
  frontend/   React (Vite) SPA
```

## 1. Backend setup (Django + MySQL)

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a MySQL database:
```sql
CREATE DATABASE ctk_spareparts CHARACTER SET utf8mb4;
```

Copy `.env.example` to `.env` and fill in your MySQL credentials:
```bash
cp .env.example .env
```

Run migrations and seed demo data (creates admin user `ctk_staff` / `ctk12345`,
sample categories, suppliers, products, and 15 sample transactions):
```bash
python manage.py makemigrations
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```
API runs at `http://127.0.0.1:8000/api/`. Django admin at `/admin/`.

## 2. Frontend setup (React)

```bash
cd frontend
npm install
npm run dev
```
App runs at `http://localhost:5173` and proxies `/api` to the Django server.

Log in with `ctk_staff` / `ctk12345` (or any staff account you create).

## API overview

| Endpoint                     | Purpose                                   |
|-------------------------------|-------------------------------------------|
| POST `/api/auth/login/`       | JWT login                                 |
| POST `/api/auth/refresh/`     | Refresh access token                      |
| GET/POST `/api/products/`     | Product catalog (supports `?search=`, `?low_stock=true`, `?category=`) |
| GET/POST `/api/transactions/` | Receive/Sale transactions (auto-updates stock, supports `?type=`, `?days=`) |
| GET `/api/inventory-logs/`    | Stock movement audit trail                |
| GET/POST `/api/staff/`        | Staff accounts (creates linked Django user)|
| GET/POST `/api/categories/`   | Product categories                        |
| GET/POST `/api/suppliers/`    | Suppliers                                 |
| GET `/api/dashboard/?days=N`  | Aggregated dashboard stats + chart series |

## Notes

- Creating a **Sale** transaction validates and decrements stock; **Receive** increments it.
  Every change is written to `InventoryLog` for audit history (shown on the Inventory page).
- Only the logged-in staff member's linked account can create transactions attributed to them.
- Change `SECRET_KEY` and set `DEBUG=False` before deploying.
