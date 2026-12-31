export interface Specialty {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  description: string | null;
  specialty_id: number;
  specialty_name?: string;
  base_price: number;
  discounted_price: number | null;
  stock_quantity: number;
  cover_image_url: string | null;
  sample_pdf_url: string | null;
  is_active: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateBookInput {
  title: string;
  author: string;
  description?: string | null;
  specialty_id: number;
  base_price: number;
  discounted_price?: number | null;
  stock_quantity?: number;
  cover_image_url?: string | null;
  sample_pdf_url?: string | null;
  is_active?: boolean;
}

export interface UpdateBookInput {
  title?: string;
  author?: string;
  description?: string | null;
  specialty_id?: number;
  base_price?: number;
  discounted_price?: number | null;
  stock_quantity?: number;
  cover_image_url?: string | null;
  sample_pdf_url?: string | null;
  is_active?: boolean;
}

export interface AdminBookQuery {
  page: number;
  limit: number;
  search?: string;
  specialty_id?: number;
  is_active?: boolean;
}

export interface PublicShowcaseGroup {
  specialty_id: number;
  specialty_name: string;
  specialty_slug: string;
  active_book_count: number;
  books: Array<{
    id: number;
    title: string;
    author: string;
    base_price: number;
    discounted_price: number | null;
    stock_quantity: number;
    cover_image_url: string | null;
    sample_pdf_url: string | null;
  }>;
}
