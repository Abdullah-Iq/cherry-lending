import { Stack } from 'expo-router';
import { useAuth } from '@/context/auth-context';

export default function AdminLayout() {
  const { isAdmin } = useAuth();
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Admin area' }} />
      <Stack.Screen name="reports" options={{ title: 'Reports' }} />
      <Stack.Screen name="categories" options={{ title: 'Categories' }} />
      <Stack.Screen name="activity" options={{ title: 'Activity' }} />
      <Stack.Protected guard={isAdmin}>
        <Stack.Screen name="users" options={{ title: 'Users' }} />
        <Stack.Screen name="announcements" options={{ title: 'Announcements' }} />
        <Stack.Screen name="refunds" options={{ title: 'Waiting refunds' }} />
      </Stack.Protected>
    </Stack>
  );
}
