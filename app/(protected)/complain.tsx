import AppButton from "@/component/AppButton";
import FormInput from "@/component/FormInput";
import { useToast } from "@/component/Toast/ToastProvider";
import { appStyles, colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import FeedbackComplaintService, { ComplaintCategory, ComplaintPriority } from "@/services/FeedbackComplaintService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Animated,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ComplainToAdmin = () => {
  const router = useRouter();
  const params = useLocalSearchParams<{
    type?: string;
    targetId?: string;
    targetName?: string;
    labId?: string;
    testRequestId?: string;
    subject?: string;
  }>();
  const toast = useToast();
  const { user } = useAuthContext();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<ComplaintCategory | "">("");
  const [priority, setPriority] = useState<ComplaintPriority>("medium");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  useEffect(() => {
    if (params.subject) {
      setSubject(String(params.subject));
    }
    if (params.type === "delivery" || params.type === "nurse" || params.type === "lab") {
      setCategory("provider_behavior");
    }
  }, [params.subject, params.type]);

  const categories: { id: number; label: string; value: ComplaintCategory; icon: string }[] = [
    { id: 1, label: "Service Quality", value: "service_quality", icon: "star-outline" },
    { id: 2, label: "Technical Issue", value: "technical", icon: "bug-outline" },
    { id: 3, label: "Billing Problem", value: "billing", icon: "card-outline" },
    { id: 4, label: "Provider Behavior", value: "provider_behavior", icon: "people-outline" },
    { id: 5, label: "Delivery Issue", value: "delivery", icon: "car-outline" },
    { id: 6, label: "Other", value: "other", icon: "ellipsis-horizontal-outline" },
  ];

  const priorities: { label: string; value: ComplaintPriority; color: string }[] = [
    { label: "Low", value: "low", color: "#4CAF50" },
    { label: "Medium", value: "medium", color: "#FF9800" },
    { label: "High", value: "high", color: "#F44336" },
    { label: "Urgent", value: "urgent", color: "#9C27B0" },
  ];

  const handleSubmit = async () => {
    if (!subject.trim()) {
      toast.error("Please enter a subject");
      return;
    }
    if (!category) {
      toast.error("Please select a category");
      return;
    }
    if (!message.trim()) {
      toast.error("Please describe your complaint");
      return;
    }
    if (!user) {
      toast.error("You must be logged in to submit a complaint");
      return;
    }

    setIsSubmitting(true);
    try {
      await FeedbackComplaintService.submitComplaint(
        user.uid,
        user.firstname ? `${user.firstname} ${user.lastname || ""}`.trim() : "User",
        user.email || "",
        subject.trim(),
        category,
        priority,
        message.trim(),
        {
          relatedEntityType: params.testRequestId ? "lab_test" : "appointment",
          relatedEntityId: (params.testRequestId as string) || (params.targetId as string) || undefined,
        }
      );

      toast.success("Your complaint has been submitted. Our admin team will review it shortly.");
      setTimeout(() => router.back(), 2000);
    } catch (error) {
      console.error("Error submitting complaint:", error);
      toast.error("Failed to submit complaint. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.mainContainer}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />
      
      {/* Premium Gradient Header */}
      <LinearGradient
        colors={[colors.primary, '#00C853']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <View style={styles.headerContent}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Submit Complaint</Text>
          <View style={{ width: 44 }} />
        </View>
      </LinearGradient>

      {/* Content Area */}
      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
            {/* Info Card */}
            <View style={styles.infoCard}>
              <Ionicons name="information-circle" size={24} color={colors.primary} />
              <Text style={styles.infoText}>
                We take your feedback seriously. Please provide detailed information
                about your complaint so we can address it properly.
              </Text>
            </View>

        {/* Subject */}
        <View style={styles.section}>
          <Text style={appStyles.sectionTitle}>Subject</Text>
          <FormInput
            placeholder="Brief description of your complaint"
            value={subject}
            onChangeText={setSubject}
            containerStyle={styles.input}
          />
        </View>

        {/* Category Selection */}
        <View style={styles.section}>
          <Text style={appStyles.sectionTitle}>Category</Text>
          <View style={styles.categoriesContainer}>
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.categoryChip,
                  category === cat.value && styles.categoryChipActive,
                ]}
                onPress={() => setCategory(cat.value)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={cat.icon as any}
                  size={18}
                  color={
                    category === cat.value ? colors.white : colors.primary
                  }
                />
                <Text
                  style={[
                    styles.categoryText,
                    category === cat.value && styles.categoryTextActive,
                  ]}
                >
                  {cat.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Priority Selection */}
        <View style={styles.section}>
          <Text style={appStyles.sectionTitle}>Priority Level</Text>
          <View style={styles.prioritiesContainer}>
            {priorities.map((p) => (
              <TouchableOpacity
                key={p.value}
                style={[
                  styles.priorityChip,
                  priority === p.value && { backgroundColor: p.color, borderColor: p.color },
                ]}
                onPress={() => setPriority(p.value)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.priorityText,
                    priority === p.value && styles.priorityTextActive,
                  ]}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Detailed Message */}
        <View style={styles.section}>
          <Text style={appStyles.sectionTitle}>Describe Your Complaint</Text>
          <View style={styles.textAreaContainer}>
            <TextInput
              style={styles.textArea}
              placeholder="Provide detailed information about your complaint..."
              placeholderTextColor={colors.gray}
              value={message}
              onChangeText={setMessage}
              multiline
              numberOfLines={8}
              textAlignVertical="top"
            />
          </View>
          <Text style={styles.charCount}>{message.length} / 500</Text>
        </View>

        {/* Guidelines */}
        <View style={styles.guidelinesCard}>
          <Text style={styles.guidelinesTitle}>Guidelines</Text>
          <View style={styles.guidelineItem}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.guidelineText}>
              Be specific and provide relevant details
            </Text>
          </View>
          <View style={styles.guidelineItem}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.guidelineText}>
              Include date and time if applicable
            </Text>
          </View>
          <View style={styles.guidelineItem}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.guidelineText}>
              Mention names or service IDs involved
            </Text>
          </View>
          <View style={styles.guidelineItem}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.guidelineText}>
              Maintain a respectful tone
            </Text>
          </View>
        </View>

        {/* Submit Button */}
        <AppButton
          title={isSubmitting ? "Submitting..." : "Submit Complaint"}
          onPress={handleSubmit}
          containerStyle={styles.submitButton}
          disabled={isSubmitting}
        />
        {isSubmitting && (
          <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 16 }} />
        )}
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

