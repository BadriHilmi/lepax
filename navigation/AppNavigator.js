// navigation/AppNavigator.js
import { Fragment } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { View, Pressable } from "react-native";
import AppLoader from "../components/ui/AppLoader";
import { useAuth } from "../context/AuthContext";
import { C, Typography } from "../constants/theme";
import {
  House,
  Zap,
  Plus,
  CalendarDays,
  CircleUserRound,
} from "lucide-react-native";
import { PlansProvider } from "../context/PlansContext";
import { useChatPreviews } from "../context/ChatPreviewContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AuthScreen from "../screens/AuthScreen";
import HomeScreen, { MyPlansScreen } from "../screens/HomeScreen";
import FreeNowScreen from "../screens/FreeNowScreen";
import ProfileScreen from "../screens/ProfileScreen";
import PlanDetailScreen from "../screens/PlanDetailScreen";
import CreatePlanScreen from "../screens/CreatePlanScreen";
import AddFriendScreen from "../screens/AddFriendScreen";
import FriendRequestsScreen from "../screens/FriendRequestsScreen";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const tabs = [
  ["Home", "Home", House, HomeScreen],
  ["FreeNow", "Free now", Zap, FreeNowScreen],
  ["Create", "Create", Plus, EmptyTab],
  ["MyPlans", "My plans", CalendarDays, MyPlansScreen],
  ["Profile", "Profile", CircleUserRound, ProfileScreen],
];

function EmptyTab() {
  return null;
}

function MainTabs({ navigation }) {
  const insets = useSafeAreaInsets();
  const { unread } = useChatPreviews();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: C.ink,
          borderTopWidth: 0,
          height: 66 + insets.bottom,
          paddingTop: 7,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        tabBarLabelPosition: "below-icon",
        tabBarActiveTintColor: C.aqua,
        tabBarInactiveTintColor: C.sand,
        tabBarLabelStyle: { fontSize: 11, fontWeight: Typography.semibold },
      }}
    >
      {tabs.map(([name, label, Icon, Screen]) => (
        <Tab.Screen
          key={name}
          name={name}
          component={Screen}
          options={{
            tabBarLabel: label,
            tabBarIcon: ({ color }) => <Icon color={color} size={22} />,
            ...(name === "MyPlans" &&
              unread.length > 0 && {
                tabBarBadge: unread.length > 99 ? "99+" : unread.length,
                tabBarBadgeStyle: { backgroundColor: C.sun, color: C.ink },
                tabBarAccessibilityLabel:
                  "My plans, " + unread.length + " unread chats",
              }),
            ...(name === "Create" && {
              tabBarButton: () => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Create plan"
                  onPress={() => navigation.navigate("CreatePlan")}
                  style={({ pressed }) => ({
                    alignSelf: "center",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 54,
                    height: 54,
                    borderRadius: 18,
                    backgroundColor: pressed ? C.sun : C.accent,
                    borderColor: C.ink,
                    borderWidth: 3,
                    marginTop: -12,
                    transform: [{ rotate: "-5deg" }],
                  })}
                >
                  <Plus size={30} strokeWidth={3} color={C.surface} />
                </Pressable>
              ),
            }),
          }}
        />
      ))}
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, profile, profileError, loading } = useAuth();
  if (loading)
    return (
      <View
        style={{ flex: 1, backgroundColor: C.bg, justifyContent: "center" }}
      >
        <AppLoader size="large" label="Opening Lepax…" />
      </View>
    );

  const Provider =
    user && profile?.username?.trim() && !profileError
      ? PlansProvider
      : Fragment;
  return (
    <NavigationContainer>
      <Provider>
        <Stack.Navigator
          screenOptions={{ headerShown: false, animation: "slide_from_right" }}
        >
          {user && profile?.username?.trim() && !profileError ? (
            <>
              <Stack.Screen name="Main" component={MainTabs} />
              <Stack.Screen name="PlanDetail" component={PlanDetailScreen} />
              <Stack.Screen name="CreatePlan" component={CreatePlanScreen} />
              <Stack.Screen name="AddFriend" component={AddFriendScreen} />
              {__DEV__ && (
                <Stack.Screen
                  name="FeedbackPreview"
                  getComponent={() =>
                    require("../screens/FeedbackPreviewScreen").default
                  }
                />
              )}
              <Stack.Screen
                name="FriendRequests"
                component={FriendRequestsScreen}
              />
            </>
          ) : (
            <Stack.Screen
              key={user?.uid ?? "guest"}
              name="Auth"
              component={AuthScreen}
            />
          )}
        </Stack.Navigator>
      </Provider>
    </NavigationContainer>
  );
}
