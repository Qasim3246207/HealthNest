import { auth, db } from "@/config/firebase";
import { getFunctions, httpsCallable } from "firebase/functions";
import { collection, addDoc, getDocs, query, where, limit, serverTimestamp } from "firebase/firestore";
import * as Linking from "expo-linking";

export interface EscrowTransaction {
  id: string;
  amount: number;
  commission: number;
  commission_amount?: number;
  release_amount: number;
  currency: string;
  status: "pending_release" | "completed" | "refunded";
  sender_id: string;
  receiver_id: string | null;
  providerName?: string;
  admin_id: string;
  appointment_id: string;
  description: string;
  created_at: any;
  gateway: string;
}

class StripeService {
  async getCheckoutUrl(amount: number, orderId: string): Promise<string> {
    const user = auth.currentUser;
    if (!user) throw new Error("User not authenticated.");

    try {
      const redirectUrl = Linking.createURL("payment-success");
      const cancelUrl = Linking.createURL("payment-cancel");

      // DIRECT STRIPE API CALL (Normally this should be in a backend)
      const formBody = new URLSearchParams();
      formBody.append("payment_method_types[0]", "card");
      formBody.append("line_items[0][price_data][currency]", "pkr");
      formBody.append("line_items[0][price_data][product_data][name]", "HealthNest Service");
      formBody.append("line_items[0][price_data][unit_amount]", amount.toString());
      formBody.append("line_items[0][quantity]", "1");
      formBody.append("mode", "payment");
      formBody.append("success_url", redirectUrl);
      formBody.append("cancel_url", cancelUrl);
      formBody.append("client_reference_id", user.uid);

      const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer sk_test_51THuc768t4KLuIXzHzoCJX3UIRVhebsOkUACPa1zLMfRWYThZOyeSACgK6kyxpNZIDTCZ7YsKug90UiC9WNgCGVI008twzfKzY",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formBody.toString()
      });

      const resData = await response.json();

      if (resData.url) {
         return resData.url;
      }
      throw new Error(resData.error?.message || "Failed to get checkout URL");
    } catch (error: any) {
      console.error("Stripe Service getCheckoutUrl Error: ", error);
      throw error;
    }
  }

  async createEscrowTransaction(amount: number, userId: string, appointmentId: string, customDescription?: string) {
    try {
      const adminQuery = query(collection(db, "users"), where("role", "==", "admin"), limit(1));
      const adminDoc = await getDocs(adminQuery);
      
      let adminId = "system_admin"; // Fallback ID if no admin exists yet
      if (!adminDoc.empty) {
        adminId = adminDoc.docs[0].id;
      } else {
        console.warn("No admin account found in database. Using fallback 'system_admin' for escrow.");
      }
      
      const baseAmount = amount; // e.g. 5000
      const commissionAmount = baseAmount * 0.15; // 15% charge
      const releaseAmount = baseAmount - commissionAmount; // Amount to give provider later

      const transactionData = {
        amount: baseAmount,
        commission: 15, // Fixed percentage
        commission_amount: commissionAmount,
        release_amount: releaseAmount,
        currency: "PKR",
        status: "pending_release",
        sender_id: userId,
        receiver_id: null,
        admin_id: adminId,
        appointment_id: appointmentId,
        description: customDescription || `Stripe Escrow payment for appointment ${appointmentId}`,
        created_at: serverTimestamp(),
        gateway: "stripe",
      };

      await addDoc(collection(db, "escrow_transactions"), transactionData);
      console.log("Stripe Transaction synced to Admin Escrow successfully.");
      return true;
    } catch (error) {
       console.error("Failed creating Escrow log: ", error);
       throw error;
    }
  }

  async getAllAdminTransactions(): Promise<EscrowTransaction[]> {
    try {
      const q = query(collection(db, "escrow_transactions"));
      const snapshot = await getDocs(q);
      const transactions: EscrowTransaction[] = [];
      snapshot.forEach((doc) => {
        transactions.push({ id: doc.id, ...doc.data() } as EscrowTransaction);
      });
      return transactions.sort((a, b) => {
        const dateA = a.created_at?.toDate?.() || new Date(0);
        const dateB = b.created_at?.toDate?.() || new Date(0);
        return dateB.getTime() - dateA.getTime();
      });
    } catch (error) {
      console.error("Error fetching transactions: ", error);
      return [];
    }
  }

  async updateTransactionStatus(transactionId: string, status: "completed" | "refunded") {
    try {
      const { doc, updateDoc } = await import("firebase/firestore");
      const transactionRef = doc(db, "escrow_transactions", transactionId);
      await updateDoc(transactionRef, { status });
    } catch (error) {
      console.error("Error updating transaction status: ", error);
      throw error;
    }
  }
}

export default new StripeService();
