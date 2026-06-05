import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WelcomeScreen } from '../screens/auth/WelcomeScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { DashboardScreen } from '../screens/user/DashboardScreen';
import { NotificationsScreen } from '../screens/user/NotificationsScreen';
import { MyTapsScreen } from '../screens/user/MyTapsScreen';
import { BuyWaterScreen } from '../screens/user/BuyWaterScreen';
import { ShareWaterScreen } from '../screens/user/ShareWaterScreen';
import { WaterStatisticsScreen } from '../screens/user/WaterStatisticsScreen';
import { ProfileScreen } from '../screens/user/ProfileScreen';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { colors, spacing, borderRadius } from '../constants/theme';
import type {
  RootStackParamList,
  UserTabParamList,
  AuthStackParamList,
} from './types';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tab = createBottomTabNavigator<UserTabParamList>();

const tabIcons: Record<keyof UserTabParamList, keyof typeof Ionicons.glyphMap> = {
  Home: 'home',
  Report: 'stats-chart',
  Notifications: 'notifications',
  MyTaps: 'hardware-chip',
  BuyWater: 'water',
  ShareWater: 'share',
};

export function AuthNavigator() {
  return (
    <NavigationContainer>
      <AuthStack.Navigator
        initialRouteName="Welcome"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
        <AuthStack.Screen name="Login" component={LoginScreen} />
        <AuthStack.Screen name="Register" component={RegisterScreen} />
      </AuthStack.Navigator>
    </NavigationContainer>
  );
}

function UserTabs() {
  const { t } = useTranslation();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color, size }) => {
          const iconName = tabIcons[route.name as keyof UserTabParamList];
          const name = focused ? iconName : (`${String(iconName)}-outline` as any);
          return <Ionicons name={name} size={size} color={color} />;
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          elevation: 8,
          boxShadow: '0px -2px 12px rgba(13, 148, 136, 0.08)',
          height: 60,
          paddingBottom: 8,
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      })}
    >
      <Tab.Screen name="Home" component={DashboardScreen} options={{ tabBarLabel: t('tabHome') }} />
      <Tab.Screen name="MyTaps" component={MyTapsScreen} options={{ tabBarLabel: t('tabMyTaps') }} />
      <Tab.Screen name="Report" component={WaterStatisticsScreen} options={{ tabBarLabel: t('tabReport') }} />
      <Tab.Screen name="BuyWater" component={BuyWaterScreen} options={{ tabBarLabel: t('tabBuyWater') }} />
      <Tab.Screen name="ShareWater" component={ShareWaterScreen} options={{ tabBarLabel: t('tabShare') }} />
      <Tab.Screen name="Notifications" component={NotificationsScreen} options={{ tabBarLabel: t('tabAlerts') }} />
    </Tab.Navigator>
  );
}

function HeaderProfile({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <TouchableOpacity onPress={onPress} style={styles.profileButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" activeOpacity={0.8}>
      <Ionicons name="person-circle" size={18} color="#fff" />
      <Text style={styles.profileButtonText}>{t('myProfile')}</Text>
    </TouchableOpacity>
  );
}

function UserTabsWrapper() {
  const [showProfile, setShowProfile] = useState(false);

  return (
    <View style={styles.userRoot}>
      <LinearGradient
        colors={[colors.primaryDark, colors.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.userHeader}
      >
        <View style={styles.userHeaderLeft}>
          <View style={styles.headerIconSmall}>
            <Ionicons name="water" size={16} color="#fff" />
          </View>
          <View>
            <Text style={styles.userHeaderTitle}>IVOMO</Text>
            <Text style={styles.userHeaderSub}>Application</Text>
          </View>
        </View>
        <View style={styles.userHeaderRight}>
          <LanguageSwitcher />
          <HeaderProfile onPress={() => setShowProfile(true)} />
        </View>
      </LinearGradient>
      <View style={{ flex: 1 }}>
        <UserTabs />
      </View>
      <Modal visible={showProfile} animationType="slide" onRequestClose={() => setShowProfile(false)}>
        <ProfileScreen onClose={() => setShowProfile(false)} />
      </Modal>
    </View>
  );
}

function UserApp() {
  return (
    <RootStack.Navigator screenOptions={{ headerShown: false }}>
      <RootStack.Screen name="TabsHome" component={UserTabsWrapper} />
    </RootStack.Navigator>
  );
}

export function AppNavigator() {
  return (
    <NavigationContainer>
      <UserApp />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  loader: {
    marginTop: spacing.md,
  },
  loadingText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    marginTop: spacing.sm,
  },
  profileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  signOutButton: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  profileButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  headerIconSmall: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  userRoot: { flex: 1 },
  userHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 40,
    paddingBottom: 8,
    paddingHorizontal: 14,
    zIndex: 10,
  },
  userHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    marginRight: 10,
  },
  userHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  userHeaderTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  userHeaderSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.5,
    marginTop: -1,
  },
});
