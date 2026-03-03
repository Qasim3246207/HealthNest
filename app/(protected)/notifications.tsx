import NotificationScreenContent from "@/component/NotificationScreenContent";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import React from "react";
import { View } from "react-native";

const NotificationsScreen = () => {
  const { user } = useAuthContext();
  if (!user) return <View style={{ flex: 1 }} />;
  return <NotificationScreenContent userId={user.uid} />;
};

export default NotificationsScreen;
