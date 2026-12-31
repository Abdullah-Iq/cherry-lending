import { collection, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { db } from '@/config/firebase';
import { useLiveList } from '@/hooks/use-live';
import type { Category, Conversation, Notice } from '@/lib/types';
import { useAuth } from './auth-context';

type LibraryValue = { categories: Category[]; notices: Notice[]; unreadNotices: number; conversations: Conversation[]; conversationsLoading: boolean; unreadMessages: number };
const LibraryContext = createContext<LibraryValue | null>(null);

/** Live data that several screens share: categories, notifications and chats. */
export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const { uid } = useAuth();
  const categories = useLiveList<Category>(`categories`, () => query(collection(db, 'categories'), orderBy('name')));
  const notices = useLiveList<Notice>(`notifications/${uid}`, () => query(collection(db, 'notifications'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(50)));
  const chats = useLiveList<Conversation>(`conversations/${uid}`, () => query(collection(db, 'conversations'), where('participants', 'array-contains', uid), orderBy('updatedAt', 'desc'), limit(50)));

  // The app has received these messages: tell the sender "delivered".
  useEffect(() => {
    for (const c of chats.data) {
      const waiting = (c.unread[uid] ?? 0) > 0 && c.updatedAt && (c.deliveredAt[uid]?.toMillis() ?? 0) < c.updatedAt.toMillis();
      if (waiting) updateDoc(doc(db, 'conversations', c.id), { [`deliveredAt.${uid}`]: serverTimestamp() }).catch(() => {});
    }
  }, [chats.data, uid]);

  const value = useMemo(() => ({
    categories: categories.data, notices: notices.data, unreadNotices: notices.data.filter((n) => !n.read).length,
    conversations: chats.data, conversationsLoading: chats.loading, unreadMessages: chats.data.reduce((sum, c) => sum + (c.unread[uid] ?? 0), 0),
  }), [categories.data, notices.data, chats.data, chats.loading, uid]);
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}
export function useLibrary() {
  const value = useContext(LibraryContext);
  if (!value) throw new Error('useLibrary must be used inside LibraryProvider');
  return value;
}
