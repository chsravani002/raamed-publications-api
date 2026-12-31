-- Book Catalog Database Schema & Safe Migration for PostgreSQL
-- Target database: raamed_publications
-- Safe to run on both a fresh database and the existing starter `books` table.
-- Note: Does NOT touch the empty leftover `"Books"` table (0 columns).

BEGIN;

-- 1. Trigger function to keep `updated_at` current on every row update
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Specialties lookup table (medical / educational specialties)
CREATE TABLE IF NOT EXISTS specialties (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(120) NOT NULL UNIQUE CHECK (btrim(name) <> ''),
  slug        VARCHAR(120) NOT NULL UNIQUE CHECK (btrim(slug) <> ''),
  description TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_specialties_updated_at ON specialties;
CREATE TRIGGER trg_specialties_updated_at
  BEFORE UPDATE ON specialties
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 3. Books table (create fresh if it does not exist)
CREATE TABLE IF NOT EXISTS books (
  id               SERIAL PRIMARY KEY,
  title            VARCHAR(255) NOT NULL CHECK (btrim(title) <> ''),
  author           VARCHAR(255) NOT NULL CHECK (btrim(author) <> ''),
  description      TEXT,
  specialty_id     INTEGER NOT NULL REFERENCES specialties(id) ON DELETE RESTRICT,
  base_price       NUMERIC(10, 2) NOT NULL CHECK (base_price >= 0),
  discounted_price NUMERIC(10, 2) CHECK (discounted_price IS NULL OR discounted_price >= 0),
  stock_quantity   INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  cover_image_url  TEXT,
  sample_pdf_url   TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_books_discount_lte_base
    CHECK (discounted_price IS NULL OR discounted_price <= base_price),
  CONSTRAINT chk_books_soft_delete_inactive
    CHECK (deleted_at IS NULL OR is_active = FALSE)
);

-- 4. Upgrade path for existing starter `books(id, title, author, price)` table
DO $$
BEGIN
  -- Rename legacy `price` column to `base_price` if present
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'books'
      AND column_name = 'price'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'books'
      AND column_name = 'base_price'
  ) THEN
    ALTER TABLE books RENAME COLUMN price TO base_price;
  END IF;
END $$;

ALTER TABLE books
  ADD COLUMN IF NOT EXISTS description      TEXT,
  ADD COLUMN IF NOT EXISTS specialty_id     INTEGER,
  ADD COLUMN IF NOT EXISTS discounted_price NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS stock_quantity   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cover_image_url  TEXT,
  ADD COLUMN IF NOT EXISTS sample_pdf_url   TEXT,
  ADD COLUMN IF NOT EXISTS is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deleted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Ensure core specialties exist before backfilling any legacy rows
INSERT INTO specialties (name, slug, description)
VALUES
  ('Anatomy', 'anatomy', 'Human anatomy, histology, and embryology textbooks'),
  ('Physiology', 'physiology', 'Medical physiology and systems biology references'),
  ('Biochemistry', 'biochemistry', 'Clinical and molecular biochemistry publications'),
  ('Pharmacology', 'pharmacology', 'Drug mechanisms, therapeutics, and clinical pharmacology'),
  ('Pathology', 'pathology', 'General and systemic pathology manuals'),
  ('Microbiology', 'microbiology', 'Bacteriology, virology, parasitology, and immunology'),
  ('Internal Medicine', 'internal-medicine', 'Clinical medicine and diagnostic handbooks')
ON CONFLICT (slug) DO NOTHING;

-- Backfill legacy rows (where specialty_id is NULL) by matching title, or default to Internal Medicine
UPDATE books b
SET specialty_id = COALESCE(
  (SELECT s.id FROM specialties s WHERE lower(s.name) = lower(b.title) LIMIT 1),
  (SELECT s.id FROM specialties s WHERE s.slug = 'internal-medicine' LIMIT 1)
)
WHERE b.specialty_id IS NULL;

-- Ensure non-null / type tightening on upgraded columns
ALTER TABLE books
  ALTER COLUMN title TYPE VARCHAR(255),
  ALTER COLUMN title SET NOT NULL,
  ALTER COLUMN author TYPE VARCHAR(255),
  ALTER COLUMN author SET NOT NULL,
  ALTER COLUMN base_price TYPE NUMERIC(10, 2),
  ALTER COLUMN base_price SET NOT NULL,
  ALTER COLUMN specialty_id SET NOT NULL;

-- Add foreign key and CHECK constraints safely if missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_books_specialty')
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint con
       JOIN pg_class rel ON rel.oid = con.conrelid
       JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
       WHERE nsp.nspname = current_schema()
         AND rel.relname = 'books'
         AND con.contype = 'f'
         AND pg_get_constraintdef(con.oid) LIKE '%(specialty_id)%'
     ) THEN
    ALTER TABLE books
      ADD CONSTRAINT fk_books_specialty
      FOREIGN KEY (specialty_id) REFERENCES specialties(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_title_not_empty') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_title_not_empty CHECK (btrim(title) <> '');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_author_not_empty') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_author_not_empty CHECK (btrim(author) <> '');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_base_price_non_negative') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_base_price_non_negative CHECK (base_price >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_discounted_price_valid') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_discounted_price_valid
      CHECK (discounted_price IS NULL OR discounted_price >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_discount_lte_base') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_discount_lte_base
      CHECK (discounted_price IS NULL OR discounted_price <= base_price);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_stock_non_negative') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_stock_non_negative CHECK (stock_quantity >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_books_soft_delete_inactive') THEN
    ALTER TABLE books
      ADD CONSTRAINT chk_books_soft_delete_inactive
      CHECK (deleted_at IS NULL OR is_active = FALSE);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_books_updated_at ON books;
CREATE TRIGGER trg_books_updated_at
  BEFORE UPDATE ON books
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 5. Required indexes (acceptance criteria) + composite partial index for public showcase
CREATE INDEX IF NOT EXISTS idx_books_specialty_id
  ON books (specialty_id);

CREATE INDEX IF NOT EXISTS idx_books_is_active
  ON books (is_active);

CREATE INDEX IF NOT EXISTS idx_books_public_showcase
  ON books (specialty_id, created_at DESC)
  WHERE is_active = TRUE AND deleted_at IS NULL;

COMMIT;
