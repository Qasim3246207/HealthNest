import CustomTabBar from "@/component/CustomTabBar";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import LabTestService from "@/services/LabTestService";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React, { useEffect, useState } from "react";

export default function LabTabsLayout() {
  const { user } = useAuthContext();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = LabTestService.listenToLabTestRequests(
      user.uid,
      (data) => {
        const pCount = data.filter((d) => d.status === "pending").length;
        setPendingCount(pCount);
      },
    );
    return () => unsubscribe();
  }, [user]);

  // Tab configuration for custom tab bar
  const tabs = [
    {
      name: "index",
      label: "Home",
      icon: "home-outline" as const,
      iconFilled: "home" as const,
    },
    {
      name: "test-requests",
      label: "Requests",
      icon: "flask-outline" as const,
      iconFilled: "flask" as const,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      name: "lab-chats",
      label: "Chats",
      icon: "chatbubble-ellipses-outline" as const,
      iconFilled: "chatbubble-ellipses" as const,
    },
    {
      name: "reports",
      label: "Reports",
      icon: "document-text-outline" as const,
      iconFilled: "document-text" as const,
    },
    {
      name: "profile",
      label: "Profile",
      icon: "person-outline" as const,
      iconFilled: "person" as const,
    },
  ];

  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} tabs={tabs} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen
        name="test-requests"
        options={{
          title: "Requests",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="flask-outline" size={size} color={color} />
          ),
          tabBarBadge: pendingCount > 0 ? pendingCount : undefined,
        }}
      />
      <Tabs.Screen name="lab-chats" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
