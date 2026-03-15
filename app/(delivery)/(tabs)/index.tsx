import NotificationIconWithBadge from "@/component/NotificationIconWithBadge";
import PremiumActionCard from "@/component/PremiumActionCard";
import SectionHeader from "@/component/SectionHeader";
import WelcomeHeader from "@/component/WelcomeHeader";
import { colors, Fonts, sizes } from "@/constant/theme";
import {
  DeliveryInfo,
  HomeSamplingInfo,
  useAuthContext,
} from "@/hooks/useFirebaseAuth";
import AppointmentService, { Appointment } from "@/services/AppointmentService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Animatable from "react-native-animatable";

const DeliveryDashboard = () => {
  const { user } = useAuthContext();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const isHomeSampling = user?.role === "home_sampling";

  const additionalInfo = useMemo(() => {
    return user?.additionalInfo as
      | (DeliveryInfo & HomeSamplingInfo)
      | undefined;
  }, [user]);

  const fullName =
    `${user?.firstname || ""} ${user?.lastname || ""}`.trim() ||
    (isHomeSampling ? "Sample Collector" : "Delivery Partner");

  // Listen to appointments
  useEffect(() => {
    if (!user) return;

    const unsubscribe = AppointmentService.listenToDeliveryAppointments(
      user.uid,
      (fetchedAppointments) => {
        setAppointments(fetchedAppointments);
        setRefreshing(false);
      },
    );

    return () => unsubscribe();
  }, [user]);

  const stats = useMemo(
    () => ({
      pending: appointments.filter((a) => a.status === "pending").length,
      active: appointments.filter((a) => a.status === "accepted").length,
      completed: appointments.filter((a) => a.status === "completed").length,
    }),
    [appointments],
  );

  const onRefresh = () => {
    setRefreshing(true);
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      {/* Gradient Header - matching user dashboard */}
      <View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 100,
          elevation: 20,
        }}
      >
        <LinearGradient
          colors={[colors.primary, "#00B976", "#00D68F"] as const}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.headerGradient}
        >
          <WelcomeHeader
            greeting="Welcome back,"
            name={fullName}
            subtitle={
              isHomeSampling
                ? additionalInfo?.qualification
                : additionalInfo?.vehicleType
            }
            avatar={additionalInfo?.profileImage}
            whiteText={true}
            rightAction={<NotificationIconWithBadge color={colors.white} />}
            showGradientBg={false}
          />

          {/* Stats in Header */}
          <View style={styles.headerStats}>
            <View style={styles.headerStatItem}>
              <View style={styles.headerStatIcon}>
                <Ionicons name="time" size={18} color={colors.white} />
              </View>
              <Text style={styles.headerStatValue}>{stats.pending}</Text>
              <Text style={styles.headerStatLabel}>Pending</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStatItem}>
              <View style={styles.headerStatIcon}>
                <Ionicons
                  name={isHomeSampling ? "flask" : "bicycle"}
                  size={18}
                  color={colors.white}
                />
              </View>
              <Text style={styles.headerStatValue}>{stats.active}</Text>
              <Text style={styles.headerStatLabel}>Active</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStatItem}>
              <View style={styles.headerStatIcon}>
                <Ionicons
                  name="checkmark-done"
                  size={18}
                  color={colors.white}
                />
              </View>
              <Text style={styles.headerStatValue}>{stats.completed}</Text>
              <Text style={styles.headerStatLabel}>Completed</Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            progressViewOffset={220}
          />
        }
      >
        {/* Quick Action - Pending Requests Alert */}
        {stats.pending > 0 && (
          <Animatable.View animation="fadeInUp" delay={200}>
            <TouchableOpacity
              style={styles.alertCard}
              onPress={() => router.push("/(delivery)/(tabs)/requests")}
              activeOpacity={0.9}
            >
              <LinearGradient
                colors={["#FF9800", "#FF5722"] as const}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.alertGradient}
              >
                <View style={styles.alertContent}>
                  <View style={styles.alertIconContainer}>
                    <Ionicons
                      name="notifications"
                      size={28}
                      color={colors.white}
                    />
                  </View>
                  <View style={styles.alertTextContainer}>
                    <Text style={styles.alertTitle}>New Requests!</Text>
                    <Text style={styles.alertSubtitle}>
                      You have {stats.pending} pending{" "}
                      {isHomeSampling ? "sampling" : "delivery"} request
                      {stats.pending > 1 ? "s" : ""}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={24}
                    color={colors.white}
                  />
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </Animatable.View>
        )}

        {/* Quick Actions */}
        <View style={styles.actionsSection}>
          <SectionHeader
            title="Quick Actions"
            icon="flash"
            animation="fadeInUp"
            delay={300}
          />

          <PremiumActionCard
            title="View Requests"
            subtitle={
              isHomeSampling
                ? "Accept or reject sampling requests"
                : "Accept or reject delivery requests"
            }
            icon="clipboard"
            gradient
            onPress={() => router.push("/(delivery)/(tabs)/requests")}
            animation="fadeInUp"
            delay={350}
            style={{ marginTop: 45 }}
          />

          <PremiumActionCard
            title="Customer Chats"
            subtitle="View and respond to messages"
            icon="chatbubbles"
            color="#9C27B0"
            onPress={() => router.push("/(delivery)/(tabs)/delivery-chats")}
            animation="fadeInUp"
            delay={400}
          />

          <PremiumActionCard
            title="Edit Profile"
            subtitle={
              isHomeSampling
                ? "Update your sampling information"
                : "Update your delivery information"
            }
            icon="person"
            color="#2196F3"
            onPress={() => router.push("/(delivery)/edit-profile")}
            animation="fadeInUp"
            delay={450}
          />
        </View>

        {/* Tips Card */}
        <Animatable.View
          animation="fadeInUp"
          delay={500}
          style={styles.tipsContainer}
        >
          <LinearGradient
            colors={["#667eea", "#764ba2"] as const}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.tipsBanner}
          >
            <View style={styles.tipsIconContainer}>
              <Ionicons name="bulb" size={28} color="#FFD700" />
            </View>
            <View style={styles.tipsContent}>
              <Text style={styles.tipsTitle}>Pro Tip</Text>
              <Text style={styles.tipsText}>
                {isHomeSampling
                  ? "Handle samples with care and respond quickly for better ratings!"
                  : "Respond quickly to delivery requests for better ratings and more customers!"}
              </Text>
            </View>
          </LinearGradient>
        </Animatable.View>
      </ScrollView>
    </View>
  );
};

