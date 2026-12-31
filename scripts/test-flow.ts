import fs from 'fs/promises';
import path from 'path';
import app from '../app';
import pool from '../db';

function buildMultipart(fieldName: string, filename: string, contentType: string, data: Buffer) {
  const boundary = '----RaamedTestBoundary7MA4YWxkTrZu0gW';
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    payload: Buffer.concat([header, data, footer]),
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
    },
  };
}

function logStep(label: string, res: { statusCode: number; body: string }) {
  const preview = res.body.length > 260 ? `${res.body.slice(0, 260)}...` : res.body;
  console.log(`[${res.statusCode}] ${label}\n    ${preview}`);
}

async function run() {
  await app.ready();

  let createdId: number | null = null;
  const uploadedPaths: string[] = [];

  try {
    console.log('\n=== BOOK CATALOG END-TO-END FLOW TEST ===\n');

    // 1. Health check
    const health = await app.inject({ method: 'GET', url: '/health' });
    logStep('GET /health', health);

    // 2. Public specialties & showcase
    const specs = await app.inject({ method: 'GET', url: '/specialties' });
    logStep('GET /specialties (public)', specs);

    const showcaseBefore = await app.inject({ method: 'GET', url: '/books/showcase' });
    const groupsBefore = JSON.parse(showcaseBefore.body).data;
    console.log(`[${showcaseBefore.statusCode}] GET /books/showcase (public) -> ${groupsBefore.length} active specialty groups`);

    // 3. RBAC check (no admin header / customer role)
    const unauth = await app.inject({ method: 'GET', url: '/admin/books' });
    logStep('GET /admin/books without role header (expect 403)', unauth);

    const customerRole = await app.inject({
      method: 'POST',
      url: '/admin/books',
      headers: { 'x-user-role': 'customer' },
      payload: { title: 'Blocked', author: 'Test', specialty_id: 1, base_price: 100 },
    });
    logStep('POST /admin/books as customer (expect 403)', customerRole);

    // 4. Payload validation checks (Admin role)
    const badPrice = await app.inject({
      method: 'POST',
      url: '/admin/books',
      headers: { 'x-user-role': 'admin' },
      payload: { title: '', author: 'Test', specialty_id: 1, base_price: -50 },
    });
    logStep('POST /admin/books invalid title/price (expect 400)', badPrice);

    const badSpecialty = await app.inject({
      method: 'POST',
      url: '/admin/books',
      headers: { 'x-user-role': 'admin' },
      payload: { title: 'Bad Spec', author: 'Test', specialty_id: 99999, base_price: 250 },
    });
    logStep('POST /admin/books invalid specialty_id (expect 400)', badSpecialty);

    // 5. Create valid book
    const created = await app.inject({
      method: 'POST',
      url: '/admin/books',
      headers: { 'x-user-role': 'admin' },
      payload: {
        title: 'Flow Test Surgery Manual',
        author: 'Dr. Test',
        description: 'Temporary book used to verify full CRUD + upload + soft-delete flow.',
        specialty_id: 1,
        base_price: 800,
        discounted_price: 720,
        stock_quantity: 12,
      },
    });
    logStep('POST /admin/books valid create (expect 201)', created);
    createdId = JSON.parse(created.body).data.id;

    // 6. Paginated search & filter
    const search = await app.inject({
      method: 'GET',
      url: '/admin/books?search=Flow%20Test&specialty_id=1&is_active=true&page=1&limit=5',
      headers: { 'x-user-role': 'admin' },
    });
    logStep('GET /admin/books?search=Flow+Test&specialty_id=1&is_active=true', search);

    // 7. Update metadata, pricing & stock
    const updated = await app.inject({
      method: 'PATCH',
      url: `/admin/books/${createdId}`,
      headers: { 'x-user-role': 'admin' },
      payload: { base_price: 850, discounted_price: 750, stock_quantity: 20 },
    });
    logStep(`PATCH /admin/books/${createdId} (expect 200)`, updated);

    // 8. File upload validation & success
    // 8a. Reject fake cover image
    const fakeImg = buildMultipart('file', 'fake.jpg', 'image/jpeg', Buffer.from('not-a-real-jpeg'));
    const badCover = await app.inject({
      method: 'POST',
      url: `/admin/books/${createdId}/cover`,
      headers: { 'x-user-role': 'admin', ...fakeImg.headers },
      payload: fakeImg.payload,
    });
    logStep(`POST /admin/books/${createdId}/cover fake bytes (expect 400)`, badCover);

    // 8b. Reject oversized cover (> 5MB)
    const bigJpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(5 * 1024 * 1024 + 100),
    ]);
    const bigCoverReq = buildMultipart('file', 'huge.jpg', 'image/jpeg', bigJpeg);
    const bigCover = await app.inject({
      method: 'POST',
      url: `/admin/books/${createdId}/cover`,
      headers: { 'x-user-role': 'admin', ...bigCoverReq.headers },
      payload: bigCoverReq.payload,
    });
    logStep(`POST /admin/books/${createdId}/cover >5MB (expect 413)`, bigCover);

    // 8c. Accept valid minimal PNG
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const pngReq = buildMultipart('file', 'cover.png', 'image/png', validPng);
    const goodCover = await app.inject({
      method: 'POST',
      url: `/admin/books/${createdId}/cover`,
      headers: { 'x-user-role': 'admin', ...pngReq.headers },
      payload: pngReq.payload,
    });
    logStep(`POST /admin/books/${createdId}/cover valid PNG (expect 200)`, goodCover);
    uploadedPaths.push(JSON.parse(goodCover.body).asset.storageKey);

    // 8d. Accept valid minimal PDF
    const validPdf = Buffer.from('%PDF-1.4\n%Sample preview\n%%EOF\n', 'ascii');
    const pdfReq = buildMultipart('file', 'preview.pdf', 'application/pdf', validPdf);
    const goodPdf = await app.inject({
      method: 'POST',
      url: `/admin/books/${createdId}/sample-pdf`,
      headers: { 'x-user-role': 'admin', ...pdfReq.headers },
      payload: pdfReq.payload,
    });
    logStep(`POST /admin/books/${createdId}/sample-pdf valid PDF (expect 200)`, goodPdf);
    uploadedPaths.push(JSON.parse(goodPdf.body).asset.storageKey);

    // 9. Confirm new active book appears in public showcase
    const showcaseWithNew = await app.inject({ method: 'GET', url: '/books/showcase' });
    const anatomyActive = JSON.parse(showcaseWithNew.body).data.find(
      (g: any) => g.specialty_id === 1
    );
    const presentBeforeDelete = anatomyActive?.books.some((b: any) => b.id === createdId);
    console.log(`[200] Public showcase contains created book before soft-delete: ${presentBeforeDelete}`);

    // 10. Soft-delete
    const deleted = await app.inject({
      method: 'DELETE',
      url: `/admin/books/${createdId}`,
      headers: { 'x-user-role': 'admin' },
    });
    logStep(`DELETE /admin/books/${createdId} soft-delete (expect 200)`, deleted);

    // 11. Confirm soft-deleted book is hidden from public showcase
    const showcaseAfter = await app.inject({ method: 'GET', url: '/books/showcase' });
    const anatomyAfter = JSON.parse(showcaseAfter.body).data.find(
      (g: any) => g.specialty_id === 1
    );
    const presentAfterDelete = anatomyAfter?.books.some((b: any) => b.id === createdId);
    console.log(`[200] Public showcase contains created book AFTER soft-delete: ${presentAfterDelete}`);
  } finally {
    // Cleanup temporary test row & uploaded test files so DB stays clean
    if (createdId !== null) {
      await pool.query('DELETE FROM books WHERE id = $1', [createdId]);
      console.log(`\nCleaned up temporary test book id=${createdId}`);
    }
    for (const rel of uploadedPaths) {
      await fs.rm(path.resolve(process.cwd(), 'public', rel), { force: true });
    }
    if (uploadedPaths.length > 0) {
      console.log(`Cleaned up ${uploadedPaths.length} temporary uploaded test file(s)`);
    }
    await app.close();
    await pool.end();
  }
}

run().catch(async (err) => {
  console.error('Flow test failed:', err);
  await app.close();
  await pool.end();
  process.exit(1);
});
