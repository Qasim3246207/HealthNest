import ChatListComponent from "@/component/ChatListComponent";
import LoadingScreen from "@/component/LoadingScreen";
import { colors } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import ChatService from "@/services/ChatService";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface DeliveryPersonChat {
  id: string;
  name: string;
  avatar?: string;
  lastMessage: string;
  time: string;
  unread?: number;
  online?: boolean;
  type: "person" | "ai";
}

const MedicineDeliveryChats = () => {
  const { user } = useAuthContext();
  const [deliveryPersons, setDeliveryPersons] = useState<DeliveryPersonChat[]>(
    [],
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const unsubscribe = ChatService.listenToConversations(
      user.uid,
      (convs) => {
        const formattedConvs: DeliveryPersonChat[] = convs.map((conv) => ({
          id: conv.id,
          name: conv.deliveryPersonName || "Delivery Partner",
          avatar:
            conv.deliveryPersonAvatar ||
            "https://ui-avatars.com/api/?name=" +
              encodeURIComponent(conv.deliveryPersonName || "D P") +
              "&background=random",
          lastMessage: conv.lastMessage || "Start a conversation",
          time: conv.lastMessageTime
            ? formatTime(conv.lastMessageTime.toDate())
            : "",
          unread: (conv as any).patientUnreadCount || 0,
          online: false,
          type: "person" as const,
        }));
        setDeliveryPersons(formattedConvs);
        setLoading(false);
      },
      false,
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const formatTime = (date: Date): string => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const dayDiff = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (dayDiff === 0) {
      return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else if (dayDiff === 1) {
      return "Yesterday";
    } else if (dayDiff < 7) {
      return date.toLocaleDateString([], { weekday: "short" });
    } else {
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }
  };

  const handleChatPress = (person: DeliveryPersonChat) => {
    router.push({
      pathname: "/(protected)/delivery-chat-detail",
      params: {
        personId: person.id.split("_")[1] || person.id, // Extract ID
        personName: person.name,
        personAvatar: person.avatar || "",
        useTora: "false",
      },
    });
  };

  const handleAIChatPress = () => {
    router.push({
      pathname: "/(protected)/delivery-chat-detail",
      params: {
        personId: "tora",
        personName: "Tora AI",
        useTora: "true",
      },
    });
  };

  if (loading) {
    return (
      <LoadingScreen
        icon="chatbubble-ellipses"
        message="Loading your chats..."
      />
    );
  }

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container}>
      <ChatListComponent
        users={deliveryPersons}
        onChatPress={handleChatPress}
        title="Delivery Partners"
        showAIOption={true}
        onAIChatPress={handleAIChatPress}
        aiTitle="Chat with Tora AI for Delivery Support"
      />
    </SafeAreaView>
  );
};

export default MedicineDeliveryChats;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
});
