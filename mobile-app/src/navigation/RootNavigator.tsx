import AsyncStorage from '@react-native-async-storage/async-storage';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Clock from 'lucide-react-native/icons/clock';
import Heart from 'lucide-react-native/icons/heart';
import House from 'lucide-react-native/icons/house';
import User from 'lucide-react-native/icons/user';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../auth/AuthContext';
import { SEEN_WELCOME_KEY } from '../constants';
import ChurchScreen from '../screens/auth/ChurchScreen';
import NameScreen from '../screens/auth/NameScreen';
import OtpScreen from '../screens/auth/OtpScreen';
import PhoneScreen from '../screens/auth/PhoneScreen';
import WelcomeScreen from '../screens/auth/WelcomeScreen';
import ConfirmScreen from '../screens/give/ConfirmScreen';
import GiveScreen from '../screens/give/GiveScreen';
import ResultScreen from '../screens/give/ResultScreen';
import WaitingScreen from '../screens/give/WaitingScreen';
import HistoryScreen from '../screens/records/HistoryScreen';
import ReceiptScreen from '../screens/records/ReceiptScreen';
import StatementScreen from '../screens/records/StatementScreen';
import HomeScreen from '../screens/HomeScreen';
import ProfileScreen from '../screens/ProfileScreen';
import { colors, fonts } from '../theme';
import type { RootParamList, TabParamList } from './types';

const Stack = createNativeStackNavigator<RootParamList>();
const Tab = createBottomTabNavigator<TabParamList>();


function Tabs() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 64 + insets.bottom,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: t('tabs.home'), tabBarIcon: ({ color, focused }) => <House color={color} size={24} strokeWidth={focused ? 2 : 1.8} /> }} />
      <Tab.Screen name="Give" component={GiveScreen} options={{ title: t('tabs.give'), tabBarIcon: ({ color, focused }) => <Heart color={color} size={24} strokeWidth={focused ? 2 : 1.8} /> }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ title: t('tabs.history'), tabBarIcon: ({ color, focused }) => <Clock color={color} size={24} strokeWidth={focused ? 2 : 1.8} /> }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t('tabs.profile'), tabBarIcon: ({ color, focused }) => <User color={color} size={24} strokeWidth={focused ? 2 : 1.8} /> }} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { status, profile, needsSetup } = useAuth();
  const [seenWelcome, setSeenWelcome] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(SEEN_WELCOME_KEY).then((v) => setSeenWelcome(v === 'true')).catch(() => setSeenWelcome(false));
  }, []);

  if (status === 'loading' || seenWelcome === null) return null;

  const nameMissing = !profile?.first_name || !profile?.last_name;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      {status === 'signedOut' ? (
        <Stack.Group>
          {!seenWelcome && <Stack.Screen name="Welcome" component={WelcomeScreen} />}
          <Stack.Screen name="Phone" component={PhoneScreen} />
          <Stack.Screen name="Otp" component={OtpScreen} />
        </Stack.Group>
      ) : needsSetup ? (
        <Stack.Group>
          {nameMissing && <Stack.Screen name="SetupName" component={NameScreen} />}
          <Stack.Screen name="SetupChurch" component={ChurchScreen} />
        </Stack.Group>
      ) : (
        <Stack.Group>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="Confirm" component={ConfirmScreen} />
          <Stack.Screen name="Waiting" component={WaitingScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="Result" component={ResultScreen} options={{ gestureEnabled: false }} />
          <Stack.Screen name="Receipt" component={ReceiptScreen} />
          <Stack.Screen name="Statement" component={StatementScreen} />
          <Stack.Screen name="EditName" component={NameScreen} />
          <Stack.Screen name="ChangeChurch" component={ChurchScreen} />
        </Stack.Group>
      )}
    </Stack.Navigator>
  );
}