export default ComplainToAdmin;

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: colors.primary,
  },

  headerGradient: {
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: sizes.paddingHorizontal,
  },

  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
  },

  contentContainer: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },

  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: sizes.paddingHorizontal,
    paddingVertical: 24,
    paddingBottom: 40,
  },
  infoCard: {
    flexDirection: "row",
    backgroundColor: colors.lightGreen,
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: colors.black,
    lineHeight: 20,
  },
  section: {
    marginBottom: 24,
  },
  input: {
    marginTop: 8,
  },
  categoriesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 8,
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  categoryChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryText: {
    fontSize: 13,
    fontFamily: Fonts.medium,
    color: colors.primary,
  },
  categoryTextActive: {
    color: colors.white,
  },
  prioritiesContainer: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  priorityChip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderGray,
    backgroundColor: colors.white,
  },
  priorityText: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: colors.gray,
  },
  priorityTextActive: {
    color: colors.white,
  },
  textAreaContainer: {
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: colors.borderGray,
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  textArea: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.black,
    minHeight: 120,
    maxHeight: 200,
  },
  charCount: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.gray,
    textAlign: "right",
    marginTop: 4,
  },
  guidelinesCard: {
    backgroundColor: "#FFF9E6",
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  guidelinesTitle: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: colors.black,
    marginBottom: 12,
  },
  guidelineItem: {
    flexDirection: "row",
    marginBottom: 6,
  },
  bullet: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.black,
    marginRight: 8,
  },
  guidelineText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: colors.black,
    lineHeight: 20,
  },
  submitButton: {
    marginTop: 8,
  },
});
