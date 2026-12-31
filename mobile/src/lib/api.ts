import axios from 'axios';
import { auth } from '@/config/firebase';

const client = axios.create({ baseURL: `${process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'}/api`, timeout: 60000 });

// Every request carries the Firebase ID token; the server verifies it.
client.interceptors.request.use(async (config) => {
  const token = await auth.currentUser?.getIdToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

async function send<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, data?: object, params?: object): Promise<T> {
  try { return (await client.request<T>({ method, url, data, params })).data; }
  catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.response) throw new Error(error.response.data?.error ?? 'The server could not complete this.');
      throw new Error('Cannot reach the Cherry server. Check your connection; a sleeping server needs about a minute to wake up.');
    }
    throw error;
  }
}
export const api = {
  get: <T>(url: string, params?: object) => send<T>('GET', url, undefined, params),
  post: <T>(url: string, data?: object) => send<T>('POST', url, data ?? {}),
  patch: <T>(url: string, data: object) => send<T>('PATCH', url, data),
  delete: (url: string) => send<void>('DELETE', url),
};
