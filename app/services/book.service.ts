import pool from '../../db';
import {
  AdminBookQuery,
  Book,
  CreateBookInput,
  PublicShowcaseGroup,
  Specialty,
  UpdateBookInput,
} from '../models/book.model';

function mapBookRow(row: Record<string, any>): Book {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    description: row.description,
    specialty_id: row.specialty_id,
    ...(row.specialty_name !== undefined ? { specialty_name: row.specialty_name } : {}),
    base_price: Number(row.base_price),
    discounted_price: row.discounted_price === null ? null : Number(row.discounted_price),
    stock_quantity: row.stock_quantity,
    cover_image_url: row.cover_image_url,
    sample_pdf_url: row.sample_pdf_url,
    is_active: row.is_active,
    deleted_at: row.deleted_at ? new Date(row.deleted_at).toISOString() : null,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}

export async function listSpecialties(): Promise<Specialty[]> {
  const result = await pool.query(`
    SELECT id, name, slug, description, is_active
    FROM specialties
    ORDER BY name ASC
  `);
  return result.rows;
}

export async function listBooksAdmin(query: AdminBookQuery) {
  const offset = (query.page - 1) * query.limit;
  const result = await pool.query(
    `
    SELECT
      b.*,
      s.name AS specialty_name,
      COUNT(*) OVER()::int AS total_count
    FROM books b
    JOIN specialties s ON s.id = b.specialty_id
    WHERE ($1::int IS NULL OR b.specialty_id = $1)
      AND ($2::boolean IS NULL OR b.is_active = $2)
      AND ($3::text IS NULL OR b.title ILIKE '%' || $3 || '%' OR b.author ILIKE '%' || $3 || '%')
    ORDER BY b.created_at DESC, b.id DESC
    LIMIT $4 OFFSET $5
    `,
    [
      query.specialty_id ?? null,
      query.is_active ?? null,
      query.search ?? null,
      query.limit,
      offset,
    ]
  );

  const total = result.rows.length > 0 ? Number(result.rows[0].total_count) : 0;
  return {
    items: result.rows.map(mapBookRow),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      total_pages: Math.ceil(total / query.limit),
    },
  };
}

export async function getBookById(id: number): Promise<Book | null> {
  const result = await pool.query(
    `
    SELECT b.*, s.name AS specialty_name
    FROM books b
    JOIN specialties s ON s.id = b.specialty_id
    WHERE b.id = $1
    `,
    [id]
  );
  return result.rows.length > 0 ? mapBookRow(result.rows[0]) : null;
}

export async function createBook(input: CreateBookInput): Promise<Book> {
  const result = await pool.query(
    `
    INSERT INTO books (
      title, author, description, specialty_id,
      base_price, discounted_price, stock_quantity,
      cover_image_url, sample_pdf_url, is_active
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *
    `,
    [
      input.title,
      input.author,
      input.description ?? null,
      input.specialty_id,
      input.base_price,
      input.discounted_price ?? null,
      input.stock_quantity ?? 0,
      input.cover_image_url ?? null,
      input.sample_pdf_url ?? null,
      input.is_active ?? true,
    ]
  );
  return mapBookRow(result.rows[0]);
}

export async function updateBook(id: number, input: UpdateBookInput): Promise<Book | null> {
  const allowedFields: Array<keyof UpdateBookInput> = [
    'title',
    'author',
    'description',
    'specialty_id',
    'base_price',
    'discounted_price',
    'stock_quantity',
    'cover_image_url',
    'sample_pdf_url',
    'is_active',
  ];

  const sets: string[] = [];
  const values: unknown[] = [];

  for (const field of allowedFields) {
    if (input[field] !== undefined) {
      values.push(input[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }

  if (sets.length === 0) {
    return getBookById(id);
  }

  values.push(id);
  const result = await pool.query(
    `
    UPDATE books
    SET ${sets.join(', ')}
    WHERE id = $${values.length}
    RETURNING *
    `,
    values
  );

  return result.rows.length > 0 ? mapBookRow(result.rows[0]) : null;
}

export async function softDeleteBook(id: number): Promise<Book | null> {
  const result = await pool.query(
    `
    UPDATE books
    SET deleted_at = COALESCE(deleted_at, NOW()),
        is_active = FALSE
    WHERE id = $1
    RETURNING *
    `,
    [id]
  );
  return result.rows.length > 0 ? mapBookRow(result.rows[0]) : null;
}

export async function getPublicShowcase(): Promise<PublicShowcaseGroup[]> {
  const result = await pool.query(`
    SELECT
      s.id AS specialty_id,
      s.name AS specialty_name,
      s.slug AS specialty_slug,
      COUNT(b.id)::int AS active_book_count,
      json_agg(
        json_build_object(
          'id', b.id,
          'title', b.title,
          'author', b.author,
          'base_price', b.base_price::float8,
          'discounted_price', CASE WHEN b.discounted_price IS NULL THEN NULL ELSE b.discounted_price::float8 END,
          'stock_quantity', b.stock_quantity,
          'cover_image_url', b.cover_image_url,
          'sample_pdf_url', b.sample_pdf_url
        )
        ORDER BY b.created_at DESC, b.id ASC
      ) AS books
    FROM specialties s
    INNER JOIN books b ON b.specialty_id = s.id
    WHERE s.is_active = TRUE
      AND b.is_active = TRUE
      AND b.deleted_at IS NULL
    GROUP BY s.id, s.name, s.slug
    ORDER BY s.name ASC
  `);

  return result.rows;
}
