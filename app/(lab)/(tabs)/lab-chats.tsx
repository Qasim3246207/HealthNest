import ChatListComponent from "@/component/ChatListComponent";
import LoadingScreen from "@/component/LoadingScreen";
import { colors } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import ChatService, { Conversation } from "@/services/ChatService";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface SamplerChat {
  id: string;
  name: string;
  avatar?: string;
  lastMessage: string;
  time: string;
  unread?: number;
  online?: boolean;
  type: "person" | "ai";
  samplerId: string;
}

const LabChats = () => {
  const { user } = useAuthContext();
  const [conversations, setConversations] = useState<SamplerChat[]>([]);
  const [loading, setLoading] = useState(true);

  // Listen to lab's sampler conversations
  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const unsubscribe = ChatService.listenToConversations(
      user.uid,
      (convs: Conversation[]) => {
        const formattedConvs: SamplerChat[] = convs.map((conv) => ({
          id: conv.id,
          name: conv.deliveryPersonName || "Home Sampler",
          samplerId: conv.deliveryPersonId || "",
          avatar:
            conv.deliveryPersonAvatar ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(conv.deliveryPersonName || "D P")}&background=random`,
          lastMessage: conv.lastMessage || "Start a conversation",
          time: conv.lastMessageTime
            ? formatTime(conv.lastMessageTime.toDate())
            : "",
          unread:
            conv.unreadCount > 0 && conv.lastMessageSenderId !== user.uid
              ? conv.unreadCount
              : 0,
          online: false,
          type: "person" as const,
        }));
        setConversations(formattedConvs);
        setLoading(false);
      },
      false, // false here means we want conversations where we are the "patientId" (sender)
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

  const handleChatPress = (chat: SamplerChat) => {
    router.push({
      pathname: "/(protected)/delivery-chat-detail",
      params: {
        deliveryId: chat.samplerId,
        deliveryName: chat.name,
        deliveryAvatar: chat.avatar || "",
      },
    });
  };

  if (loading) {
    return <LoadingScreen message="Loading chats..." />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <ChatListComponent
        users={conversations}
        onChatPress={handleChatPress as any}
        title="Sampler Chats"
        showAIOption={false}
      />
    </SafeAreaView>
  );
};

export default LabChats;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
});
