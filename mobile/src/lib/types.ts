import type { Timestamp } from 'firebase/firestore';

export type Role = 'member' | 'librarian' | 'admin';
export type UserDoc = { displayName: string; email: string; phone: string; city: string; photoURL: string | null; role: Role; status: 'active' | 'suspended'; createdAt: Timestamp | null };
export type Availability = Record<string, { from: string; to: string }>;
export type PublicProfile = { displayName: string; photoURL: string | null; city: string; bio: string; availability: Availability; ratingAvg: number; ratingCount: number };
export type BookStatus = 'available' | 'reserved' | 'on_loan' | 'hidden';
export type Book = {
  id: string; ownerId: string; ownerName: string; title: string; author: string; categoryId: string; categoryName: string;
  condition: string; descriptionHtml: string; descriptionText: string; deposit: number; feePerWeek: number; maxDays: number;
  city: string; coverUrl: string | null; status: BookStatus;
};
export type LoanStatus = 'requested' | 'approved' | 'declined' | 'cancelled' | 'active' | 'returned';
export type Loan = {
  id: string; bookId: string; bookTitle: string; bookCover: string | null; ownerId: string; ownerName: string; borrowerId: string; borrowerName: string;
  days: number; note: string; fee: number; deposit: number; total: number; status: LoanStatus;
  paymentStatus: 'not_required' | 'unpaid' | 'paid' | 'refunded'; dueDate: Timestamp | null; createdAt: Timestamp | null;
};
export type Place = { name: string; lat: number | null; lng: number | null };
export type Meetup = { id: string; loanId: string; purpose: 'pickup' | 'return'; startsAt: string; endsAt: string; place: Place; status: 'booked' | 'cancelled' };
export type Attachment = { fileId: string; name: string; mime: string; size: number };
export type Message = { id: string; senderId: string; text: string; attachment: Attachment | null; createdAt: Timestamp | null; editedAt: Timestamp | null; deleted: boolean };
export type Conversation = {
  id: string; participants: string[]; names: Record<string, string>; lastMessage: { text: string; senderId: string } | null;
  unread: Record<string, number>; lastReadAt: Record<string, Timestamp>; deliveredAt: Record<string, Timestamp>; updatedAt: Timestamp | null;
};
export type Notice = { id: string; type: string; title: string; body: string; link: string | null; read: boolean; createdAt: Timestamp | null };
export type Category = { id: string; name: string; active: boolean };
export type Review = { id: string; reviewerName: string; bookTitle: string; rating: number; comment: string; createdAt: Timestamp | null };
export type Report = { id: string; reporterId: string; targetType: 'book' | 'user'; targetId: string; targetLabel: string; reason: string; status: string; createdAt: Timestamp | null };
export type Match = { rank: number; score: number };
export type SearchMode = 'hybrid' | 'keyword' | 'fuzzy' | 'semantic';
export type SearchResult = { id: string; score: number; matches: Partial<Record<'keyword' | 'fuzzy' | 'semantic', Match>>; book: Book };
export type SearchResponse = { total: number; page: number; pageSize: number; warnings: string[]; results: SearchResult[] };
