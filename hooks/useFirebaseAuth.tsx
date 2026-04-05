import { auth, db, storage } from "@/config/firebase";
import { firebaseMessages } from "@/constant/messages";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AuthSession from "expo-auth-session";
import * as FileSystem from "expo-file-system";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  updatePassword as firebaseUpdatePassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { createContext, useContext, useEffect, useRef, useState } from "react";

import { useToast } from "@/component/Toast/ToastProvider";

WebBrowser.maybeCompleteAuthSession();

// -------------------------------
// User Type
// -------------------------------
export interface UserProfile {
  uid: string;
  email: string;
  firstname?: string;
  lastname?: string;
  phoneNumber?: string;
  role: string;
  createdAt: number;
  profileCompleted?: boolean;
  additionalInfo?: AdditionalInfo;
  dateOfBirth?: string;
  emailVerified?: boolean;
  deliveryBoyType?: "medicine_delivery" | "home_sampling";
  approvalStatus?: "pending" | "approved" | "rejected";
}

// Additional role-specific info (lightweight definitions used across the app)
export interface PatientInfo {
  address: string;
  city: string;
  emergencyContact: string;
  bloodGroup: string;
  profileImage?: string | null;
  coordinates?: { latitude: number; longitude: number } | null;
}

export interface NurseInfo {
  specialization: string;
  experience: string;
  hourlyRate: string;
  availability: string;
  address: string;
  city: string;
  certifications: string;
  profileImage?: string | null;
  coordinates?: { latitude: number; longitude: number } | null;
}

export interface LabInfo {
  labName: string;
  address: string;
  city: string;
  licenseNumber: string;
  homeSampling: boolean;
  operatingHours: string;
  servicesOffered: string;
  profileImage?: string | null;
  coordinates?: { latitude: number; longitude: number } | null;
}

export interface DeliveryInfo {
  vehicleType: string;
  vehicleNumber: string;
  licenseNumber: string;
  address: string;
  city: string;
  availability: string;
  profileImage?: string | null;
  coordinates?: { latitude: number; longitude: number } | null;
}

export interface HomeSamplingInfo {
  qualification: string;
  experience: string;
  certification?: string | null; // uploaded image URI
  availability: string;
  address: string;
  city: string;
  profileImage?: string | null;
  coordinates?: { latitude: number; longitude: number } | null;
}

export interface AdminInfo {
  profileImage?: string | null;
  address?: string;
  city?: string;
}

export type AdditionalInfo =
  | PatientInfo
  | NurseInfo
  | LabInfo
  | DeliveryInfo
  | HomeSamplingInfo
  | AdminInfo;

// Backwards-compatible exports expected elsewhere in the app
export type User = UserProfile;

// -------------------------------
// Auth Context Types
// -------------------------------
interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;

  signup: (
    email: string,
    password: string,
    fullName: string,
    phone: string,
  ) => Promise<any>;

  login: (values: { email: string; password: string }) => Promise<any>;

  loginWithGoogle: () => Promise<any>;

  logout: () => Promise<void>;
  deleteCurrentAccount: () => Promise<void>;

  resetPassword: (email: string) => Promise<void>;

  getUserProfile: () => Promise<UserProfile | null>;

  getAllUsers: (filter?: string) => Promise<UserProfile[]>;
  findUserByPhone: (phone: string) => Promise<any>;

  // Save role-specific additional information and mark profileCompleted
  saveAdditionalInfo: (info: AdditionalInfo) => Promise<void>;

  // Update basic profile fields (firstname, lastname, phoneNumber)
  updateProfile: (data: {
    firstname?: string;
    lastname?: string;
    phoneNumber?: string;
  }) => Promise<void>;

  // Backwards-compatible API used across the app
  register: (values: any) => Promise<any>;
  resendVerificationEmail: () => Promise<void>;
  checkEmailVerification: () => Promise<boolean>;
  sendPasswordResetOTP: (phoneNumber: string) => Promise<string>;
  verifyPasswordResetOTP: (otp: string) => Promise<boolean>;
  resendPasswordResetOTP: () => Promise<string>;
  updatePassword: (email: string) => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  isLoading?: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Local storage keys
const PENDING_USER_KEY = "@healthnest_pending_user";
const OTP_KEY = "@healthnest_otp";
const VERIFICATION_COMPLETE_KEY = "@healthnest_verification_complete";

// Safe JSON parse helper to avoid uncaught exceptions from malformed strings
const safeJSONParse = (s: string | null) => {
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch (e) {
    console.warn("safeJSONParse: failed to parse string:", s, e);
    return null;
  }
};

