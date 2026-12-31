import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { Badge, type IconName } from './ui';
import { useLibrary } from '@/context/library-context';
import { useTheme } from '@/hooks/use-theme';

const TABS: Record<string, { title: string; icon: IconName; active: IconName }> = {
  index: { title: 'Home', icon: 'home-outline', active: 'home' },
  search: { title: 'Search', icon: 'search-outline', active: 'search' },
  loans: { title: 'Loans', icon: 'swap-horizontal-outline', active: 'swap-horizontal' },
  messages: { title: 'Messages', icon: 'chatbubbles-outline', active: 'chatbubbles' },
  profile: { title: 'Profile', icon: 'person-outline', active: 'person' },
};
type BarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Bar at the bottom on phones, a side menu on desktop screens. */
function Bar({ state, navigation, wide }: BarProps & { wide: boolean }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { unreadMessages } = useLibrary();
  return (
    <ThemedView accessibilityRole="tablist" style={[wide ? styles.side : styles.bottom, { borderColor: c.border }, wide ? { paddingTop: 24 + insets.top } : { paddingBottom: 6 + insets.bottom }]}>
      {wide ? <ThemedText style={[styles.brand, { color: c.primary }]}>🍒 Cherry</ThemedText> : null}
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const color = focused ? c.primary : c.textSecondary;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={tab.title} accessibilityState={{ selected: focused }} onPress={onPress}
            style={[wide ? styles.sideTab : styles.tab, wide && focused && { backgroundColor: c.backgroundSelected }]}>
            <View>
              <Ionicons name={focused ? tab.active : tab.icon} size={23} color={color} />
              {route.name === 'messages' && unreadMessages ? <Badge count={unreadMessages} style={styles.badge} /> : null}
            </View>
            <ThemedText style={[wide ? styles.sideLabel : styles.label, { color }]}>{tab.title}</ThemedText>
          </Pressable>
        );
      })}
    </ThemedView>
  );
}
export default function AppTabs() {
  const wide = useWindowDimensions().width >= 900;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom' }} tabBar={(props) => <Bar {...props} wide={wide} />}>
      {Object.entries(TABS).map(([name, { title }]) => <Tabs.Screen key={name} name={name} options={{ title }} />)}
    </Tabs>
  );
}
const styles = StyleSheet.create({
  bottom: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 8 },
  side: { width: 220, borderRightWidth: 1, paddingHorizontal: 12, gap: 4 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 46 },
  sideTab: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12 },
  label: { fontSize: 11, lineHeight: 15 }, sideLabel: { fontSize: 16, lineHeight: 22 },
  brand: { fontSize: 24, lineHeight: 32, fontWeight: 700, marginBottom: 16, paddingHorizontal: 12 },
  badge: { position: 'absolute', top: -8, right: -16 },
});
