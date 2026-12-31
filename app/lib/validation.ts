import { AdminBookQuery, CreateBookInput, UpdateBookInput } from '../models/book.model';

export interface ValidationResult<T> {
  valid: boolean;
  data?: T;
  errors?: string[];
}

export function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function validateCreateBook(body: unknown): ValidationResult<CreateBookInput> {
  if (!body || typeof body !== 'object') {
    return { valid: false, errors: ['Request body must be a JSON object'] };
  }

  const input = body as Record<string, unknown>;
  const errors: string[] = [];

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title) errors.push('title must be a non-empty string');

  const author = typeof input.author === 'string' ? input.author.trim() : '';
  if (!author) errors.push('author must be a non-empty string');

  const specialtyId = parsePositiveInt(input.specialty_id);
  if (specialtyId === null) errors.push('specialty_id must be a positive integer');

  const basePrice = typeof input.base_price === 'number' ? input.base_price : Number(input.base_price);
  if (input.base_price === undefined || !Number.isFinite(basePrice) || basePrice < 0) {
    errors.push('base_price must be a non-negative number');
  }

  let discountedPrice: number | null | undefined = undefined;
  if (input.discounted_price !== undefined && input.discounted_price !== null) {
    const parsedDiscount =
      typeof input.discounted_price === 'number'
        ? input.discounted_price
        : Number(input.discounted_price);
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
      errors.push('discounted_price must be a non-negative number or null');
    } else if (Number.isFinite(basePrice) && parsedDiscount > basePrice) {
      errors.push('discounted_price cannot exceed base_price');
    } else {
      discountedPrice = parsedDiscount;
    }
  } else if (input.discounted_price === null) {
    discountedPrice = null;
  }

  let stockQuantity = 0;
  if (input.stock_quantity !== undefined) {
    const parsedStock = Number(input.stock_quantity);
    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      errors.push('stock_quantity must be a non-negative integer');
    } else {
      stockQuantity = parsedStock;
    }
  }

  if (input.is_active !== undefined && typeof input.is_active !== 'boolean') {
    errors.push('is_active must be a boolean');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      title,
      author,
      description: typeof input.description === 'string' ? input.description.trim() : null,
      specialty_id: specialtyId!,
      base_price: basePrice,
      discounted_price: discountedPrice ?? null,
      stock_quantity: stockQuantity,
      cover_image_url:
        typeof input.cover_image_url === 'string' ? input.cover_image_url.trim() : null,
      sample_pdf_url:
        typeof input.sample_pdf_url === 'string' ? input.sample_pdf_url.trim() : null,
      is_active: typeof input.is_active === 'boolean' ? input.is_active : true,
    },
  };
}

export function validateUpdateBook(body: unknown): ValidationResult<UpdateBookInput> {
  if (!body || typeof body !== 'object') {
    return { valid: false, errors: ['Request body must be a JSON object'] };
  }

  const input = body as Record<string, unknown>;
  const errors: string[] = [];
  const data: UpdateBookInput = {};

  if (input.title !== undefined) {
    if (typeof input.title !== 'string' || !input.title.trim()) {
      errors.push('title must be a non-empty string');
    } else {
      data.title = input.title.trim();
    }
  }

  if (input.author !== undefined) {
    if (typeof input.author !== 'string' || !input.author.trim()) {
      errors.push('author must be a non-empty string');
    } else {
      data.author = input.author.trim();
    }
  }

  if (input.description !== undefined) {
    if (input.description === null) {
      data.description = null;
    } else if (typeof input.description === 'string') {
      data.description = input.description.trim();
    } else {
      errors.push('description must be a string or null');
    }
  }

  if (input.specialty_id !== undefined) {
    const parsed = parsePositiveInt(input.specialty_id);
    if (parsed === null) {
      errors.push('specialty_id must be a positive integer');
    } else {
      data.specialty_id = parsed;
    }
  }

  if (input.base_price !== undefined) {
    const parsed = Number(input.base_price);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.push('base_price must be a non-negative number');
    } else {
      data.base_price = parsed;
    }
  }

  if (input.discounted_price !== undefined) {
    if (input.discounted_price === null) {
      data.discounted_price = null;
    } else {
      const parsed = Number(input.discounted_price);
      if (!Number.isFinite(parsed) || parsed < 0) {
        errors.push('discounted_price must be a non-negative number or null');
      } else {
        data.discounted_price = parsed;
      }
    }
  }

  if (
    data.base_price !== undefined &&
    data.discounted_price !== undefined &&
    data.discounted_price !== null &&
    data.discounted_price > data.base_price
  ) {
    errors.push('discounted_price cannot exceed base_price');
  }

  if (input.stock_quantity !== undefined) {
    const parsed = Number(input.stock_quantity);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.push('stock_quantity must be a non-negative integer');
    } else {
      data.stock_quantity = parsed;
    }
  }

  if (input.is_active !== undefined) {
    if (typeof input.is_active !== 'boolean') {
      errors.push('is_active must be a boolean');
    } else {
      data.is_active = input.is_active;
    }
  }

  if (input.cover_image_url !== undefined) {
    data.cover_image_url =
      input.cover_image_url === null ? null : String(input.cover_image_url).trim();
  }

  if (input.sample_pdf_url !== undefined) {
    data.sample_pdf_url =
      input.sample_pdf_url === null ? null : String(input.sample_pdf_url).trim();
  }

  if (Object.keys(data).length === 0 && errors.length === 0) {
    errors.push('At least one updatable field must be provided');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, data };
}

export function validateAdminQuery(query: unknown): ValidationResult<AdminBookQuery> {
  const q = (query && typeof query === 'object' ? query : {}) as Record<string, unknown>;
  const errors: string[] = [];

  const page = q.page === undefined ? 1 : parsePositiveInt(q.page);
  if (page === null) errors.push('page must be a positive integer');

  const limitRaw = q.limit === undefined ? 10 : parsePositiveInt(q.limit);
  if (limitRaw === null || limitRaw > 100) {
    errors.push('limit must be an integer between 1 and 100');
  }

  let specialty_id: number | undefined;
  if (q.specialty_id !== undefined && q.specialty_id !== '') {
    const parsed = parsePositiveInt(q.specialty_id);
    if (parsed === null) errors.push('specialty_id must be a positive integer');
    else specialty_id = parsed;
  }

  let is_active: boolean | undefined;
  if (q.is_active !== undefined && q.is_active !== '') {
    if (q.is_active === 'true' || q.is_active === true) is_active = true;
    else if (q.is_active === 'false' || q.is_active === false) is_active = false;
    else errors.push('is_active must be "true" or "false"');
  }

  const search = typeof q.search === 'string' && q.search.trim() ? q.search.trim() : undefined;

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      page: page!,
      limit: limitRaw!,
      search,
      specialty_id,
      is_active,
    },
  };
}
