-- Seed sample data for Book Catalog storage & query analysis
-- Safe to re-run (idempotent via title + author checks).

BEGIN;

-- Enrich the 3 existing starter rows if they still lack description/URLs
UPDATE books
SET
  description = 'Foundational textbook covering systemic and regional human anatomy with clinical correlations.',
  discounted_price = 425.00,
  stock_quantity = 40,
  cover_image_url = 'https://storage.example.com/raamed/covers/anatomy-gray.jpg',
  sample_pdf_url = 'https://storage.example.com/raamed/samples/anatomy-gray-sample.pdf'
WHERE id = 1 AND title = 'Anatomy' AND description IS NULL;

UPDATE books
SET
  description = 'Comprehensive medical physiology textbook detailing cellular, organ, and integrative functions.',
  discounted_price = 520.00,
  stock_quantity = 28,
  cover_image_url = 'https://storage.example.com/raamed/covers/physiology-guyton.jpg',
  sample_pdf_url = 'https://storage.example.com/raamed/samples/physiology-guyton-sample.pdf'
WHERE id = 4 AND title = 'Physiology' AND description IS NULL;

UPDATE books
SET
  description = 'Clinical biochemistry reference covering metabolism, enzymes, and molecular genetics.',
  discounted_price = NULL,
  stock_quantity = 15,
  cover_image_url = 'https://storage.example.com/raamed/covers/biochemistry-harper.png',
  sample_pdf_url = NULL
WHERE id = 5 AND title = 'Biochemistry' AND description IS NULL;

-- Insert additional sample books representing all key catalog states:
-- active with discount, active without discount, out-of-stock, inactive draft, and soft-deleted.
INSERT INTO books (
  title, author, description, specialty_id, base_price, discounted_price,
  stock_quantity, cover_image_url, sample_pdf_url, is_active, deleted_at
)
SELECT
  v.title, v.author, v.description, s.id, v.base_price, v.discounted_price,
  v.stock_quantity, v.cover_image_url, v.sample_pdf_url, v.is_active, v.deleted_at
FROM (
  VALUES
    (
      'Essential Clinical Pharmacology',
      'K.D. Tripathi',
      'Practical guide to drug classes, mechanisms of action, and adverse reactions.',
      'pharmacology', 750.00::NUMERIC(10,2), 640.00::NUMERIC(10,2), 32,
      'https://storage.example.com/raamed/covers/pharmacology-tripathi.jpg',
      'https://storage.example.com/raamed/samples/pharmacology-tripathi-sample.pdf',
      TRUE, NULL::TIMESTAMPTZ
    ),
    (
      'Robbins Basic Pathology Handbook',
      'Vinay Kumar',
      'Core concepts in general and systemic pathology with case illustrations.',
      'pathology', 890.00::NUMERIC(10,2), 799.00::NUMERIC(10,2), 0,
      'https://storage.example.com/raamed/covers/pathology-robbins.png',
      'https://storage.example.com/raamed/samples/pathology-robbins-sample.pdf',
      TRUE, NULL::TIMESTAMPTZ
    ),
    (
      'Clinical Microbiology Made Practical',
      'Ananthanarayan',
      'Structured review of bacteriology, virology, and diagnostic lab techniques.',
      'microbiology', 620.00::NUMERIC(10,2), NULL::NUMERIC(10,2), 20,
      'https://storage.example.com/raamed/covers/microbiology-anantha.jpg',
      NULL,
      TRUE, NULL::TIMESTAMPTZ
    ),
    (
      'Internal Medicine Bedside Companion',
      'Harrison Team',
      'Draft edition awaiting final editorial approval before public launch.',
      'internal-medicine', 1150.00::NUMERIC(10,2), 999.00::NUMERIC(10,2), 50,
      NULL,
      NULL,
      FALSE, NULL::TIMESTAMPTZ
    ),
    (
      'Anatomy Dissection Manual (1st Edition)',
      'B.D. Chaurasia',
      'Archived legacy edition superseded by the updated syllabus edition.',
      'anatomy', 380.00::NUMERIC(10,2), NULL::NUMERIC(10,2), 0,
      'https://storage.example.com/raamed/covers/anatomy-legacy.jpg',
      NULL,
      FALSE, NOW() - INTERVAL '7 days'
    )
) AS v(
  title, author, description, specialty_slug, base_price, discounted_price,
  stock_quantity, cover_image_url, sample_pdf_url, is_active, deleted_at
)
JOIN specialties s ON s.slug = v.specialty_slug
WHERE NOT EXISTS (
  SELECT 1 FROM books b WHERE b.title = v.title AND b.author = v.author
);

COMMIT;
