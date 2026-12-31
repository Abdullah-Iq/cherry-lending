import { z } from 'zod';

export const id = z.string().min(1).max(128).regex(/^[\w-]+$/);
const money = z.coerce.number().int().min(0).max(50000);
export const place = z.object({
  name: z.string().trim().min(2).max(200),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
});

export const book = z.object({
  title: z.string().trim().min(1).max(150),
  author: z.string().trim().min(1).max(100),
  categoryId: id,
  condition: z.enum(['new', 'good', 'fair', 'worn']),
  descriptionHtml: z.string().max(20000),
  deposit: money, feePerWeek: money,
  maxDays: z.number().int().min(1).max(90),
  city: z.string().trim().min(2).max(60),
  coverFileId: id.optional(),
  // Covers may also come from Open Library, and from no other website.
  coverUrl: z.string().regex(/^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-[SML]\.jpg$/).optional(),
});
export const loanRequest = z.object({ bookId: id, days: z.number().int().min(1).max(90), note: z.string().trim().max(500).default('') });
export const review = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).default('') });
export const meetup = z.object({ loanId: id, purpose: z.enum(['pickup', 'return']), startsAt: z.iso.datetime(), place });
export const slots = z.object({ loanId: id, date: z.iso.date() });
export const upload = z.object({
  kind: z.enum(['avatar', 'cover', 'chat']), name: z.string().trim().min(1).max(150),
  mime: z.string().max(60), size: z.number().int().positive(), conversationId: id.optional(),
});
const optionalMoney = z.preprocess((v) => (v === '' ? undefined : v), money.optional());
export const search = z.object({
  q: z.string().trim().max(200).default(''),
  mode: z.enum(['hybrid', 'keyword', 'fuzzy', 'semantic']).default('hybrid'),
  categories: z.string().max(1000).default('').transform((s) => s.split(',').filter(Boolean)),
  minDeposit: optionalMoney, maxDeposit: optionalMoney,
  city: z.string().trim().max(60).default(''),
  available: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  sort: z.enum(['relevance', 'newest', 'deposit_asc', 'deposit_desc']).default('relevance'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});
export const announcement = z.object({ title: z.string().trim().min(3).max(120), html: z.string().min(1).max(20000) });
export const userChange = z.object({ role: z.enum(['member', 'librarian', 'admin']).optional(), status: z.enum(['active', 'suspended']).optional() })
  .refine((v) => v.role || v.status, 'Nothing to change.');
export const reportDecision = z.object({ decision: z.enum(['dismiss', 'hide_book']) });
