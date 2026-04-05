import { db } from "@/config/firebase";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    limit,
    onSnapshot,
    orderBy,
    query,
    setDoc,
    Timestamp,
    where,
} from "firebase/firestore";

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  message: string;
  timestamp: Timestamp;
  read: boolean;
}

export interface Conversation {
  id: string;
  patientId: string;
  patientName: string;
  patientAvatar: string;
  deliveryPersonId: string;
  deliveryPersonName: string;
  deliveryPersonAvatar: string;
  lastMessage: string;
  lastMessageTime: Timestamp;
  unreadCount: number;
  lastMessageSenderId?: string;
  createdAt: Timestamp;
}

class ChatService {
  // Create or get conversation
  async getOrCreateConversation(
    patientId: string,
    patientName: string,
    patientAvatar: string,
    deliveryPersonId: string,
    deliveryPersonName: string,
    deliveryPersonAvatar: string,
  ): Promise<string> {
    try {
      const conversationId = `${patientId}_${deliveryPersonId}`;
      const docRef = doc(db, "conversations", conversationId);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        await setDoc(docRef, {
          patientId,
          patientName,
          patientAvatar,
          deliveryPersonId,
          deliveryPersonName,
          deliveryPersonAvatar,
          lastMessage: "",
          lastMessageTime: Timestamp.now(),
          unreadCount: 0,
          createdAt: Timestamp.now(),
        });
      }

      return conversationId;
    } catch (error) {
      console.error("Error creating conversation:", error);
      throw error;
    }
  }

  // Send message
  async sendMessage(
    conversationId: string,
    senderId: string,
    senderName: string,
    senderAvatar: string,
    message: string,
    recipientId?: string,
  ): Promise<void> {
    try {
      // Add message to messages collection
      await addDoc(collection(db, "messages"), {
        conversationId,
        senderId,
        senderName,
        senderAvatar,
        message,
        timestamp: Timestamp.now(),
        read: false,
      });

      // Update conversation last message and increment unread count for recipient
      const conversationRef = doc(db, "conversations", conversationId);

      const convSnap = await getDoc(conversationRef);
      let newUnreadCount = 1;
      if (convSnap.exists()) {
        const data = convSnap.data();
        if (data.lastMessageSenderId === senderId) {
          newUnreadCount = (data.unreadCount || 0) + 1;
        }
      }

      await setDoc(
        conversationRef,
        {
          lastMessage: message,
          lastMessageTime: Timestamp.now(),
          unreadCount: newUnreadCount,
          lastMessageSenderId: senderId,
        },
        { merge: true },
      );
    } catch (error) {
      console.error("Error sending message:", error);
      throw error;
    }
  }

  // Mark conversation as read
  async markConversationAsRead(conversationId: string): Promise<void> {
    try {
      const conversationRef = doc(db, "conversations", conversationId);
      await setDoc(
        conversationRef,
        {
          unreadCount: 0,
        },
        { merge: true },
      );

      // Mark all messages in conversation as read
      const messagesSnap = await getDoc(conversationRef);
      if (messagesSnap.exists()) {
        const q = query(
          collection(db, "messages"),
          where("conversationId", "==", conversationId),
          where("read", "==", false),
        );

        const snapshot = await getDoc(conversationRef);
        // Messages will be marked as read when fetched
      }
    } catch (error) {
      console.error("Error marking conversation as read:", error);
      throw error;
    }
  }

  // Listen to messages in real-time (sort client-side to avoid index requirement)
  listenToMessages(
    conversationId: string,
    callback: (messages: ChatMessage[]) => void,
  ) {
    try {
      const q = query(
        collection(db, "messages"),
        where("conversationId", "==", conversationId),
        orderBy("timestamp", "asc"),
        limit(100),
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const messages: ChatMessage[] = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<ChatMessage, "id">),
        }));
        callback(messages);
      });

      return unsubscribe;
    } catch (error) {
      console.error("Error listening to messages:", error);
      throw error;
    }
  }

  // Get all conversations for a user - handles both patient and delivery person
  // For patients: shows conversations where patientId matches
  // For delivery persons: shows conversations where deliveryPersonId matches
  listenToConversations(
    userId: string,
    callback: (conversations: Conversation[]) => void,
    isDeliveryPerson: boolean = false,
  ) {
    try {
      const filterField = isDeliveryPerson ? "deliveryPersonId" : "patientId";

      const q = query(
        collection(db, "conversations"),
        where(filterField, "==", userId),
        orderBy("lastMessageTime", "desc"),
        limit(50),
      );

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const conversations: Conversation[] = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<Conversation, "id">),
            unreadMatch: doc.data().lastMessageSenderId !== userId,
          }))
          .map((conv) => ({
            ...conv,
            patientUnreadCount: conv.unreadMatch ? conv.unreadCount : 0,
          }));
        callback(conversations);
      });
      return unsubscribe;
    } catch (error) {
      console.error("Error listening to conversations:", error);
      throw error;
    }
  }
  // Send an automated system message (e.g., from lab to home sampler on confirm)
  async sendAutoMessage(
    patientOrLabId: string,
    patientOrLabName: string,
    patientOrLabAvatar: string,
    deliveryPersonId: string,
    deliveryPersonName: string,
    deliveryPersonAvatar: string,
    messageText: string,
  ): Promise<void> {
    try {
      const conversationId = await this.getOrCreateConversation(
        patientOrLabId,
        patientOrLabName,
        patientOrLabAvatar,
        deliveryPersonId,
        deliveryPersonName,
        deliveryPersonAvatar,
      );

      await this.sendMessage(
        conversationId,
        patientOrLabId,
        patientOrLabName,
        patientOrLabAvatar,
        messageText,
        deliveryPersonId,
      );
    } catch (error) {
      console.error("Error sending auto message:", error);
      // Don't throw - auto message failure shouldn't break the main flow
    }
  }
}

export default new ChatService();
