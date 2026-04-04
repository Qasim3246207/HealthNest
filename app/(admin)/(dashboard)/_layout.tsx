import CustomTabBar from "@/component/CustomTabBar";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import FeedbackComplaintService, { Complaint } from "@/services/FeedbackComplaintService";
import VerificationService from "@/services/VerificationService";
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React, { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/config/firebase";

export default function DashboardLayout() {
  const [complaintsBadge, setComplaintsBadge] = useState(0);
  const [pendingVerificationsBadge, setPendingVerificationsBadge] = useState(0);
  const [pendingEscrowBadge, setPendingEscrowBadge] = useState(0);
  const [pendingApprovalBadge, setPendingApprovalBadge] = useState(0);

  // Listen for pending complaints
  useEffect(() => {
    const unsubscribe = FeedbackComplaintService.listenToComplaints(
      (complaints: Complaint[]) => {
        const pendingCount = complaints.filter(
          (c) => c.status === "pending"
        ).length;
        setComplaintsBadge(pendingCount);
      }
    );

    return () => unsubscribe();
  }, []);

  // Listen for pending verifications (BNPL + Identity)
  useEffect(() => {
    const unsubscribe = VerificationService.listenToVerificationRequests(
      (requests) => {
        const pendingCount = requests.filter(
          (r) => r.status === "pending" || r.status === "under_review"
        ).length;
        setPendingVerificationsBadge(pendingCount);
      }
    );

    return () => unsubscribe();
  }, []);

  // Listen for Escrow transactions pending release
  useEffect(() => {
    const q = query(
      collection(db, "escrow_transactions"),
      where("status", "==", "pending_release")
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPendingEscrowBadge(snapshot.size);
    }, (error) => {
      console.warn("Escrow badge listener error:", error);
    });

    return () => unsubscribe();
  }, []);

  // Listen for pending provider approval requests
  useEffect(() => {
    const approvalsQuery = query(
      collection(db, "providerApprovalRequests"),
      where("status", "==", "pending"),
    );

    const unsubscribe = onSnapshot(
      approvalsQuery,
      (snapshot) => {
        setPendingApprovalBadge(snapshot.size);
      },
      (error) => {
        console.warn("Approvals badge listener error:", error);
      },
    );

    return () => unsubscribe();
  }, []);

  // Define tabs for CustomTabBar
  const adminTabs = [
    {
      name: "index",
      label: "Dashboard",
      icon: "grid-outline" as keyof typeof Ionicons.glyphMap,
      iconFilled: "grid" as keyof typeof Ionicons.glyphMap,
      badge: pendingVerificationsBadge,
    },
    {
      name: "users",
      label: "Users",
      icon: "people-outline" as keyof typeof Ionicons.glyphMap,
      iconFilled: "people" as keyof typeof Ionicons.glyphMap,
      badge: pendingApprovalBadge > 0 ? pendingApprovalBadge : undefined,
    },
    {
      name: "complaints",
      label: "Complaints",
      icon: "chatbox-ellipses-outline" as keyof typeof Ionicons.glyphMap,
      iconFilled: "chatbox-ellipses" as keyof typeof Ionicons.glyphMap,
      badge: complaintsBadge,
    },
    {
      name: "payments",
      label: "Earnings",
      icon: "wallet-outline" as keyof typeof Ionicons.glyphMap,
      iconFilled: "wallet" as keyof typeof Ionicons.glyphMap,
      badge: pendingEscrowBadge > 0 ? pendingEscrowBadge : undefined,
    },
    {
      name: "settings",
      label: "Settings",
      icon: "settings-outline" as keyof typeof Ionicons.glyphMap,
      iconFilled: "settings" as keyof typeof Ionicons.glyphMap,
    },
  ];

  // Admin theme color
  const adminColor = "#1E293B";

  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} tabs={adminTabs} activeColor={adminColor} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="users" />
      <Tabs.Screen name="complaints" />
      <Tabs.Screen name="payments" />
      <Tabs.Screen name="settings" />
      {/* Hidden screens - accessible from dashboard but not in tab bar */}
      <Tabs.Screen
        name="verifications"
        options={{
          href: null, // Hide from tab bar
        }}
      />
      <Tabs.Screen
        name="bnpl"
        options={{
          href: null, // Hide from tab bar
        }}
      />
    </Tabs>
  );
}

