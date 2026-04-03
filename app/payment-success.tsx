import { useEffect } from "react";
import { router } from "expo-router";
import { View, ActivityIndicator, StyleSheet, Text } from "react-native";
import { colors } from "@/constant/theme";

export default function PaymentSuccess() {
  useEffect(() => {
    // Return the user to the previous screen (where the modal was open)
    // so the WebBrowser promise can finish and show the success alert.
    setTimeout(() => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/");
      }
    }, 100);
  }, []);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.text}>Finalizing Payment...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.white,
  },
  text: {
    marginTop: 10,
    color: colors.gray,
    fontSize: 16,
  }
});