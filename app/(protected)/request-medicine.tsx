import DeliveryFilterButtons from "@/component/DeliveryFilterButtons";
import DeliveryPersonCard, {
    DeliveryPerson,
} from "@/component/DeliveryPersonCard";
import LoadingScreen from "@/component/LoadingScreen";
import { appStyles, colors, Fonts, sizes } from "@/constant/theme";
import {
    DeliveryInfo,
    HomeSamplingInfo,
    useAuthContext,
    User,
} from "@/hooks/useFirebaseAuth";
import AppointmentService from "@/services/AppointmentService";
import FeedbackComplaintService from "@/services/FeedbackComplaintService";
import { normalizeImageUrl } from "@/utils/imageUrl";

import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    Animated,
    FlatList,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RequestMedicine = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: string;
    labId?: string;
    labName?: string;
    selectedServices?: string;
    patientName?: string;
    patientEmail?: string;
    patientPhone?: string;
    patientAge?: string;
    patientAddress?: string;
    patientCity?: string;
    patientZipCode?: string;
    referringDoctor?: string;
    notes?: string;
    totalAmount?: string;
  }>();
  const isHomeSampling = params.mode === "home_sampling";
  const { getAllUsers, user } = useAuthContext();
  const [filter, setFilter] = useState<"all" | "available">("all");
  const [deliveryPersons, setDeliveryPersons] = useState<DeliveryPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeAppointments, setActiveAppointments] = useState<Set<string>>(
    new Set(),
  );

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
  }, []);

  // Listen to user's active delivery appointments
  useEffect(() => {
    if (!user) return;

    const unsubscribe = AppointmentService.listenToUserAppointments(
      user.uid,
      (appointments) => {
        // Get delivery persons with accepted appointments
        const activeDeliveryIds = new Set<string>();
        appointments.forEach((apt) => {
          if (
            apt.providerType === "delivery" &&
            apt.status === "accepted" &&
            apt.deliveryId
          ) {
            activeDeliveryIds.add(apt.deliveryId);
          }
        });
        setActiveAppointments(activeDeliveryIds);
      },
    );

    return () => unsubscribe();
  }, [user]);

  // Fetch delivery/home sampling persons from Firebase with dynamic ratings
  const fetchDeliveryPersons = useCallback(async () => {
    try {
      const users = await getAllUsers("delivery");

      // Additional filter for subtype
      const subtypeFilteredUsers = users.filter((u: any) => {
        if (isHomeSampling) return u.deliveryBoyType === "home_sampling";
        return (
          u.deliveryBoyType === "medicine_delivery" ||
          u.deliveryBoyType === "delivery" ||
          !u.deliveryBoyType
        );
      });

      const deliveryData: DeliveryPerson[] = await Promise.all(
        subtypeFilteredUsers
          .filter((user: User) => user.profileCompleted && user.additionalInfo)
          .map(async (user: User, index: number) => {
            const info = user.additionalInfo as DeliveryInfo | HomeSamplingInfo;
            const fullName =
              `${user.firstname || ""} ${user.lastname || ""}`.trim() ||
              (isHomeSampling ? "Sample Collector" : "Delivery Person");

            // Default available UNLESS explicitly marked as unavailable
            const isAvailable =
              !info.availability ||
              (info.availability.toLowerCase() !== "unavailable" &&
                info.availability.toLowerCase() !== "part-time");

            // Fetch real ratings from Firebase
            let rating = 0;
            let totalDeliveries = 0;
            try {
              const ratingStats =
                await FeedbackComplaintService.getProviderRatingStats(user.uid);
              rating = ratingStats.averageRating || 0;
              totalDeliveries = ratingStats.totalReviews || 0;
            } catch (err) {
              console.log("No ratings for person:", user.uid);
            }

            return {
              id: index + 1,
              name: fullName,
              avatar:
                normalizeImageUrl(info.profileImage) ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`,
              rating,
              totalDeliveries,
              isAvailable,
              deliveryTime: isHomeSampling ? "30-45 min" : "20-30 min",
              distance: info.city || "N/A",
              vehicleType: isHomeSampling
                ? (info as HomeSamplingInfo).qualification || "Certified"
                : (info as DeliveryInfo).vehicleType || "N/A",
              vehicleNumber: isHomeSampling
                ? (info as HomeSamplingInfo).experience || ""
                : (info as DeliveryInfo).vehicleNumber || "",
              uid: user.uid,
            };
          }),
      );

      setDeliveryPersons(deliveryData);
    } catch (error) {
      console.error("Error fetching delivery persons:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getAllUsers]);

  useEffect(() => {
    fetchDeliveryPersons();
  }, [fetchDeliveryPersons]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchDeliveryPersons();
  }, [fetchDeliveryPersons]);

  // Filter based on active filter
  const filteredPersons = useMemo(() => {
    if (filter === "available") {
      return deliveryPersons.filter((p) => p.isAvailable);
    }
    return deliveryPersons;
  }, [filter, deliveryPersons]);

  const handlePersonPress = (person: DeliveryPerson & { uid?: string }) => {
    router.push({
      pathname: "/(protected)/delivery-chat-detail",
      params: {
        deliveryId: person.uid || person.id.toString(),
        deliveryName: person.name,
        deliveryAvatar: person.avatar,
      },
    });
  };

  const handleViewProfile = (person: DeliveryPerson & { uid?: string }) => {
    const navParams: any = {
      id: person.uid || person.id.toString(),
      name: person.name,
      avatar: person.avatar,
      rating: person.rating.toString(),
      totalDeliveries: person.totalDeliveries.toString(),
      isAvailable: person.isAvailable.toString(),
      deliveryTime: person.deliveryTime,
      distance: person.distance,
      openBooking: "false",
    };

    if (isHomeSampling && params.labName) {
      navParams.isHomeSamplingBooking = "true";
      navParams.labId = params.labId;
      navParams.labName = params.labName;
      navParams.selectedServices = params.selectedServices;
      navParams.patientName = params.patientName;
      navParams.patientEmail = params.patientEmail;
      navParams.patientPhone = params.patientPhone;
      navParams.patientAge = params.patientAge;
      navParams.patientAddress = params.patientAddress;
      navParams.patientCity = params.patientCity;
      navParams.patientZipCode = params.patientZipCode;
      navParams.referringDoctor = params.referringDoctor;
      navParams.notes = params.notes;
      navParams.totalAmount = params.totalAmount;
    }

    router.push({
      pathname: isHomeSampling
        ? "/(protected)/sample-collector-profile"
        : "/(protected)/delivery-profile",
      params: navParams,
    });
  };

  const handleBook = (person: DeliveryPerson & { uid?: string }) => {
    // Build base params
    const navParams: any = {
      id: person.uid || person.id.toString(),
      name: person.name,
      avatar: person.avatar,
      rating: person.rating.toString(),
      totalDeliveries: person.totalDeliveries.toString(),
      isAvailable: person.isAvailable.toString(),
      deliveryTime: person.deliveryTime,
      distance: person.distance,
      openBooking: "true",
    };

    // If home sampling with lab booking data, pass it along
    if (isHomeSampling && params.labName) {
      navParams.isHomeSamplingBooking = "true";
      navParams.labId = params.labId;
      navParams.labName = params.labName;
      navParams.selectedServices = params.selectedServices;
      navParams.patientName = params.patientName;
      navParams.patientEmail = params.patientEmail;
      navParams.patientPhone = params.patientPhone;
      navParams.patientAge = params.patientAge;
      navParams.patientAddress = params.patientAddress;
      navParams.patientCity = params.patientCity;
      navParams.patientZipCode = params.patientZipCode;
      navParams.referringDoctor = params.referringDoctor;
      navParams.notes = params.notes;
      navParams.totalAmount = params.totalAmount;
    }

    router.push({
      pathname: isHomeSampling
        ? "/(protected)/sample-collector-profile"
        : "/(protected)/delivery-profile",
      params: navParams,
    });
  };

  if (loading) {
    return (
      <LoadingScreen
        message={
          isHomeSampling
            ? "Loading sample collectors..."
            : "Loading delivery persons..."
        }
      />
    );
  }

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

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
            {isHomeSampling ? "Home Sampling" : "Request Medicine"}
          </Text>
          <View style={styles.headerIcon}>
            <Ionicons
              name={isHomeSampling ? "flask" : "medical"}
              size={22}
              color="rgba(255,255,255,0.9)"
            />
          </View>
        </View>
        <Text style={styles.headerSubtitle}>
          {isHomeSampling
            ? "Select a sample collector for home lab sample collection"
            : "Select a delivery person to chat and request medicine"}
        </Text>
      </LinearGradient>

      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        <Animated.View
          style={{
            flex: 1,
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          }}
        >
          {/* Filter Buttons */}
          <DeliveryFilterButtons
            activeFilter={filter}
            onFilterChange={(newFilter) => setFilter(newFilter)}
          />

          {/* Results Counter */}
          <Text style={[appStyles.bodyText, styles.subtitle]}>
            Showing {filteredPersons.length}{" "}
            {isHomeSampling ? "sample collector" : "delivery person"}
            {filteredPersons.length !== 1 ? "s" : ""}
          </Text>

          {/* Delivery List */}
          <FlatList
            data={filteredPersons}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <DeliveryPersonCard
                {...item}
                onPress={() => handlePersonPress(item)}
                onViewProfile={() => handleViewProfile(item)}
                onBook={() => handleBook(item)}
                hasActiveAppointment={activeAppointments.has(
                  (item as any).uid || "",
                )}
              />
            )}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.primary]}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={appStyles.h2}>
                  {deliveryPersons.length === 0
                    ? isHomeSampling
                      ? "No sample collectors registered"
                      : "No delivery persons registered"
                    : filter === "available"
                      ? isHomeSampling
                        ? "No available sample collectors"
                        : "No available delivery persons"
                      : isHomeSampling
                        ? "No sample collectors found"
                        : "No delivery persons found"}
                </Text>
              </View>
            }
          />
        </Animated.View>
      </SafeAreaView>
    </View>
  );
};

export default RequestMedicine;

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  headerGradient: {
    paddingTop: 50,
    paddingBottom: 30,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    flex: 1,
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
    textAlign: "center",
    marginRight: 40,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
  },
  contentContainer: {
    flex: 1,
    backgroundColor: "#F8F9FA",
    marginTop: -20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
  },
  loadingContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: colors.gray,
  },
  subtitle: {
    paddingHorizontal: sizes.paddingHorizontal,
    marginBottom: 12,
  },
  listContent: {
    paddingHorizontal: sizes.paddingHorizontal,
    paddingBottom: 20,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
});
