import { db } from "@/config/firebase";
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    query,
    Timestamp,
    updateDoc,
    where,
    getDoc,
} from "firebase/firestore";
import { ref, getDownloadURL, uploadBytes } from "firebase/storage";
import { storage } from "@/config/firebase";
import * as FileSystem from "expo-file-system/legacy";

export type RecordType = "lab_report" | "prescription" | "diagnosis" | "imaging" | "other";
export type RecordStatus = "new" | "viewed" | "pending" | "processing" | "ready" | "sent" | "delivered" | "completed";

export interface MedicalRecord {
  id: string;
  // Owner info
  userId: string;
  userName: string;
  // Patient info (for lab/provider use)
  patientName?: string;
  patientPhone?: string;
  // Record details
  type: RecordType;
  title: string;
  description?: string;
  // Provider info
  providerId: string;
  providerName: string;
  providerImage?: string;
  providerType: "lab" | "nurse" | "doctor" | "other";
  // Medical details
  doctorName?: string;
  diagnosis?: string;
  notes?: string;
  // Collection type (for lab reports)
  collectionType?: "home" | "lab";
  // Files
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  // Related entities
  testRequestId?: string;
  appointmentId?: string;
  // Status
  status: RecordStatus;
  // Timestamps
  date: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

class MedicalRecordService {
  private collectionName = "medicalRecords";

  // Create a new medical record
  async createRecord(
    data: Omit<MedicalRecord, "id" | "createdAt" | "updatedAt" | "status"> & { status?: RecordStatus }
  ): Promise<string> {
    try {
      const docRef = await addDoc(collection(db, this.collectionName), {
        status: "new",
        ...data,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      return docRef.id;
    } catch (error) {
      console.error("Error creating medical record:", error);
      throw error;
    }
  }

  // Listen to user's medical records
  listenToUserRecords(
    userId: string,
    callback: (records: MedicalRecord[]) => void
  ) {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("userId", "==", userId)
      );

      return onSnapshot(q, (snapshot) => {
        const records: MedicalRecord[] = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<MedicalRecord, "id">),
          }))
          .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
        callback(records);
      });
    } catch (error) {
      console.error("Error listening to medical records:", error);
      throw error;
    }
  }

  // Get user's medical records (one-time fetch)
  async getUserRecords(userId: string): Promise<MedicalRecord[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("userId", "==", userId)
      );

      const snapshot = await getDocs(q);
      return snapshot.docs
        .map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<MedicalRecord, "id">),
        }))
        .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    } catch (error) {
      console.error("Error getting medical records:", error);
      throw error;
    }
  }

  // Mark record as viewed
  async markAsViewed(recordId: string): Promise<void> {
    try {
      await updateDoc(doc(db, this.collectionName, recordId), {
        status: "viewed",
        updatedAt: Timestamp.now(),
      });
    } catch (error) {
      console.error("Error marking record as viewed:", error);
      throw error;
    }
  }

  // Update record
  async updateRecord(
    recordId: string,
    data: Partial<MedicalRecord>
  ): Promise<void> {
    try {
      await updateDoc(doc(db, this.collectionName, recordId), {
        ...data,
        updatedAt: Timestamp.now(),
      });
    } catch (error) {
      console.error("Error updating medical record:", error);
      throw error;
    }
  }

  // Delete record
  async deleteRecord(recordId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, this.collectionName, recordId));
    } catch (error) {
      console.error("Error deleting medical record:", error);
      throw error;
    }
  }

  // Get records by type
  async getRecordsByType(
    userId: string,
    type: RecordType
  ): Promise<MedicalRecord[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("userId", "==", userId),
        where("type", "==", type)
      );

      const snapshot = await getDocs(q);
      return snapshot.docs
        .map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<MedicalRecord, "id">),
        }))
        .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    } catch (error) {
      console.error("Error getting records by type:", error);
      throw error;
    }
  }

  // Get new (unviewed) records count
  async getNewRecordsCount(userId: string): Promise<number> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("userId", "==", userId),
        where("status", "==", "new")
      );

      const snapshot = await getDocs(q);
      return snapshot.size;
    } catch (error) {
      console.error("Error getting new records count:", error);
      return 0;
    }
  }

  // Listen to lab records (for lab provider view)
  listenToLabRecords(
    labId: string,
    callback: (records: MedicalRecord[]) => void
  ) {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("providerId", "==", labId),
        where("providerType", "==", "lab")
      );

      return onSnapshot(q, (snapshot) => {
        const records: MedicalRecord[] = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<MedicalRecord, "id">),
          }))
          .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
        callback(records);
      });
    } catch (error) {
      console.error("Error listening to lab records:", error);
      throw error;
    }
  }

  // Update record status
  async updateRecordStatus(
    recordId: string,
    status: RecordStatus
  ): Promise<void> {
    try {
      await updateDoc(doc(db, this.collectionName, recordId), {
        status,
        updatedAt: Timestamp.now(),
      });
    } catch (error) {
      console.error("Error updating record status:", error);
      throw error;
    }
  }

  // Upload a report file to Firebase Storage (Simplified for reference)
  async uploadReportFile(userId: string, uri: string, fileName: string): Promise<string> {
    try {
      // NOTE: This is currently bypassed in the UI due to environment-specific storage issues.
      // It remains here as a placeholder for future native storage implementation.
      const response = await fetch(uri);
      const blob = await response.blob();
      const storagePath = `reports/${userId}/${Date.now()}_${fileName}`;
      const fileRef = ref(storage, storagePath);
      await uploadBytes(fileRef, blob);
      return await getDownloadURL(fileRef);
    } catch (error: any) {
      console.error("Upload error:", error);
      throw error;
    }
  }

  // Find a patient by phone or email
  async findPatient(queryStr: string): Promise<any | null> {
    try {
      const usersRef = collection(db, "users");
      
      // Try email first
      const emailQ = query(usersRef, where("email", "==", queryStr.toLowerCase().trim()), where("role", "==", "user"));
      const emailSnap = await getDocs(emailQ);
      if (!emailSnap.empty) {
        return { uid: emailSnap.docs[0].id, ...emailSnap.docs[0].data() };
      }

      // Try phone
      const phoneDigits = queryStr.replace(/\D/g, "");
      if (phoneDigits) {
        const phoneQ = query(usersRef, where("phoneNumber", "==", phoneDigits), where("role", "==", "user"));
        const phoneSnap = await getDocs(phoneQ);
        if (!phoneSnap.empty) {
          return { uid: phoneSnap.docs[0].id, ...phoneSnap.docs[0].data() };
        }
        
        // Try with +92 prefix if not present
        if (!queryStr.startsWith("+")) {
            const formattedPhone = `+92${phoneDigits}`;
            const phoneQ2 = query(usersRef, where("phoneNumber", "==", formattedPhone), where("role", "==", "user"));
            const phoneSnap2 = await getDocs(phoneQ2);
            if (!phoneSnap2.empty) {
                return { uid: phoneSnap2.docs[0].id, ...phoneSnap2.docs[0].data() };
            }
        }
      }

      // Try UID
      const uidDoc = await getDoc(doc(db, "users", queryStr));
      if (uidDoc.exists() && uidDoc.data().role === "user") {
          return { uid: uidDoc.id, ...uidDoc.data() };
      }

      return null;
    } catch (error) {
      console.error("Error finding patient:", error);
      return null;
    }
  }
}

export default new MedicalRecordService();
