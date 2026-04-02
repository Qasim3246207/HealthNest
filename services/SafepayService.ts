import { db } from "@/config/firebase";
import { collection as clientCol, addDoc as clientAdd, serverTimestamp as clientTs, updateDoc as clientUpdate, doc as clientDoc, getDocs as clientGet, query as clientQuery, orderBy as clientOrder, where as clientWhere } from "firebase/firestore";

// Keys provided by user
const SAFEPAY_PUBLIC_KEY = "sec_dc04d9e5-c2c4-4142-8c90-acc793482df3";
const SAFEPAY_SECRET_KEY = "4bd386c8c569a94d2d79fcadf7890f3d86790170b39200e531aebae611070efc";
const SAFEPAY_API_URL = "https://sandbox.api.getsafepay.com";

export interface EscrowTransaction {
  id?: string;
  trackerToken: string;
  providerId: string;
  providerName: string;
  userId: string;
  amount: number;
  commission: number;
  status: "pending_payment" | "pending_release" | "completed" | "failed";
  createdAt: any;
  updatedAt?: any;
  paymentMethod: string;
}

class SafepayService {
  /**
   * 1. Initialize a Safepay Order (Tracker) using Secret Key
   */
  async createOrderTracker(amount: number, currency: string = "PKR"): Promise<string> {
    try {
      const response = await fetch(`${SAFEPAY_API_URL}/order/v1/init`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client: SAFEPAY_PUBLIC_KEY,
          amount: amount,
          currency: currency,
          environment: "sandbox"
        }),
      });

      const data = await response.json();
      if (data.data?.token) {
        return data.data.token; // The tracker token
      } else {
        throw new Error(JSON.stringify(data) || "Failed to initialize Safepay order");
      }
    } catch (error) {
      console.error("Safepay Initialization Error:", error);
      throw error;
    }
  }

  /**
   * 2. Generate the Checkout URL to open in WebView
   */
  getCheckoutUrl(trackerToken: string, orderId: string, redirectUrl: string, cancelUrl: string): string {
    // Removing source= parameter entirely as 'custom' or 'mobile' might be causing the Safari/Webview tokenization block on Safepay's end
    return `${SAFEPAY_API_URL}/checkout/pay?env=sandbox&beacon=${trackerToken}&order_id=${orderId}&redirect_url=${encodeURIComponent(redirectUrl)}&cancel_url=${encodeURIComponent(cancelUrl)}`;
  }

  /**
   * 3. Create a transaction in Firestore (Escrow State)
   */
  async createEscrowTransaction(transaction: Omit<EscrowTransaction, "id" | "createdAt">) {
    try {
      const docRef = await clientAdd(clientCol(db, "escrow_transactions"), {
        ...transaction,
        createdAt: clientTs(),
      });
      return docRef.id;
    } catch (error) {
      console.error("Error creating escrow transaction:", error);
      throw error;
    }
  }

  /**
   * 4. Update transaction status (e.g. after Safepay success)
   */
  async updateTransactionStatus(transactionId: string, status: EscrowTransaction["status"]) {
    try {
      const docRef = clientDoc(db, "escrow_transactions", transactionId);
      await clientUpdate(docRef, {
        status: status,
        updatedAt: clientTs(),
      });
    } catch (error) {
      console.error("Error updating transaction status:", error);
      throw error;
    }
  }

  /**
   * 5. Get all transactions for Admin Dashboard
   */
  async getAllAdminTransactions(): Promise<EscrowTransaction[]> {
    try {
      const q = clientQuery(clientCol(db, "escrow_transactions"), clientOrder("createdAt", "desc"));
      const snapshot = await clientGet(q);
      
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as EscrowTransaction[];
    } catch (error) {
      console.error("Error fetching admin transactions:", error);
      alert("Error fetching transactions: " + error?.toString());
      return [];
    }
  }
}

export default new SafepayService();
