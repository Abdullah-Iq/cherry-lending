import { useRouter } from 'expo-router';
import { Button, Empty, Screen } from '@/components/ui';

export default function NotFound() {
  const router = useRouter();
  return <Screen top><Empty icon="help-circle-outline" title="This page does not exist" text="It may have moved, or you may not have access to it."><Button title="Go to start" onPress={() => router.replace('/')} /></Empty></Screen>;
}
