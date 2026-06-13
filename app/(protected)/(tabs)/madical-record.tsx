import { SearchIcon } from "@/assets/svg";
import FilterChip from "@/component/FilterChip";
import FormInput from "@/component/FormInput";
import LoadingScreen from "@/component/LoadingScreen";
import MedicalRecordCard from "@/component/MedicalRecordCard";
import StatCard from "@/component/StatCard";
import { colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import MedicalRecordService, { MedicalRecord as MedicalRecordType, RecordType as RecordTypeEnum } from "@/services/MedicalRecordService";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    Modal,
    Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppButton from "@/component/AppButton";

type FilterType = "All" | "Lab Reports" | "Prescriptions" | "Diagnoses";

const MedicalRecordScreen = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<FilterType>("All");
  const [records, setRecords] = useState<MedicalRecordType[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<MedicalRecordType | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const router = useRouter();
  const { user } = useAuthContext();

  useEffect(() => {
    if (!user) return;

    const unsubscribe = MedicalRecordService.listenToUserRecords(
      user.uid,
      (fetchedRecords) => {
        console.log('[Records] fetched ->', fetchedRecords.length);
        setRecords(fetchedRecords);
        setLoading(false);
        setRefreshing(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const onRefresh = () => {
    setRefreshing(true);
  };

  const filterOptions: { label: FilterType; icon: keyof typeof Ionicons.glyphMap }[] = [
    { label: "All", icon: "grid" },
    { label: "Lab Reports", icon: "flask" },
    { label: "Prescriptions", icon: "document-text" },
    { label: "Diagnoses", icon: "medkit" },
  ];

  const mapFilterToType = (filter: FilterType): RecordTypeEnum | null => {
    switch (filter) {
      case "Lab Reports": return "lab_report";
      case "Prescriptions": return "prescription";
      case "Diagnoses": return "diagnosis";
      default: return null;
    }
  };

  const getRecordTypeLabel = (type: RecordTypeEnum): string => {
    switch (type) {
      case "lab_report": return "Lab Report";
      case "prescription": return "Prescription";
      case "diagnosis": return "Diagnosis";
      case "imaging": return "Imaging";
      default: return "Other";
    }
  };

  const filteredRecords = records
    .filter((record) => {
      const matchesSearch =
        record.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        record.providerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (record.doctorName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);

      const filterType = mapFilterToType(selectedFilter);
      const matchesFilter = filterType === null || record.type === filterType;

      return matchesSearch && matchesFilter;
    });

  // Stats calculations
  const totalReports = records.filter(r => r.type === "lab_report").length;
  const newReports = records.filter(r => r.status === "new").length;

  const handleViewReport = async (record: MedicalRecordType) => {
    if (record.status === "new") {
      try {
        await MedicalRecordService.markAsViewed(record.id);
      } catch (error) {
        console.error("Error marking as viewed:", error);
      }
    }
    setSelectedRecord(record);
    setIsModalVisible(true);
  };

  const handleDownloadReport = async (record: MedicalRecordType) => {
    if (record.fileUrl) {
      try {
        await WebBrowser.openBrowserAsync(record.fileUrl);
      } catch (error) {
        console.error("Error opening report:", error);
      }
    }
  };

  const handleShareReport = (record: MedicalRecordType) => {
    console.log("Share report:", record.id);
  };

  if (loading) {
    return <LoadingScreen icon="folder-open" message="Loading medical records..." />;
  }

  return (
    <SafeAreaView edges={["bottom"]} style={styles.container}>
      {/* Gradient Header */}
      <LinearGradient
        colors={[colors.primary, '#00B976', '#00D68F'] as const}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerGradient}
      >
        <SafeAreaView edges={["top"]}>
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>Report Results</Text>
            <TouchableOpacity onPress={() => router.push("/(protected)/notifications") }>
              <Ionicons name="notifications-outline" size={20} color={colors.white} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* Search Bar */}
      <FormInput
        LeftIcon={SearchIcon}
        placeholder="Search records, labs, doctors..."
        containerStyle={styles.searchInput}
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      {/* Stats Cards */}
      <View style={styles.statsContainer}>
        <StatCard
          icon="flask"
          value={totalReports}
          label="Lab Reports"
          color={colors.primary}
        />
        <StatCard
          icon="notifications"
          value={newReports}
          label="New"
          color={colors.warning}
        />
     
      </View>

      {/* Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterContainer}
        style={styles.filterScrollView}
      >
        {filterOptions.map((filter) => (
          <FilterChip
            key={filter.label}
            label={filter.label}
            icon={filter.icon}
            isActive={selectedFilter === filter.label}
            onPress={() => setSelectedFilter(filter.label)}
          />
        ))}
      </ScrollView>

      {/* Results Count */}
      <View style={styles.resultsHeader}>
        <Text style={styles.resultsText}>
          {filteredRecords.length} {filteredRecords.length === 1 ? "Record" : "Records"}
        </Text>
      </View>

      {/* Records List */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        {filteredRecords.length > 0 ? (
          filteredRecords.map((record) => (
            <MedicalRecordCard
              key={record.id}
              id={record.id}
              type={getRecordTypeLabel(record.type)}
              title={record.title}
              provider={record.providerName}
              providerImage={record.providerImage || ""}
              date={record.date}
              status={record.status === "new" ? "New" : "Viewed"}
              doctor={record.doctorName}
              reportId={record.id.substring(0, 12)}
              onPress={() => handleViewReport(record)}
              onView={() => handleViewReport(record)}
              onDownload={record.fileUrl ? () => handleDownloadReport(record) : undefined}
              onShare={() => handleShareReport(record)}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={64} color={colors.gray} />
            <Text style={styles.emptyTitle}>No Records Found</Text>
            <Text style={styles.emptyText}>
              Your medical records will appear here when sent by labs
            </Text>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Result Details Modal */}
      <Modal
        visible={isModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalType}>Digital Report</Text>
                <Text style={styles.modalTitle}>Lab Results</Text>
              </View>
              <TouchableOpacity onPress={() => setIsModalVisible(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={24} color={colors.black} />
              </TouchableOpacity>
            </View>

            {selectedRecord && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                {/* Official Header Look */}
                <View style={styles.reportHeader}>
                   <View style={styles.labInfo}>
                      <Text style={styles.labName}>{selectedRecord.providerName}</Text>
                      <Text style={styles.labTag}>Certified Diagnostic Laboratory</Text>
                   </View>
                   <View style={styles.reportBadge}>
                      <Ionicons name="checkmark-seal" size={20} color={colors.primary} />
                      <Text style={styles.badgeText}>OFFICIAL</Text>
                   </View>
                </View>

                {/* Patient / Record Meta */}
                <View style={styles.metaGrid}>
                   <View style={styles.metaCol}>
                      <Text style={styles.metaLabel}>PATIENT NAME</Text>
                      <Text style={styles.metaValue}>{user?.firstname} {user?.lastname}</Text>
                   </View>
                   <View style={styles.metaCol}>
                      <Text style={styles.metaLabel}>REPORT DATE</Text>
                      <Text style={styles.metaValue}>{selectedRecord.date}</Text>
                   </View>
                </View>

                <View style={styles.metaGrid}>
                   <View style={styles.metaCol}>
                      <Text style={styles.metaLabel}>TEST TYPE</Text>
                      <Text style={styles.metaValue}>{selectedRecord.title}</Text>
                   </View>
                   <View style={styles.metaCol}>
                      <Text style={styles.metaLabel}>ID</Text>
                      <Text style={styles.metaValue}>#{selectedRecord.id.substring(0, 8).toUpperCase()}</Text>
                   </View>
                </View>

                {/* Main Results Section */}
                <View style={styles.resultContainer}>
                  <Text style={styles.resultHeading}>TEST RESULTS & ANALYSIS</Text>
                  
                  {/* Digital Document Display */}
                  {selectedRecord.fileUrl && selectedRecord.fileUrl.startsWith('data:image') && (
                    <View style={styles.attachedImageContainer}>
                       <Image 
                          source={{ uri: selectedRecord.fileUrl }} 
                          style={styles.attachedImage}
                          resizeMode="contain"
                       />
                       <Text style={styles.imageLabel}>Shared Document</Text>
                    </View>
                  )}

                  {selectedRecord.fileUrl && selectedRecord.fileUrl.startsWith('data:application/pdf') && (
                    <View style={styles.attachedDocNotice}>
                       <Ionicons name="document-text" size={32} color={colors.primary} />
                       <Text style={styles.docNoticeText}>PDF Document Shared</Text>
                       <Text style={styles.docSubText}>Click Download to view full PDF</Text>
                    </View>
                  )}

                  <View style={styles.resultContent}>
                    <Text style={styles.resultPrimaryText}>
                      {selectedRecord.notes || "No additional analysis was provided for this report."}
                    </Text>
                  </View>
                  <View style={styles.footerNote}>
                     <Text style={styles.noteText}>* This is a digitally generated report directly from the laboratory.</Text>
                  </View>
                </View>

                {selectedRecord.fileUrl ? (
                  <AppButton
                    title={selectedRecord.fileUrl.startsWith('data:') ? "View Full Document" : "Download PDF Version"}
                    icon="eye-outline"
                    onPress={() => handleDownloadReport(selectedRecord)}
                    style={{ marginTop: 24 }}
                  />
                ) : (
                  <View style={styles.digitalOnlyNotice}>
                    <Text style={styles.digitalOnlyText}>This is a paperless digital-only report.</Text>
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default MedicalRecordScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
    paddingHorizontal: sizes.paddingHorizontal,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.background,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.gray,
    marginTop: 12,
  },
  headerGradient: {
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: sizes.paddingHorizontal,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    marginBottom: 6,
    marginHorizontal: -sizes.paddingHorizontal,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.white,
  },
  searchInput: {
    marginTop: 16,
    marginBottom: 16,
  },
  statsContainer: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  filterContainer: {
    paddingVertical: 4,
    gap: 8,
    marginBottom: 36,
  },
  filterScrollView: {
    marginBottom: 4,
    
  },
  resultsHeader: {
    paddingVertical: 12,
  },
  resultsText: {
    fontSize: 14,
    fontFamily: Fonts.semiBold,
    color: colors.black,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.gray,
    textAlign: "center",
    paddingHorizontal: 40,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    padding: 24,
    height: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 24,
  },
  modalType: {
    fontSize: 12,
    fontFamily: Fonts.bold,
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  modalTitle: {
    fontSize: 24,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginTop: 2,
  },
  closeBtn: {
     padding: 4,
     backgroundColor: '#F5F5F5',
     borderRadius: 12,
  },
  reportHeader: {
     flexDirection: 'row',
     justifyContent: 'space-between',
     alignItems: 'center',
     paddingBottom: 20,
     borderBottomWidth: 1,
     borderBottomColor: '#F0F0F0',
     marginBottom: 20,
  },
  labName: {
     fontSize: 18,
     fontFamily: Fonts.bold,
     color: colors.black,
  },
  labTag: {
     fontSize: 12,
     fontFamily: Fonts.regular,
     color: colors.gray,
  },
  reportBadge: {
     flexDirection: 'row',
     alignItems: 'center',
     gap: 4,
     backgroundColor: colors.primary + '10',
     paddingHorizontal: 10,
     paddingVertical: 4,
     borderRadius: 8,
  },
  badgeText: {
     fontSize: 10,
     fontFamily: Fonts.bold,
     color: colors.primary,
  },
  metaGrid: {
     flexDirection: 'row',
     marginBottom: 16,
     gap: 16,
  },
  metaCol: {
     flex: 1,
  },
  metaLabel: {
     fontSize: 10,
     fontFamily: Fonts.bold,
     color: colors.gray,
     marginBottom: 4,
  },
  metaValue: {
     fontSize: 14,
     fontFamily: Fonts.semiBold,
     color: colors.black,
  },
  resultContainer: {
     backgroundColor: '#FAFAFA',
     borderRadius: 20,
     padding: 20,
     borderWidth: 1,
     borderColor: '#EEEEEE',
     marginTop: 8,
  },
  resultHeading: {
     fontSize: 13,
     fontFamily: Fonts.bold,
     color: colors.black,
     marginBottom: 12,
     textTransform: 'uppercase',
     letterSpacing: 0.5,
  },
  resultContent: {
     minHeight: 120,
  },
  resultPrimaryText: {
     fontSize: 16,
     fontFamily: Fonts.regular,
     color: colors.text,
     lineHeight: 24,
  },
  footerNote: {
     marginTop: 20,
     paddingTop: 12,
     borderTopWidth: 1,
     borderTopColor: '#EEEEEE',
  },
  noteText: {
     fontSize: 11,
     fontFamily: Fonts.regular,
     color: colors.gray,
     fontStyle: 'italic',
  },
  digitalOnlyNotice: {
    alignItems: 'center',
    marginTop: 30,
  },
  digitalOnlyText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: colors.gray,
  },
  attachedImageContainer: {
    width: '100%',
    height: 300,
    backgroundColor: '#000',
    borderRadius: 12,
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  attachedImage: {
    width: '100%',
    height: '100%',
  },
  imageLabel: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    color: colors.white,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    fontSize: 10,
    fontFamily: Fonts.bold,
  },
  attachedDocNotice: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary + '08',
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    marginBottom: 20,
  },
  docNoticeText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginTop: 12,
  },
  docSubText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: colors.gray,
    marginTop: 4,
  }
});
