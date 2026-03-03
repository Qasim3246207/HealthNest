import { colors, Fonts, sizes } from "@/constant/theme";
import NotificationService, {
    Notification,
} from "@/services/NotificationService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    LayoutAnimation,
    Modal,
    Platform,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    UIManager,
    View,
} from "react-native";
import * as Animatable from "react-native-animatable";
import Swipeable from "react-native-gesture-handler/Swipeable";
import { SafeAreaView } from "react-native-safe-area-context";

if (Platform.OS === "android") {
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

interface NotificationScreenContentProps {
  userId: string;
}

const getIconForType = (type: string) => {
  let iconName: keyof typeof Ionicons.glyphMap = "notifications";
  let iconColor = colors.primary;
  switch (type) {
    case "appointment":
      iconName = "calendar";
      iconColor = "#FF9800";
      break;
    case "message":
      iconName = "chatbubble";
      iconColor = "#2196F3";
      break;
    case "order":
      iconName = "medkit";
      iconColor = "#4CAF50";
      break;
    case "complaint":
      iconName = "chatbox-ellipses";
      iconColor = "#F44336";
      break;
    case "status":
      iconName = "checkmark-circle";
      iconColor = "#9C27B0";
      break;
  }
  return { iconName, iconColor };
};

const getTypeLabel = (type: string) => {
  switch (type) {
    case "appointment":
      return "Appointment";
    case "message":
      return "Message";
    case "order":
      return "Order Update";
    case "complaint":
      return "Complaint";
    case "status":
      return "Status Update";
    default:
      return "Notification";
  }
};

const NotificationScreenContent: React.FC<NotificationScreenContentProps> = ({
  userId,
}) => {
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedNotification, setSelectedNotification] =
    useState<Notification | null>(null);

  useEffect(() => {
    if (!userId) return;
    const unsubscribe = NotificationService.listenToNotifications(
      userId,
      (data) => {
        setNotifications(data);
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [userId]);

  const handleDelete = async (id: string) => {
    try {
      await NotificationService.deleteNotification(id);
    } catch (error) {
      console.error("Failed to delete notification", error);
    }
  };

  const handleClearAll = async () => {
    try {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      await NotificationService.clearAllNotifications(userId);
    } catch (error) {
      console.error("Failed to clear notifications", error);
    }
  };

  const handleItemPress = async (item: Notification) => {
    // Mark as read
    if (!item.read) {
      try {
        await NotificationService.markAsRead(item.id);
      } catch (error) {
        console.error("Error marking notification as read:", error);
      }
    }
    // Show detail modal instead of navigating to another module
    setSelectedNotification(item);
  };

  const renderRightActions = (_progress: any, _dragX: any, id: string) => (
    <TouchableOpacity
      style={styles.deleteAction}
      onPress={() => handleDelete(id)}
    >
      <Ionicons name="trash-outline" size={24} color="white" />
      <Text style={styles.deleteText}>Delete</Text>
    </TouchableOpacity>
  );

  const renderItem = ({
    item,
    index,
  }: {
    item: Notification;
    index: number;
  }) => {
    const { iconName, iconColor } = getIconForType(item.type);

    return (
      <Swipeable
        renderRightActions={(p, d) => renderRightActions(p, d, item.id)}
        rightThreshold={40}
      >
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => handleItemPress(item)}
        >
          <Animatable.View
            animation="fadeInUp"
            delay={index * 50}
            style={[styles.notificationCard, !item.read && styles.unreadCard]}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: iconColor + "15" },
              ]}
            >
              <Ionicons name={iconName} size={24} color={iconColor} />
            </View>
            <View style={styles.textContainer}>
              <View style={styles.headerRow}>
                <Text style={[styles.title, !item.read && styles.unreadTitle]}>
                  {item.title}
                </Text>
                <Text style={styles.time}>
                  {item.timestamp
                    ? new Date(item.timestamp.toMillis()).toLocaleDateString()
                    : ""}
                </Text>
              </View>
              <Text
                style={[styles.body, !item.read && styles.unreadBody]}
                numberOfLines={2}
              >
                {item.body}
              </Text>
            </View>
            {!item.read && <View style={styles.unreadDot} />}
          </Animatable.View>
        </TouchableOpacity>
      </Swipeable>
    );
  };

  // Detail Modal
  const renderDetailModal = () => {
    if (!selectedNotification) return null;
    const { iconName, iconColor } = getIconForType(selectedNotification.type);

    return (
      <Modal
        visible={!!selectedNotification}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedNotification(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSelectedNotification(null)}
        >
          <View
            style={styles.modalContent}
            onStartShouldSetResponder={() => true}
          >
            {/* Modal Header */}
            <View style={styles.modalHandle} />

            <View style={styles.modalHeaderRow}>
              <View
                style={[
                  styles.modalIcon,
                  { backgroundColor: iconColor + "15" },
                ]}
              >
                <Ionicons name={iconName} size={28} color={iconColor} />
              </View>
              <TouchableOpacity onPress={() => setSelectedNotification(null)}>
                <Ionicons name="close-circle" size={28} color={colors.gray} />
              </TouchableOpacity>
            </View>

            {/* Type Badge */}
            <View
              style={[styles.typeBadge, { backgroundColor: iconColor + "15" }]}
            >
              <Text style={[styles.typeBadgeText, { color: iconColor }]}>
                {getTypeLabel(selectedNotification.type)}
              </Text>
            </View>

            {/* Title */}
            <Text style={styles.modalTitle}>{selectedNotification.title}</Text>

            {/* Body */}
            <Text style={styles.modalBody}>{selectedNotification.body}</Text>

            {/* Timestamp */}
            <View style={styles.modalTimeRow}>
              <Ionicons name="time-outline" size={16} color={colors.gray} />
              <Text style={styles.modalTime}>
                {selectedNotification.timestamp
                  ? new Date(
                      selectedNotification.timestamp.toMillis(),
                    ).toLocaleString("en-PK", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                  : ""}
              </Text>
            </View>

            {/* Additional Data */}
            {selectedNotification.data &&
              Object.keys(selectedNotification.data).length > 0 && (
                <View style={styles.dataContainer}>
                  {Object.entries(selectedNotification.data).map(
                    ([key, val]) => {
                      if (!val || key === "notificationId") return null;
                      return (
                        <View key={key} style={styles.dataRow}>
                          <Text style={styles.dataKey}>
                            {key
                              .replace(/([A-Z])/g, " $1")
                              .replace(/^./, (s: string) => s.toUpperCase())}
                            :
                          </Text>
                          <Text style={styles.dataValue}>{String(val)}</Text>
                        </View>
                      );
                    },
                  )}
                </View>
              )}

            {/* Close Button */}
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setSelectedNotification(null)}
            >
              <Text style={styles.closeButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      {/* Header */}
      <LinearGradient
        colors={[colors.primary, "#00C853"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <View style={styles.headerContent}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifications</Text>
          {notifications.length > 0 ? (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={handleClearAll}
            >
              <Text style={styles.clearButtonText}>Clear All</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
      </LinearGradient>

      {/* Content */}
      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="notifications-off-outline"
              size={64}
              color={colors.gray}
            />
            <Text style={styles.emptyText}>No notifications</Text>
            <Text style={styles.emptySubtext}>You're all caught up!</Text>
          </View>
        ) : (
          <FlatList
            data={notifications}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}
      </SafeAreaView>

      {/* Detail Modal */}
      {renderDetailModal()}
    </View>
  );
};

export default NotificationScreenContent;

const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: colors.primary },
  headerGradient: {
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: sizes.paddingHorizontal,
  },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  clearButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 12,
  },
  clearButtonText: {
    color: colors.white,
    fontSize: 12,
    fontFamily: Fonts.medium,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    zIndex: -1,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: "#F8F9FA",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  listContent: { paddingBottom: 20 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    opacity: 0.6,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: Fonts.medium,
    color: colors.gray,
  },
  emptySubtext: {
    marginTop: 4,
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: colors.gray,
  },
  notificationCard: {
    flexDirection: "row",
    backgroundColor: colors.white,
    padding: 16,
    paddingHorizontal: sizes.paddingHorizontal,
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGray,
    alignItems: "center",
  },
  unreadCard: { backgroundColor: "#F0F9FF" },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  textContainer: { flex: 1, justifyContent: "center" },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  title: {
    fontSize: 15,
    fontFamily: Fonts.medium,
    color: colors.text,
    flex: 1,
  },
  unreadTitle: { fontFamily: Fonts.semiBold, color: colors.black },
  time: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: colors.gray,
    marginLeft: 8,
  },
  body: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: colors.gray,
    lineHeight: 18,
  },
  unreadBody: { color: colors.text },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginLeft: 8,
  },
  deleteAction: {
    backgroundColor: colors.danger,
    justifyContent: "center",
    alignItems: "center",
    width: 80,
    height: "100%",
  },
  deleteText: {
    color: "white",
    fontSize: 12,
    fontFamily: Fonts.medium,
    marginTop: 4,
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 36,
    maxHeight: "75%",
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E0E0E0",
    alignSelf: "center",
    marginBottom: 16,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  typeBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 12,
  },
  typeBadgeText: { fontSize: 12, fontFamily: Fonts.semiBold },
  modalTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.text,
    marginBottom: 8,
  },
  modalBody: {
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: colors.text,
    lineHeight: 22,
    marginBottom: 16,
  },
  modalTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 16,
  },
  modalTime: { fontSize: 13, fontFamily: Fonts.regular, color: colors.gray },
  dataContainer: {
    backgroundColor: "#F8F9FA",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  dataRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#ECECEC",
  },
  dataKey: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: colors.gray,
    flex: 1,
  },
  dataValue: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: colors.text,
    flex: 1.5,
    textAlign: "right",
  },
  closeButton: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  closeButtonText: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.white,
  },
});
