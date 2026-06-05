import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';

export type UserTabParamList = {
  Home: undefined;
  Report: undefined;
  Notifications: undefined;
  MyTaps: undefined;
  BuyWater: undefined;
  ShareWater: undefined;
};

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  User: undefined;
  TabsHome: undefined;
  Profile: undefined;
};

export type UserTabNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<UserTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;


