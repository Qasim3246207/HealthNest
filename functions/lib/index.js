"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteMyAccount = exports.sendPasswordResetOTP = exports.sendOTPSMS = exports.resetPasswordWithOTP = exports.createStripeCheckout = void 0;
const admin = require("firebase-admin");
const functions = require("firebase-functions");
const stripe_1 = require("stripe");
admin.initializeApp();
const stripe = new stripe_1.default("sk_test_51THuc768t4KLuIXzHzoCJX3UIRVhebsOkUACPa1zLMfRWYThZOyeSACgK6kyxpNZIDTCZ7YsKug90UiC9WNgCGVI008twzfKzY", {
    apiVersion: "2026-03-25.dahlia",
});
exports.createStripeCheckout = functions.https.onCall(async (data, context) => {
    try {
        const { amount, currency, returnUrl, cancelUrl, orderId, userId } = data;
        // Create Stripe Checkout Session
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [
                {
                    price_data: {
                        currency: currency || 'pkr',
                        product_data: {
                            name: 'HealthNest Premium Service',
                            description: `Order ID: ${orderId}`,
                        },
                        unit_amount: amount, // Amount should be in smaller units (e.g., paise)
                    },
                    quantity: 1,
                },
            ],
            mode: 'payment',
            success_url: returnUrl,
            cancel_url: cancelUrl,
            client_reference_id: userId,
            metadata: { orderId: orderId, userId: userId },
        });
        return {
            success: true,
            url: session.url,
            sessionId: session.id,
        };
    }
    catch (error) {
        console.error("Stripe Checkout Error:", error);
        throw new functions.https.HttpsError("internal", error.message);
    }
});
/**
 * Cloud Function to update user password after OTP verification
 * This uses Firebase Admin SDK which can update passwords without the old password
 */
exports.resetPasswordWithOTP = functions.https.onCall(async (data, context) => {
    const { email, phoneNumber, newPassword, otpVerified } = data;
    // Validate input
    if (!email || !phoneNumber || !newPassword) {
        throw new functions.https.HttpsError("invalid-argument", "Email, phone number, and new password are required");
    }
    if (!otpVerified) {
        throw new functions.https.HttpsError("permission-denied", "OTP must be verified before resetting password");
    }
    // Password validation
    if (newPassword.length < 8) {
        throw new functions.https.HttpsError("invalid-argument", "Password must be at least 8 characters");
    }
    try {
        // Verify OTP was actually verified in Firestore
        const otpDoc = await admin.firestore()
            .collection("passwordResetOTPs")
            .doc(phoneNumber.replace(/\+/g, ""))
            .get();
        if (!otpDoc.exists) {
            throw new functions.https.HttpsError("not-found", "No OTP verification found for this phone number");
        }
        const otpData = otpDoc.data();
        if (!(otpData === null || otpData === void 0 ? void 0 : otpData.verified)) {
            throw new functions.https.HttpsError("permission-denied", "OTP has not been verified");
        }
        // Check if OTP verification is not expired (within 10 minutes)
        const verifiedAt = otpData.verifiedAt ? new Date(otpData.verifiedAt) : null;
        if (verifiedAt) {
            const now = new Date();
            const diffMinutes = (now.getTime() - verifiedAt.getTime()) / (1000 * 60);
            if (diffMinutes > 10) {
                throw new functions.https.HttpsError("deadline-exceeded", "OTP verification has expired. Please start over.");
            }
        }
        // Get user by email
        const userRecord = await admin.auth().getUserByEmail(email);
        // Update the password using Admin SDK
        await admin.auth().updateUser(userRecord.uid, {
            password: newPassword,
        });
        // Mark OTP as used
        await admin.firestore()
            .collection("passwordResetOTPs")
            .doc(phoneNumber.replace(/\+/g, ""))
            .update({
            used: true,
            usedAt: new Date().toISOString(),
            verified: false, // Reset verified flag
        });
        console.log(`Password updated successfully for user: ${email}`);
        return {
            success: true,
            message: "Password has been reset successfully",
        };
    }
    catch (error) {
        console.error("Error resetting password:", error);
        if (error instanceof functions.https.HttpsError) {
            throw error;
        }
        if (error.code === "auth/user-not-found") {
            throw new functions.https.HttpsError("not-found", "No user found with this email address");
        }
        throw new functions.https.HttpsError("internal", "Failed to reset password. Please try again.");
    }
});
/**
 * Cloud Function to send OTP via SMS (optional - for real SMS integration)
 * You can integrate with Twilio or other SMS providers here
 */
