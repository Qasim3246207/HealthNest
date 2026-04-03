import { ToastProvider } from "@/component/Toast/ToastProvider";
import LoadingScreen from "@/component/LoadingScreen";
import { AuthProvider, useAuthContext } from "@/hooks/useFirebaseAuth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

const PENDING_USER_KEY = "@healthnest_pending_user";
const VERIFICATION_COMPLETE_KEY = "@healthnest_verification_complete";

export default function RootLayout() {
  console.log("RootLayout is rendering!!");
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ToastProvider>
        <AuthProvider>
          <InnerLayout />
        </AuthProvider>
      </ToastProvider>
    </GestureHandlerRootView>
  );
}

function InnerLayout() {
  const [fontsLoaded] = useFonts({
    "Poppins-Regular": require("../assets/fonts/Poppins-Regular.ttf"),
    "Poppins-Medium": require("../assets/fonts/Poppins-Medium.ttf"),
    "Poppins-SemiBold": require("../assets/fonts/Poppins-SemiBold.ttf"),
    "Poppins-Bold": require("../assets/fonts/Poppins-Bold.ttf"),
  });

  const { user, isLoading } = useAuthContext();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();
  const [hasPendingUser, setHasPendingUser] = useState<boolean | null>(null);

  // Track if we've already navigated to prevent loops
  const hasNavigatedRef = useRef(false);
  const lastNavigationRef = useRef<string>("");

  const role = (() => {
    const rawRole = (user?.role || "user").toString().trim();
    const roleMap: Record<string, string> = {
      admin: "admin",
      Admin: "admin",
      user: "user",
      User: "user",
      nurse: "nurse",
      Nurse: "nurse",
      lab: "lab",
      Lab: "lab",
      delivery: "delivery",
      Delivery: "delivery",
      "Medicine Delivery": "delivery",
      "Medicine delivery": "delivery",
      "Delivery Boy": "delivery",
      "Delivery boy": "delivery",
      home_sampling: "home_sampling",
      "Home Sampling": "home_sampling",
      "Home sampling": "home_sampling",
    };
    return roleMap[rawRole] || rawRole.toLowerCase();
  })();

  // State to differentiate between email verification and password reset
  const [pendingUserType, setPendingUserType] = useState<
    "none" | "verification" | "passwordReset" | null
  >(null);

  // Track if verification was just completed to prevent redirect loop
  const [verificationJustCompleted, setVerificationJustCompleted] =
    useState(false);

  // Check for pending user (during email verification or password reset)
  useEffect(() => {
    const checkPendingUser = async () => {
      // Check if verification was just completed - skip redirect to otp-screen
      const verificationComplete = await AsyncStorage.getItem(
        VERIFICATION_COMPLETE_KEY,
      );
      if (verificationComplete) {
        // Clear the flag after reading
        await AsyncStorage.removeItem(VERIFICATION_COMPLETE_KEY);
        setVerificationJustCompleted(true);
        setPendingUserType("none");
        setHasPendingUser(false);
        return;
      }

      const pendingUserStr = await AsyncStorage.getItem(PENDING_USER_KEY);
      if (!pendingUserStr) {
        setPendingUserType("none");
        setHasPendingUser(false);
        return;
      }

      try {
        const pendingUser = JSON.parse(pendingUserStr);

        // Check if pending user data is expired (older than 10 minutes)
        if (pendingUser.createdAt) {
          const createdAt = new Date(pendingUser.createdAt);
          const now = new Date();
          const diffMinutes =
            (now.getTime() - createdAt.getTime()) / (1000 * 60);

          if (diffMinutes > 10) {
            // Expired - clear the data
            console.log("Pending user data expired, clearing...");
            await AsyncStorage.removeItem(PENDING_USER_KEY);
            await AsyncStorage.removeItem("@healthnest_otp");
            setPendingUserType("none");
            setHasPendingUser(false);
            return;
          }
        }

        if (pendingUser.isPasswordReset) {
          setPendingUserType("passwordReset");
          setHasPendingUser(true);
        } else {
          setPendingUserType("verification");
          setHasPendingUser(true);
        }
      } catch {
        // Invalid JSON - clear the data
        await AsyncStorage.removeItem(PENDING_USER_KEY);
        setPendingUserType("none");
        setHasPendingUser(false);
      }
    };
    checkPendingUser();

    // Periodic check to detect changes - increased to 1 second
    const interval = setInterval(checkPendingUser, 1000);
    return () => clearInterval(interval);
  }, []);

  // Reset navigation ref when user changes
  useEffect(() => {
    hasNavigatedRef.current = false;
    lastNavigationRef.current = "";
  }, [user?.uid, user?.profileCompleted]);

  // Safe navigation helper
  const safeNavigate = useCallback(
    (route: string) => {
      // Prevent duplicate navigations
      if (lastNavigationRef.current === route) {
        return;
      }
      lastNavigationRef.current = route;

      // Use setTimeout to ensure navigation happens after current render cycle
      setTimeout(() => {
        router.replace(route as any);
      }, 0);
    },
    [router],
  );

  // Navigation logic
  useEffect(() => {
    console.log("[RootLayout] Checking navigation state", {
      profileCompleted: user?.profileCompleted,
      role: role,
      fontsLoaded,
      isLoading,
      hasPendingUser,
      pendingUserType,
      segments,
      navReady: !!rootNavigationState?.key,
    });

    // Wait for navigation state to be ready
    if (!rootNavigationState?.key) {
      console.log("[RootLayout] Navigation not ready yet...");
      return;
    }

    if (
      !fontsLoaded ||
      isLoading ||
      hasPendingUser === null ||
      pendingUserType === null
    ) {
      console.log("[RootLayout] Waiting for dependencies (auth/fonts)...");
      return;
    }

    const currentGroup = (segments as string[])[0] as string | undefined;
    const currentScreen = (
      (segments as string[]).length > 1 ? (segments as string[])[1] : undefined
    ) as string | undefined;
    const fullPath = segments.join("/");

    console.log("[RootLayout] Current Route:", {
      currentGroup,
      currentScreen,
      fullPath,
    });

    // User is NOT logged in
    if (!user) {
      // If verification was just completed, don't redirect to otp-screen
      if (verificationJustCompleted) {
        // Reset the flag after handling
        setVerificationJustCompleted(false);
        // Allow login screen to show
        if (currentGroup !== "(auth)") {
          safeNavigate("/(auth)");
        }
        return;
      }

      // If there's a pending user awaiting email verification, go to OTP screen
      // But don't redirect if we're on sign-up screen (user is still signing up)
      if (pendingUserType === "verification") {
        // Only redirect to OTP screen if not already there and not on sign-up
        if (currentScreen !== "otp-screen" && currentScreen !== "sign-up") {
          safeNavigate("/(auth)/otp-screen");
          return;
        }
        // If on sign-up or otp-screen, don't redirect anywhere
        return;
      }

      // If password reset flow, allow them to stay on reset-password screen
      if (
        pendingUserType === "passwordReset" &&
        currentScreen !== "reset-password"
      ) {
        // Don't force redirect - they might be on forgot-password navigating to reset-password
        if (currentScreen !== "forgot-password") {
          safeNavigate("/(auth)/reset-password");
          return;
        }
      }

      // If already in auth group, allow navigation within auth screens
      if (currentGroup === "(auth)") {
        return;
      }

      // Otherwise redirect to login
      safeNavigate("/(auth)");
      return;
    }

    const requiresApproval =
      role === "nurse" ||
      (role === "delivery" && user?.deliveryBoyType === "home_sampling");

    if (
      requiresApproval &&
      user?.profileCompleted &&
      user?.approvalStatus !== "approved"
    ) {
      if (currentGroup !== "(auth)") {
        safeNavigate("/(auth)");
      }
      return;
    }

    // User IS logged in - check if profile is completed (skip for admin)
    // Check both segment positions for additional-info (could be at different positions)
    const isOnAdditionalInfo =
      currentScreen === "additional-info" ||
      fullPath.includes("additional-info");

    if (role !== "admin" && !user.profileCompleted && !isOnAdditionalInfo) {
      // Redirect to additional info screen
      safeNavigate("/(protected)/additional-info");
      return;
    }

    // If profile is not completed, don't redirect to role-specific screens
    if (role !== "admin" && !user.profileCompleted) {
      return;
    }

    // User IS logged in and profile is completed - redirect based on role
    if (role === "admin" && currentGroup !== "(admin)") {
      safeNavigate("/(admin)/(dashboard)");
      return;
    }

    if (role === "nurse" && currentGroup !== "(nurse)") {
      safeNavigate("/(nurse)/(tabs)");
      return;
    }

    if (role === "delivery" && currentGroup !== "(delivery)") {
      safeNavigate("/(delivery)/(tabs)");
      return;
    }

    if (role === "home_sampling" && currentGroup !== "(delivery)") {
      safeNavigate("/(delivery)/(tabs)");
      return;
    }

    if (role === "lab" && currentGroup !== "(lab)") {
      safeNavigate("/(lab)/(tabs)");
      return;
    }

    if (role === "user" && currentGroup !== "(protected)") {
      safeNavigate("/(protected)/(tabs)");
      return;
    }

    if (
      role !== "admin" &&
      role !== "nurse" &&
      role !== "delivery" &&
      role !== "home_sampling" &&
      role !== "lab" &&
      role !== "user" &&
      currentGroup !== "(protected)"
    ) {
      safeNavigate("/(protected)/(tabs)");
      return;
    }
  }, [
    user,
    isLoading,
    fontsLoaded,
    segments,
    hasPendingUser,
    pendingUserType,
    role,
    rootNavigationState?.key,
    safeNavigate,
  ]);

  // Show loading while initializing
  if (
    !fontsLoaded ||
    isLoading ||
    hasPendingUser === null ||
    pendingUserType === null
  ) {
    return <LoadingScreen icon="heart" message="Preparing HealthNest..." color="#009963" />;
  }

  // Render all screen groups - navigation logic handles access
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(admin)" />
      <Stack.Screen name="(nurse)" />
      <Stack.Screen name="(delivery)" />
      <Stack.Screen name="(lab)" />
      <Stack.Screen name="(protected)" />
    </Stack>
  );
}
