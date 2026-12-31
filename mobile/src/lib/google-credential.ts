import Constants, { ExecutionEnvironment } from 'expo-constants';
import { GoogleAuthProvider, type AuthCredential } from 'firebase/auth';

/** Native Google sign-in. It needs native code, so it works in the APK but not in Expo Go. */
export async function googleCredential(): Promise<AuthCredential | null> {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    throw new Error('Google sign-in does not work inside Expo Go. Use the installed app or email and password.');
  }
  const { GoogleSignin } = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
  await GoogleSignin.hasPlayServices();
  await GoogleSignin.signOut(); // always let the person choose an account
  const result = await GoogleSignin.signIn();
  if (result.type !== 'success') return null;
  return GoogleAuthProvider.credential(result.data.idToken);
}
