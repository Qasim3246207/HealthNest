import AdminTable, { TableColumn } from "@/component/admin/AdminTable";
import FormInput from "@/component/FormInput";
import LoadingScreen from "@/component/LoadingScreen";
import { useToast } from "@/component/Toast/ToastProvider";
import { colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext, User } from "@/hooks/useFirebaseAuth";
import { db } from "@/config/firebase";
import NotificationService from "@/services/NotificationService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { collection, doc, getDocs, query, updateDoc } from "firebase/firestore";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
  Image,
  Modal,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface DisplayUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  type: "User" | "Lab" | "Nurse" | "Medicine Delivery";
  deliverySubtype?: "medicine_delivery" | "home_sampling";
  approvalStatus?: "pending" | "approved" | "rejected";
  needsApproval?: boolean;
  requestId?: string;
  requestData?: any;
  requestUpdatedAt?: string;
  requestSubmittedAt?: string;
  location?: string;
  registeredDate: string;
}

interface ProviderApprovalRequest {
  id: string;
  userId: string;
  status: "pending" | "approved" | "rejected";
  submittedAt?: string;
  updatedAt?: string;
  additionalInfo?: any;
}

type ApprovalView = "all" | "pending" | "approved" | "rejected";

const UsersManagement = () => {
  const { getAllUsers, user: adminUser } = useAuthContext();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"All" | "User" | "Lab" | "Nurse" | "Medicine Delivery">("All");
  const [approvalView, setApprovalView] = useState<ApprovalView>("all");
  const [users, setUsers] = useState<DisplayUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionUserId, setActionUserId] = useState<string | null>(null);
  const [selectedUserDetail, setSelectedUserDetail] = useState<DisplayUser | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showCertPreviewModal, setShowCertPreviewModal] = useState(false);
  const [certPreviewUri, setCertPreviewUri] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<DisplayUser | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const openRejectModal = (row: DisplayUser) => {
    setRejectTarget(row);
    setRejectionReason("");
    setShowRejectModal(true);
  };

  const handleApprove = async (row: DisplayUser) => {
    if (!row.requestId) {
      toast.show({
        type: "error",
        text1: "Missing Request",
        text2: "No approval request found for this user.",
      });
      return;
    }

    try {
      setActionUserId(row.id);
      await updateDoc(doc(db, "users", row.id), {
        approvalStatus: "approved",
        updatedAt: new Date().toISOString(),
      });
      await updateDoc(
        doc(db, "providerApprovalRequests", row.requestId),
        {
          status: "approved",
          reviewedBy: adminUser?.uid || "admin",
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          rejectionReason: "",
        },
      );
      await NotificationService.createNotification(
        row.id,
        "status",
        "Request Approved",
        "Your account request has been approved by admin.",
        { approvalStatus: "approved" },
      );
      toast.show({
        type: "success",
        text1: "Approved",
        text2: `${row.name} is now approved.`,
      });
      fetchUsers();
    } catch {
      toast.show({
        type: "error",
        text1: "Approval Failed",
        text2: "Could not approve user.",
      });
    } finally {
      setActionUserId(null);
    }
  };

  const handleReject = async () => {
    const row = rejectTarget;
    if (!row || !row.requestId) {
      toast.show({
        type: "error",
        text1: "Missing Request",
        text2: "No approval request found for this user.",
      });
      return;
    }

    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      toast.show({
        type: "error",
        text1: "Reason Required",
        text2: "Please enter a rejection reason before submitting.",
      });
      return;
    }

    try {
      setActionUserId(row.id);
      await updateDoc(doc(db, "users", row.id), {
        approvalStatus: "rejected",
        updatedAt: new Date().toISOString(),
      });
      await updateDoc(
        doc(db, "providerApprovalRequests", row.requestId),
        {
          status: "rejected",
          reviewedBy: adminUser?.uid || "admin",
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          rejectionReason: trimmedReason,
        },
      );
      await NotificationService.createNotification(
        row.id,
        "status",
        "Request Rejected",
        `Your account request has been rejected by admin. Reason: ${trimmedReason}`,
        { approvalStatus: "rejected", rejectionReason: trimmedReason },
      );
      toast.show({
        type: "success",
        text1: "Rejected",
        text2: `${row.name}'s request was rejected.`,
      });
      setShowRejectModal(false);
      setRejectTarget(null);
      setRejectionReason("");
      fetchUsers();
    } catch {
      toast.show({
        type: "error",
        text1: "Reject Failed",
        text2: "Could not reject user.",
      });
    } finally {
      setActionUserId(null);
    }
  };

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

  // Map role to display type
  const mapRoleToType = (role: string): "User" | "Lab" | "Nurse" | "Medicine Delivery" => {
    switch (role) {
      case "lab": return "Lab";
      case "nurse": return "Nurse";
      case "delivery": return "Medicine Delivery";
      default: return "User";
    }
  };

  // Fetch users from Firestore
  const fetchUsers = useCallback(async () => {
    try {
      const requestsSnapshot = await getDocs(
        query(collection(db, "providerApprovalRequests")),
      );

      const requestsByUser = new Map<string, ProviderApprovalRequest>();
      requestsSnapshot.docs.forEach((requestDoc) => {
        const data = requestDoc.data() as any;
        const request: ProviderApprovalRequest = {
          id: requestDoc.id,
          userId: data.userId,
          status: data.status || "pending",
          submittedAt: data.submittedAt,
          updatedAt: data.updatedAt,
          additionalInfo: data.additionalInfo,
        };

        if (!request.userId) return;

        const current = requestsByUser.get(request.userId);
        if (!current) {
          requestsByUser.set(request.userId, request);
          return;
        }

        const currentTime = new Date(
          current.updatedAt || current.submittedAt || 0,
        ).getTime();
        const nextTime = new Date(
          request.updatedAt || request.submittedAt || 0,
        ).getTime();

        if (nextTime >= currentTime) {
          requestsByUser.set(request.userId, request);
        }
      });

      const firestoreUsers = await getAllUsers();
      const activeUsers = firestoreUsers.filter((u: any) => {
        const isDeleted =
          u?.isDeleted === true ||
          Boolean(u?.deletedAt) ||
          Boolean(u?.deleted);
        return !isDeleted;
      });
      console.log('[Admin] getAllUsers ->', firestoreUsers && firestoreUsers.length ? `${firestoreUsers.length} users` : 'no users', firestoreUsers);

      const displayUsers: DisplayUser[] = activeUsers.map((u: User) => {
        // Get location from additionalInfo
        let location = "";
        if (u.additionalInfo) {
          const info = u.additionalInfo as any;
          if (info.city) location = info.city;
          if (info.address) location = info.address;
        }

        return {
          id: u.uid,
          name: `${u.firstname || ""} ${u.lastname || ""}`.trim() || "Unknown",
          email: u.email || "",
          phone: u.phoneNumber || "",
          type: mapRoleToType(u.role),
          deliverySubtype: (u as any).deliveryBoyType,
          approvalStatus:
            (requestsByUser.get(u.uid)?.status as
              | "pending"
              | "approved"
              | "rejected"
              | undefined) ||
            ((u as any).approvalStatus as "pending" | "approved" | "rejected" | undefined) ||
            "approved",
          needsApproval:
            u.role === "nurse" ||
            (u.role === "delivery" &&
              (u as any).deliveryBoyType === "home_sampling"),
          requestId: requestsByUser.get(u.uid)?.id,
          requestData: requestsByUser.get(u.uid)?.additionalInfo,
          requestSubmittedAt: requestsByUser.get(u.uid)?.submittedAt,
          requestUpdatedAt: requestsByUser.get(u.uid)?.updatedAt,
          location: location || "-",
          registeredDate: "-", // We can add createdAt field to users if needed
        };
      });

      console.log('[Admin] displayUsers count ->', displayUsers.length);
      setUsers(displayUsers);
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [getAllUsers]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchUsers();
  }, [fetchUsers]);

  const getTypeColor = (type: string) => {
    switch (type) {
      case "User":
        return '#1E293B';
      case "Lab":
        return "#2196F3";
      case "Nurse":
        return "#9C27B0";
      case "Medicine Delivery":
        return "#FF5722";
      default:
        return colors.gray;
    }
  };

  const columns: TableColumn[] = [
    {
      key: "name",
      title: "Name",
      width: 180,
    },
    {
      key: "email",
      title: "Email",
      width: 220,
    },
    {
      key: "phone",
      title: "Phone",
      width: 150,
    },
    {
      key: "type",
      title: "Registered As",
      width: 150,
      render: (value) => (
        <View
          style={[
            styles.typeBadge,
            { backgroundColor: getTypeColor(value) + "20" },
          ]}
        >
          <Text style={[styles.typeText, { color: getTypeColor(value) }]}>
            {value}
          </Text>
        </View>
      ),
    },
    {
      key: "approvalStatus",
      title: "Approval",
      width: 180,
      render: (_value, row) => {
        if (!row.needsApproval) {
          return <Text style={styles.cellText}>Not Required</Text>;
        }

        const statusColor =
          row.approvalStatus === "approved"
            ? "#2E7D32"
            : row.approvalStatus === "rejected"
              ? "#C62828"
              : "#F57C00";

        return (
          <Text style={[styles.cellText, { color: statusColor, fontFamily: Fonts.semiBold }]}>
            {(row.approvalStatus || "pending").toUpperCase()}
          </Text>
        );
      },
    },
    {
      key: "requestUpdatedAt",
      title: "Request Time",
      width: 170,
      render: (_value, row) => {
        if (!row.needsApproval) return <Text style={styles.cellText}>-</Text>;
        const dt = row.requestUpdatedAt || row.requestSubmittedAt;
        if (!dt) return <Text style={styles.cellText}>Waiting Info</Text>;
        return (
          <Text style={styles.cellText}>
            {new Date(dt).toLocaleDateString()} {new Date(dt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </Text>
        );
      },
    },
    {
      key: "actions",
      title: "Actions",
      width: 320,
      render: (_value, row) => {
        if (!row.needsApproval) {
          return <Text style={styles.cellText}>-</Text>;
        }

        const loading = actionUserId === row.id;
        const canReview = !!row.requestId;
        const isFinalState = row.approvalStatus === "approved";

        return (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: "#334155" }]}
              disabled={!canReview || loading}
              onPress={() => {
                setSelectedUserDetail(row);
                setShowDetailModal(true);
              }}
            >
              <Text style={styles.actionBtnText}>View</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: "#2E7D32" }]}
              disabled={loading || !canReview || isFinalState}
              onPress={() => handleApprove(row)}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.actionBtnText}>Approve</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: "#C62828" }]}
              disabled={loading || !canReview || isFinalState}
              onPress={() => openRejectModal(row)}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.actionBtnText}>Reject</Text>
              )}
            </TouchableOpacity>
          </View>
        );
      },
    },
    {
      key: "location",
      title: "Location",
      width: 180,
      render: (value) => (
        <Text style={styles.cellText}>{value || "-"}</Text>
      ),
    },
  ];

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.phone.includes(searchQuery) ||
      (user.location && user.location.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesFilter = filterType === "All" || user.type === filterType;
    const matchesApproval =
      approvalView === "all"
        ? true
        : user.needsApproval && user.approvalStatus === approvalView;
    return matchesSearch && matchesFilter && matchesApproval;
  });

  const approvalCounts = {
    pending: users.filter((u) => u.needsApproval && u.approvalStatus === "pending").length,
    approved: users.filter((u) => u.needsApproval && u.approvalStatus === "approved").length,
    rejected: users.filter((u) => u.needsApproval && u.approvalStatus === "rejected").length,
  };

  const stats = [
    {
      label: "Total Users",
      value: users.length,
      color: '#1E293B',
    },
    {
      label: "Regular Users",
      value: users.filter((u) => u.type === "User").length,
      color: '#1E293B',
    },
    {
      label: "Labs",
      value: users.filter((u) => u.type === "Lab").length,
      color: "#2196F3",
    },
    {
      label: "Nurses",
      value: users.filter((u) => u.type === "Nurse").length,
      color: "#9C27B0",
    },
    {
      label: "Delivery Persons",
      value: users.filter((u) => u.type === "Medicine Delivery").length,
      color: "#FF5722",
    },
  ];

  if (isLoading) {
    return <LoadingScreen icon="people" message="Loading users..." color="#1E293B" />;
  }

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor="#1E293B" />

      {/* Premium Gradient Header */}
      <LinearGradient
        colors={['#1E293B', '#334155', '#475569']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Users Management</Text>
          <Text style={styles.headerSubtitle}>Manage users and approval requests</Text>

          {/* Stats in Header */}
          <View style={styles.headerStats}>
            <View style={styles.headerStatItem}>
              <Text style={styles.headerStatValue}>{users.length}</Text>
              <Text style={styles.headerStatLabel}>Total</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStatItem}>
              <Text style={styles.headerStatValue}>{users.filter(u => u.type === "User").length}</Text>
              <Text style={styles.headerStatLabel}>Users</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStatItem}>
              <Text style={[styles.headerStatValue, { color: "#FCD34D" }]}>{approvalCounts.pending}</Text>
              <Text style={styles.headerStatLabel}>Pending</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStatItem}>
              <Text style={[styles.headerStatValue, { color: "#4ADE80" }]}>{approvalCounts.approved}</Text>
              <Text style={styles.headerStatLabel}>Approved</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      {/* Content Area */}
      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              colors={['#1E293B']}
            />
          }
        >
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>

            {/* Search and Filters */}
            <View style={styles.searchSection}>
              <FormInput
                placeholder="Search by name, email, phone, location..."
                value={searchQuery}
                onChangeText={setSearchQuery}
                LeftIcon={() => <Ionicons name="search" size={20} color={colors.gray} />}
                containerStyle={styles.searchInput}
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filtersContainer}
              >
                {(["All", "User", "Lab", "Nurse", "Medicine Delivery"] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.filterChip,
                      filterType === type && styles.filterChipActive,
                    ]}
                    onPress={() => setFilterType(type)}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        filterType === type && styles.filterTextActive,
                      ]}
                    >
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.approvalFilterRow}>
                {([
                  { key: "all", label: `All (${users.length})` },
                  { key: "pending", label: `Pending (${approvalCounts.pending})` },
                  { key: "approved", label: `Approved (${approvalCounts.approved})` },
                  { key: "rejected", label: `Rejected (${approvalCounts.rejected})` },
                ] as { key: ApprovalView; label: string }[]).map((item) => (
                  <TouchableOpacity
                    key={item.key}
                    style={[
                      styles.approvalFilterChip,
                      approvalView === item.key && styles.approvalFilterChipActive,
                    ]}
                    onPress={() => setApprovalView(item.key)}
                  >
                    <Text
                      style={[
                        styles.approvalFilterText,
                        approvalView === item.key && styles.approvalFilterTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Users Table */}
            <View style={styles.tableSection}>
              <Text style={styles.tableTitle}>All Registered Users ({filteredUsers.length})</Text>
              <AdminTable
                columns={columns}
                data={filteredUsers}
                emptyMessage="No users found"
              />
            </View>

            <Modal
              visible={showDetailModal}
              transparent
              animationType="slide"
              onRequestClose={() => setShowDetailModal(false)}
            >
              <View style={styles.modalOverlay}>
                <View style={styles.modalCard}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Request Details</Text>
                    <TouchableOpacity onPress={() => setShowDetailModal(false)}>
                      <Ionicons name="close" size={22} color={colors.gray} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={{ maxHeight: 420 }}>
                    <Text style={styles.modalRowLabel}>Name</Text>
                    <Text style={styles.modalRowValue}>{selectedUserDetail?.name || "-"}</Text>

                    <Text style={styles.modalRowLabel}>Email</Text>
                    <Text style={styles.modalRowValue}>{selectedUserDetail?.email || "-"}</Text>

                    <Text style={styles.modalRowLabel}>Role</Text>
                    <Text style={styles.modalRowValue}>{selectedUserDetail?.type || "-"}</Text>

                    <Text style={styles.modalRowLabel}>Subtype</Text>
                    <Text style={styles.modalRowValue}>{selectedUserDetail?.deliverySubtype || "-"}</Text>

                    {selectedUserDetail?.requestData &&
                      Object.entries(selectedUserDetail.requestData)
                        .filter(([key]) =>
                          !["coordinates", "profileImage", "certification"].includes(key),
                        )
                        .map(([key, value]) => (
                          <View key={key}>
                            <Text style={styles.modalRowLabel}>{key}</Text>
                            <Text style={styles.modalRowValue}>{String(value ?? "-")}</Text>
                          </View>
                        ))}

                    {selectedUserDetail?.requestData?.certification ? (
                      <View style={{ marginTop: 10 }}>
                        <Text style={styles.modalRowLabel}>Certification</Text>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => {
                            setCertPreviewUri(String(selectedUserDetail.requestData.certification));
                            setShowCertPreviewModal(true);
                          }}
                        >
                          <Image
                            source={{ uri: String(selectedUserDetail.requestData.certification) }}
                            style={styles.certImagePreview}
                          />
                          <Text style={styles.certPreviewHint}>Tap to view fullscreen</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </ScrollView>
                </View>
              </View>
            </Modal>

            <Modal
              visible={showCertPreviewModal}
              transparent
              animationType="fade"
              onRequestClose={() => setShowCertPreviewModal(false)}
            >
              <View style={styles.fullscreenOverlay}>
                <TouchableOpacity
                  style={styles.fullscreenCloseBtn}
                  onPress={() => setShowCertPreviewModal(false)}
                >
                  <Ionicons name="close" size={24} color={colors.white} />
                </TouchableOpacity>
                {certPreviewUri ? (
                  <Image
                    source={{ uri: certPreviewUri }}
                    resizeMode="contain"
                    style={styles.fullscreenImage}
                  />
                ) : null}
              </View>
            </Modal>

            <Modal
              visible={showRejectModal}
              transparent
              animationType="fade"
              onRequestClose={() => setShowRejectModal(false)}
            >
              <View style={styles.modalOverlay}>
                <View style={styles.modalCard}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Reject Request</Text>
                    <TouchableOpacity onPress={() => setShowRejectModal(false)}>
                      <Ionicons name="close" size={22} color={colors.gray} />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.modalRowValue}>
                    {rejectTarget?.name ? `Reject ${rejectTarget.name}?` : "Reject this request?"}
                  </Text>
                  <Text style={styles.modalRowLabel}>Rejection Reason *</Text>
                  <TextInput
                    value={rejectionReason}
                    onChangeText={setRejectionReason}
                    placeholder="Enter clear reason for rejection"
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={4}
                    style={styles.reasonInput}
                    textAlignVertical="top"
                  />

                  <View style={styles.rejectActionRow}>
                    <TouchableOpacity
                      style={[styles.modalActionBtn, styles.modalCancelBtn]}
                      onPress={() => setShowRejectModal(false)}
                    >
                      <Text style={styles.modalCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalActionBtn, styles.modalRejectBtn]}
                      onPress={handleReject}
                      disabled={actionUserId === rejectTarget?.id}
                    >
                      {actionUserId === rejectTarget?.id ? (
                        <ActivityIndicator size="small" color={colors.white} />
                      ) : (
                        <Text style={styles.modalRejectText}>Submit Rejection</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>

          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

export default UsersManagement;

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#1E293B',
  },

  headerGradient: {
    paddingTop: 50,
    paddingBottom: 24,
    paddingHorizontal: sizes.paddingHorizontal,
  },

  headerContent: {
    width: '100%',
  },

  headerTitle: {
    fontSize: 24,
    fontFamily: Fonts.bold,
    color: colors.white,
    marginBottom: 4,
  },

  headerSubtitle: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 20,
  },

  headerStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },

  headerStatItem: {
    flex: 1,
    alignItems: 'center',
  },

  headerStatValue: {
    fontSize: 22,
    fontFamily: Fonts.bold,
    color: colors.white,
    marginBottom: 2,
  },

  headerStatLabel: {
    fontSize: 11,
    fontFamily: Fonts.medium,
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 0.3,
  },

  headerStatDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },

  contentContainer: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -10,
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: sizes.paddingHorizontal,
    paddingTop: 24,
    paddingBottom: 100,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: '#F8F9FA',
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: colors.gray,
  },

  statsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 20,
  },

  statCard: {
    flex: 1,
    minWidth: "47%",
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },

  statValue: {
    fontSize: 24,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginBottom: 4,
  },

  statLabel: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: colors.gray,
  },
  searchSection: {
    marginBottom: 20,
  },
  searchInput: {
    marginBottom: 12,
  },
  filtersContainer: {
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#E5E5E5",
  },
  actionBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    minWidth: 74,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtnText: {
    color: colors.white,
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  approvalFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  approvalFilterChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: colors.white,
  },
  approvalFilterChipActive: {
    backgroundColor: "#1E293B",
    borderColor: "#1E293B",
  },
  approvalFilterText: {
    color: "#1E293B",
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  approvalFilterTextActive: {
    color: colors.white,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  modalTitle: {
    fontFamily: Fonts.bold,
    fontSize: 18,
    color: "#1E293B",
  },
  modalRowLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    color: colors.gray,
    marginTop: 10,
  },
  modalRowValue: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: colors.black,
    marginTop: 2,
  },
  certImagePreview: {
    width: "100%",
    height: 180,
    borderRadius: 10,
    marginTop: 6,
  },
  certPreviewHint: {
    marginTop: 6,
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: "#334155",
  },
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center",
    alignItems: "center",
    padding: 14,
  },
  fullscreenCloseBtn: {
    position: "absolute",
    top: 52,
    right: 18,
    zIndex: 2,
    backgroundColor: "rgba(15,23,42,0.75)",
    borderRadius: 20,
    padding: 8,
  },
  fullscreenImage: {
    width: "100%",
    height: "85%",
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 110,
    marginTop: 6,
    color: "#0F172A",
    fontFamily: Fonts.regular,
    fontSize: 14,
    backgroundColor: "#FFFFFF",
  },
  rejectActionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  modalActionBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelBtn: {
    backgroundColor: "#E2E8F0",
  },
  modalRejectBtn: {
    backgroundColor: "#C62828",
  },
  modalCancelText: {
    fontFamily: Fonts.medium,
    color: "#1E293B",
  },
  modalRejectText: {
    fontFamily: Fonts.medium,
    color: colors.white,
  },
  filterChipActive: {
    backgroundColor: '#1E293B',
    borderColor: '#1E293B',
  },
  filterText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: colors.black,
  },
  filterTextActive: {
    color: colors.white,
  },
  tableSection: {
    marginBottom: 20,
  },
  tableTitle: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.black,
    marginBottom: 12,
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  typeText: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
  },
  cellText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.black,
  },
});
