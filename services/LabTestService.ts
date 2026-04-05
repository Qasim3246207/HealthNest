import { db } from "@/config/firebase";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    Timestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import NotificationService from "./NotificationService";

export type TestRequestStatus =
  | "pending"
  | "confirmed"
  | "sample_collected"
  | "processing"
  | "report_ready"
  | "completed"
  | "cancelled";

export type CollectionType = "home_sampling" | "lab_visit";
export type Priority = "normal" | "urgent" | "critical";

export interface LabTestRequest {
  id: string;
  // Patient info
  userId: string;
  userName: string;
  userPhone: string;
  userImage?: string;
  // Lab info
  labId: string;
  labName: string;
  labImage?: string;
  // Test details
  testType: string;
  tests: string[]; // Array of selected tests
  sampleType: string;
  collectionType: CollectionType;
  scheduledDate: string;
  scheduledTime: string;
  priority: Priority;
  status: TestRequestStatus;
  // Additional info
  address?: string;
  notes?: string;
  doctorName?: string;
  assignedSamplerId?: string;
  assignedSamplerName?: string;
  // Payment Info
  services?: { name: string; price: string }[];
  totalAmount?: string;
  labAmount?: string;
  samplerAmount?: string;
  // Report
  reportUrl?: string;
  reportNotes?: string;
  // Timestamps
  createdAt: Timestamp;
  updatedAt: Timestamp;
  completedAt?: Timestamp;
}

class LabTestService {
  private collectionName = "lab_appointments";

