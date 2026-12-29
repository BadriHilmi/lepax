// App.js
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AppLoader from "./components/ui/AppLoader";
import { DialogProvider } from "./context/DialogContext";
import { C } from "./constants/theme";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Syne_700Bold } from "@expo-google-fonts/syne";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import OfflineBar from "./components/ui/OfflineBar";
import AppNavigator from "./navigation/AppNavigator";

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    "Syne-Bold": Syne_700Bold,
    "PlusJakartaSans-Regular": PlusJakartaSans_400Regular,
    "PlusJakartaSans-Medium": PlusJakartaSans_500Medium,
    "PlusJakartaSans-SemiBold": PlusJakartaSans_600SemiBold,
    "PlusJakartaSans-Bold": PlusJakartaSans_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: C.bg,
        }}
      >
        <AppLoader size="large" accessibilityLabel="Starting Lepax" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ToastProvider>
        <DialogProvider>
          <AuthProvider>
            <StatusBar style="dark" />
            <View style={{ flex: 1 }}>
              <AppNavigator />
            </View>
            <OfflineBar />
          </AuthProvider>
        </DialogProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
