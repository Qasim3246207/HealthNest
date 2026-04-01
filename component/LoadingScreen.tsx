import { colors, Fonts } from "@/constant/theme";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
    ActivityIndicator,
    StatusBar,
    StyleSheet,
    Text,
    View,
} from "react-native";

interface LoadingScreenProps {
  icon?: keyof typeof Ionicons.glyphMap;
  iconSize?: number;
  message?: string;
  color?: string;
  size?: number | "small" | "large";
  style?: any;
  fullScreen?: boolean;
}

const LoadingScreen: React.FC<LoadingScreenProps> = ({
  icon = "flask",
  iconSize = 48,
  message,
  color = colors.primary,
  size,
  style,
  fullScreen,
}) => {
  const isFullScreen = fullScreen || message !== undefined;

  if (!isFullScreen) {
    return <ActivityIndicator size={size || "small"} color={color} style={style} />;
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />      
      <View style={styles.content}>
        <View style={[styles.iconContainer, { backgroundColor: color + "15" }]}>
          <Ionicons name={icon} size={iconSize} color={color} />                        
        </View>
        <ActivityIndicator size={size || "large"} color={color} style={styles.spinner} /> 
        <Text style={[styles.message, { color: colors.gray }]}>{message || "Loading..."}</Text> 
      </View>
    </View>
  );
};

export default LoadingScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    alignItems: "center",
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  spinner: {
    marginTop: 20,
  },
  message: {
    marginTop: 16,
    fontSize: 16,
    fontFamily: Fonts.medium,
    textAlign: "center",
  },
});
