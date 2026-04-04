import AppButton from "@/component/AppButton";
import BookAppointmentModal from "@/component/BookAppointmentModal";
import FeaturesGrid, { FeatureItem } from "@/component/FeaturesGrid";
import ProviderReviews from "@/component/ProviderReviews";
import StatsRow from "@/component/StatsRow";
import { useToast } from "@/component/Toast/ToastProvider";
import { colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import AppointmentService from "@/services/AppointmentService";
import LabTestService from "@/services/LabTestService";
import FeedbackComplaintService from "@/services/FeedbackComplaintService";
import { normalizeImageUrl } from "@/utils/imageUrl";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
    Animated,
    Image,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const SampleCollectorProfile = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const toast = useToast();
  const { user } = useAuthContext();
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [isBooking, setIsBooking] = useState(false);

  // Animation refs
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  // Dynamic rating state
  const [ratingStats, setRatingStats] = useState<{
    averageRating: number;
    totalReviews: number;
    ratingDistribution: Record<number, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAcceptedAppointment, setHasAcceptedAppointment] = useState(false);

  // Load dynamic ratings
  const loadRatingStats = useCallback(async () => {
    if (!params.id) return;
    try {
      setLoading(true);
      const stats = await FeedbackComplaintService.getProviderRatingStats(
        params.id as string,
      );
      setRatingStats(stats);
      
      // Check if user has accepted appointment with this provider
      if (user && params.id) {
        const hasAccepted = await AppointmentService.checkAcceptedAppointmentForDelivery(
          user.uid,
          params.id as string
        );
        setHasAcceptedAppointment(hasAccepted);
      }
    } catch (error) {
      console.error("Error loading delivery rating or appointment status:", error);
    } finally {
      setLoading(false);
    }
  }, [params.id, user]);

  useFocusEffect(
    useCallback(() => {
      loadRatingStats();
      // Run animations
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

      // Check if we should open booking modal automatically
      if (params.openBooking === "true") {
        setShowBookingModal(true);
      }
    }, [loadRatingStats, params.openBooking]),
  );

  // Parse the delivery person data from params
  const delivery = {
    id: (params.id as string) || "",
    name: (params.name as string) || "Delivery Person",
    avatar: normalizeImageUrl((params.avatar as string) || ""),
    totalDeliveries: parseInt(params.totalDeliveries as string) || 0,
    isAvailable: params.isAvailable === "true",
    deliveryTime: (params.deliveryTime as string) || "30 mins",
    distance: (params.distance as string) || "N/A",
    phone: (params.phone as string) || "",
    vehicleType: (params.vehicleType as string) || "Motorcycle",
  };

  // Check if this is a home sampling booking with lab test data
  const isHomeSamplingBooking = true; // Isolated to sample collector
  const labBookingData = isHomeSamplingBooking
    ? {
        labId: (params.labId as string) || "",
        labName: (params.labName as string) || "",
        selectedServices: params.selectedServices
          ? JSON.parse(params.selectedServices as string)
          : [],
        patientName: (params.patientName as string) || "",
        patientEmail: (params.patientEmail as string) || "",
        patientPhone: (params.patientPhone as string) || "",
        patientAge: (params.patientAge as string) || "",
        patientAddress: (params.patientAddress as string) || "",
        patientCity: (params.patientCity as string) || "",
        patientZipCode: (params.patientZipCode as string) || "",
        referringDoctor: (params.referringDoctor as string) || "",
        notes: (params.notes as string) || "",
        totalAmount: (params.totalAmount as string) || "0",
      }
    : null;

  // Dynamic features based on delivery person
  const deliveryFeatures: FeatureItem[] = isHomeSamplingBooking
    ? [
        { icon: "flask", label: "Lab Sampling", iconColor: colors.primary },
        { icon: "flash", label: "Fast Service", iconColor: "#FF9800" },
        {
          icon: "shield-checkmark",
          label: "Certified",
          iconColor: colors.success,
        },
        { icon: "home", label: "Home Visit", iconColor: "#9C27B0" },
      ]
    : [
        {
          icon: "medkit",
          label: "Medicine Delivery",
          iconColor: colors.primary,
        },
        { icon: "flash", label: "Fast Service", iconColor: "#FF9800" },
        {
          icon: "shield-checkmark",
          label: "Safe Handling",
          iconColor: colors.success,
        },
        { icon: "location", label: "Live Tracking", iconColor: "#9C27B0" },
      ];

  const getAvailabilityColor = () => {
    return delivery.isAvailable ? colors.success : colors.gray;
  };

  const handleChat = async () => {
    if (!user) {
      toast.show({
        type: "error",
        text1: "Login Required",
        text2: "Please login to chat",
      });
      return;
    }

    try {
      const hasAccepted =
        await AppointmentService.checkAcceptedAppointmentForDelivery(
          user.uid,
          delivery.id,
        );
      if (hasAccepted) {
        router.push({
          pathname: "/(protected)/delivery-chat-detail",
          params: {
            deliveryId: delivery.id,
            deliveryName: delivery.name,
            deliveryAvatar: delivery.avatar,
          },
        });
      } else {
        toast.show({
          type: "error",
          text1: "Chat Unavailable",
          text2:
            "You can only chat with this delivery person after your request is accepted.",
        });
      }
    } catch (error) {
      console.error("Error checking chat permission:", error);
      toast.show({
        type: "error",
        text1: "Error",
        text2: "Failed to verify chat permission",
      });
    }
  };

  const handleBookNow = () => {
    if (!user) {
      toast.show({
        type: "error",
        text1: "Login Required",
        text2: "Please login to request delivery",
      });
      return;
    }
    setShowBookingModal(true);
  };

  const handleConfirmBooking = async (appointmentData: {
    date: string;
    time: string;
    serviceType: string;
    notes: string;
    address: string;
    duration?: string;
  }) => {
    try {
      setIsBooking(true);
      const isAvailable = await AppointmentService.checkDeliveryAvailability(
        delivery.id,
        appointmentData.date,
        appointmentData.time,
        appointmentData.duration,
      );

      if (!isAvailable) {
        toast.show({
          type: "error",
          text1: "Time Slot Unavailable",
          text2: isHomeSamplingBooking
            ? "Sample collector is already booked for this time."
            : "Delivery person is already booked for this time.",
        });
        setIsBooking(false);
        return;
      }

      // Build appointment data
      const appointmentPayload: any = {
        userId: user!.uid,
        deliveryId: delivery.id,
        userName: `${(user as any).firstname} ${(user as any).lastname}`,
        deliveryName: delivery.name,
        userImage: (user!.additionalInfo as any)?.profileImage || "",
        deliveryImage: delivery.avatar || "",
        appointmentDate: appointmentData.date,
        appointmentTime: appointmentData.time,
        status: "pending",
        serviceType: isHomeSamplingBooking
          ? "Home Sample Collection"
          : appointmentData.serviceType,
        notes: appointmentData.notes || "",
        address:
          isHomeSamplingBooking && labBookingData
            ? `${labBookingData.patientAddress}, ${labBookingData.patientCity} ${labBookingData.patientZipCode}`
            : appointmentData.address,
        providerType: isHomeSamplingBooking ? "home_sampling" : "delivery",
      };

      // Attach lab test booking data if home sampling
      if (isHomeSamplingBooking && labBookingData) {
        appointmentPayload.labBookingInfo = {
          labId: labBookingData.labId,
          labName: labBookingData.labName,
          selectedServices: labBookingData.selectedServices,
          patientName: labBookingData.patientName,
          patientEmail: labBookingData.patientEmail,
          patientPhone: labBookingData.patientPhone,
          patientAge: labBookingData.patientAge,
          patientAddress: labBookingData.patientAddress,
          patientCity: labBookingData.patientCity,
          patientZipCode: labBookingData.patientZipCode,
          referringDoctor: labBookingData.referringDoctor,
          totalAmount: labBookingData.totalAmount,
        };
      }

      const appointmentId = await AppointmentService.createAppointment(appointmentPayload);

      // CREATE LAB TEST REQUEST SO LAB MAINTAINS RECORD
      if (isHomeSamplingBooking && labBookingData && labBookingData.labId) {
        const tests = labBookingData.selectedServices.map((s: any) => s.name || s.title || "Test");
        
        await LabTestService.createTestRequest({
          userId: user!.uid,
          userName: labBookingData.patientName,
          userPhone: labBookingData.patientPhone,
          labId: labBookingData.labId,
          labName: labBookingData.labName,
          testType: tests.length > 1 ? "Multiple" : "Single",
          tests: tests,
          sampleType: "Blood/Urine", // Typical general
          collectionType: "home_sampling",
          scheduledDate: appointmentData.date,
          scheduledTime: appointmentData.time,
          priority: "normal",
          address: `${labBookingData.patientAddress}, ${labBookingData.patientCity} ${labBookingData.patientZipCode}`,
          notes: `Home Sampler: ${delivery.name}. ${labBookingData.notes || ""}`,
          collectorId: delivery.id, // Linking sampler
          homeSamplingAppointmentId: appointmentId, // Linking appointment
        } as any);
      }

      setShowBookingModal(false);
      toast.show({
        type: "success",
        text1: isHomeSamplingBooking ? "Sample Collection Requested" : "Delivery Requested",
        text2: "Your request was sent successfully."
      });
      setTimeout(() => router.push("/(protected)/(tabs)/appointment"), 1500);
    } catch (error) {
      toast.show({
        type: "error",
        text1: "Booking Failed",
        text2: "An error occurred while booking.",
      });
      console.error(error);
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      {/* Header */}
      <LinearGradient
        colors={[colors.primary, "#00B976", "#00D68F"]}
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
          <Text style={styles.headerTitle}>
            {isHomeSamplingBooking ? "Sample Collector" : "Delivery Profile"}
          </Text>
          <View style={{ width: 44 }} />
        </View>
      </LinearGradient>

      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {/* Profile Header Card */}
            <View style={styles.profileCard}>
              <View style={styles.avatarContainer}>
                {delivery.avatar ? (
                  <Image
                    source={{ uri: delivery.avatar }}
                    style={styles.avatar}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.avatar, styles.avatarPlaceholder]}>
                    <Ionicons name="person" size={48} color={colors.gray} />
                  </View>
                )}
                <View
                  style={[
                    styles.availabilityDot,
                    { backgroundColor: getAvailabilityColor() },
                  ]}
                />
              </View>

              <Text style={styles.name}>{delivery.name}</Text>

              <View style={styles.availabilityBadge}>
                <View
                  style={[
                    styles.availabilityDotSmall,
                    { backgroundColor: getAvailabilityColor() },
                  ]}
                />
                <Text
                  style={[
                    styles.availabilityText,
                    { color: getAvailabilityColor() },
                  ]}
                >
                  {delivery.isAvailable ? "Available" : "Busy"}
                </Text>
              </View>

              {/* Stats Row - Dynamic */}
              <StatsRow
                stats={[
                  {
                    type: "number",
                    value: loading
                      ? "..."
                      : ratingStats?.averageRating?.toFixed(1) || "New",
                    label: "Rating",
                  },
                  {
                    type: "number",
                    value: loading
                      ? "..."
                      : `${ratingStats?.totalReviews || 0}+`,
                    label: "Deliveries",
                  },
                  {
                    type: "number",
                    value: delivery.distance || "N/A",
                    label: "Location",
                  },
                ]}
              />
            </View>

            {/* Info Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Information</Text>

              <View style={styles.infoRow}>
                <View
                  style={[
                    styles.infoIcon,
                    { backgroundColor: colors.primary + "15" },
                  ]}
                >
                  <Ionicons name="location" size={20} color={colors.primary} />
                </View>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Distance</Text>
                  <Text style={styles.infoValue}>{delivery.distance} away</Text>
                </View>
              </View>

              {!!delivery.vehicleType && (
                <View style={styles.infoRow}>
                  <View
                    style={[
                      styles.infoIcon,
                      { backgroundColor: "#9C27B0" + "15" },
                    ]}
                  >
                    <Ionicons name="car" size={20} color="#9C27B0" />
                  </View>
                  <View style={styles.infoContent}>
                    <Text style={styles.infoLabel}>Vehicle</Text>
                    <Text style={styles.infoValue}>{delivery.vehicleType}</Text>
                  </View>
                </View>
              )}

              <View style={styles.infoRow}>
                <View
                  style={[
                    styles.infoIcon,
                    { backgroundColor: colors.success + "15" },
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={colors.success}
                  />
                </View>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Verified</Text>
                  <Text style={styles.infoValue}>Identity Verified</Text>
                </View>
              </View>
            </View>

            {/* Features - Using reusable component */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Features</Text>
              <FeaturesGrid features={deliveryFeatures} />
            </View>

            {/* Lab Test Booking Info - shown when home sampling booking */}
            {isHomeSamplingBooking && labBookingData && (
              <View style={[styles.section, { marginTop: 0 }]}>
                <Text style={styles.sectionTitle}>Lab Test Details</Text>
                <View
                  style={[
                    styles.detailsCard,
                    { borderColor: colors.primary + "30" },
                  ]}
                >
                  <View style={styles.infoRow}>
                    <View
                      style={[
                        styles.infoIcon,
                        { backgroundColor: colors.primary + "15" },
                      ]}
                    >
                      <Ionicons
                        name="business"
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Lab</Text>
                      <Text style={styles.infoValue}>
                        {labBookingData.labName}
                      </Text>
                    </View>
                  </View>
                  {labBookingData.selectedServices.map(
                    (svc: any, idx: number) => (
                      <View key={idx} style={styles.infoRow}>
                        <View
                          style={[
                            styles.infoIcon,
                            { backgroundColor: "#FF9800" + "15" },
                          ]}
                        >
                          <Ionicons name="flask" size={20} color="#FF9800" />
                        </View>
                        <View style={styles.infoContent}>
                          <Text style={styles.infoLabel}>
                            {svc.name || svc.title || "Test"}
                          </Text>
                          <Text style={styles.infoValue}>
                            {svc.price || ""}
                          </Text>
                        </View>
                      </View>
                    ),
                  )}
                  <View style={styles.infoRow}>
                    <View
                      style={[
                        styles.infoIcon,
                        { backgroundColor: colors.success + "15" },
                      ]}
                    >
                      <Ionicons name="cash" size={20} color={colors.success} />
                    </View>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Total Amount</Text>
                      <Text
                        style={[
                          styles.infoValue,
                          { fontFamily: Fonts.bold, color: colors.primary },
                        ]}
                      >
                        Rs.{" "}
                        {parseInt(labBookingData.totalAmount).toLocaleString()}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.infoRow}>
                    <View
                      style={[
                        styles.infoIcon,
                        { backgroundColor: "#9C27B0" + "15" },
                      ]}
                    >
                      <Ionicons name="location" size={20} color="#9C27B0" />
                    </View>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Collection Address</Text>
                      <Text style={styles.infoValue}>
                        {labBookingData.patientAddress},{" "}
                        {labBookingData.patientCity}{" "}
                        {labBookingData.patientZipCode}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* Reviews Section */}
            <ProviderReviews
              providerId={delivery.id}
              providerType="delivery"
              providerName={delivery.name}
            />

            <BookAppointmentModal
              visible={showBookingModal}
              onClose={() => setShowBookingModal(false)}
              providerName={delivery.name}
              providerType={isHomeSamplingBooking ? "nurse" : "delivery"}
              providerSpecialization={
                isHomeSamplingBooking
                  ? "Home Sample Collection"
                  : "Medicine Delivery"
              }
              onBook={handleConfirmBooking}
              isHomeSampling={isHomeSamplingBooking}
              defaultAddress={
                isHomeSamplingBooking && labBookingData
                  ? `${labBookingData.patientAddress}, ${labBookingData.patientCity} ${labBookingData.patientZipCode}`
                  : ""
              }
              defaultNotes={
                isHomeSamplingBooking && labBookingData
                  ? `Lab: ${labBookingData.labName} | Tests: ${labBookingData.selectedServices.map((s: any) => s.name || s.title || "Test").join(", ")} | Patient: ${labBookingData.patientName} | Amount: Rs. ${parseInt(labBookingData.totalAmount).toLocaleString()}`
                  : ""
              }
            />

            <View style={{ height: 100 }} />
          </Animated.View>
        </ScrollView>

        {/* Bottom Action Bar */}
        <View style={styles.bottomBar}>
          <View style={styles.actionRow}>
            <AppButton
              title={"Start Chat"}
              onPress={handleChat}
              containerStyle={[styles.chatButton, !hasAcceptedAppointment && styles.disabledChatButton]}
              disabled={!hasAcceptedAppointment}
            />

            <AppButton
              title={
                isBooking
                  ? "Requesting..."
                  : delivery.isAvailable
                    ? isHomeSamplingBooking
                      ? "Booking"
                      : "Request Delivery"
                    : "Currently Unavailable"
              }
              onPress={handleBookNow}
              containerStyle={styles.bookButton}
              disabled={!delivery.isAvailable || isBooking}
            />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
};

export default SampleCollectorProfile;

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: colors.primary,
  },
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
  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: "#F8F9FA",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  scrollContent: {
    padding: sizes.paddingHorizontal,
  },
  profileCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    alignItems: "center",
  },
  avatarContainer: {
    position: "relative",
    marginBottom: 16,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  avatarPlaceholder: {
    backgroundColor: colors.lightGray,
    justifyContent: "center",
    alignItems: "center",
  },
  availabilityDot: {
    position: "absolute",
    bottom: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: colors.white,
  },
  name: {
    fontSize: 22,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginBottom: 8,
  },
  availabilityBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.lightGray,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    marginBottom: 20,
  },
  availabilityDotSmall: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  availabilityText: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  statItem: {
    alignItems: "center",
    flex: 1,
  },
  statNumber: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginTop: 4,
  },
  statLabel: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: colors.gray,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.borderGray,
  },
  section: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.black,
    marginBottom: 12,
  },
  detailsCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  infoIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.gray,
  },
  infoValue: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: colors.black,
    marginTop: 2,
  },
  featuresGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  featureItem: {
    width: "47%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  featureIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  featureText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: colors.black,
    flex: 1,
  },
  bottomBar: {
    flexDirection: "row",
    paddingHorizontal: sizes.paddingHorizontal,
    paddingVertical: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    elevation: 10,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  chatButton: {
    flex: 1,
  },
  disabledChatButton: {
    backgroundColor: '#E0E0E0',
  },
  bookButton: {
    flex: 1,
    marginLeft: 12,
  },
  actionRow: {
    flexDirection: "row",
    width: "100%",
    padding: 12,
  },
});