// Normalize display role names to internal stored values
const normalizeRole = (r?: string) => {
  if (!r) return undefined;
  const map: { [k: string]: string } = {
    Admin: "admin",
    admin: "admin",
    User: "user",
    user: "user",
    Lab: "lab",
    lab: "lab",
    Nurse: "nurse",
    nurse: "nurse",
    "Medicine Delivery": "delivery",
    "Medicine delivery": "delivery",
    Delivery: "delivery",
    "Delivery Boy": "delivery",
    "Delivery boy": "delivery",
    delivery: "delivery",
    "Home Sampling": "home_sampling",
    "Home sampling": "home_sampling",
    home_sampling: "home_sampling",
  };
  return map[r] || r.toLowerCase();
};

// -------------------------------
// Provider
// -------------------------------

export const AuthProvider = ({ children }: any) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const router = useRouter();
  const skipAuthHandlingRef = useRef(false);

  // ---------------------------------------------------
  // GET USER PROFILE
  // ---------------------------------------------------

  const getUserProfile = async () => {
    try {
      if (!auth.currentUser) return null;

      const firebaseUser = auth.currentUser;
      const buildProfile = (
        data: any,
        sourceCollection: "admins" | "users",
      ): UserProfile => {
        let resolvedRole =
          sourceCollection === "admins"
            ? "admin"
            : (normalizeRole(data?.role || "user") as string);

        if (sourceCollection === "users" && resolvedRole === "admin") {
          resolvedRole = "user";
        }

        const returnedProfile = {
          uid: firebaseUser.uid,
          ...data,
          role: resolvedRole,
          email: data?.email || firebaseUser.email || "",
          profileCompleted:
            sourceCollection === "admins" ? true : !!data?.profileCompleted,
        } as UserProfile;

        console.log(
          `[getUserProfile] buildProfile returning from ${sourceCollection}:`,
          returnedProfile,
        );
        return returnedProfile;
      };

      // Fetch from admins collection first
      const adminRef = doc(db, "admins", firebaseUser.uid);
      try {
        const adminSnap = await getDoc(adminRef);
        console.log(
          "[getUserProfile] adminSnap exists?",
          adminSnap.exists(),
          "for uid:",
          firebaseUser.uid,
        );
        if (adminSnap.exists()) {
          console.log(
            "[getUserProfile] Found admin profile, building profile...",
          );
          return buildProfile(adminSnap.data(), "admins");
        }
      } catch (err) {
        console.error("[getUserProfile] Error checking admin document:", err);
      }

      const userRef = doc(db, "users", firebaseUser.uid);
      try {
        const userSnap = await getDoc(userRef);
        console.log(
          "[getUserProfile] userSnap exists?",
          userSnap.exists(),
          "for uid:",
          firebaseUser.uid,
        );
        if (userSnap.exists()) {
          console.log(
            "[getUserProfile] Found user profile, building profile...",
          );
          return buildProfile(userSnap.data(), "users");
        }
      } catch (err) {
        console.error("[getUserProfile] Error checking user document:", err);
      }

      // Fallback: if profile doc created under wrong ID, find by email in users only
      if (firebaseUser.email) {
        try {
          const userByEmailQ = query(
            collection(db, "users"),
            where("email", "==", firebaseUser.email),
          );
          const userByEmailSnap = await getDocs(userByEmailQ);
          if (!userByEmailSnap.empty) {
            const userData = userByEmailSnap.docs[0].data() as any;
            const resolvedUserRole = normalizeRole(
              userData?.role || "user",
            ) as string;
            const migratedUser = {
              ...userData,
              uid: firebaseUser.uid,
              email: userData?.email || firebaseUser.email || "",
              role: resolvedUserRole === "admin" ? "user" : resolvedUserRole,
              updatedAt: new Date().toISOString(),
            };
            try {
              await setDoc(userRef, migratedUser, { merge: true });
            } catch (syncErr) {
              console.warn(
                "Failed to sync user email-fallback profile:",
                syncErr,
              );
            }
            return buildProfile(migratedUser, "users");
          }
        } catch (fallbackErr) {
          console.warn("Email fallback profile lookup failed:", fallbackErr);
        }
      }

      // If no valid profile found, clear the residual invalid auth session
      try {
        await signOut(auth);
      } catch (e) {}

      return null;
    } catch (e) {
      return null;
    }
  };

  // ---------------------------------------------------
  // AUTH LISTENER
  // ---------------------------------------------------
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (current) => {
      // If we're performing a temporary sign-in (e.g. to check verification), skip handling
      if (skipAuthHandlingRef.current) return;

      if (current) {
        const profile = await getUserProfile();
        setUser(profile);
      } else {
        setUser(null);
      }

      setLoading(false);
    });

    return unsub;
  }, []);

  // ---------------------------------------------------
  // SIGNUP
  // ---------------------------------------------------
  const signup = async (
    email: string,
    password: string,
    fullName: string,
    phone: string,
  ) => {
    try {
      setLoading(true);

      const res = await createUserWithEmailAndPassword(auth, email, password);
      const uid = res.user.uid;

      // Send email verification
      await sendEmailVerification(res.user);

      const userData: any = {
        uid,
        email,
        firstname: fullName || null,
        lastname: "",
        phoneNumber: phone || null,
        role: "user",
        createdAt: Date.now(),
      };

      // Save user profile
      await setDoc(doc(db, "users", uid), userData);

      // Save phone → uid mapping (matches your rules)
      await setDoc(doc(db, "publicPhoneIndex", phone.replace(/\D/g, "")), {
        uid,
        email,
      });

      const profile = await getUserProfile();
      setUser(profile);

      toast.show(firebaseMessages.registerSuccess as any);

      return { success: true, user: profile };
    } catch (err: any) {
      const msg =
        (firebaseMessages.errors as any)[err.code as string] ||
        firebaseMessages.errors["auth/internal-error"];

      toast.show(msg as any);

      return { success: false };
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------
  // REGISTER (used by sign-up screen) - stores pending user and sends verification
  // ---------------------------------------------------
  const register = async (values: {
    email: string;
    password: string;
    firstname: string;
    lastname: string;
    role: string;
    dateOfBirth: string;
    phoneNumber: string;
    deliveryBoyType?: "medicine_delivery" | "home_sampling";
    homeSamplingData?: {
      qualification: string;
      experience: string;
      availability: string;
      address: string;
      city: string;
      coordinates?: { latitude: number; longitude: number } | null;
      certification?: string | null;
      profileImage?: string | null;
    };
  }) => {
    // Normalize display role to internal role value
    const mapRoleToInternal = (r: string) => {
      const lookup: { [k: string]: string } = {
        User: "user",
        user: "user",
        Lab: "lab",
        lab: "lab",
        Nurse: "nurse",
        nurse: "nurse",
        "Medicine Delivery": "delivery",
        "Medicine delivery": "delivery",
        Delivery: "delivery",
        "Delivery Boy": "delivery",
        "Delivery boy": "delivery",
        delivery: "delivery",
        "Home Sampling": "home_sampling",
        "Home sampling": "home_sampling",
        home_sampling: "home_sampling",
      };
      return lookup[r] || r.toLowerCase();
    };
    try {
      setLoading(true);
      skipAuthHandlingRef.current = true; // Tell the auth listener to ignore the upcoming temporary login during registration

      // Check if email already exists is skipped for brevity
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        values.email,
        values.password,
      );

      // Send verification email
      await sendEmailVerification(userCredential.user);

      // Build pending doc data
      const pendingData: any = {
        uid: userCredential.user.uid,
        email: values.email,
        firstname: values.firstname,
        lastname: values.lastname,
        role: mapRoleToInternal(values.role),
        deliveryBoyType: values.deliveryBoyType || null,
        phoneNumber: values.phoneNumber || null,
        dateOfBirth: values.dateOfBirth || null,
        createdAt: new Date().toISOString(),
        verified: false,
      };

      // If home_sampling, include extra data in pending doc
      if (values.homeSamplingData) {
        pendingData.homeSamplingData = values.homeSamplingData;
      }

      // Save to pendingUsers collection
      await setDoc(
        doc(db, "pendingUsers", userCredential.user.uid),
        pendingData,
      );

      // Sign out so user must verify email
      await signOut(auth);

      // Store pending locally for verification screen
      const localPending: any = {
        email: values.email,
        password: values.password,
        uid: userCredential.user.uid,
        role: values.role,
        deliveryBoyType: values.deliveryBoyType,
        firstname: values.firstname,
        lastname: values.lastname,
        phoneNumber: values.phoneNumber,
        dateOfBirth: values.dateOfBirth,
      };
      if (values.homeSamplingData) {
        localPending.homeSamplingData = values.homeSamplingData;
      }
      await AsyncStorage.setItem(
        PENDING_USER_KEY,
        JSON.stringify(localPending),
      );

      toast.show(firebaseMessages.registerSuccess as any);

      return { requiresVerification: true };
    } catch (err: any) {
      console.error("Registration Error: ", err);
      const msg =
        (firebaseMessages.errors as any)[err.code as string] ||
        firebaseMessages.errors["auth/internal-error"];
      toast.show(msg as any);
      return { success: false };
    } finally {
      setTimeout(() => {
        skipAuthHandlingRef.current = false;
      }, 500);
      setLoading(false);
    }
  };

  // ---------------------------------------------------
  // LOGIN
  // ---------------------------------------------------
  const login = async (values: { email: string; password: string }) => {
    try {
      setLoading(true);

      await signInWithEmailAndPassword(auth, values.email, values.password);

      const profile = await getUserProfile();

      if (!profile) {
        await signOut(auth);
        setUser(null);
        toast.show({
          type: "error",
          text1: "Login Failed",
          text2: "Incomplete account or missing profile.",
        } as any);
        return { success: false };
      }

      const needsApproval =
        profile &&
        (profile.role === "nurse" ||
          (profile.role === "delivery" &&
            profile.deliveryBoyType === "home_sampling"));

      if (
        needsApproval &&
        profile?.profileCompleted &&
        profile?.approvalStatus !== "approved"
      ) {
        await signOut(auth);
        setUser(null);
        toast.show({
          type: "warning",
          text1: "Approval Pending",
          text2:
            profile?.approvalStatus === "rejected"
              ? "Your request was rejected. Please contact admin support."
              : "Your account is under admin review. Please wait for approval.",
        } as any);
        return { success: false };
      }

      setUser(profile);

      // Toast displayed by callers (UI) to avoid duplicate messages

      return { success: true, user: profile };
    } catch (err: any) {
      const msg =
        (firebaseMessages.errors as any)[err.code as string] ||
        firebaseMessages.errors["auth/internal-error"];

      toast.show(msg as any);
      return { success: false };
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------
  // LOGIN WITH GOOGLE
  // ---------------------------------------------------
  const loginWithGoogle = async () => {
    try {
      setLoading(true);
      skipAuthHandlingRef.current = true; // Tell the auth listener to ignore the upcoming temporary login

      // Build a Google OAuth2 redirect URI using Expo Auth Session
      const redirectUri = AuthSession.makeRedirectUri({ scheme: "healthnest" });

      // Start the Google OAuth2 flow
      const discovery = {
        authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
        tokenEndpoint: "https://oauth2.googleapis.com/token",
      };

      const request = new AuthSession.AuthRequest({
        clientId:
          "716753087878-ur2m2fcqt4e8cdi26o43k1aa2k6cjmeg.apps.googleusercontent.com",
        scopes: ["openid", "profile", "email"],
        redirectUri,
        responseType: AuthSession.ResponseType.IdToken,
        extraParams: { nonce: Math.random().toString(36).substring(7) },
      });

      await request.makeAuthUrlAsync(discovery);
      const result = await request.promptAsync(discovery);

      if (result.type !== "success") {
        return { success: false };
      }

      const idToken = result.params?.id_token;
      if (!idToken) {
        toast.show({
          type: "error",
          text1: "Google Sign-In",
          text2: "Failed to get ID token from Google.",
        });
        return { success: false };
      }

      // Sign in to Firebase with the Google credential
      const credential = GoogleAuthProvider.credential(idToken);
      const userCredential = await signInWithCredential(auth, credential);
      const firebaseUser = userCredential.user;

      // Check if user profile exists; if not, create a basic one
      const userRef = doc(db, "users", firebaseUser.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        // First-time Google sign-in — create user doc
        const nameParts = (firebaseUser.displayName || "").split(/\s+/);
        const firstname = nameParts[0] || "";
        const lastname = nameParts.slice(1).join(" ") || "";
        await setDoc(
          userRef,
          {
            firstname,
            lastname,
            email: firebaseUser.email || "",
            phoneNumber: firebaseUser.phoneNumber || "",
            role: "patient",
            profileCompleted: false,
            createdAt: new Date().toISOString(),
          },
          { merge: true },
        );
      }

      skipAuthHandlingRef.current = false;
      const profile = await getUserProfile();

      if (!profile) {
        throw new Error("profile-creation-failed");
      }

      setUser(profile);

      return { success: true, user: profile };
    } catch (err: any) {
      skipAuthHandlingRef.current = false;
      console.warn("Google sign-in error:", err);
      const msg =
        (firebaseMessages.errors as any)[err.code as string] ||
        firebaseMessages.errors["auth/internal-error"];
      toast.show(msg as any);
      return { success: false };
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------
  // LOGOUT
  // ---------------------------------------------------
  const logout = async () => {
    await signOut(auth);
    // Don't show toast here — let callers display a toast to avoid duplicates
    setUser(null);
  };

  const deleteCurrentAccount = async () => {
    if (!auth.currentUser) {
      throw new Error("Not authenticated");
    }

    const firebaseUser = auth.currentUser;
    const uid = firebaseUser.uid;

    let phoneDigits = "";
    try {
      const [userSnap, adminSnap] = await Promise.all([
        getDoc(doc(db, "users", uid)),
        getDoc(doc(db, "admins", uid)),
      ]);
      const profilePhone = (
        userSnap.data()?.phoneNumber ||
        adminSnap.data()?.phoneNumber ||
        ""
      ).toString();
      if (profilePhone) {
        phoneDigits = profilePhone.replace(/\D+/g, "");
      }
    } catch (error) {
      console.warn(
        "Failed to read user profile before account deletion:",
        error,
      );
    }

    try {
      await Promise.allSettled([
        deleteDoc(doc(db, "users", uid)),
        deleteDoc(doc(db, "admins", uid)),
      ]);
    } catch (error: any) {
      throw new Error(
        error?.message ||
          "Unable to delete your account data from Firestore. Please check permissions and try again.",
      );
    }

    await Promise.allSettled([
      deleteDoc(doc(db, "pendingUsers", uid)),
      phoneDigits
        ? deleteDoc(doc(db, "publicPhoneIndex", phoneDigits))
        : Promise.resolve(),
    ]);

    try {
      await deleteUser(firebaseUser);
    } catch (error: any) {
      if (error?.code === "auth/requires-recent-login") {
        throw new Error(
          "For security, please login again and then retry account deletion.",
        );
      }
      throw new Error(error?.message || "Account auth deletion failed.");
    }

    await AsyncStorage.multiRemove([
      PENDING_USER_KEY,
      OTP_KEY,
      VERIFICATION_COMPLETE_KEY,
    ]);

    setUser(null);
  };

  // ---------------------------------------------------
  // PASSWORD RESET (email based)
  // ---------------------------------------------------
  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
      toast.show(firebaseMessages.passwordResetSuccess as any);
    } catch (err: any) {
      const msg =
        (firebaseMessages.errors as any)[err.code as string] ||
        firebaseMessages.errors["auth/internal-error"];
      toast.show(msg as any);
    }
  };

  // ---------------------------------------------------
  // GET ALL USERS WITH OPTIONAL ROLE FILTER
  // ---------------------------------------------------
  const getAllUsers = async (filter?: string) => {
    try {
      const usersRef = collection(db, "users");

      let q;

      if (filter) {
        const normalized = normalizeRole(filter) || filter;
        q = query(usersRef, where("role", "==", normalized));
      } else {
        q = query(usersRef);
      }

      const snap = await getDocs(q);

      // If a filter was used but no docs were found, try a fallback:
      // 1) query with the raw filter string
      // 2) if still empty, fetch all and filter client-side using case-insensitive matching
      if (filter && snap.empty) {
        try {
          console.warn(
            "getAllUsers: normalized query returned 0 results for filter:",
            filter,
          );
          // try raw filter
          const rawQ = query(usersRef, where("role", "==", filter));
          const rawSnap = await getDocs(rawQ);
          if (!rawSnap.empty) {
            return rawSnap.docs.map(
              (d) => ({ uid: d.id, ...d.data() }) as UserProfile,
            );
          }

          // final fallback: fetch all and filter client-side
          console.warn(
            "getAllUsers: trying client-side filtering fallback for filter:",
            filter,
          );
          const allSnap = await getDocs(query(usersRef));
          const lc = (filter || "").toLowerCase();
          const filtered = allSnap.docs
            .map((d) => ({ uid: d.id, ...d.data() }) as UserProfile)
            .filter((u) => {
              const role = (u.role || "").toString().toLowerCase();
              return role === lc || role.includes(lc) || lc.includes(role);
            });

          return filtered;
        } catch (e) {
          console.warn("getAllUsers fallback failed:", e);
        }
      }

      return snap.docs.map(
        (d) =>
          ({
            uid: d.id,
            ...d.data(),
          }) as UserProfile,
      );
    } catch {
      return [];
    }
  };

  // ---------------------------------------------------
  // Save additional info (role-specific) and mark profile completed
  // ---------------------------------------------------
  const convertLocalUriToDataUrl = async (
    uri: string,
  ): Promise<string | null> => {
    try {
      if (uri.startsWith("data:image")) return uri;
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: "base64",
      });
      return `data:image/jpeg;base64,${base64}`;
    } catch (error) {
      console.warn("Failed to convert local image to base64:", error);
      return null;
    }
  };

  const saveAdditionalInfo = async (info: AdditionalInfo): Promise<void> => {
    try {
      if (!auth.currentUser) throw new Error("Not authenticated");
      const uid = auth.currentUser.uid;
      const profileCollection = user?.role === "admin" ? "admins" : "users";

      // Upload profile image if it is a local file URI
      let updatedProfileImage = (info as any).profileImage;
      if (
        updatedProfileImage &&
        (updatedProfileImage.startsWith("file://") ||
          updatedProfileImage.startsWith("content://") ||
          (updatedProfileImage.startsWith("data:") &&
            !updatedProfileImage.startsWith("data:image")) ||
          (!updatedProfileImage.startsWith("http") &&
            !updatedProfileImage.startsWith("data:image")))
      ) {
        try {
          const blob: any = await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.onload = function () {
              resolve(xhr.response);
            };
            xhr.onerror = function () {
              reject(new TypeError("Network request failed"));
            };
            xhr.responseType = "blob";
            xhr.open("GET", updatedProfileImage, true);
            xhr.send(null);
          });
          const fileName = `profiles/${uid}_${Date.now()}.jpg`;
          const imageRef = ref(storage, fileName);
          await uploadBytes(imageRef, blob, { contentType: "image/jpeg" });
          updatedProfileImage = await getDownloadURL(imageRef);
          (info as any).profileImage = updatedProfileImage;
        } catch (uploadError) {
          console.error("Error uploading profile image:", uploadError);
          if (
            updatedProfileImage.startsWith("file://") ||
            updatedProfileImage.startsWith("content://")
          ) {
            const fallbackImage =
              await convertLocalUriToDataUrl(updatedProfileImage);
            if (fallbackImage) {
              updatedProfileImage = fallbackImage;
              (info as any).profileImage = fallbackImage;
            }
          }
        }
      }

      // Upload certification image if it is a local file URI
      let updatedCertification = (info as any).certification;
      if (
        updatedCertification &&
        (updatedCertification.startsWith("file://") ||
          updatedCertification.startsWith("content://") ||
          (updatedCertification.startsWith("data:") &&
            !updatedCertification.startsWith("data:image")) ||
          (!updatedCertification.startsWith("http") &&
            !updatedCertification.startsWith("data:image")))
      ) {
        // Convert to base64 first (more reliable than Firebase Storage)
        const base64Image =
          await convertLocalUriToDataUrl(updatedCertification);
        if (base64Image) {
          updatedCertification = base64Image;
          (info as any).certification = base64Image;
        } else {
          // Fallback: try Firebase Storage upload
          try {
            const blob: any = await new Promise((resolve, reject) => {
              const xhr = new XMLHttpRequest();
              xhr.onload = function () {
                resolve(xhr.response);
              };
              xhr.onerror = function () {
                reject(new TypeError("Network request failed"));
              };
              xhr.responseType = "blob";
              xhr.open("GET", updatedCertification, true);
              xhr.send(null);
            });
            const fileName = `certifications/${uid}_${Date.now()}.jpg`;
            const imageRef = ref(storage, fileName);
            await uploadBytes(imageRef, blob, { contentType: "image/jpeg" });
            updatedCertification = await getDownloadURL(imageRef);
            (info as any).certification = updatedCertification;
          } catch (uploadError) {
            console.error("Error uploading certification image:", uploadError);
          }
        }
      }

      const userDocRef = doc(db, profileCollection, uid);

      const isNurse = user?.role === "nurse";
      const isHomeSamplingDelivery =
        user?.role === "delivery" && user?.deliveryBoyType === "home_sampling";
      const requiresApproval = isNurse || isHomeSamplingDelivery;

      await setDoc(
        userDocRef,
        {
          additionalInfo: info,
          profileCompleted: true,
          approvalStatus: requiresApproval ? "pending" : "approved",
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );

      if (requiresApproval) {
        await addDoc(collection(db, "providerApprovalRequests"), {
          userId: uid,
          userName:
            `${user?.firstname || ""} ${user?.lastname || ""}`.trim() ||
            "Provider",
          userEmail: user?.email || auth.currentUser?.email || "",
          role: user?.role,
          deliveryBoyType: user?.deliveryBoyType || null,
          status: "pending",
          additionalInfo: info,
          submittedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      // Update local state
      setUser((prev) =>
        prev
          ? {
              ...prev,
              additionalInfo: info,
              profileCompleted: true,
              approvalStatus: requiresApproval ? "pending" : "approved",
            }
          : prev,
      );
    } catch (e) {
      console.error("saveAdditionalInfo error:", e);
      throw e;
    }
  };

  // ---------------------------------------------------
  // Update basic profile fields and maintain publicPhoneIndex
  // ---------------------------------------------------
  const updateProfile = async (data: {
    firstname?: string;
    lastname?: string;
    phoneNumber?: string;
  }): Promise<void> => {
    try {
      if (!auth.currentUser) throw new Error("Not authenticated");
      const uid = auth.currentUser.uid;
      const profileCollection = user?.role === "admin" ? "admins" : "users";
      const userDocRef = doc(db, profileCollection, uid);
      await setDoc(
        userDocRef,
        { ...data, updatedAt: new Date().toISOString() },
        { merge: true },
      );

      // If phone changed, update publicPhoneIndex
      if (data.phoneNumber) {
        const newDigits = data.phoneNumber.replace(/\D+/g, "");
        try {
          await setDoc(doc(db, "publicPhoneIndex", newDigits), {
            uid,
            email: auth.currentUser?.email || null,
          });
        } catch (e) {
          console.warn("Failed to set publicPhoneIndex:", e);
        }
      }

      // Update local state
      setUser((prev) =>
        prev
          ? {
              ...prev,
              firstname: data.firstname || prev.firstname,
              lastname: data.lastname || prev.lastname,
              phoneNumber: data.phoneNumber || prev.phoneNumber,
            }
          : prev,
      );
    } catch (e) {
      console.error("updateProfile error:", e);
      throw e;
    }
  };

  // ---------------------------------------------------
  // FIND USER BY PHONE (for OTP flow)
  // ---------------------------------------------------
  const findUserByPhone = async (phone: string) => {
    try {
      const normalized = phone.replace(/\D/g, "");
      const ref = doc(db, "publicPhoneIndex", normalized);
      const snap = await getDoc(ref);

      if (!snap.exists()) return null;

      return snap.data();
    } catch {
      return null;
    }
  };

  // ---------------------------------------------------
  // RETURN PROVIDER
  // ---------------------------------------------------
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signup,
        login,
        loginWithGoogle,
        logout,
        deleteCurrentAccount,
        resetPassword,
        getUserProfile,
        getAllUsers,
        findUserByPhone,
        saveAdditionalInfo,
        updateProfile,
        // Backwards-compatible API
        register,
        resendVerificationEmail: async () => {
          // resend verification: try to send to current user or pending user
          try {
            if (auth.currentUser) {
              await sendEmailVerification(auth.currentUser);
              return;
            }
            const pendingStr = await AsyncStorage.getItem(PENDING_USER_KEY);
            if (pendingStr) {
              const pending = safeJSONParse(pendingStr);
              if (pending && pending.email && pending.password) {
                const userCredential = await signInWithEmailAndPassword(
                  auth,
                  pending.email,
                  pending.password,
                );
                await sendEmailVerification(userCredential.user);
                await signOut(auth);
                return;
              } else {
                console.warn(
                  "resendVerificationEmail: pending data invalid",
                  pendingStr,
                );
              }
            }
          } catch (e) {
            console.warn("resendVerificationEmail error:", e);
            throw e;
          }
        },
        checkEmailVerification: async (): Promise<boolean> => {
          let userCredential: any = null;
          try {
            const pendingUserStr = await AsyncStorage.getItem(PENDING_USER_KEY);
            if (!pendingUserStr) return false;
            const pendingUser = safeJSONParse(pendingUserStr);
            if (!pendingUser) return false;

            // Temporarily sign in to check verification; set skip flag so listener ignores this transient sign-in
            skipAuthHandlingRef.current = true;
            try {
              userCredential = await signInWithEmailAndPassword(
                auth,
                pendingUser.email,
                pendingUser.password,
              );
              await userCredential.user.reload();
              const isVerified = userCredential.user.emailVerified;

              if (isVerified) {
                // Move to users collection
                // Ensure role is normalized when moving to users collection
                const normalizedRole = ((): string => {
                  const r = pendingUser.role || "user";
                  const map: { [k: string]: string } = {
                    User: "user",
                    user: "user",
                    Lab: "lab",
                    lab: "lab",
                    Nurse: "nurse",
                    nurse: "nurse",
                    "Medicine Delivery": "delivery",
                    "Medicine delivery": "delivery",
                    Delivery: "delivery",
                    "Delivery Boy": "delivery",
                    "Delivery boy": "delivery",
                    delivery: "delivery",
                    "Home Sampling": "home_sampling",
                    "Home sampling": "home_sampling",
                    home_sampling: "home_sampling",
                  };
                  return (
                    map[r] || (typeof r === "string" ? r.toLowerCase() : "user")
                  );
                })();

                // For home_sampling role, registration already collected all info
                const isHomeSamplingComplete =
                  normalizedRole === "home_sampling" &&
                  pendingUser.homeSamplingData;

                const userDoc: any = {
                  uid: userCredential.user.uid,
                  email: pendingUser.email,
                  firstname: pendingUser.firstname,
                  lastname: pendingUser.lastname,
                  role: normalizedRole,
                  deliveryBoyType: pendingUser.deliveryBoyType || null,
                  phoneNumber: pendingUser.phoneNumber || null,
                  dateOfBirth: pendingUser.dateOfBirth || null,
                  emailVerified: true,
                  profileCompleted: isHomeSamplingComplete ? true : false,
                  approvalStatus: "approved",
                  createdAt: new Date().toISOString(),
                };

                // If home_sampling with complete data, include additionalInfo
                if (isHomeSamplingComplete) {
                  userDoc.additionalInfo = pendingUser.homeSamplingData;
                }

                await setDoc(
                  doc(db, "users", userCredential.user.uid),
                  userDoc,
                );

                // Delete pending user doc (ignore if already deleted)
                try {
                  await deleteDoc(
                    doc(db, "pendingUsers", userCredential.user.uid),
                  );
                } catch (_) {}

                // Best-effort cleanup: remove stale pending docs with the same email
                try {
                  const pendingByEmailQuery = query(
                    collection(db, "pendingUsers"),
                    where("email", "==", pendingUser.email),
                  );
                  const pendingByEmailSnap = await getDocs(pendingByEmailQuery);
                  await Promise.all(
                    pendingByEmailSnap.docs
                      .filter((d) => d.id !== userCredential.user.uid)
                      .map((d) =>
                        deleteDoc(d.ref).catch((err) => {
                          console.warn(
                            "Failed to cleanup stale pending user doc:",
                            d.id,
                            err,
                          );
                        }),
                      ),
                  );
                } catch (cleanupErr) {
                  console.warn(
                    "Pending user email cleanup failed:",
                    cleanupErr,
                  );
                }

                // Create publicPhoneIndex entry
                const digitsOnly = (pendingUser.phoneNumber || "").replace(
                  /\D+/g,
                  "",
                );
                if (digitsOnly) {
                  try {
                    await setDoc(doc(db, "publicPhoneIndex", digitsOnly), {
                      uid: userCredential.user.uid,
                      email: pendingUser.email,
                    });
                  } catch (_) {}
                }

                // Sign out the temporary session before resuming normal auth
                try {
                  await signOut(auth);
                } catch (_) {}

                // Delay clearing skip flag so queued onAuthStateChanged callbacks
                // (which may still reference the now-invalid session) are ignored.
                await new Promise((r) => setTimeout(r, 500));
                skipAuthHandlingRef.current = false;

                // Mark verification complete and remove pending flag
                await AsyncStorage.setItem(VERIFICATION_COMPLETE_KEY, "true");
                await AsyncStorage.removeItem(PENDING_USER_KEY);

                // Navigate to login screen
                try {
                  router.replace("/(auth)");
                } catch (navErr) {
                  console.warn(
                    "Router navigation failed after verification:",
                    navErr,
                  );
                }

                return true;
              }

              // Not verified — sign out and return false
              try {
                await signOut(auth);
              } catch (_) {}
              await new Promise((r) => setTimeout(r, 300));
              skipAuthHandlingRef.current = false;
              return false;
            } catch (innerErr) {
              // Sign out if we managed to sign in
              try {
                if (userCredential) await signOut(auth);
              } catch (_) {}
              await new Promise((r) => setTimeout(r, 300));
              skipAuthHandlingRef.current = false;
              throw innerErr;
            }
          } catch (e) {
            console.error("checkEmailVerification error:", e);
            // Ensure skip flag is cleared even on unexpected errors
            skipAuthHandlingRef.current = false;
            return false;
          }
        },
        sendPasswordResetOTP: async (phoneNumber: string): Promise<string> => {
          try {
            // Resolve via publicPhoneIndex
            const normalized = phoneNumber.replace(/\D+/g, "");
            const idx = await getDoc(doc(db, "publicPhoneIndex", normalized));
            if (!idx.exists()) {
              const err: any = new Error("No account found");
              err.code = "not-found";
              throw err;
            }
            const data: any = idx.data();
            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            await setDoc(doc(db, "passwordResetOTPs", normalized), {
              phoneNumber,
              uid: data.uid,
              email: data.email || null,
              otp,
              verified: false,
              createdAt: new Date().toISOString(),
            });
            await AsyncStorage.setItem(OTP_KEY, otp);
            await AsyncStorage.setItem(
              PENDING_USER_KEY,
              JSON.stringify({
                phoneNumber,
                isPasswordReset: true,
                uid: data.uid,
                email: data.email || null,
                createdAt: new Date().toISOString(),
              }),
            );
            console.log("Password reset OTP:", otp);
            return otp;
          } catch (e) {
            console.error("sendPasswordResetOTP error:", e);
            throw e;
          }
        },
        verifyPasswordResetOTP: async (
          enteredOTP: string,
        ): Promise<boolean> => {
          const stored = await AsyncStorage.getItem(OTP_KEY);
          if (enteredOTP === stored) return true;
          const err: any = new Error("Invalid OTP");
          err.code = "invalid-otp";
          throw err;
        },
        resendPasswordResetOTP: async (): Promise<string> => {
          const pendingStr = await AsyncStorage.getItem(PENDING_USER_KEY);
          if (!pendingStr) {
            throw new Error("No pending reset");
          }
          const pending = safeJSONParse(pendingStr);
          if (!pending) {
            throw new Error("Invalid pending reset data");
          }
          const otp = Math.floor(100000 + Math.random() * 900000).toString();
          await AsyncStorage.setItem(OTP_KEY, otp);
          console.log("Resent OTP:", otp);
          return otp;
        },
        updatePassword: async (email: string): Promise<void> => {
          await sendPasswordResetEmail(auth, email);
          await AsyncStorage.removeItem(OTP_KEY);
          await AsyncStorage.removeItem(PENDING_USER_KEY);
        },
        changePassword: async (
          currentPassword: string,
          newPassword: string,
        ): Promise<void> => {
          if (!auth.currentUser || !auth.currentUser.email)
            throw new Error("Not authenticated");
          const credential = EmailAuthProvider.credential(
            auth.currentUser.email,
            currentPassword,
          );
          await reauthenticateWithCredential(auth.currentUser, credential);
          await firebaseUpdatePassword(auth.currentUser, newPassword);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// -------------------------------
// useFirebaseAuth Hook
// -------------------------------
export const useFirebaseAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useFirebaseAuth must be used inside AuthProvider");
  return ctx;
};

// Alias for compatibility with existing imports
export const useAuthContext = useFirebaseAuth;
