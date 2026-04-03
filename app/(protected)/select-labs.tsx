import AppButton from "@/component/AppButton";
import FilterChip from "@/component/FilterChip";
import LabCard, { LabCardData } from "@/component/LabCard";
import LoadingScreen from "@/component/LoadingScreen";
import { colors, Fonts, sizes } from "@/constant/theme";
import { LabInfo, useAuthContext, User } from "@/hooks/useFirebaseAuth";
import FeedbackComplaintService from "@/services/FeedbackComplaintService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type FilterType = "all" | "home" | "rated" | "popular";

const LABS_CACHE_TTL_MS = 120000;
let labsCache: { data: LabCardData[]; timestamp: number } | null = null;

const SelectLabs = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { getAllUsers } = useAuthContext();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLab, setSelectedLab] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<FilterType>("all");
  const [labs, setLabs] = useState<LabCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Animation refs
  const headerAnim = useRef(new Animated.Value(0)).current;

  const filters: Array<{
    key: FilterType;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    { key: "all", label: "All", icon: "apps" },
    { key: "home", label: "Home Sample", icon: "home" },
    { key: "rated", label: "Top Rated", icon: "star" },
    { key: "popular", label: "Popular", icon: "trending-up" },
  ];

  useEffect(() => {
    Animated.timing(headerAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, []);

  // Fetch labs from Firebase
  const fetchLabs = useCallback(async (forceRefresh = false) => {
    const now = Date.now();

    if (labsCache?.data?.length) {
      setLabs(labsCache.data);
      setLoading(false);

      const cacheAge = now - labsCache.timestamp;
      if (!forceRefresh && cacheAge < LABS_CACHE_TTL_MS) {
        setRefreshing(false);
        return;
      }
    }

    try {
      const users = await getAllUsers("Lab");
      const baseLabsData: LabCardData[] = users
        .filter((user: User) => user.profileCompleted && user.additionalInfo)
        .map((user: User) => {
          const info = user.additionalInfo as LabInfo;
          const labName =
            info.labName ||
            `${user.firstname || ""} ${user.lastname || ""}`.trim() ||
            "Lab";

          const homeCollectionEnabled =
            info.homeSampling === true ||
            String(info.homeSampling).toLowerCase() === "true";

          return {
            id: user.uid,
            name: labName,
            description:
              info.servicesOffered ||
              "Comprehensive diagnostic & testing services",
            image: info.profileImage ? { uri: info.profileImage } : null,
            rating: 0,
            reviews: 0,
            distance: info.city || "N/A",
            openTime: info.operatingHours || "8:00 AM - 8:00 PM",
            testsAvailable: 100,
            accredited: !!info.licenseNumber,
            homeCollection: homeCollectionEnabled,
            city: info.city || "",
            servicesOffered: info.servicesOffered || "",
          };
        });

      setLabs(baseLabsData);
      labsCache = { data: baseLabsData, timestamp: Date.now() };
      setLoading(false);
      setRefreshing(false);

      Promise.allSettled(
        baseLabsData.map((lab) =>
          FeedbackComplaintService.getProviderRatingStats(lab.id),
        ),
      )
        .then((ratingResults) => {
          setLabs((currentLabs) => {
            const updatedLabs = currentLabs.map((lab, index) => {
              const result = ratingResults[index];
              if (result?.status === "fulfilled") {
                return {
                  ...lab,
                  rating: result.value.averageRating || 0,
                  reviews: result.value.totalReviews || 0,
                };
              }
              return lab;
            });

            labsCache = { data: updatedLabs, timestamp: Date.now() };
            return updatedLabs;
          });
        })
        .catch((error) => {
          console.log("Ratings background fetch failed:", error);
        });
    } catch (error) {
      console.error("Error fetching labs:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getAllUsers]);

  useEffect(() => {
    fetchLabs();
  }, [fetchLabs]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLabs(true);
  }, [fetchLabs]);

  // Filter labs
  const filteredLabs = useMemo(() => {
    return labs
      .filter(
        (lab) =>
          lab.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          lab.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
          lab.city.toLowerCase().includes(searchQuery.toLowerCase()),
      )
      .filter((lab) => {
        if (selectedFilter === "home") return lab.homeCollection;
        if (selectedFilter === "rated") return lab.rating >= 4.0;
        if (selectedFilter === "popular") return lab.reviews > 50;
        return true;
      })
      .sort((a, b) => {
        if (selectedFilter === "rated") return b.rating - a.rating;
        if (selectedFilter === "popular") return b.reviews - a.reviews;
        return 0;
      });
  }, [labs, searchQuery, selectedFilter]);

  // Stats
  const stats = useMemo(() => {
    const total = labs.length;
    const accredited = labs.filter((l) => l.accredited).length;
    const homeService = labs.filter((l) => l.homeCollection).length;
    return { total, accredited, homeService };
  }, [labs]);

  const handleContinue = () => {
    const lab = labs.find((l) => l.id === selectedLab);
    if (lab) {
      router.push({
        pathname: "/(protected)/lab-services",
        params: {
          labId: lab.id,
          labName: lab.name,
          homeCollection: lab.homeCollection.toString(),
          labImage: JSON.stringify(lab.image),
        },
      });
    }
  };

  const handleViewLabProfile = (lab: LabCardData) => {
    const imageUri =
      lab.image && typeof lab.image === "object" && "uri" in lab.image
        ? (lab.image as { uri: string }).uri
        : "";
    router.push({
      pathname: "/(protected)/lab-profile",
      params: {
        id: lab.id,
        name: lab.name,
        description: lab.description,
        image: imageUri,
        rating: lab.rating.toString(),
        reviews: lab.reviews.toString(),
        distance: lab.distance,
        openTime: lab.openTime,
        testsAvailable: lab.testsAvailable.toString(),
        accredited: lab.accredited.toString(),
        homeCollection: lab.homeCollection.toString(),
        city: lab.city,
        servicesOffered: lab.servicesOffered,
      },
    });
  };

  if (loading) {
    return (
      <LoadingScreen
        icon="flask"
        message="Finding best labs for you..."
        color={colors.primary}
      />
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      {/* Gradient Header */}
      <LinearGradient
        colors={[colors.primary, "#00C853", "#00E676"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 10 }]}
      >
        <Animated.View
          style={[
            styles.headerContent,
            {
              opacity: headerAnim,
              transform: [
                {
                  translateY: headerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-20, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Select Lab</Text>
            <Text style={styles.headerSubtitle}>
              Choose your preferred diagnostic center
            </Text>
          </View>

          <View style={styles.headerIconContainer}>
            <Ionicons name="flask" size={24} color={colors.white} />
          </View>
        </Animated.View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color={colors.gray} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search labs, tests, or locations..."
            placeholderTextColor={colors.gray}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={20} color={colors.gray} />
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      {/* Main Content */}
      <View style={styles.content}>
        {/* Stats Row */}
        {/* <View style={styles.statsRow}>
          <StatCard
            icon="flask"
            value={stats.total}
            label="Labs"
            color={colors.primary}
          />
          <StatCard
            icon="shield-checkmark"
            value={stats.accredited}
            label="Verified"
            color="#4CAF50"
          />
          <StatCard
            icon="home"
            value={stats.homeService}
            label="Home Visit"
            color="#FF9800"
          />
        </View> */}

        {/* Filter Chips */}
        <View style={{ marginTop: 12, backgroundColor: "white" }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersContainer}
          >
            {filters.map((filter) => (
              <FilterChip
                key={filter.key}
                label={filter.label}
                icon={filter.icon}
                isActive={selectedFilter === filter.key}
                onPress={() => setSelectedFilter(filter.key)}
              />
            ))}
          </ScrollView>
        </View>
        {/* Results Header */}
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsCount}>
            {filteredLabs.length} {filteredLabs.length === 1 ? "Lab" : "Labs"}{" "}
            Available
          </Text>
          {selectedLab && (
            <View style={styles.selectedIndicator}>
              <Ionicons
                name="checkmark-circle"
                size={16}
                color={colors.primary}
              />
              <Text style={styles.selectedIndicatorText}>1 Selected</Text>
            </View>
          )}
        </View>

        {/* Labs List */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.labsList}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {filteredLabs.length > 0 ? (
            filteredLabs.map((lab, index) => (
              <LabCard
                key={lab.id}
                lab={lab}
                index={index}
                isSelected={selectedLab === lab.id}
                onSelect={() => setSelectedLab(lab.id)}
                onViewProfile={() => handleViewLabProfile(lab)}
              />
            ))
          ) : (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="flask-outline" size={64} color={colors.gray} />
              </View>
              <Text style={styles.emptyTitle}>No Labs Found</Text>
              <Text style={styles.emptyText}>
                {labs.length === 0
                  ? "No labs are registered yet"
                  : "Try adjusting your search or filters"}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>

      {/* Bottom CTA */}
      <View
        style={[styles.bottomContainer, { paddingBottom: insets.bottom + 16 }]}
      >
        <View style={styles.bottomContent}>
          {selectedLab && (
            <View style={styles.selectedLabInfo}>
              <Ionicons name="flask" size={18} color={colors.primary} />
              <Text style={styles.selectedLabText} numberOfLines={1}>
                {labs.find((l) => l.id === selectedLab)?.name}
              </Text>
            </View>
          )}
          <AppButton
            title="Continue to Services"
            onPress={handleContinue}
            disabled={!selectedLab}
            containerStyle={[
              styles.continueButton,
              !selectedLab && styles.continueButtonDisabled,
            ]}
            textStyle={[
              styles.continueButtonText,
              !selectedLab && styles.continueButtonTextDisabled,
            ]}
            gradientColors={
              selectedLab ? [colors.primary, "#00D68F"] : undefined
            }
          />
        </View>
      </View>
    </View>
  );
};

export default SelectLabs;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9F9F9",
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: Fonts.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: "rgba(255,255,255,0.85)",
    marginTop: 2,
  },
  headerIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
    gap: 12,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: colors.black,
  },
  content: {
    flex: 1,
    paddingHorizontal: sizes.paddingHorizontal,
  },
  statsRow: {
    flexDirection: "row",
    marginTop: 16,
    gap: 10,
  },
  filtersContainer: {
    paddingVertical: 12,
  },
  resultsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  resultsCount: {
    fontSize: 15,
    fontFamily: Fonts.semiBold,
    color: colors.black,
  },
  selectedIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary + "15",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  selectedIndicatorText: {
    fontSize: 12,
    fontFamily: Fonts.semiBold,
    color: colors.primary,
  },
  labsList: {
    paddingBottom: 120,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#F0F0F0",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.gray,
    textAlign: "center",
  },
  bottomContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
    paddingTop: 16,
    paddingHorizontal: sizes.paddingHorizontal,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 12,
  },
  bottomContent: {
    gap: 12,
  },
  selectedLabInfo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary + "10",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 10,
  },
  selectedLabText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: colors.primary,
  },
  continueButton: {
    borderRadius: 16,
    paddingVertical: 16,
  },
  continueButtonDisabled: {
    backgroundColor: "#E0E0E0",
    opacity: 1,
  },
  continueButtonText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
  },
  continueButtonTextDisabled: {
    color: "#999",
  },
});
