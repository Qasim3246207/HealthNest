import { Email, Lock } from "@/assets/svg";
import AppButton from "@/component/AppButton";
import AuthHeader from "@/component/AuthHeader";
import FormCard from "@/component/FormCard";
import FormInput from "@/component/FormInput";
import { useToast } from "@/component/Toast/ToastProvider";
import { firebaseMessages } from "@/constant/messages";
import { colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useFormik } from "formik";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { SafeAreaView } from "react-native-safe-area-context";
import { object, string } from "yup";

const { width, height } = Dimensions.get("window");

const loginSchema = object({
  email: string()
    .required("Email is required")
    .email("Invalid email format")
    .trim(),
  password: string()
    .required("Password is required")
    .min(6, "Password must be at least 6 characters"),
});

const index = () => {
  const { login, loginWithGoogle } = useAuthContext();
  const toast = useToast();
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  // Animation refs
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 4,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  // Email/password login
  const handleLogin = async (values: { email: string; password: string }) => {
    try {
      setIsSubmitting(true);
      const result = await login(values);

      if (!result || !result.success) {
        // Error toast is already shown by login() inside useFirebaseAuth
        return;
      }

      toast.show({
        type: firebaseMessages.loginSuccess.type as any,
        text1: firebaseMessages.loginSuccess.text1,
        text2: firebaseMessages.loginSuccess.text2,
      });
    } catch (error: any) {
      toast.show({
        type: "error",
        text1: "Login Failed",
        text2: error.message || "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Google sign-in
  const handleGoogleSignIn = async () => {
    try {
      setIsGoogleSubmitting(true);
      const result = await loginWithGoogle();

      if (result?.success) {
        toast.show({
          type: firebaseMessages.loginSuccess.type as any,
          text1: firebaseMessages.loginSuccess.text1,
          text2: firebaseMessages.loginSuccess.text2,
        });
      }
    } catch (error: any) {
      toast.show({
        type: "error",
        text1: "Sign-In Failed",
        text2: error.message || "Something went wrong. Please try again.",
      });
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  const formik = useFormik({
    initialValues: { email: "", password: "" },
    onSubmit: handleLogin,
    validationSchema: loginSchema,
  });

  const {
    handleBlur,
    handleChange,
    values,
    touched,
    errors,
    isValid,
    dirty,
    handleSubmit,
  } = formik;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.primary} />

      {/* Auth Header with Logo */}
      <AuthHeader
        showLogo
        logoSource={require("@/assets/png/logo.png")}
        brandName="HealthNest"
        brandTagline="Your Health, Our Priority"
        fadeAnim={fadeAnim}
        scaleAnim={logoScale}
      />

      <SafeAreaView edges={["bottom"]} style={styles.contentContainer}>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          enableOnAndroid={true}
        >
          <FormCard
            animatedStyle={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
            style={styles.formCard}
          >
            <Text style={styles.welcomeText}>Welcome Back!</Text>
            <Text style={styles.subheadingStyle}>
              Login to continue your health journey
            </Text>

            <View style={styles.formContainer}>
              <View style={styles.inputWrapper}>
                <FormInput
                  LeftIcon={Email}
                  placeholder="Enter your email"
                  keyboardType="email-address"
                  onBlur={handleBlur("email")}
                  onChangeText={handleChange("email")}
                  value={values.email}
                  error={
                    touched.email && errors.email ? errors.email : undefined
                  }
                  autoCapitalize="none"
                />
              </View>
              <View style={styles.inputWrapper}>
                <FormInput
                  LeftIcon={Lock}
                  placeholder="Enter your password"
                  isPassword
                  onBlur={handleBlur("password")}
                  onChangeText={handleChange("password")}
                  value={values.password}
                  error={
                    touched.password && errors.password
                      ? errors.password
                      : undefined
                  }
                />
              </View>

              <TouchableOpacity
                style={styles.forgotPasswordBtn}
                onPress={() => router.push("/(auth)/forgot-password")}
              >
                <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>
          </FormCard>

          <Animated.View style={{ opacity: fadeAnim }}>
            {/* Login Button */}
            <AppButton
              onPress={() => handleSubmit()}
              disabled={!isValid || !dirty || isSubmitting}
              containerStyle={[
                styles.loginButton,
                (!isValid || !dirty || isSubmitting) &&
                  styles.loginButtonDisabled,
              ]}
              gradientColors={[colors.primary, "#00D68F"]}
            >
              {isSubmitting ? (
                <ActivityIndicator
                  color="#fff"
                  size="small"
                  style={{ marginRight: 8 }}
                />
              ) : null}
              <Text style={styles.loginButtonText}>
                {isSubmitting ? "Logging in..." : "Login"}
              </Text>
              {!isSubmitting && (
                <Ionicons
                  name="arrow-forward"
                  size={20}
                  color="#fff"
                  style={{ marginLeft: 8 }}
                />
              )}
            </AppButton>

            {/* Divider */}
            <View style={styles.dividerContainer}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>Or continue with</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google Sign-In Button */}
            <TouchableOpacity
              style={styles.googleButton}
              activeOpacity={0.8}
              onPress={handleGoogleSignIn}
              disabled={isGoogleSubmitting}
            >
              <LinearGradient
                colors={["#ffffff", "#F8F9FA"]}
                style={styles.googleButtonInner}
              >
                {isGoogleSubmitting ? (
                  <ActivityIndicator
                    color={colors.primary}
                    size="small"
                    style={{ marginRight: 12 }}
                  />
                ) : (
                  <Ionicons
                    name="logo-google"
                    size={22}
                    color="#DB4437"
                    style={{ marginRight: 12 }}
                  />
                )}
                <Text style={styles.googleButtonText}>
                  {isGoogleSubmitting ? "Signing in..." : "Sign in with Google"}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Sign Up Link */}
            <View style={styles.bottomTextStyle}>
              <Text style={styles.bottomText}>Don't have an account? </Text>
              <TouchableOpacity onPress={() => router.push("/(auth)/sign-up")}>
                <Text style={styles.signUpText}>Sign Up</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </View>
  );
};

export default index;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: "#F8F9FA",
    marginTop: -10,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: sizes.paddingHorizontal,
    paddingTop: 10,
    paddingBottom: 30,
  },
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 24,
    marginTop: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  welcomeText: {
    fontSize: 26,
    fontFamily: Fonts.bold,
    color: colors.text,
    textAlign: "center",
    marginBottom: 4,
  },
  subheadingStyle: {
    textAlign: "center",
    fontFamily: Fonts.regular,
    fontSize: 15,
    color: colors.gray,
    marginBottom: 24,
  },
  formContainer: {
    marginTop: 0,
  },
  inputWrapper: {
    marginBottom: 8,
  },
  forgotPasswordBtn: {
    alignSelf: "flex-end",
    marginTop: 4,
  },
  forgotPasswordText: {
    color: colors.primary,
    fontFamily: Fonts.semiBold,
    fontSize: 13,
  },
  loginButton: {
    marginTop: 24,
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  loginButtonDisabled: {
    shadowOpacity: 0.1,
    elevation: 2,
  },
  loginButtonText: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.white,
    letterSpacing: 0.5,
  },
  dividerContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E5E7EB",
  },
  dividerText: {
    marginHorizontal: 16,
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: colors.gray,
  },
  googleButton: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  googleButtonInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  googleButtonText: {
    fontSize: 17,
    fontFamily: Fonts.semiBold,
    color: colors.text,
    letterSpacing: 0.3,
  },
  bottomTextStyle: {
    marginTop: 24,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  bottomText: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    color: colors.gray,
  },
  signUpText: {
    fontFamily: Fonts.bold,
    color: colors.primary,
    fontSize: 15,
  },
});
