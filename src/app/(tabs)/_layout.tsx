import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { View } from 'react-native';

import { Colors } from '@/constants/colors';
import { createStyles } from '@/constants/theme';
import { Typography } from '@/constants/typography';

type IconName = keyof typeof Ionicons.glyphMap;

/** Icon in a soft pill when its tab is active (SPACZ bottom nav). */
function TabIcon({ focused, on, off }: { focused: boolean; on: IconName; off: IconName }) {
  return (
    <View style={[styles.pill, focused && styles.pillActive]}>
      <Ionicons name={focused ? on : off} size={22} color={focused ? Colors.primary : Colors.textSecondary} />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primaryDark,
        tabBarInactiveTintColor: Colors.textSecondary,
        // No fixed height: React Navigation adds the device's bottom inset itself.
        tabBarStyle: { borderTopColor: Colors.divider, backgroundColor: Colors.background },
        tabBarItemStyle: { paddingTop: 4 },
        tabBarLabelStyle: { ...Typography.small, fontSize: 12, lineHeight: 15, fontWeight: '600', marginTop: 2 },
      }}>
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => <TabIcon focused={focused} on="home" off="home-outline" />,
        }}
      />
      <Tabs.Screen
        name="around"
        options={{
          title: 'Around',
          tabBarIcon: ({ focused }) => <TabIcon focused={focused} on="location" off="location-outline" />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => <TabIcon focused={focused} on="person" off="person-outline" />,
        }}
      />
    </Tabs>
  );
}

const styles = createStyles(() => ({
  pill: {
    width: 60,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: Colors.primaryLight,
  },
}));
