import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import StripeService from "@/services/StripeService";
import { colors, Fonts } from "@/constant/theme";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

export default function Earnings() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchEarnings = async () => {
    if (!user) return;
    try {
      if (!refreshing) setLoading(true);
      const data = await StripeService.getEscrowTransactionsByUser(user.uid);
      setTransactions(data);
    } catch (error) {
      console.error("Error fetching earnings:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchEarnings();
  }, [user]);

  const totalEarnings = transactions
    .filter(t => t.status === "released")
    .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);

  const pendingEarnings = transactions
    .filter(t => t.status === "held")
    .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.transactionCard}>
      <View style={styles.txnHeader}>
        <Text style={styles.txnTitle}>{item.entityType ? item.entityType.toUpperCase() : ""}</Text>
        <Text style={[styles.txnStatus,
            item.status === 'released' ? styles.statusSuccess : styles.statusWarning
        ]}>
          {item.status ? item.status.toUpperCase() : ""}
        </Text>
      </View>
      <View style={styles.txnBody}>
        <Text style={styles.txnDate}>
            {new Date(item.createdAt?.seconds * 1000).toLocaleDateString()}
        </Text>
        <Text style={styles.txnAmount}>
            Rs. {item.amount}
        </Text>
      </View>
      <Text style={styles.txnSubtitle}>Transaction ID: {item.id}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={[colors.primary, "#00C853"]} style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Earnings & Balance</Text>
      </LinearGradient>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderItem}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => {
                setRefreshing(true);
                fetchEarnings();
            }} />
          }
          ListHeaderComponent={
            <View style={styles.summaryContainer}>
                <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Total Received</Text>
                    <Text style={styles.summaryValue}>Rs. {totalEarnings.toLocaleString()}</Text>
                </View>
                <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Pending Release</Text>
                    <Text style={[styles.summaryValue, { color: colors.warning }]}>Rs. {pendingEarnings.toLocaleString()}</Text>
                </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="card-outline" size={64} color={colors.gray} />
              <Text style={styles.emptyText}>No earnings found yet.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F9FA",
  },
  header: {
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  backBtn: {
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: "#FFF",
  },
  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    padding: 16,
  },
  summaryContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: "#FFF",
    padding: 16,
    borderRadius: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  summaryLabel: {
    fontSize: 14,
    color: colors.gray,
    fontFamily: Fonts.regular,
    marginBottom: 8,
  },
  summaryValue: {
    fontSize: 20,
    color: colors.primary,
    fontFamily: Fonts.bold,
  },
  transactionCard: {
    backgroundColor: "#FFF",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
  },
  txnHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  txnTitle: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
  },
  txnStatus: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusSuccess: {
    color: colors.success,
    borderColor: colors.success,
    backgroundColor: `${colors.success}15`,
  },
  statusWarning: {
    color: colors.warning,
    borderColor: colors.warning,
    backgroundColor: `${colors.warning}15`,
  },
  txnBody: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 4,
  },
  txnDate: {
    fontSize: 12,
    color: colors.gray,
  },
  txnAmount: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: colors.black,
  },
  txnSubtitle: {
    fontSize: 10,
    color: colors.gray,
    marginTop: 4,
  },
  emptyContainer: {
    paddingTop: 60,
    alignItems: "center",
  },
  emptyText: {
    marginTop: 12,
    fontSize: 16,
    color: colors.gray,
    fontFamily: Fonts.medium,
  }
});