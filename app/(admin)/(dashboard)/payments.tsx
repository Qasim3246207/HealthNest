import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, Fonts, sizes } from "@/constant/theme";
import SectionHeader from "@/component/SectionHeader";
import AppButton from "@/component/AppButton";
import SafepayService, { EscrowTransaction } from "@/services/SafepayService";

export default function AdminPaymentsScreen() {
  const [filter, setFilter] = useState<"all" | "pending_release" | "completed">("all");
  const [transactions, setTransactions] = useState<EscrowTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Stats Data
  const totalEscrow = transactions.reduce((sum, txn) => sum + txn.amount, 0);
  const readyToRelease = transactions
    .filter(t => t.status === "pending_release")
    .reduce((sum, txn) => sum + (txn.amount - (txn.amount * txn.commission) / 100), 0);

  useEffect(() => {
    fetchTransactions();
  }, []);

  const fetchTransactions = async () => {
    setLoading(true);
    const data = await SafepayService.getAllAdminTransactions();
    setTransactions(data);
    setLoading(false);
  };

  const handleReleasePayment = async (item: EscrowTransaction) => {
    try {
      if (!item.id) return;
      await SafepayService.updateTransactionStatus(item.id, "completed");
      alert(`Released to ${item.providerName}`);
      fetchTransactions(); // Refresh data
    } catch (error) {
      alert("Failed to release payment");
    }
  };

  const renderTransactionCard = ({ item }: { item: EscrowTransaction }) => {
    const isPendingRelease = item.status === "pending_release";
    const bgStatus = isPendingRelease ? "#FFF9C4" : item.status === "completed" ? "#C8E6C9" : "#FFCDD2";
    const textStatus = isPendingRelease ? "#FBC02D" : item.status === "completed" ? "#388E3C" : "#D32F2F";
    const payoutAmount = item.amount - (item.amount * item.commission) / 100;

    return (
      <View style={styles.transactionCard}>
        <View style={styles.txnHeader}>
          <Text style={styles.txnId}>{item.id?.slice(0, 8).toUpperCase()}</Text>
          <View style={[styles.statusBadge, { backgroundColor: bgStatus }]}>
            <Text style={[styles.statusText, { color: textStatus }]}>{item.status.replace("_", " ").toUpperCase()}</Text>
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
            title="Release Payment"
            onPress={() => handleReleasePayment(item)}
            style={styles.releaseBtn}
          />
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Payments & Escrow</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Financial Overview */}
        <View style={styles.overviewContainer}>
          <View style={styles.overviewCard}>
            <Text style={styles.overviewValue}>Rs {totalEscrow}</Text>
            <Text style={styles.overviewLabel}>Total in Escrow</Text>
          </View>
          <View style={[styles.overviewCard, { backgroundColor: colors.lightGreen }]}>
            <Text style={[styles.overviewValue, { color: colors.primary }]}>Rs {readyToRelease}</Text>
            <Text style={styles.overviewLabel}>Ready to Release</Text>
          </View>
        </View>

        <SectionHeader title="Transaction History" />
        
        {/* Simple Tabs */}
        <View style={styles.filterTabs}>
          {["all", "pending_release", "completed"].map(tab => (
            <TouchableOpacity 
              key={tab} 
              style={[styles.filterTab, filter === tab && styles.activeTab]}
              onPress={() => setFilter(tab as any)}
            >
              <Text style={[styles.filterTabText, filter === tab && styles.activeTabText]}>
                {tab.replace("_", " ").toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
           <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
        ) : (
          <FlatList
            data={filter === "all" ? transactions : transactions.filter(t => t.status === filter)}
            keyExtractor={(item) => item.id || Math.random().toString()}
            renderItem={renderTransactionCard}
            scrollEnabled={false}
            contentContainerStyle={{ paddingHorizontal: sizes.paddingHorizontal, paddingBottom: 100 }}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { padding: sizes.paddingHorizontal, backgroundColor: "#1E293B", paddingBottom: 20 },
  headerTitle: { fontSize: 24, fontFamily: Fonts.bold, color: colors.white },
  overviewContainer: { flexDirection: "row", padding: sizes.paddingHorizontal, gap: 15, marginTop: -15 },
  overviewCard: {
    flex: 1,
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 12,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  overviewValue: { fontSize: 22, fontFamily: Fonts.bold, color: colors.black },
  overviewLabel: { fontSize: 13, fontFamily: Fonts.regular, color: colors.gray, marginTop: 5 },
  filterTabs: { flexDirection: "row", paddingHorizontal: sizes.paddingHorizontal, marginBottom: 15, gap: 10 },
  filterTab: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.lightGray },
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
  txnHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  txnId: { fontSize: 14, fontFamily: Fonts.semiBold, color: colors.black },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  statusText: { fontSize: 10, fontFamily: Fonts.bold },
  providerName: { fontSize: 16, fontFamily: Fonts.medium, marginVertical: 5 },
  txnDetailsRow: { flexDirection: "row", justifyContent: "space-between", marginVertical: 10 },
  detailText: { fontSize: 13, color: colors.gray, fontFamily: Fonts.regular },
  detailTextBold: { fontSize: 14, color: "#1E293B", fontFamily: Fonts.bold },
  releaseBtn: { height: 40, marginTop: 10 },
});
