import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';
import { SplashOverlay } from '@/components/splash-overlay';
import { Button, Empty, Loading, Screen } from '@/components/ui';
import { isConfigured } from '@/config/firebase';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { ToastProvider } from '@/context/toast-context';
import { Colors } from '@/constants/theme';

SplashScreen.preventAutoHideAsync();

/** Decides which group of screens exists for this person. Screens behind a closed guard cannot be opened, not even by link. */
function Routes() {
  const { loading, user, verified, profile, logOut } = useAuth();
  if (!isConfigured) return <Screen top><Empty icon="settings-outline" title="Firebase is not set up yet" text="Copy .env.example to .env, fill in your Firebase keys, then restart with: npx expo start --clear" /></Screen>;
  if (loading) return <Screen top><Loading /></Screen>;
  if (user && !profile) return <Screen top><Empty icon="cloud-offline-outline" title="Your profile could not be loaded" text="Check your connection, then sign in again."><Button title="Sign out" onPress={logOut} /></Empty></Screen>;
  if (profile?.status === 'suspended') return <Screen top><Empty icon="ban-outline" title="Your account is suspended" text="Please contact the library administrator."><Button title="Sign out" onPress={logOut} /></Empty></Screen>;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!user}><Stack.Screen name="(public)" /></Stack.Protected>
      <Stack.Protected guard={!!user && !verified}><Stack.Screen name="verify-email" /></Stack.Protected>
      <Stack.Protected guard={!!user && verified}><Stack.Screen name="(app)" /></Stack.Protected>
    </Stack>
  );
}
export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const c = Colors[dark ? 'dark' : 'light'];
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: c.primary, background: c.background, card: c.background, text: c.text, border: c.border } }}>
      <ToastProvider><AuthProvider><Routes /></AuthProvider><SplashOverlay /></ToastProvider>
    </ThemeProvider>
  );
}
