import DashboardStatCard from "@/component/DashboardStatCard";
import QuickActionCard from "@/component/QuickActionCard";
import WelcomeHeader from "@/component/WelcomeHeader";
import { colors, Fonts, sizes } from "@/constant/theme";
import { LabInfo, useAuthContext } from "@/hooks/useFirebaseAuth";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    Animated,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import LabTestService, { LabTestRequest } from "@/services/LabTestService";

const LabDashboard = () => {
  const router = useRouter();
  const { user } = useAuthContext();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const [testRequests, setTestRequests] = useState<LabTestRequest[]>([]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = LabTestService.listenToLabTestRequests(user.uid, (requests) => {
      setTestRequests(requests);
    });
    return () => unsubscribe();
  }, [user]);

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

  // Get lab info
  const labInfo = useMemo(() => {
    return user?.additionalInfo as LabInfo | undefined;
  }, [user]);

  const fullName =
    `${user?.firstname || ""} ${user?.lastname || ""}`.trim() || "Lab Admin";

  const pendingCount = testRequests.filter(r => r.status === "pending").length;
  const processingCount = testRequests.filter(r => r.status === "processing").length;
  const completedCount = testRequests.filter(r => r.status === "completed" || r.status === "report_ready").length;
  const totalTodayCount = testRequests.filter(r => {
    const todayStr = new Date().toDateString();
    const reqDate = r.createdAt?.toDate ? r.createdAt.toDate().toDateString() : new Date().toDateString();
    return todayStr === reqDate;
  }).length;

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      <LinearGradient
        colors={[colors.primary, "#00B976", "#00D68F"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <WelcomeHeader
          greeting="Welcome back,"
          name={fullName}
          subtitle={labInfo?.labName}
          avatar={labInfo?.profileImage}
          whiteText={true}
          rightAction={
            <TouchableOpacity
              onPress={() => router.push("/(lab)/notifications")}
            >
              <Ionicons
                name="notifications-outline"
                size={22}
                color={colors.white}
              />
            </TouchableOpacity>
          }
        />
      </LinearGradient>

      {/* Content Area */}
      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {/* Stats Grid - Appointment Stats */}
            <View style={styles.statsContainer}>
              <DashboardStatCard
                title="Pending"
                value={pendingCount.toString()}
                icon="time-outline"
                color="#FF9800"
                containerStyle={styles.statCardHalf}
              />
              <DashboardStatCard
                title="Processing"
                value={processingCount.toString()}
                icon="flask"
                color="#9C27B0"
                containerStyle={styles.statCardHalf}
              />
              <DashboardStatCard
                title="Completed"
                value={completedCount.toString()}
                icon="checkmark-circle"
                color="#4CAF50"
                containerStyle={styles.statCardHalf}
              />
              <DashboardStatCard
                title="Total Today"
                value={totalTodayCount.toString()}
                icon="analytics"
                color={colors.primary}
                containerStyle={styles.statCardHalf}
              />
            </View>

            {/* Quick Actions */}
            <View style={styles.quickActionsContainer}>
              <Text style={styles.sectionTitle}>Quick Actions</Text>
              <QuickActionCard
                title="Test Requests"
                subtitle="View and manage test requests"
                icon="flask"
                color={colors.primary}
                onPress={() => router.push("/(lab)/(tabs)/test-requests")}
              />
              <QuickActionCard
                title="Reports"
                subtitle="View and send reports"
                icon="document-text"
                color="#FF9800"
                onPress={() => router.push("/(lab)/(tabs)/reports")}
              />
              <QuickActionCard
                title="Edit Profile"
                subtitle="Update lab information"
                icon="settings"
                color="#9C27B0"
                onPress={() => router.push("/(lab)/edit-profile")}
              />
            </View>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

export default LabDashboard;

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: colors.primary,
  },

  headerGradient: {
    paddingTop: 50,
    paddingBottom: 24,
    paddingHorizontal: sizes.paddingHorizontal,
    zIndex: 10,
    elevation: 8,
  },

  headerContent: {
    width: "100%",
  },

  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  headerRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  welcomeText: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: "rgba(255,255,255,0.8)",
  },

  nameText: {
    fontSize: 24,
    fontFamily: Fonts.bold,
    color: colors.white,
    marginTop: 4,
  },

  headerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.white,
    justifyContent: "center",
    alignItems: "center",
  },

  headerNotify: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.08)",
    justifyContent: "center",
    alignItems: "center",
  },

  labBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    alignSelf: "flex-start",
    marginBottom: 16,
    gap: 6,
  },

  labBadgeText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: colors.white,
  },

  headerStats: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },

  headerStatItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  headerStatLabel: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: colors.white,
  },

  headerStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: "rgba(255,255,255,0.3)",
    marginHorizontal: 8,
  },

  contentContainer: {
    flex: 1,
    backgroundColor: "#F8F9FA",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -10,
  },

  scrollContent: {
    flexGrow: 1,
    padding: sizes.paddingHorizontal,
    paddingBottom: 100,
  },

  statsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 24,
    gap: 12,
  },

  statCardHalf: {
    width: "48%",
  },

  sectionTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.text,
    marginBottom: 16,
  },

  quickActionsContainer: {
    marginBottom: 24,
  },

  infoSection: {
    paddingBottom: 20,
  },

  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },

  infoIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },

  infoContent: {
    flex: 1,
  },

  infoLabel: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.gray,
    marginBottom: 2,
  },

  infoValue: {
    fontSize: 15,
    fontFamily: Fonts.medium,
    color: colors.text,
  },
});
