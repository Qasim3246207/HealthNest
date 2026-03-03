import { colors, Fonts } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import NotificationService from "@/services/NotificationService";
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface NotificationIconWithBadgeProps {
  color?: string;
  onPress?: () => void;
}

const NotificationIconWithBadge: React.FC<NotificationIconWithBadgeProps> = ({
  color = colors.white,
  onPress,
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuthContext();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = NotificationService.listenToNotifications(
      user.uid,
      (notifications) => {
        const count = notifications.filter((n) => !n.read).length;
        setUnreadCount(count);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const handlePress = () => {
    if (onPress) {
      onPress();
      return;
    }

    // Detect current module from pathname and navigate within same module
    if (pathname.includes("(nurse)")) {
      router.push("/(nurse)/notifications");
    } else if (pathname.includes("(delivery)")) {
      router.push("/(delivery)/notifications");
    } else if (pathname.includes("(lab)")) {
      router.push("/(lab)/notifications");
    } else {
      router.push("/(protected)/notifications");
    }
  };

  return (
    <TouchableOpacity onPress={handlePress} style={styles.container}>
      <Ionicons name="notifications-outline" size={24} color={color} />
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {unreadCount > 9 ? "9+" : unreadCount}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    position: "relative",
    padding: 4,
  },
  badge: {
    position: "absolute",
    top: 0,
    right: 0,
    backgroundColor: "#FF3B30",
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: colors.white, // Or transparent if background varies? White looks good on colored headers if border.
  },
  badgeText: {
    color: colors.white,
    fontSize: 9,
    fontFamily: Fonts.bold,
  },
});

export default NotificationIconWithBadge;
