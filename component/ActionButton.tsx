import { colors, Fonts } from "@/constant/theme";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface Props {
  showSampler?: boolean;
  showChat?: boolean;
  showCancel?: boolean;

  onSampler?: () => void;
  onChat?: () => void;
  onCancel?: () => void;

  disableSampler?: boolean;
  disableChat?: boolean;
}

const ActionButtons: React.FC<Props> = ({
  showSampler,
  showChat,
  showCancel,
  onSampler,
  onChat,
  onCancel,
  disableSampler,
  disableChat,
}) => {
  return (
    <View style={styles.container}>
      {showSampler && (
        <TouchableOpacity
          style={[
            styles.button,
            styles.sampler,
            disableSampler && styles.disabled,
          ]}
          onPress={onSampler}
          disabled={disableSampler}
        >
          <Ionicons name="person-circle" size={16} color="#fff" />
          <Text style={styles.text}>Sampler</Text>
        </TouchableOpacity>
      )}

      {showChat && (
        <TouchableOpacity
          style={[styles.button, styles.chat, disableChat && styles.disabled]}
          onPress={onChat}
          disabled={disableChat}
        >
          <Ionicons name="chatbubbles" size={16} color="#fff" />
          <Text style={styles.text}>Chat</Text>
        </TouchableOpacity>
      )}

      {showCancel && (
        <TouchableOpacity
          style={[styles.button, styles.cancel]}
          onPress={onCancel}
        >
          <Ionicons name="close-circle" size={16} color="#fff" />
          <Text style={styles.text}>Cancel</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

export default ActionButtons;

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    gap: 10,
  },
  button: {
    flex: 1, // ✅ sab equal width
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  sampler: {
    backgroundColor: "#5E35B1",
  },
  chat: {
    backgroundColor: colors.primary,
  },
  cancel: {
    backgroundColor: "#F44336",
  },
  text: {
    color: "#fff",
    fontFamily: Fonts.semiBold,
    fontSize: 13,
  },
  disabled: {
    opacity: 0.5,
  },
});