export default DeliveryDashboard;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerGradient: {
    paddingTop: 50,
    paddingBottom: 28,
    paddingHorizontal: sizes.paddingHorizontal,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 250,
    paddingBottom: 120,
  },
  headerStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 16,
  },
  headerStatItem: {
    alignItems: "center",
    flex: 1,
  },
  headerStatIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  headerStatValue: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
  },
  headerStatLabel: {
    fontSize: 11,
    fontFamily: Fonts.regular,
    color: "rgba(255,255,255,0.8)",
    marginTop: 2,
  },
  headerStatDivider: {
    width: 1,
    height: 40,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  alertCard: {
    marginHorizontal: 20,
    marginBottom: 20,
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#FF5722",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  alertGradient: {
    padding: 16,
  },
  alertContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  alertIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  alertTextContainer: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.white,
  },
  alertSubtitle: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: "rgba(255,255,255,0.9)",
    marginTop: 2,
  },
  actionsSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  tipsContainer: {
    paddingHorizontal: 20,
    marginBottom: 120,
  },
  tipsBanner: {
    flexDirection: "row",
    borderRadius: 20,
    padding: 20,
    overflow: "hidden",
    width: "100%",
    alignSelf: "stretch",
  },
  tipsIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  tipsContent: {
    flex: 1,
    justifyContent: "center",
  },
  tipsTitle: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.white,
    marginBottom: 6,
  },
  tipsText: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: "rgba(255,255,255,0.9)",
    lineHeight: 18,
  },
});
