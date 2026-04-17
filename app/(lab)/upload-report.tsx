import AppButton from "@/component/AppButton";
import FormInput from "@/component/FormInput";
import LoadingScreen from "@/component/LoadingScreen";
import { useToast } from "@/component/Toast/ToastProvider";
import { colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import MedicalRecordService from "@/services/MedicalRecordService";
import NotificationService from "@/services/NotificationService";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const UploadReportScreen = () => {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuthContext();

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  
  const [reportTitle, setReportTitle] = useState("");
  const [reportNotes, setReportNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<DocumentPicker.DocumentPickerResult | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleSearchPatient = async () => {
    if (!searchQuery.trim()) {
      toast.error("Please enter a phone, email or Patient ID");
      return;
    }

    setSearching(true);
    setSelectedPatient(null);
    try {
      const patient = await MedicalRecordService.findPatient(searchQuery.trim());
      if (patient) {
        setSelectedPatient(patient);
      } else {
        toast.error("No patient found with this ID/Phone/Email");
      }
    } catch (error) {
      console.error(error);
      toast.error("Error searching for patient");
    } finally {
      setSearching(false);
    }
  };

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*"],
        copyToCacheDirectory: true,
      });

      if (!result.canceled) {
        setSelectedFile(result);
      }
    } catch (error) {
      console.error(error);
      toast.error("Error picking file");
    }
  };

  const handleUpload = async () => {
    if (!selectedPatient) {
      toast.error("Please select a patient first");
      return;
    }
    if (!reportTitle.trim()) {
      toast.error("Please enter a report title");
      return;
    }
    if (!selectedFile || selectedFile.canceled) {
      toast.error("Please select a file to upload");
      return;
    }

    setIsUploading(true);
    try {
      const fileAsset = selectedFile?.assets?.[0];
      let fileData = "";
      
      if (fileAsset) {
        // Read file as Base64 for Direct Cloud Sync
        const base64 = await FileSystem.readAsStringAsync(fileAsset.uri, {
          encoding: "base64",
        });
        
        // Format as data URI
        const mimeType = fileAsset.mimeType || (fileAsset.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
        fileData = `data:${mimeType};base64,${base64}`;
        
        // Safety check for Firestore size limits (~1MB)
        if (fileData.length > 1000000) {
           toast.error("File too large for direct sync. Please use a smaller photo or screenshot (max 1MB).");
           setIsUploading(false);
           return;
        }
      }

      await MedicalRecordService.createRecord({
        userId: selectedPatient.uid,
        userName: `${selectedPatient.firstname || ""} ${selectedPatient.lastname || ""}`.trim() || "Patient",
        patientName: `${selectedPatient.firstname || ""} ${selectedPatient.lastname || ""}`.trim(),
        patientPhone: selectedPatient.phoneNumber,
        type: "lab_report",
        title: reportTitle.trim(),
        providerId: user?.uid || "",
        providerName: user?.firstname || "Lab Technician",
        providerType: "lab",
        // Store Base64 data directly in the URL field for instant sharing
        fileUrl: fileData, 
        fileName: fileAsset?.name || "Report_Results",
        fileType: fileAsset?.mimeType || "",
        status: "ready",
        date: new Date().toLocaleDateString(),
        notes: reportNotes.trim(),
      });

      // Send notification to patient
      await NotificationService.createNotification(
        selectedPatient.uid,
        "status",
        "New Medical Report Shared",
        `Lab Technician has shared your results for "${reportTitle}".`,
        { type: "lab_report" }
      );

      toast.success("Report shared instantly via Cloud Sync!");
      router.back();
    } catch (error) {
      console.error(error);
      toast.error("Failed to share report data");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Upload New Report</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Section 1: Patient Selection */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Select Patient</Text>
            <View style={styles.searchRow}>
              <FormInput
                placeholder="Phone, Email, or Patient ID"
                value={searchQuery}
                onChangeText={setSearchQuery}
                containerStyle={{ flex: 1 }}
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={styles.searchBtn}
                onPress={handleSearchPatient}
                disabled={searching}
              >
                {searching ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Ionicons name="search" size={20} color={colors.white} />
                )}
              </TouchableOpacity>
            </View>

            {selectedPatient && (
              <View style={styles.patientCard}>
                <View style={styles.patientAvatar}>
                  <Ionicons name="person" size={24} color={colors.white} />
                </View>
                <View style={styles.patientInfo}>
                  <Text style={styles.patientName}>
                    {selectedPatient.firstname} {selectedPatient.lastname}
                  </Text>
                  <Text style={styles.patientSubText}>{selectedPatient.email}</Text>
                  <Text style={styles.patientSubText}>{selectedPatient.phoneNumber}</Text>
                </View>
                <TouchableOpacity onPress={() => setSelectedPatient(null)}>
                  <Ionicons name="close-circle" size={24} color={colors.danger} />
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Section 2: Report Details */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Report Details</Text>
            <FormInput
              label="Report Title"
              placeholder="e.g. Complete Blood Count (CBC)"
              value={reportTitle}
              onChangeText={setReportTitle}
            />
            <FormInput
              label="Additional Notes (Optional)"
              placeholder="Any specific instructions or notes..."
              value={reportNotes}
              onChangeText={setReportNotes}
              multiline
              numberOfLines={3}
              containerStyle={{ minHeight: 80 }}
            />
          </View>

          {/* Section 3: File Selection */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Select Report File (PDF/Image)</Text>
            <TouchableOpacity style={styles.filePicker} onPress={handlePickFile}>
              {selectedFile && !selectedFile.canceled ? (
                <View style={styles.fileInfo}>
                  <Ionicons name="document" size={40} color={colors.primary} />
                  <Text style={styles.fileName} numberOfLines={1}>
                    {selectedFile.assets[0].name}
                  </Text>
                  <Text style={styles.fileSize}>
                    {((selectedFile.assets[0].size || 0) / 1024 / 1024).toFixed(2)} MB
                  </Text>
                  <Text style={styles.changeFile}>Tap to change</Text>
                </View>
              ) : (
                <View style={styles.pickerPlaceholder}>
                  <Ionicons name="cloud-upload" size={48} color={colors.gray} />
                  <Text style={styles.pickerTitle}>Choose File</Text>
                  <Text style={styles.pickerSubtitle}>Select a PDF or Image report</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={{ height: 20 }} />

          {/* Upload Button */}
          <AppButton
            title={isUploading ? "Uploading..." : "Upload Report"}
            onPress={handleUpload}
            loading={isUploading}
            disabled={isUploading}
          />

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default UploadReportScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.background,
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.text,
  },
  scrollContent: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionLabel: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.text,
    marginBottom: 12,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchBtn: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  patientCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.primary + "30",
  },
  patientAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  patientInfo: {
    flex: 1,
  },
  patientName: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: colors.text,
  },
  patientSubText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.gray,
  },
  filePicker: {
    width: "100%",
    height: 180,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.gray + "50",
    backgroundColor: "#F9FAFB",
    justifyContent: "center",
    alignItems: "center",
  },
  pickerPlaceholder: {
    alignItems: "center",
  },
  pickerTitle: {
    fontSize: 16,
    fontFamily: Fonts.semiBold,
    color: colors.text,
    marginTop: 8,
  },
  pickerSubtitle: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: colors.gray,
  },
  fileInfo: {
    alignItems: "center",
    paddingHorizontal: 20,
  },
  fileName: {
    fontSize: 14,
    fontFamily: Fonts.medium,
    color: colors.text,
    marginTop: 8,
    textAlign: "center",
  },
  fileSize: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.gray,
  },
  changeFile: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: colors.primary,
    marginTop: 8,
  },
});
