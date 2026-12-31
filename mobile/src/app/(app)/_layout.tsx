import { Stack } from 'expo-router';
import { useAuth } from '@/context/auth-context';
import { LibraryProvider } from '@/context/library-context';

export const unstable_settings = { initialRouteName: '(tabs)' };

export default function AppLayout() {
  const { isStaff } = useAuth();
  return (
    <LibraryProvider>
      <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Cherry' }} />
        <Stack.Screen name="book/[id]" options={{ title: 'Book' }} />
        <Stack.Screen name="book/form" options={{ title: 'Your book' }} />
        <Stack.Screen name="loan/[id]" options={{ title: 'Loan' }} />
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
        <Stack.Screen name="board/[id]" options={{ title: 'Shared board' }} />
        <Stack.Screen name="user/[id]" options={{ title: 'Reader' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Protected guard={isStaff}><Stack.Screen name="admin" options={{ headerShown: false }} /></Stack.Protected>
      </Stack>
    </LibraryProvider>
  );
}