exports.sendOTPSMS = functions.https.onCall(async (data, context) => {
    const { phoneNumber, otp } = data;
    if (!phoneNumber || !otp) {
        throw new functions.https.HttpsError("invalid-argument", "Phone number and OTP are required");
    }
    // TODO: Integrate with Twilio or other SMS provider
    // For now, just log the OTP (for development)
    console.log(`📱 OTP for ${phoneNumber}: ${otp}`);
    // Example Twilio integration (uncomment and configure when ready):
    /*
    const twilio = require('twilio');
    const client = twilio(
      functions.config().twilio.account_sid,
      functions.config().twilio.auth_token
    );
    
    await client.messages.create({
      body: `Your HealthNest verification code is: ${otp}`,
      from: functions.config().twilio.phone_number,
      to: phoneNumber,
    });
    */
    return {
        success: true,
        message: "OTP sent successfully",
    };
});
/**
 * Callable Cloud Function: find user by phone and generate password-reset OTP
 * Runs with admin privileges so clients don't need read access to the users collection
 */
exports.sendPasswordResetOTP = functions.https.onCall(async (data, context) => {
    var _a, _b;
    const { phoneNumber } = data;
    if (!phoneNumber) {
        throw new functions.https.HttpsError('invalid-argument', 'Phone number is required');
    }
    try {
        // Normalize phone key for storage (digits-only)
        const digitsOnly = String(phoneNumber).replace(/\D+/g, '');
        // Query users collection for matching phoneNumber field
        const usersSnapshot = await admin.firestore().collection('users')
            .where('phoneNumber', '==', phoneNumber)
            .get();
        // Try digits-only fallback if no match
        if (usersSnapshot.empty) {
            const alt = await admin.firestore().collection('users')
                .where('phoneNumber', '==', digitsOnly)
                .get();
            if (!alt.empty) {
                usersSnapshot.docs.push(...alt.docs);
            }
        }
        if (usersSnapshot.empty) {
            throw new functions.https.HttpsError('not-found', 'No account found with this phone number');
        }
        const userDoc = usersSnapshot.docs[0];
        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        // Store OTP in a secure server-side collection with TTL/metadata
        const otpDocRef = admin.firestore().collection('passwordResetOTPs').doc(digitsOnly);
        await otpDocRef.set({
            phoneNumber: phoneNumber,
            uid: userDoc.id,
            email: ((_a = userDoc.data()) === null || _a === void 0 ? void 0 : _a.email) || null,
            otp,
            verified: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        // Optionally: integrate with SMS provider here (Twilio) — omitted for dev
        console.log('🔐 PASSWORD RESET OTP (server):', otp, 'for', phoneNumber);
        return { success: true, otp, uid: userDoc.id, email: ((_b = userDoc.data()) === null || _b === void 0 ? void 0 : _b.email) || null };
    }
    catch (error) {
        console.error('sendPasswordResetOTP function error:', error);
        if (error instanceof functions.https.HttpsError)
            throw error;
        throw new functions.https.HttpsError('internal', 'Failed to generate OTP');
    }
});
/**
 * Callable Cloud Function: permanently delete authenticated user's account data
 * Deletes users/{uid}, pendingUsers/{uid}, publicPhoneIndex/{digits} and Firebase Auth user.
 */
exports.deleteMyAccount = functions.https.onCall(async (data, context) => {
    var _a, _b;
    if (!((_a = context.auth) === null || _a === void 0 ? void 0 : _a.uid)) {
        throw new functions.https.HttpsError("unauthenticated", "Authentication is required.");
    }
    const uid = context.auth.uid;
    const payloadDigits = String((data === null || data === void 0 ? void 0 : data.phoneDigits) || "").replace(/\D+/g, "");
    try {
        const db = admin.firestore();
        let phoneDigits = payloadDigits;
        const userRef = db.collection("users").doc(uid);
        const userSnap = await userRef.get();
        if (!phoneDigits && userSnap.exists) {
            const profilePhone = String(((_b = userSnap.data()) === null || _b === void 0 ? void 0 : _b.phoneNumber) || "");
            phoneDigits = profilePhone.replace(/\D+/g, "");
        }
        const batch = db.batch();
        batch.delete(userRef);
        batch.delete(db.collection("pendingUsers").doc(uid));
        if (phoneDigits) {
            batch.delete(db.collection("publicPhoneIndex").doc(phoneDigits));
        }
        await batch.commit();
        await admin.auth().deleteUser(uid);
        return { success: true, uid };
    }
    catch (error) {
        console.error("deleteMyAccount error:", error);
        throw new functions.https.HttpsError("internal", (error === null || error === void 0 ? void 0 : error.message) || "Failed to permanently delete account.");
    }
});
//# sourceMappingURL=index.js.map