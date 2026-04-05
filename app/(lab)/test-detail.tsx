import AppButton from "@/component/AppButton";
import ConfirmationModal from "@/component/ModalComponent/ConfirmationModal";
import { useToast } from "@/component/Toast/ToastProvider";
import { colors, Fonts } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import LabTestService, { LabTestRequest } from "@/services/LabTestService";
import NotificationService from "@/services/NotificationService";
import ChatService from "@/services/ChatService";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    FlatList,
    Modal,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const TestDetailScreen = () => {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const toast = useToast();
  const { getAllUsers } = useAuthContext();

  const [loading, setLoading] = useState(true);
  const [testDetail, setTestDetail] = useState<LabTestRequest | null>(null);

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showSamplerModal, setShowSamplerModal] = useState(false);
  const [samplers, setSamplers] = useState<any[]>([]);
  const [loadingSamplers, setLoadingSamplers] = useState(false);

  useEffect(() => {
    if (!id || typeof id !== "string") return;

    setLoading(true);
    LabTestService.getTestRequestById(id)
      .then((data: LabTestRequest) => {
        setTestDetail(data);
        setLoading(false);
      })
      .catch((e: any) => {
        console.error("Failed to load test request", e);
        toast.error("Failed to load test request");
        setLoading(false);
      });
  }, [id]);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const statusFlow = testDetail?.collectionType === "home_sampling" 
    ? ["pending", "sample_collected", "processing", "completed"] 
    : ["pending", "processing", "completed"];

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return colors.primary;
      case "sample_collected":
        return "#00BCD4";
      case "processing":
        return "#FF9800";
      case "completed":
        return "#4CAF50";
      default:
        return colors.gray;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending":
        return "time-outline";
      case "sample_collected":
        return "water-outline";
      case "processing":
        return "flask-outline";
      case "completed":
        return "checkmark-circle-outline";
      default:
        return "help-circle-outline";
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!id || typeof id !== "string" || !testDetail) return;
    try {
      if (newStatus === "completed") {
        await LabTestService.updateTestRequestStatus(
          id,
          newStatus as any,
          testDetail,
          {
            reportUrl: "https://example.com/dummy-report.pdf", // Dummy report url
            reportNotes: "Test successfully completed.",
          },
        );
      } else {
        await LabTestService.updateTestRequestStatus(
          id,
          newStatus as any,
          testDetail,
        );
      }

      // Send auto message to sampler when status is changed to processing
      if (
        newStatus === "processing" &&
        testDetail.collectionType === "home_sampling" &&
        testDetail.assignedSamplerId
      ) {
        const samplerEarnings = testDetail.samplerAmount || "500";
        const autoMessage =
          `📋 New Home Sampling Assignment\n\n` +
          `👤 Patient: ${testDetail.userName}\n` +
          `📞 Phone: ${testDetail.userPhone}\n` +
          `📍 Address: ${testDetail.address || "Not provided"}\n` +
          `🧪 Test: ${testDetail.tests?.join(", ") || testDetail.testType}\n` +
          `📅 Date: ${testDetail.scheduledDate}\n` +
          `⏰ Time: ${testDetail.scheduledTime}\n` +
          `💰 Your Earnings: Rs. ${samplerEarnings}\n\n` +
          `Please collect the sample at the given address. Thank you!`;

        await ChatService.sendAutoMessage(
          testDetail.labId,
          testDetail.labName || "Lab",
          testDetail.labImage || "",
          testDetail.assignedSamplerId,
          testDetail.assignedSamplerName || "Home Sampler",
          "",
          autoMessage,
        );
      }

      setTestDetail((prev) =>
        prev ? { ...prev, status: newStatus as any } : null,
      );
      toast.success(`Status updated to ${newStatus}`);
    } catch (e: any) {
      toast.error(e.message || "Failed to update status");
    }
  };

  const handleComplete = () => {
    handleStatusChange("completed");
    setShowConfirmModal(false);
  };

  const fetchSamplers = async () => {
    setLoadingSamplers(true);
    try {
      const users = await getAllUsers("delivery");
      const validSamplers = users.filter(
        (u: any) => u.deliveryBoyType === "home_sampling",
      );
      console.log("Filtered valid samplers:", validSamplers);
      setSamplers(validSamplers);
    } catch (e) {
      console.error(e);
      toast.error("Failed to load samplers.");
    } finally {
      setLoadingSamplers(false);
    }
  };

  const handleAssignSampler = async (sampler: any) => {
    if (!testDetail) return;
    try {
      const samplerName =
        `${sampler.firstname || ""} ${sampler.lastname || ""}`.trim() ||
        "Home Sampler";
      await LabTestService.updateTestRequestStatus(
        testDetail.id,
        "pending",
        testDetail,
        {
          assignedSamplerId: sampler.uid,
          assignedSamplerName: samplerName,
        },
      );

      setTestDetail((prev) =>
        prev
          ? {
              ...prev,
              assignedSamplerId: sampler.uid,
              assignedSamplerName: samplerName,
            }
          : null,
      );

      // Notify sampler
      await NotificationService.createNotification(
        sampler.uid,
        "appointment",
        "New Home Sampling Assigned",
        `You have been assigned a new sample collection for ${testDetail.userName}.`,
        { testRequestId: testDetail.id },
      );
      // Notify patient
      await NotificationService.createNotification(
        testDetail.userId,
        "appointment",
        "Home Sampler Assigned",
        `A home sampler (${samplerName}) has been assigned to your lab test.`,
        { testRequestId: testDetail.id },
      );

      toast.success(`Successfully assigned ${samplerName} as home sampler!`);
      setShowSamplerModal(false);
    } catch (error) {
      console.error(error);
      toast.error("Failed to assign sampler");
    }
  };

  const handleOpenSamplerModal = () => {
    setShowSamplerModal(true);
    fetchSamplers();
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!testDetail) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ fontFamily: Fonts.medium, fontSize: 18 }}>
          Test not found.
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F5F7FA" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>Test Details</Text>
          <Text style={styles.headerSubtitle}>
            ID: {testDetail.id?.substring(0, 8)}
          </Text>
        </View>
        <TouchableOpacity style={styles.headerAction}>
          <Ionicons name="ellipsis-vertical" size={24} color="#1F2937" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentDiv}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={{
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          }}
        >
          {/* Main Info Card */}
          <View style={styles.mainInfoCard}>
            <View style={styles.patientInfoRow}>
              <View style={styles.avatarContainer}>
                <Ionicons name="person" size={32} color={colors.white} />
              </View>
              <View style={styles.patientDetails}>
                <Text style={styles.patientName}>{testDetail.userName}</Text>
                <Text style={styles.testTypeName}>
                  {testDetail.tests.join(", ")}
                </Text>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: `${getStatusColor(testDetail.status)}15` },
                ]}
              >
                <Ionicons
                  name={getStatusIcon(testDetail.status) as any}
                  size={14}
                  color={getStatusColor(testDetail.status)}
                  style={{ marginRight: 4 }}
                />
                <Text
                  style={[
                    styles.statusText,
                    { color: getStatusColor(testDetail.status) },
                  ]}
                >
                  {testDetail.status
                    ? testDetail.status.toUpperCase()
                    : "PENDING"}
                </Text>
              </View>
            </View>
          </View>

          {/* Schedule Info */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Schedule & Appointment</Text>

            <View style={styles.scheduleGrid}>
              <View style={styles.scheduleItem}>
                <View style={styles.scheduleIconBg}>
                  <Ionicons name="calendar" size={20} color={colors.primary} />
                </View>
                <View>
                  <Text style={styles.scheduleLabel}>Date</Text>
                  <Text style={styles.scheduleValue}>
                    {testDetail.scheduledDate}
                  </Text>
                </View>
              </View>
              <View style={styles.scheduleItem}>
                <View
                  style={[
                    styles.scheduleIconBg,
                    { backgroundColor: "#FFF3E0" },
                  ]}
                >
                  <Ionicons name="time" size={20} color="#FF9800" />
                </View>
                <View>
                  <Text style={styles.scheduleLabel}>Time</Text>
                  <Text style={styles.scheduleValue}>
                    {testDetail.scheduledTime}
                  </Text>
                </View>
              </View>
            </View>

            {testDetail.address ? (
              <View style={styles.addressContainer}>
                <Ionicons name="location" size={20} color={colors.gray} />
                <Text style={styles.addressText}>{testDetail.address}</Text>
              </View>
            ) : null}
          </View>

          {/* Status Tracker */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Status Tracking</Text>
            <View style={styles.trackerContainer}>
              {statusFlow.map((s, index) => {
                const isActive = testDetail.status === s;
                const isPast = statusFlow.indexOf(testDetail.status) >= index;

                return (
                  <View key={s} style={styles.trackerStep}>
                    <View style={styles.trackerIconContainer}>
                      <View
                        style={[
                          styles.trackerDot,
                          isActive && styles.trackerDotActive,
                          isPast && styles.trackerDotPast,
                        ]}
                      >
                        {isPast && (
                          <Ionicons
                            name="checkmark"
                            size={14}
                            color={colors.white}
                          />
                        )}
                      </View>
                      {index < statusFlow.length - 1 && (
                        <View
                          style={[
                            styles.trackerLine,
                            isPast && styles.trackerLinePast,
                          ]}
                        />
                      )}
                    </View>
                    <View style={styles.trackerTextContainer}>
                      <Text
                        style={[
                          styles.trackerTitle,
                          isActive && styles.trackerTitleActive,
                          isPast && styles.trackerTitlePast,
                        ]}
                      >
                        {s.charAt(0).toUpperCase() + s.slice(1)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Payment Info */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Payment Details</Text>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Total Received:</Text>
              <Text style={styles.paymentValueTotal}>
                Rs. {testDetail.totalAmount || "0"}
              </Text>
            </View>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Lab Share:</Text>
              <Text style={styles.paymentValue}>
                Rs. {testDetail.labAmount || "0"}
              </Text>
            </View>
            {testDetail.collectionType === "home_sampling" && (
              <View style={styles.paymentRow}>
                <Text style={styles.paymentLabel}>Home Sampler Share:</Text>
                <Text style={styles.paymentValue}>
                  Rs. {testDetail.samplerAmount || "500"}
                </Text>
              </View>
            )}
          </View>

          {/* Notes */}
          {!!testDetail.notes && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Notes / Instructions</Text>
              <View style={styles.notesContainer}>
                <Ionicons
                  name="information-circle"
                  size={20}
                  color={colors.primary}
                />
                <Text style={styles.notesText}>{testDetail.notes}</Text>
              </View>
            </View>
          )}

          <View style={{ height: 40 }} />
        </Animated.View>
      </ScrollView>

      {/* Action Footer */}
      <View style={styles.footer}>
        {testDetail.collectionType === "home_sampling" &&
          !testDetail.assignedSamplerId &&
          testDetail.status === "pending" && (
            <AppButton
              title="Assign Home Sampler"
              onPress={handleOpenSamplerModal}
              style={{ marginBottom: 12 }}
            />
          )}

        {testDetail.collectionType === "home_sampling" &&
          !!testDetail.assignedSamplerId && (
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <AppButton
                title="Chat"
                onPress={() => {
                  router.push({
                    pathname: "/(protected)/delivery-chat-detail" as any,
                    params: {
                      deliveryId: testDetail.assignedSamplerId,
                      deliveryName:
                        testDetail.assignedSamplerName || "Home Sampler",
                      deliveryAvatar: "",
                    },
                  });
                }}
                style={{
                  flex: 1,
                  marginRight: 8,
                  backgroundColor: colors.primary,
                }}
              />
              <AppButton
                title={
                  testDetail.assignedSamplerName
                    ? `View ${testDetail.assignedSamplerName}`
                    : "View Assigned Sampler"
                }
                onPress={() => {
                  const collectionAddress = testDetail.address || "";
                  router.push({
                    pathname: "/(protected)/sample-collector-profile",
                    params: {
                      id: testDetail.assignedSamplerId,
                      name: testDetail.assignedSamplerName || "Home Sampler",
                      avatar: "",
                      labId: testDetail.labId || "",
                      labName: "Your Lab",
                      selectedServices: JSON.stringify(
                        testDetail.services ||
                          testDetail.tests?.map((t: string) => ({ name: t })) ||
                          [],
                      ),
                      totalAmount:
                        (testDetail as any).samplerAmount?.toString() || "500",
                      patientAddress: collectionAddress,
                      viewMode: "lab",
                    },
                  });
                }}
                style={{ flex: 2 }}
              />
            </View>
          )}

          {(testDetail.status === "pending" || testDetail.status === "confirmed" || testDetail.status === "sample_collected") && (
            <AppButton
              title="Start Processing"
              onPress={() => handleStatusChange("processing")}
            />
          )}

          {testDetail.status === "processing" && (
            <AppButton
              title="Mark as Completed"
              onPress={() => setShowConfirmModal(true)}
            />
          )}
      </View>

      <ConfirmationModal
        visible={showConfirmModal}
        title="Complete Test Request"
        message="This will mark the test as completed and trigger escrow release to your account. Are you sure?"
        onConfirm={handleComplete}
        onCancel={() => setShowConfirmModal(false)}
      />

      <Modal
        visible={showSamplerModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowSamplerModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Home Sampler</Text>
            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setShowSamplerModal(false)}
            >
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>

            {loadingSamplers ? (
              <ActivityIndicator
                size="large"
                color={colors.primary}
                style={{ marginTop: 20 }}
              />
            ) : samplers.length === 0 ? (
              <Text
                style={{ textAlign: "center", marginTop: 20, color: "#666" }}
              >
                No registered home samplers found.
              </Text>
            ) : (
              <FlatList
                data={samplers}
                keyExtractor={(item) => item.uid}
                style={{ marginTop: 10 }}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.samplerItem}
                    onPress={() => handleAssignSampler(item)}
                  >
                    <View style={styles.samplerAvatar}>
                      <Ionicons name="person" size={24} color="#FFF" />
                    </View>
                    <View style={styles.samplerInfo}>
                      <Text style={styles.samplerName}>
                        {item.firstname} {item.lastname}
                      </Text>
                      <View style={styles.ratingRow}>
                        <Ionicons name="star" size={14} color="#FFC107" />
                        <Text style={styles.ratingText}>4.8 Rating</Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: "column", gap: 6 }}>
                      <AppButton
                        title="View Profile"
                        onPress={() => {
                          setShowSamplerModal(false);
                          const collectionAddress = testDetail.address || "";
                          router.push({
                            pathname: "/(protected)/sample-collector-profile",
                            params: {
                              id: item.uid,
                              name:
                                `${item.firstname || ""} ${item.lastname || ""}`.trim() ||
                                "Home Sampler",
                              avatar: "",
                              labId: testDetail.labId || "",
                              labName: "Your Lab",
                              selectedServices: JSON.stringify(
                                testDetail.tests || [],
                              ),
                              totalAmount:
                                (testDetail as any).samplerFee?.toString() ||
                                "300",
                              patientAddress: collectionAddress,
                              viewMode: "lab",
                            },
                          });
                        }}
                        style={{
                          backgroundColor: "#5E35B1",
                          paddingVertical: 6,
                          paddingHorizontal: 12,
                          minHeight: 32,
                        }}
                        textStyle={{ fontSize: 12 }}
                      />
                      <AppButton
                        title="Assign"
                        onPress={() => handleAssignSampler(item)}
                        style={{
                          paddingVertical: 6,
                          paddingHorizontal: 12,
                          minHeight: 32,
                        }}
                        textStyle={{ fontSize: 12 }}
                      />
                    </View>
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5F7FA",
  },
  header: {
    paddingTop: 40,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: "#FFFFFF",
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: "center",
    marginHorizontal: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: "#1F2937",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: "#6B7280",
  },
  headerAction: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    flex: 1,
  },
  contentDiv: {
    padding: 16,
    paddingBottom: 100,
  },
  mainInfoCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  patientInfoRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  patientDetails: {
    flex: 1,
  },
  patientName: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: "#1F2937",
    marginBottom: 4,
  },
  testTypeName: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: "#6B7280",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  statusText: {
    fontSize: 12,
    fontFamily: Fonts.semiBold,
    color: colors.white,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.text,
    marginBottom: 12,
  },
  scheduleGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  scheduleItem: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 12,
  },
  scheduleIconBg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,123,255,0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  scheduleLabel: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: "#6B7280",
  },
  scheduleValue: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: "#1F2937",
  },
  addressContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,123,255,0.05)",
    padding: 12,
    borderRadius: 10,
    marginTop: 12,
  },
  addressText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: "#1F2937",
    marginLeft: 8,
    lineHeight: 20,
  },
  trackerContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  trackerStep: {
    alignItems: "center",
    flex: 1,
  },
  trackerIconContainer: {
    alignItems: "center",
    position: "relative",
    width: "100%",
  },
  trackerDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#E0E0E0",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
    zIndex: 2,
  },
  trackerDotActive: {
    backgroundColor: colors.primary,
  },
  trackerDotPast: {
    backgroundColor: "#4CAF50",
  },
  trackerLine: {
    position: "absolute",
    top: 11,
    left: "50%",
    right: "-50%",
    height: 2,
    backgroundColor: "#E0E0E0",
    zIndex: 1,
  },
  trackerLinePast: {
    backgroundColor: "#4CAF50",
  },
  trackerTextContainer: {
    alignItems: "center",
    marginTop: 4,
  },
  trackerTitle: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: "#9E9E9E",
    textAlign: "center",
  },
  trackerTitleActive: {
    color: colors.primary,
    fontFamily: Fonts.bold,
  },
  trackerTitlePast: {
    color: "#4CAF50",
  },
  paymentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  paymentLabel: {
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: "#333",
  },
  paymentValue: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: "#555",
  },
  paymentValueTotal: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: colors.primary,
  },
  notesContainer: {
    flexDirection: "row",
    backgroundColor: "#FFF9C4",
    padding: 12,
    borderRadius: 10,
  },
  notesText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: "#F57F17",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 30,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    height: "60%",
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: "#333",
    marginBottom: 10,
  },
  closeModalBtn: {
    position: "absolute",
    top: 20,
    right: 20,
    zIndex: 10,
  },
  samplerItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  samplerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  samplerInfo: {
    flex: 1,
    marginLeft: 12,
  },
  samplerName: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: "#333",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
  ratingText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: "#666",
    marginLeft: 4,
  },
  assignBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    minHeight: 30,
  },
  assignBtnText: {
    fontSize: 14,
  },
});

export default TestDetailScreen;
