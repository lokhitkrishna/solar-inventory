import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoadingView, Screen } from '../components';
import { useAuth } from '../context/AuthContext';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { BuildingOverviewScreen } from '../screens/buildings/BuildingOverviewScreen';
import { PlanHistoryScreen } from '../screens/buildings/PlanHistoryScreen';
import { PlannedInstallationScreen } from '../screens/buildings/PlannedInstallationScreen';
import { SiteDetailScreen } from '../screens/buildings/SiteDetailScreen';
import { HomeScreen } from '../screens/dashboard/HomeScreen';
import { VisitPhotosScreen } from '../screens/photos/VisitPhotosScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { SyncQueueScreen } from '../screens/profile/SyncQueueScreen';
import { UsersScreen } from '../screens/profile/UsersScreen';
import { ReportsScreen } from '../screens/reports/ReportsScreen';
import { SiteListScreen } from '../screens/sites/SiteListScreen';
import { ActualProgressScreen } from '../screens/visits/ActualProgressScreen';
import { VisitSummaryScreen } from '../screens/visits/VisitSummaryScreen';
import { VisitsScreen } from '../screens/visits/VisitsScreen';
import { colors } from '../theme';
import {
  AuthStackParamList,
  ProfileStackParamList,
  RootTabParamList,
  SitesStackParamList,
  VisitsStackParamList,
} from '../types/navigation';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const SitesStack = createNativeStackNavigator<SitesStackParamList>();
const VisitsStack = createNativeStackNavigator<VisitsStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const Tab = createBottomTabNavigator<RootTabParamList>();

function SitesNavigator() {
  return (
    <SitesStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
      }}
    >
      <SitesStack.Screen
        name="SiteList"
        component={SiteListScreen}
        options={{ title: 'Sites' }}
      />
      <SitesStack.Screen
        name="SiteDetail"
        component={SiteDetailScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Site Details' })}
      />
      <SitesStack.Screen
        name="BuildingOverview"
        component={BuildingOverviewScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Building Overview' })}
      />
      <SitesStack.Screen
        name="PlannedInstallation"
        component={PlannedInstallationScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Planned Installation' })}
      />
      <SitesStack.Screen
        name="PlanHistory"
        component={PlanHistoryScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Plan History' })}
      />
      <SitesStack.Screen
        name="ActualProgress"
        component={ActualProgressScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Actual Progress' })}
      />
      <SitesStack.Screen
        name="VisitSummary"
        component={VisitSummaryScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Visit Summary' })}
      />
      <SitesStack.Screen
        name="VisitPhotos"
        component={VisitPhotosScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Visit Photos' })}
      />
    </SitesStack.Navigator>
  );
}

function VisitsNavigator() {
  return (
    <VisitsStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
      }}
    >
      <VisitsStack.Screen
        name="VisitsList"
        component={VisitsScreen}
        options={{ title: 'Visits' }}
      />
      <VisitsStack.Screen
        name="ActualProgress"
        component={ActualProgressScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Actual Progress' })}
      />
      <VisitsStack.Screen
        name="VisitSummary"
        component={VisitSummaryScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Visit Summary' })}
      />
      <VisitsStack.Screen
        name="VisitPhotos"
        component={VisitPhotosScreen}
        options={({ route }) => ({ title: route.params.title ?? 'Visit Photos' })}
      />
    </VisitsStack.Navigator>
  );
}

function ProfileNavigator() {
  return (
    <ProfileStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
      }}
    >
      <ProfileStack.Screen
        name="ProfileHome"
        component={ProfileScreen}
        options={{ title: 'Profile' }}
      />
      <ProfileStack.Screen
        name="Users"
        component={UsersScreen}
        options={{ title: 'Manage Users' }}
      />
      <ProfileStack.Screen
        name="Reports"
        component={ReportsScreen}
        options={{ title: 'Reports' }}
      />
      <ProfileStack.Screen
        name="SyncQueue"
        component={SyncQueueScreen}
        options={{ title: 'Sync Queue' }}
      />
    </ProfileStack.Navigator>
  );
}

function AppTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          minHeight: 60,
          paddingBottom: 6,
        },
        tabBarItemStyle: {
          minHeight: 48,
        },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen
        name="Sites"
        component={SitesNavigator}
        options={{ headerShown: false }}
      />
      <Tab.Screen
        name="Visits"
        component={VisitsNavigator}
        options={{ headerShown: false }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileNavigator}
        options={{ headerShown: false }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingView message="Restoring session..." />
      </Screen>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <AuthStack.Navigator screenOptions={{ headerShown: false }}>
        <AuthStack.Screen name="Login" component={LoginScreen} />
      </AuthStack.Navigator>
    );
  }

  return <AppTabs />;
}
