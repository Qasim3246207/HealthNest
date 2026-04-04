import { SearchIcon } from "@/assets/svg";
import AppointmentCard from "@/component/AppointmentCard";
import FilterChip from "@/component/FilterChip";
import FormInput from "@/component/FormInput";
import LoadingScreen from "@/component/LoadingScreen";
import ConfirmationModal from "@/component/ModalComponent/ConfirmationModal";
import NotificationIconWithBadge from "@/component/NotificationIconWithBadge";
import StatCard from "@/component/StatCard";
import { useToast } from "@/component/Toast/ToastProvider";
import { colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import AppointmentService, { Appointment } from "@/services/AppointmentService";
import LabTestService, { LabTestRequest } from "@/services/LabTestService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type AppointmentFilter = "all" | "pending" | "accepted" | "completed";

const AppointmentScreen = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] =
    useState<AppointmentFilter>("all");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [testRequests, setTestRequests] = useState<LabTestRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    visible: false,
    title: "",
    message: "",
    onConfirm: () => {},
    type: "success" as any,
  });
  const toast = useToast();
  const router = useRouter();
  const { user } = useAuthContext();

  useEffect(() => {
    if (!user) return;

    let initialLoadAppts = false;
    let initialLoadTests = false;

    const checkLoading = () => {
      if (initialLoadAppts && initialLoadTests) {
        setLoading(false);
        setRefreshing(false);
      }
    };

    const unsubscribeApps = AppointmentService.listenToUserAppointments(
      user.uid,
      (fetchedAppointments) => {
        setAppointments(fetchedAppointments);
        initialLoadAppts = true;
        checkLoading();
      },
    );

    const unsubscribeTests = LabTestService.listenToUserTestRequests(
      user.uid,
      (fetchedRequests) => {
        setTestRequests(fetchedRequests);
        initialLoadTests = true;
        checkLoading();
      },
    );

    return () => {
      unsubscribeApps();
      unsubscribeTests();
    };
  }, [user]);

  const filterOptions: {
    label: string;
    value: AppointmentFilter;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { label: "All", value: "all", icon: "grid" },
    { label: "Pending", value: "pending", icon: "time" },
    { label: "Accepted", value: "accepted", icon: "checkmark-circle" },
    { label: "Completed", value: "completed", icon: "checkmark-done-circle" },
  ];

  const mergedList = [
    ...appointments,
    ...testRequests.map((testReq) => {
      const mappedAppt: Appointment = {
        id: testReq.id,
        userId: testReq.userId,
        labId: testReq.labId,
        labName: testReq.labName,
        labImage: testReq.labImage,
        providerType: "lab",
        userName: testReq.userName,
        userImage: testReq.userImage,
        appointmentDate: testReq.scheduledDate,
        appointmentTime: testReq.scheduledTime,
        status: testReq.status as any,
        serviceType: testReq.tests.join(", "),
        notes: testReq.notes,
        address: testReq.address,
        originalTestRequest: testReq, // Store the original for custom operations
      } as any;
      return mappedAppt;
    }),
  ].sort((a, b) => {
    const dateA = new Date(`${a.appointmentDate} ${a.appointmentTime}`);
    const dateB = new Date(`${b.appointmentDate} ${b.appointmentTime}`);
    return dateB.getTime() - dateA.getTime();
  });

  const filteredAppointments = mergedList
    .filter((appointment) => {
      const providerName = (
        appointment.nurseName ??
        (appointment as any).deliveryName ??
        (appointment as any).labName ??
        ""
      ).toLowerCase();
      const serviceType = (appointment.serviceType ?? "").toLowerCase();

      const matchesSearch =
        providerName.includes(searchQuery.toLowerCase()) ||
        serviceType.includes(searchQuery.toLowerCase());

      const matchesFilter =
        selectedFilter === "all" ||
        appointment.status === selectedFilter ||
        (selectedFilter === "accepted" &&
          (appointment.status as string) === "processing");

      return matchesSearch && matchesFilter;
    })
    .sort((a, b) => {
      // Sort by date, most recent first
      const dateA = new Date(a.appointmentDate + " " + a.appointmentTime);
      const dateB = new Date(b.appointmentDate + " " + b.appointmentTime);
      return dateB.getTime() - dateA.getTime();
    });

  const handleCancelAppointment = async (appointment: Appointment) => {
    const providerName =
      appointment.nurseName ??
      (appointment as any).deliveryName ??
      (appointment as any).labName ??
      "Provider";
    setConfirmModal({
      visible: true,
      title: "Cancel Appointment",
      message: `Are you sure you want to cancel this appointment with ${providerName}?`,
      type: "danger",
      onConfirm: async () => {
        try {
          if (
            appointment.providerType === "lab" &&
            (appointment as any).originalTestRequest
          ) {
            await LabTestService.cancelTestRequest(
              appointment.id,
              (appointment as any).originalTestRequest,
            );
            // LabTestService already has notifications bundled if set up correctly,
            // but we can ensure standard notification handling
          } else {
            await AppointmentService.cancelAppointment(
              appointment.id,
              appointment,
            );
          }
          setConfirmModal((prev) => ({ ...prev, visible: false }));
          toast.success("Appointment cancelled");
        } catch (error) {
          console.error("Error cancelling appointment:", error);
          setConfirmModal((prev) => ({ ...prev, visible: false }));
          toast.error("Failed to cancel appointment");
        }
      },
    });
  };

  const onRefresh = () => {
    setRefreshing(true);
  };

  const stats = {
    pending: appointments.filter((a) => a.status === "pending").length,
    accepted: appointments.filter((a) => a.status === "accepted").length,
    completed: appointments.filter((a) => a.status === "completed").length,
  };

  if (loading) {
    return <LoadingScreen icon="calendar" message="Loading appointments..." />;
  }

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container}>
      {/* Gradient Header */}
      <LinearGradient
        colors={[colors.primary, "#00B976", "#00D68F"] as const}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <SafeAreaView edges={["top"]}>
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>My Appointments</Text>
            <NotificationIconWithBadge />
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* Search Bar */}
      <FormInput
        LeftIcon={SearchIcon}
        placeholder="Search appointments..."
        containerStyle={styles.searchInput}
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      {/* Stats Cards */}
      <View style={styles.statsContainer}>
        <StatCard
          icon="hourglass"
          value={stats.pending}
          label="Pending"
          color={colors.warning}
        />
        <StatCard
          icon="checkmark-circle"
          value={stats.accepted}
          label="Accepted"
          color={colors.success}
        />
        <StatCard
          icon="checkmark-done"
          value={stats.completed}
          label="Completed"
          color={colors.primary}
        />
      </View>

      {/* Filter Chips */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {filterOptions.map((filter) => (
            <FilterChip
              key={filter.value}
              label={filter.label}
              icon={filter.icon}
              isActive={selectedFilter === filter.value}
              onPress={() => setSelectedFilter(filter.value)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Results Count */}
      <View style={styles.resultsHeader}>
        <Text style={styles.resultsText}>
          {filteredAppointments.length}{" "}
          {filteredAppointments.length === 1 ? "Appointment" : "Appointments"}
        </Text>
      </View>

      {/* Appointments List */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
          />
        }
      >
        {filteredAppointments.length > 0 ? (
          filteredAppointments.map((appointment) => (
            <AppointmentCard
              key={appointment.id}
              appointment={appointment}
              userType="user"
              onChat={() => {
                if (appointment.providerType === "lab") {
                  const samplerId = (appointment as any).originalTestRequest
                    ?.assignedSamplerId;
                  const samplerName =
                    (appointment as any).originalTestRequest
                      ?.assignedSamplerName || "Home Sampler";
                  if (!samplerId) return;

                  router.push({
                    pathname: "/(protected)/delivery-chat-detail",
                    params: {
                      deliveryId: samplerId,
                      deliveryName: samplerName,
                      deliveryAvatar: "",
                    },
                  });
                  return;
                }

                if (
                  appointment.providerType === "nurse" &&
                  appointment.nurseId
                ) {
                  router.push({
                    pathname: "/(protected)/nurse-chat-detail",
                    params: {
                      nurseId: appointment.nurseId,
                      nurseName: appointment.nurseName || "Nurse",
                      nurseAvatar: appointment.nurseImage || "",
                    },
                  });
                  return;
                }

                const deliveryId = (appointment as any).deliveryId;
                if (appointment.providerType === "delivery" && deliveryId) {
                  router.push({
                    pathname: "/(protected)/delivery-chat-detail",
                    params: {
                      deliveryId,
                      deliveryName:
                        (appointment as any).deliveryName || "Delivery",
                      deliveryAvatar: (appointment as any).deliveryImage || "",
                    },
                  });
                }
              }}
              onViewSampler={() => {
                const samplerId = (appointment as any).originalTestRequest
                  ?.assignedSamplerId;
                const samplerName =
                  (appointment as any).originalTestRequest
                    ?.assignedSamplerName || "Home Sampler";
                if (!samplerId) return;

                const labInfo = (appointment as any).labBookingInfo || {};
                const collectionAddress = labInfo.patientAddress
                  ? `${labInfo.patientAddress}${labInfo.patientCity ? ", " + labInfo.patientCity : ""}`
                  : "";

                router.push({
                  pathname: "/(protected)/sample-collector-profile",
                  params: {
                    id: samplerId,
                    name: samplerName,
                    avatar: "",
                    labId: labInfo.labId || "",
                    labName: labInfo.labName || "",
                    selectedServices: JSON.stringify(
                      labInfo.selectedServices || [],
                    ),
                    totalAmount: labInfo.totalAmount?.toString() || "0",
                    patientAddress: collectionAddress,
                    viewMode: "user",
                  },
                });
              }}
              onRate={() => {
                const isLab = appointment.providerType === "lab";
                const targetId = isLab
                  ? (appointment as any).originalTestRequest
                      ?.assignedSamplerId || (appointment as any).labId
                  : appointment.nurseId ||
                    (appointment as any).deliveryId ||
                    (appointment as any).labId;
                const targetName = isLab
                  ? (appointment as any).originalTestRequest
                      ?.assignedSamplerName || "Home Sampler"
                  : appointment.nurseName ||
                    (appointment as any).deliveryName ||
                    (appointment as any).labName ||
                    "Provider";
                const feedbackType = isLab
                  ? "delivery"
                  : appointment.providerType || "general";

                router.push({
                  pathname: "/(protected)/feedback",
                  params: {
                    type: feedbackType,
                    targetId: targetId || "",
                    targetName: targetName,
                    testRequestId:
                      (appointment as any).originalTestRequest?.id ||
                      appointment.id,
                    labId:
                      (appointment as any).labId ||
                      (appointment as any).originalTestRequest?.labId ||
                      "",
                  },
                });
              }}
              onComplain={() => {
                const isLab = appointment.providerType === "lab";
                const targetId = isLab
                  ? (appointment as any).originalTestRequest
                      ?.assignedSamplerId || (appointment as any).labId
                  : appointment.nurseId ||
                    (appointment as any).deliveryId ||
                    (appointment as any).labId;
                const targetName = isLab
                  ? (appointment as any).originalTestRequest
                      ?.assignedSamplerName || "Home Sampler"
                  : appointment.nurseName ||
                    (appointment as any).deliveryName ||
                    (appointment as any).labName ||
                    "Provider";

                router.push({
                  pathname: "/(protected)/complain",
                  params: {
                    type: isLab
                      ? "delivery"
                      : appointment.providerType || "other",
                    targetId: targetId || "",
                    targetName: targetName,
                    labId:
                      (appointment as any).labId ||
                      (appointment as any).originalTestRequest?.labId ||
                      "",
                    testRequestId:
                      (appointment as any).originalTestRequest?.id ||
                      appointment.id,
                    subject: `Complaint regarding ${targetName}`,
                  },
                });
              }}
              onCancel={() => handleCancelAppointment(appointment)}
              onPay={() => {
                let amount = "0";
                let desc = `Payment for appointment with ${appointment.nurseName ?? (appointment as any).deliveryName ?? (appointment as any).labName ?? "Provider"}`;

                if (appointment.hourlyRate) {
                  amount = appointment.hourlyRate.toString();
                } else if ((appointment as any).labBookingInfo?.totalAmount) {
                  amount = (
                    appointment as any
                  ).labBookingInfo.totalAmount.toString();
                }

                router.push({
                  pathname: "/(protected)/payment-checkout",
                  params: {
                    amount: amount,
                    entityType: "appointment",
                    entityId: appointment.id,
                    description: desc,
                    permitCash:
                      appointment.providerType === "home_sampling" ||
                      appointment.serviceType
                        ?.toLowerCase()
                        .includes("medicine")
                        ? "true"
                        : "false",
                  },
                });
              }}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={64} color={colors.gray} />
            <Text style={styles.emptyTitle}>No Appointments</Text>
            <Text style={styles.emptyText}>
              {appointments.length === 0
                ? "You haven't booked any appointments yet"
                : "No appointments match your search"}
            </Text>
            <TouchableOpacity
              style={styles.browseButton}
              onPress={() => router.push("/(protected)/nursing-services")}
            >
              <Text style={styles.browseButtonText}>Browse Nurses</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>

      <ConfirmationModal
        visible={confirmModal.visible}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={confirmModal.onConfirm}
        onCancel={() =>
          setConfirmModal((prev) => ({ ...prev, visible: false }))
        }
        type={confirmModal.type}
        confirmText="Yes, Cancel"
        cancelText="No"
      />
    </SafeAreaView>
  );
};

export default AppointmentScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
    paddingHorizontal: sizes.paddingHorizontal,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.white,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: colors.gray,
  },
  headerGradient: {
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: sizes.paddingHorizontal,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    marginBottom: 6,
    marginHorizontal: -sizes.paddingHorizontal,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 6,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
  },
  searchInput: {
    marginTop: 16,
    marginBottom: 16,
  },
  statsContainer: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  resultsHeader: {
    paddingVertical: 12,
  },
  resultsText: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: colors.black,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.gray,
    textAlign: "center",
    marginBottom: 20,
  },
  browseButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  browseButtonText: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: colors.white,
  },
});
