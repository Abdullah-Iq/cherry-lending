import axios from 'axios';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { api } from './api';
import type { Attachment } from './types';

const MB = 1024 * 1024;
const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
// The server checks the same limits again.
const RULES = {
  avatar: { types: IMAGES, max: 3 * MB },
  cover: { types: IMAGES, max: 5 * MB },
  chat: { types: [...IMAGES, 'application/pdf'], max: 10 * MB },
};
export type Kind = keyof typeof RULES;
export type PickedFile = { uri: string; name: string; mime: string; size: number; file?: File; dataUrl?: string };
export type Uploaded = Attachment & { url: string | null };

export async function pickImage(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, base64: true });
  if (result.canceled) return null;
  const a = result.assets[0];
  const mime = a.mimeType ?? 'image/jpeg';
  return {
    uri: a.uri, name: a.fileName ?? 'photo.jpg', mime, size: a.fileSize ?? a.file?.size ?? Math.ceil((a.base64?.length ?? 0) * 0.75), file: a.file,
    dataUrl: a.base64 ? (a.base64.startsWith('data:') ? a.base64 : `data:${mime};base64,${a.base64}`) : undefined,
  };
}

export async function pickDocument(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: RULES.chat.types, copyToCacheDirectory: true });
  if (result.canceled) return null;
  const a = result.assets[0];
  return { uri: a.uri, name: a.name, mime: a.mimeType ?? '', size: a.size ?? a.file?.size ?? 0, file: a.file };
}

/** The photo editor returns the finished picture as a data URL. */
export const fromDataUrl = (dataUrl: string, name: string): PickedFile => ({
  uri: dataUrl, dataUrl, name, mime: dataUrl.slice(5, dataUrl.indexOf(';')), size: Math.ceil((dataUrl.length - dataUrl.indexOf(',')) * 0.75),
});

/** 1. server signs  2. file goes straight to Cloudinary  3. server checks what arrived. */
export async function uploadFile(kind: Kind, picked: PickedFile, conversationId?: string): Promise<Uploaded> {
  const rule = RULES[kind];
  if (!rule.types.includes(picked.mime)) throw new Error(kind === 'chat' ? 'Only JPG, PNG, WebP and PDF files are allowed.' : 'Only JPG, PNG and WebP images are allowed.');
  if (picked.size > rule.max) throw new Error(`The file is too large. The limit is ${rule.max / MB} MB.`);
  const signed = await api.post<{ fileId: string; uploadUrl: string; fields: Record<string, string | number> }>('/uploads/sign', {
    kind, name: picked.name.slice(0, 150), mime: picked.mime, size: Math.max(1, picked.size), conversationId,
  });
  const form = new FormData();
  Object.entries(signed.fields).forEach(([key, value]) => form.append(key, String(value)));
  if (picked.file) form.append('file', picked.file);
  else if (picked.uri.startsWith('data:')) form.append('file', picked.uri);
  // React Native's FormData takes this object in place of a File.
  else if (Platform.OS !== 'web') form.append('file', { uri: picked.uri, name: picked.name, type: picked.mime } as unknown as Blob);
  else throw new Error('Please choose the file again.');
  try { await axios.post(signed.uploadUrl, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 }); }
  catch { throw new Error('The upload failed. Please try again.'); }
  return api.post<Uploaded>(`/uploads/${signed.fileId}/complete`);
}

// Private links work for 10 minutes; keep them for 8.
const links = new Map<string, { url: string; until: number }>();
export async function privateLink(fileId: string) {
  const cached = links.get(fileId);
  if (cached && cached.until > Date.now()) return cached.url;
  const { url } = await api.get<{ url: string }>(`/files/${fileId}/link`);
  links.set(fileId, { url, until: Date.now() + 8 * 60000 });
  return url;
}
