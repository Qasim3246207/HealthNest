import { colors, Fonts } from "@/constant/theme";
import { Appointment, AppointmentStatus } from "@/services/AppointmentService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import ActionButtons from "./ActionButton";

interface AppointmentCardProps {
  appointment: Appointment;
  userType?: "user" | "nurse";
  isProvider?: boolean;
  providerType?: "nurse" | "delivery" | "lab";
  onAccept?: () => void;
  onReject?: () => void;
  onCancel?: () => void;
  onComplete?: () => void;
  onPress?: () => void;
  onPay?: () => void;
  onChat?: () => void;
  onViewSampler?: () => void;
  onRate?: () => void;
  onComplain?: () => void;
}

const AppointmentCard: React.FC<AppointmentCardProps> = ({
  appointment,
  userType,
  isProvider,
  onAccept,
  onReject,
  onCancel,
  onComplete,
  onPress,
  onPay,
  onChat,
  onViewSampler,
  onRate,
  onComplain,
}) => {
  const isProviderView = isProvider ?? userType === "nurse";

  const getStatusColor = (status: AppointmentStatus) => {
    switch (status) {
      case "pending":
        return "#FF9800";
      case "accepted":
        return colors.success;
      case "rejected":
        return "#F44336";
      case "completed":
        return "#2196F3";
      case "cancelled":
        return colors.gray;
      default:
        return colors.gray;
    }
  };

  const formatDate = (dateValue?: any) => {
    if (!dateValue) return "Date TBD";
    if (dateValue instanceof Date) {
      return dateValue.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    if (typeof dateValue?.toDate === "function") {
      return dateValue
        .toDate()
        .toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        });
    }

    let date = new Date(dateValue);
    if (isNaN(date.getTime()) && typeof dateValue === "string") {
      const parts = dateValue.split("-");
      if (parts.length === 3) {
        date = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
      }
    }

    if (isNaN(date.getTime())) return String(dateValue);

    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (timeStr?: string) => {
    if (!timeStr) return "Time TBD";
    const lower = timeStr.toLowerCase();
    if (lower.includes("am") || lower.includes("pm")) {
      return timeStr; // Already formatted
    }
    const parts = timeStr.split(":");
    if (parts.length < 2) return timeStr;
    const [hours, minutes] = parts;
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? "PM" : "AM";
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const isLabTest = appointment.providerType === "lab";

  const providerName =
    appointment.nurseName ||
    (appointment as any).deliveryName ||
    (appointment as any).labName ||
    (isLabTest ? "Lab Booking" : "Provider");

  const displayName = userType === "user" ? providerName : appointment.userName;
  const hasAssignedSampler =
    isLabTest && (appointment as any).originalTestRequest?.assignedSamplerId;

  const validStatuses = [
    "pending",
    "accepted",
    "confirmed",
    "sample_collected",
    "processing",
    "report_ready",
  ];
  const isPendingOrAccepted = validStatuses.includes(
    appointment.status as string,
  );

  const isPaymentDone =
    (appointment as any).paymentStatus === "completed" || isLabTest || appointment.providerType === "delivery";

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <LinearGradient
        colors={["#FFFFFF", "#F8F9FA"]}
        style={styles.cardGradient}
      >
        {/* ✅ STATUS BADGE FIXED */}
        <View
          style={[
            styles.statusBadge,
            { backgroundColor: getStatusColor(appointment.status) },
          ]}
        >
          <Text style={styles.statusText}>
            {appointment.status?.toUpperCase() || "PENDING"}
          </Text>
        </View>

        <View style={styles.cardContent}>
          <Text style={styles.name}>{displayName}</Text>

          {appointment.serviceType ? (
            <Text
              style={{
                fontSize: 13,
                color: colors.gray,
                marginBottom: 8,
                fontFamily: Fonts.medium,
              }}
            >
              {appointment.serviceType}
            </Text>
          ) : null}

          {/* ✅ LAB TEST DETAILS (only for lab-type appointments) */}
          {isLabTest && (appointment as any).originalTestRequest && (
            <View style={styles.labDetailsSection}>
              {/* Lab Name */}
              <View style={styles.labDetailRow}>
                <Ionicons name="business-outline" size={14} color={colors.primary} />
                <Text style={styles.labDetailText}>
                  {(appointment as any).originalTestRequest?.labName || (appointment as any).labName || "Lab"}
                </Text>
              </View>
              {/* Tests */}
              <View style={styles.labDetailRow}>
                <Ionicons name="flask-outline" size={14} color="#FF9800" />
                <Text style={styles.labDetailText} numberOfLines={2}>
                  {(appointment as any).originalTestRequest?.tests?.join(", ") || appointment.serviceType || "Test"}
                </Text>
              </View>
              {/* Total Amount */}
              {(appointment as any).originalTestRequest?.totalAmount && (
                <View style={styles.labDetailRow}>
                  <Ionicons name="cash-outline" size={14} color={colors.success} />
                  <Text style={[styles.labDetailText, { fontFamily: Fonts.semiBold, color: colors.primary }]}>
                    Rs. {parseInt((appointment as any).originalTestRequest.totalAmount).toLocaleString()}
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.detailsSection}>
            <Text style={{ fontFamily: Fonts.medium, fontSize: 13 }}>
              {formatDate(appointment.appointmentDate)}
            </Text>
            <Text
              style={{
                fontFamily: Fonts.medium,
                fontSize: 13,
                marginLeft: 8,
                color: colors.primary,
              }}
            >
              {formatTime(appointment.appointmentTime)}
            </Text>
          </View>

          {/* ✅ USER ACTIONS */}
          {!isProviderView && userType === "user" && isPendingOrAccepted && (
            <View style={{ marginTop: 10 }}>
              {/* Pay Button */}
              {!isPaymentDone && onPay && (
                <TouchableOpacity style={styles.payButton} onPress={onPay}>
                  <Text style={styles.payText}>Pay Now</Text>
                </TouchableOpacity>
              )}

              {/* ✅ NEW REUSABLE COMPONENT */}
              <ActionButtons
                showSampler={isLabTest}
                showChat={true}
                showCancel={true}
                onSampler={onViewSampler}
                onChat={onChat}
                onCancel={onCancel}
                disableSampler={
                  isLabTest
                    ? !hasAssignedSampler
                    : ["pending"].includes(appointment.status as string)
                }
                disableChat={
                  isLabTest
                    ? !hasAssignedSampler ||
                      ["pending", "rejected", "cancelled"].includes(appointment.status as string)
                    : ["pending", "rejected", "cancelled"].includes(appointment.status as string)
                }
              />
            </View>
          )}

          {/* Provider buttons */}
          {isProviderView && appointment.status === "pending" && (
            <View style={styles.actionsContainer}>
              <TouchableOpacity style={styles.rejectButton} onPress={onReject}>
                <Text style={{ color: "#F44336" }}>Reject</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.acceptButton} onPress={onAccept}>
                <Text style={{ color: "#fff" }}>Accept</Text>
              </TouchableOpacity>
            </View>
          )}

          {isProviderView && appointment.status === "accepted" && (
            <TouchableOpacity style={styles.acceptButton} onPress={onComplete}>
              <Text style={{ color: "#fff" }}>Complete</Text>
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
};

export default AppointmentCard;

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
    borderRadius: 16,
    overflow: "hidden",
  },
  cardGradient: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  statusText: {
    color: "#fff", // ✅ FIXED
    fontSize: 12,
    fontFamily: Fonts.semiBold,
  },
  cardContent: {
    padding: 16,
  },
  name: {
    fontSize: 16,
    fontFamily: Fonts.bold,
  },
  detailsSection: {
    marginTop: 10,
  },
  actionsContainer: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  acceptButton: {
    flex: 1,
    backgroundColor: colors.success,
    padding: 10,
    alignItems: "center",
    borderRadius: 8,
  },
  rejectButton: {
    flex: 1,
    backgroundColor: "#FFEBEE",
    padding: 10,
    alignItems: "center",
    borderRadius: 8,
  },
  payButton: {
    backgroundColor: colors.primary,
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
    alignItems: "center",
  },
  labDetailsSection: {
    backgroundColor: "#F0FAF6",
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.primary + "20",
  },
  labDetailRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
    marginBottom: 4,
  },
  labDetailText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: colors.black,
    flex: 1,
  },
  payText: {
    color: "#fff",
    fontFamily: Fonts.semiBold,
  },
});
