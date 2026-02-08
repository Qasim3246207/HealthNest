import { colors, Fonts } from "@/constant/theme";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef } from "react";
import {
    Animated,
    Image,
    ImageSourcePropType,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

export interface LabCardData {
  id: string;
  name: string;
  description: string;
  image: ImageSourcePropType | null;
  rating: number;
  reviews: number;
  distance: string;
  openTime: string;
  testsAvailable: number;
  accredited: boolean;
  homeCollection: boolean;
  city: string;
  servicesOffered: string;
  priceRange?: string;
}

interface LabCardProps {
  lab: LabCardData;
  isSelected: boolean;
  onSelect: () => void;
  onViewProfile: () => void;
  index?: number;
  startingPrice?: string;
}

const LabCard: React.FC<LabCardProps> = ({
  lab,
  isSelected,
  onSelect,
  onViewProfile,
  index = 0,
  startingPrice = "Rs. 500",
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      delay: index * 100,
      useNativeDriver: true,
    }).start();
  }, [index]);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: fadeAnim,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.95}
        onPress={onSelect}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[styles.card, isSelected && styles.cardSelected]}
      >
        {/* Selection Indicator */}
        {isSelected && (
          <View style={styles.selectionIndicator}>
            <LinearGradient
              colors={[colors.primary, "#00D68F"]}
              style={styles.checkCircle}
            >
              <Ionicons name="checkmark" size={16} color={colors.white} />
            </LinearGradient>
          </View>
        )}

        {/* Lab Image Section */}
        <View style={styles.imageSection}>
          {lab.image ? (
            <Image
              source={lab.image}
              style={styles.labImage}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.labImage, styles.placeholderImage]}>
              <Ionicons name="flask" size={40} color={colors.primary} />
            </View>
          )}

          {/* Badges on Image */}
          <View style={styles.imageBadges}>
            {lab.accredited && (
              <View style={styles.accreditedBadge}>
                <Ionicons
                  name="shield-checkmark"
                  size={12}
                  color={colors.white}
                />
                <Text style={styles.accreditedText}>Verified</Text>
              </View>
            )}
            {lab.homeCollection && (
              <View style={styles.homeBadge}>
                <Ionicons name="home" size={12} color={colors.white} />
              </View>
            )}
          </View>

          {/* Rating on Image */}
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={12} color="#FFD700" />
            <Text style={styles.ratingText}>{lab.rating.toFixed(1)}</Text>
          </View>
        </View>

        {/* Content Section */}
        <View style={styles.contentSection}>
          {/* Lab Name */}
          <Text style={styles.labName} numberOfLines={1}>
            {lab.name}
          </Text>

          {/* Description */}
          <Text style={styles.labDescription} numberOfLines={2}>
            {lab.description}
          </Text>

          {/* Info Row */}
          <View style={styles.infoRow}>
            <View style={styles.infoItem}>
              <Ionicons
                name="location-outline"
                size={14}
                color={colors.primary}
              />
              <Text style={styles.infoText} numberOfLines={1}>
                {lab.city || lab.distance}
              </Text>
            </View>
            <View style={styles.infoItem}>
              <Ionicons name="flask-outline" size={14} color={colors.primary} />
              <Text style={styles.infoText}>{lab.testsAvailable}+ Tests</Text>
            </View>
          </View>

          {/* Time & Reviews */}
          <View style={styles.bottomInfo}>
            <View style={styles.timeContainer}>
              <Ionicons name="time-outline" size={14} color="#666" />
              <Text style={styles.timeText}>{lab.openTime}</Text>
            </View>
            <Text style={styles.reviewsText}>({lab.reviews} reviews)</Text>
          </View>

          {/* Price Range */}
          <View style={styles.priceContainer}>
            <Text style={styles.priceLabel}>Starting from</Text>
            <Text style={styles.priceValue}>{startingPrice}</Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.viewProfileButton}
              onPress={onViewProfile}
              activeOpacity={0.7}
            >
              <Text style={styles.viewProfileText}>View Details</Text>
              <Ionicons name="arrow-forward" size={14} color={colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.selectButton,
                isSelected && styles.selectButtonActive,
              ]}
              onPress={onSelect}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.selectButtonText,
                  isSelected && styles.selectButtonTextActive,
                ]}
              >
                {isSelected ? "Selected" : "Select"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

export default LabCard;

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  cardSelected: {
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 0.2,
  },
  selectionIndicator: {
    position: "absolute",
    top: 12,
    right: 12,
    zIndex: 10,
  },
  checkCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  imageSection: {
    height: 140,
    position: "relative",
  },
  labImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#F5F7FA",
  },
  placeholderImage: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.primary + "10",
  },
  imageBadges: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    gap: 8,
  },
  accreditedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#4CAF50",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 4,
  },
  accreditedText: {
    fontSize: 11,
    fontFamily: Fonts.semiBold,
    color: colors.white,
  },
  homeBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FF9800",
    justifyContent: "center",
    alignItems: "center",
  },
  ratingBadge: {
    position: "absolute",
    bottom: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 4,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  ratingText: {
    fontSize: 13,
    fontFamily: Fonts.bold,
    color: colors.black,
  },
  contentSection: {
    padding: 16,
  },
  labName: {
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: colors.black,
    marginBottom: 6,
  },
  labDescription: {
    fontSize: 13,
    fontFamily: Fonts.regular,
    color: "#666",
    lineHeight: 18,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: "row",
    gap: 16,
    marginBottom: 10,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  infoText: {
    fontSize: 12,
    fontFamily: Fonts.medium,
    color: "#666",
    flex: 1,
  },
  bottomInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  timeContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timeText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: "#666",
  },
  reviewsText: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: "#999",
  },
  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.primary + "10",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 14,
  },
  priceLabel: {
    fontSize: 12,
    fontFamily: Fonts.regular,
    color: "#666",
  },
  priceValue: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: colors.primary,
  },
  actionButtons: {
    flexDirection: "row",
    gap: 12,
  },
  viewProfileButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    gap: 6,
  },
  viewProfileText: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: colors.primary,
  },
  selectButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.primary + "15",
  },
  selectButtonActive: {
    backgroundColor: colors.primary,
  },
  selectButtonText: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: colors.primary,
  },
  selectButtonTextActive: {
    color: colors.white,
  },
});