  // Create a new test request (Patient booking a test)
  async createTestRequest(
    request: Omit<LabTestRequest, "id" | "status" | "createdAt" | "updatedAt">,
  ): Promise<string> {
    try {
      const docRef = await addDoc(collection(db, this.collectionName), {
        ...request,
        status: "pending",
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      // Notify the lab
      await NotificationService.createNotification(
        request.labId,
        "order",
        "New Test Request",
        `${request.userName} has requested ${request.testType}`,
        {
          testRequestId: docRef.id,
          userId: request.userId,
          userName: request.userName,
          testType: request.testType,
          collectionType: request.collectionType,
        },
      );

      await NotificationService.createNotification(
        request.userId,
        "appointment",
        "Booking Confirmed",
        `Your ${request.testType} test request has been created successfully at ${request.labName}.`,
        {
          testRequestId: docRef.id,
          labId: request.labId,
          labName: request.labName,
          collectionType: request.collectionType,
        },
      );

      return docRef.id;
    } catch (error) {
      console.error("Error creating test request:", error);
      throw error;
    }
  }

  async getTestRequestById(id: string): Promise<LabTestRequest> {
    try {
      const docRef = doc(db, this.collectionName, id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        throw new Error("Test request not found");
      }
      return { id: docSnap.id, ...docSnap.data() } as LabTestRequest;
    } catch (error) {
      console.error("Error fetching test request by id:", error);
      throw error;
    }
  }

  // Update test request status (Lab updating status)
  async updateTestRequestStatus(
    requestId: string,
    status: TestRequestStatus,
    request: LabTestRequest,
    additionalData?: Partial<LabTestRequest>,
  ): Promise<void> {
    let adminId = "system_admin";
    try {
      const qAdmin = query(
        collection(db, "users"),
        where("role", "==", "admin"),
      );
      const adminDocs = await getDocs(qAdmin);
      if (!adminDocs.empty) {
        adminId = adminDocs.docs[0].id;
      }
    } catch (e) {
      console.warn("Could not fetch admin ID for notification", e);
    }

    try {
      const updateData: any = {
        status,
        updatedAt: Timestamp.now(),
        ...additionalData,
      };

      if (status === "completed") {
        updateData.completedAt = Timestamp.now();
        // Unlock Escrow payment for Lab Tests
        const qEscrow = query(
          collection(db, "escrow_transactions"),
          where("appointment_id", "==", requestId),
        );
        const escrowDocs = await getDocs(qEscrow);
        if (!escrowDocs.empty) {
          const escrowId = escrowDocs.docs[0].id;
          await updateDoc(doc(db, "escrow_transactions", escrowId), {
            status: "pending_release",
          });

          // Notify Admin
          await NotificationService.createNotification(
            adminId,
            "status",
            "Payment Ready to Release",
            `Lab test ${request.testType} has been marked completed by ${request.labName}. You can now release payment.`,
            { kind: "payment_ready", transactionId: escrowId },
          );
        }
      }

      await updateDoc(doc(db, this.collectionName, requestId), updateData);

      // Send notification to patient based on status
      let title = "";
      let body = "";

      switch (status) {
        case "confirmed":
          title = "Test Request Confirmed";
          body = `${request.labName} has confirmed your ${request.testType} test for ${request.scheduledDate}`;
          break;
        case "sample_collected":
          title = "Sample Collected";
          body = `Your sample for ${request.testType} has been collected and sent for processing`;
          break;
        case "processing":
          title = "Test In Progress";
          body = `Your ${request.testType} test is being processed at ${request.labName}`;
          break;
        case "report_ready":
          title = "Report Ready";
          body = `Your ${request.testType} report is ready. Check your medical records.`;
          break;
        case "completed":
          title = "Test Completed";
          body = `Your ${request.testType} test has been completed. View your report in Medical Records.`;
          break;
        case "cancelled":
          title = "Test Request Cancelled";
          body = `Your ${request.testType} test request has been cancelled.`;
          break;
      }

      if (title && body) {
        await NotificationService.createNotification(
          request.userId,
          "order",
          title,
          body,
          {
            testRequestId: requestId,
            labId: request.labId,
            labName: request.labName,
            status,
          },
        );
      }
    } catch (error) {
      console.error("Error updating test request status:", error);
      throw error;
    }
  }

  // Listen to patient's test requests
  listenToUserTestRequests(
    userId: string,
    callback: (requests: LabTestRequest[]) => void,
  ) {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("userId", "==", userId),
      );

      return onSnapshot(q, (snapshot) => {
        const requests: LabTestRequest[] = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<LabTestRequest, "id">),
          }))
          .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
        callback(requests);
      });
    } catch (error) {
      console.error("Error listening to user test requests:", error);
      throw error;
    }
  }

  // Listen to lab's test requests
  listenToLabTestRequests(
    labId: string,
    callback: (requests: LabTestRequest[]) => void,
  ) {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("labId", "==", labId),
      );

      return onSnapshot(q, (snapshot) => {
        const requests: LabTestRequest[] = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...(doc.data() as Omit<LabTestRequest, "id">),
          }))
          .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
        callback(requests);
      });
    } catch (error) {
      console.error("Error listening to lab test requests:", error);
      throw error;
    }
  }

  // Get lab's test requests (one-time fetch)
  async getLabTestRequests(labId: string): Promise<LabTestRequest[]> {
    try {
      const q = query(
        collection(db, this.collectionName),
        where("labId", "==", labId),
      );

      const snapshot = await getDocs(q);
      return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...(doc.data() as Omit<LabTestRequest, "id">),
      }));
    } catch (error) {
      console.error("Error fetching lab test requests:", error);
      throw error;
    }
  }

  // Upload report for a test request
  async uploadReport(
    requestId: string,
    request: LabTestRequest,
    reportUrl: string,
    reportNotes?: string,
  ): Promise<void> {
    try {
      await this.updateTestRequestStatus(requestId, "report_ready", request, {
        reportUrl,
        reportNotes,
      });
    } catch (error) {
      console.error("Error uploading report:", error);
      throw error;
    }
  }

  // Cancel test request
  async cancelTestRequest(
    requestId: string,
    request: LabTestRequest,
  ): Promise<void> {
    try {
      await this.updateTestRequestStatus(requestId, "cancelled", request);
    } catch (error) {
      console.error("Error cancelling test request:", error);
      throw error;
    }
  }
}

export default new LabTestService();
