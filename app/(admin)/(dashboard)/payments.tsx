import AppButton from "@/component/AppButton";
import LoadingScreen from "@/component/LoadingScreen";
import SectionHeader from "@/component/SectionHeader";
import { useToast } from "@/component/Toast/ToastProvider";
import { colors, Fonts, sizes } from "@/constant/theme";
import NotificationService from "@/services/NotificationService";
import StripeService, { EscrowTransaction } from "@/services/StripeService";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    FlatList,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

export default function AdminPaymentsScreen() {
  const { show } = useToast();
  const [filter, setFilter] = useState<"all" | "pending_release" | "completed">(
    "all",
  );
  const [transactions, setTransactions] = useState<EscrowTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [releasingId, setReleasingId] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const totalEarnings = transactions.reduce((sum, txn) => sum + txn.amount, 0);
  const readyToRelease = transactions
    .filter((t) => t.status === "pending_release")
    .reduce(
      (sum, txn) => sum + (txn.amount - (txn.amount * txn.commission) / 100),
      0,
    );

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
    fetchTransactions();
  }, []);

  const fetchTransactions = async () => {
    setLoading(true);
    const data = await StripeService.getAllAdminTransactions();
    setTransactions(data);
    setLoading(false);
  };

  const handleReleasePayment = async (item: EscrowTransaction) => {
    try {
      if (!item.id) return;
      setReleasingId(item.id);
      await StripeService.updateTransactionStatus(item.id, "completed");

      // Notify the provider
      const payoutAmount = item.amount - (item.amount * item.commission) / 100;
      if (item.receiver_id) {
        await NotificationService.createNotification(
          item.receiver_id,
          "status",
          "Payment Released",
          `Admin has successfully released your payment of Rs ${payoutAmount} into your earnings balance.`,
          { kind: "payment_released", transactionId: item.id },
        );
      }

      show({
        type: "success",
        text1: "Released",
        text2: `Payment released to ${item.providerName}`,
      });
      await fetchTransactions();
    } catch (error) {
      show({
        type: "error",
        text1: "Failed",
        text2: "Failed to release payment",
      });
    } finally {
      setReleasingId(null);
    }
  };

  const renderTransactionCard = ({ item }: { item: EscrowTransaction }) => {
    const isPendingRelease = item.status === "pending_release";
    const bgStatus = isPendingRelease
      ? "#FFF9C4"
      : item.status === "completed"
        ? "#C8E6C9"
        : item.status === "locked"
          ? "#E0E0E0"
          : "#FFCDD2";
    const textStatus = isPendingRelease
      ? "#FBC02D"
      : item.status === "completed"
        ? "#388E3C"
        : item.status === "locked"
          ? "#757575"
          : "#D32F2F";
    const payoutAmount = item.amount - (item.amount * item.commission) / 100;

    return (
      <View style={styles.transactionCard}>
        <View style={styles.txnHeader}>
          <Text style={styles.txnId}>{item.id?.slice(0, 8).toUpperCase()}</Text>
          <View style={[styles.statusBadge, { backgroundColor: bgStatus }]}>
            <Text style={[styles.statusText, { color: textStatus }]}>
              {item.status.replace("_", " ").toUpperCase()}
            </Text>
          </View>
        </View>
        <Text style={styles.providerName}>To: {item.providerName}</Text>
        <View style={styles.txnDetailsRow}>
          <Text style={styles.detailText}>Total: Rs {item.amount}</Text>
          <Text style={styles.detailText}>Comm: {item.commission}%</Text>
          <Text style={styles.detailTextBold}>Payout: Rs {payoutAmount}</Text>
        </View>
        {isPendingRelease && (
          <AppButton
            title={
              releasingId === item.id ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <ActivityIndicator size="small" color={colors.white} />
                  <Text
                    style={{
                      color: colors.white,
                      fontFamily: Fonts.semiBold,
                      fontSize: 13,
                    }}
                  >
                    Releasing...
                  </Text>
                </View>
              ) : (
                "Release Payment"
              )
            }
            onPress={() => handleReleasePayment(item)}
            disabled={releasingId === item.id}
            style={styles.releaseBtn}
          />
        )}
      </View>
    );
  };

  if (loading && transactions.length === 0) {
    return (
      <LoadingScreen
        icon="wallet"
        message="Loading earnings..."
        color="#1E293B"
      />
    );
  }

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor="#1E293B" />
      <LinearGradient
        colors={["#1E293B", "#334155", "#475569"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Earnings Management</Text>
          <Text style={styles.headerSubtitle}>
            Manage platform earnings and payments
          </Text>
          <View style={styles.headerStats}>
            <View style={styles.headerStatItem}>
              <Text style={styles.headerStatValue}>Rs {totalEarnings}</Text>
              <Text style={styles.headerStatLabel}>Total Earnings</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStatItem}>
              <Text
                style={[styles.headerStatValue, { color: colors.lightGreen }]}
              >
                Rs {readyToRelease}
              </Text>
              <Text style={styles.headerStatLabel}>Ready to Release</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      <Animated.View
        style={[
          styles.contentContainer,
          { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
        ]}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <SectionHeader title="Transaction History" />
          <View style={styles.filterTabs}>
            {["all", "pending_release", "completed"].map((tab) => (
              <TouchableOpacity
                key={tab}
                style={[styles.filterTab, filter === tab && styles.activeTab]}
                onPress={() => setFilter(tab as any)}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    filter === tab && styles.activeTabText,
                  ]}
                >
                  {tab.replace("_", " ").toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {loading ? (
            <ActivityIndicator
              size="large"
              color={"#1E293B"}
              style={{ marginTop: 20 }}
            />
          ) : (
            <FlatList
              data={
                filter === "all"
                  ? transactions
                  : transactions.filter((t) => t.status === filter)
              }
              keyExtractor={(item) => item.id || Math.random().toString()}
              renderItem={renderTransactionCard}
              scrollEnabled={false}
              contentContainerStyle={{
                paddingHorizontal: sizes.paddingHorizontal,
                paddingBottom: 100,
              }}
            />
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: "#F8FAFC" },
  contentContainer: {
    flex: 1,
    marginTop: -20,
    backgroundColor: "#F8FAFC",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
  },
  headerGradient: {
    paddingTop: 60,
    paddingBottom: 40,
    paddingHorizontal: sizes.paddingHorizontal,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  headerContent: { marginTop: 10 },
  headerTitle: {
    fontSize: 28,
    fontFamily: Fonts.bold,
    color: "#F8FAFC",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 15,
    fontFamily: Fonts.regular,
    color: "#94A3B8",
    marginBottom: 20,
  },
  headerStats: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
  },
  headerStatItem: { flex: 1, alignItems: "center" },
  headerStatDivider: {
    width: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    marginHorizontal: 15,
  },
  headerStatValue: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: "#FFFFFF",
    marginBottom: 4,
  },
  headerStatLabel: { fontSize: 13, fontFamily: Fonts.medium, color: "#CBD5E1" },
  filterTabs: {
    flexDirection: "row",
    paddingHorizontal: sizes.paddingHorizontal,
    marginBottom: 15,
    gap: 10,
  },
  filterTab: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.lightGray,
  },
  activeTab: { backgroundColor: colors.primary },
  filterTabText: { fontFamily: Fonts.medium, color: colors.gray },
  activeTabText: { color: colors.white },
  transactionCard: {
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 12,
    marginBottom: 15,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  txnHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  txnId: { fontSize: 14, fontFamily: Fonts.semiBold, color: colors.black },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  statusText: { fontSize: 10, fontFamily: Fonts.bold },
  providerName: { fontSize: 16, fontFamily: Fonts.medium, marginVertical: 5 },
  txnDetailsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 10,
  },
  detailText: { fontSize: 13, color: colors.gray, fontFamily: Fonts.regular },
  detailTextBold: { fontSize: 14, color: "#1E293B", fontFamily: Fonts.bold },
  releaseBtn: { height: 45, marginTop: 10 },
});
