# Raamed Publications API

Backend API prototype built with **Fastify 5**, **TypeScript**, and **PostgreSQL** (`pg`) for the Book Catalog feature.

## Features Implemented
- **PostgreSQL Schema (`scripts/schema.sql`)**
  - `specialties` lookup table and `books` table with all required fields (`id`, `title`, `author`, `description`, `specialty_id`, `base_price`, `discounted_price`, `stock_quantity`, `cover_image_url`, `sample_pdf_url`, `is_active`, `deleted_at`, `created_at`, `updated_at`).
  - Foreign key on `specialty_id`, `CHECK` constraints (non-empty title/author, non-negative prices/stock, `discounted_price <= base_price`, soft-delete implies `is_active = false`), and `updated_at` triggers.
  - Indexes on `specialty_id`, `is_active`, and a partial composite index `idx_books_public_showcase` for active non-deleted catalog queries.
- **Seed Data (`seed/seed_books.sql`)**
  - Idempotent medical catalog data covering active, discounted, out-of-stock, inactive draft, and soft-deleted books.
- **Admin & Public REST API**
  - Payload validation, parameterized SQL queries, soft-delete, paginated search & filtering, and public showcase grouped by specialty.
  - Multipart asset upload validation for cover images (JPG/PNG, magic bytes, max 5MB) and preview PDFs (PDF magic bytes, max 15MB) using a swappable local disk adapter (`app/services/storage.service.ts`).
  - Basic header-based Admin role guard (`x-user-role: admin`) in `app/lib/auth.ts` *(placeholder for JWT authentication in production)*.

## Project Structure
```text
├── app/
│   ├── controllers/book.controller.ts   # HTTP handlers & error mapping
│   ├── lib/
│   │   ├── auth.ts                      # Admin role guard (x-user-role: admin)
│   │   └── validation.ts                # Request & query validation
│   ├── models/book.model.ts             # TypeScript interfaces
│   ├── routes/
│   │   ├── book.routes.ts               # Public & /admin book endpoints
│   │   └── health.routes.ts             # GET /health
│   └── services/
│       ├── book.service.ts              # Parameterized PostgreSQL queries
│       └── storage.service.ts           # Upload validation & local storage adapter
├── scripts/
│   ├── schema.sql                       # Idempotent schema & safe upgrade migration
│   └── test-flow.ts                     # Automated end-to-end flow test (app.inject)
├── seed/
│   └── seed_books.sql                   # Idempotent sample catalog data
├── app.ts                               # Fastify instance & plugin registration
├── db.ts                                # PostgreSQL connection pool
└── server.ts                            # Server bootstrap & DB startup check
```

## Setup & Local Run

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   Copy `.env.example` to `.env` and fill in your local PostgreSQL credentials.

3. **Apply schema & seed data**
   Run `scripts/schema.sql` followed by `seed/seed_books.sql` against the `raamed_publications` database (e.g., via pgAdmin Query Tool or `psql`). Both scripts are idempotent.

4. **Start the dev server**
   ```bash
   npm run dev
   ```

5. **Run the automated end-to-end flow test**
   ```bash
   npx tsx scripts/test-flow.ts
   ```
   Tests health, public showcase, RBAC (`403`), validation (`400`), CRUD, file upload checks (`400`/`413`/`200`), and soft-delete visibility, then cleans up temporary test records/files.

6. **Build TypeScript**
   ```bash
   npm run build
   ```

## API Endpoints

| Method | Route | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Health check |
| `GET` | `/specialties` | Public | List medical/educational specialties |
| `GET` | `/books/showcase` | Public | Active, non-deleted books grouped by specialty |
| `GET` | `/admin/books` | Admin | Paginated list (`?search=&specialty_id=&is_active=&page=&limit=`) |
| `GET` | `/admin/books/:id` | Admin | Fetch a single book |
| `POST` | `/admin/books` | Admin | Create a book with validation |
| `PATCH` | `/admin/books/:id` | Admin | Update metadata, pricing, stock, or status |
| `DELETE` | `/admin/books/:id` | Admin | Soft-delete (`deleted_at = NOW()`, `is_active = false`) |
| `POST` | `/admin/books/:id/cover` | Admin | Multipart cover upload (`file`: JPG/PNG, max 5MB) |
| `POST` | `/admin/books/:id/sample-pdf` | Admin | Multipart preview upload (`file`: PDF, max 15MB) |

> **Admin Header (temporary for local testing):** pass `x-user-role: admin` on all `/admin/*` requests.

## Planned Production Hardening
- Replace the temporary `x-user-role` header check with real JWT auth + `users` table (`role = 'admin'`).
- Swap the local storage adapter in `app/services/storage.service.ts` with AWS S3 or Google Cloud Storage.
- Remove the unused `mongoose` dependency from `package.json`.
