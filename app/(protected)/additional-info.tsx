import AppButton from "@/component/AppButton";
import FormInput from "@/component/FormInput";
import LocationPicker, { LocationData } from "@/component/LocationPicker";
import ProfileImagePicker from "@/component/ProfileImagePicker";
import { useToast } from "@/component/Toast/ToastProvider";
import { appStyles, colors, Fonts, sizes } from "@/constant/theme";
import { useAuthContext } from "@/hooks/useFirebaseAuth";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useFormik } from "formik";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Yup from "yup";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import ConfirmationModal from "@/component/ModalComponent/ConfirmationModal";

const formatTime = (date: Date) =>
  date
    .toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();

// Phone number validation regex (Pakistani format and international)
const phoneRegex = /^[\+]?[0-9]{10,14}$/;

// Validation schemas for different roles (address/city validated separately via LocationPicker)
const patientSchema = Yup.object({
  emergencyContact: Yup.string()
    .matches(phoneRegex, "Please enter a valid phone number")
    .required("Emergency contact is required"),
});

const nurseSchema = Yup.object({
  experience: Yup.string().required("Experience is required"),
  hourlyRate: Yup.string().required("Hourly rate is required"),
  certifications: Yup.string().required("Certifications are required"),
});

const labSchema = Yup.object({
  labName: Yup.string()
    .min(3, "Lab name must be at least 3 characters")
    .required("Lab name is required"),
  licenseNumber: Yup.string()
    .min(5, "License number must be at least 5 characters")
    .required("License number is required"),
  operatingHours: Yup.string().required("Operating hours are required"),
  servicesOffered: Yup.string().required("Services are required"),
});

const deliverySchema = Yup.object({
  vehicleNumber: Yup.string()
    .min(4, "Vehicle number must be at least 4 characters")
    .required("Vehicle number is required"),
  licenseNumber: Yup.string()
    .min(5, "License number must be at least 5 characters")
    .required("License number is required"),
});

// home_sampling uses chip-selected qualification & experience + vehicle info
const homeSamplingSchema = Yup.object({
  vehicleNumber: Yup.string()
    .min(4, "Vehicle number must be at least 4 characters")
    .required("Vehicle number is required"),
  licenseNumber: Yup.string()
    .min(5, "License number must be at least 5 characters")
    .required("License number is required"),
});

const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const vehicleTypes = ["Bike", "Car", "Van", "Bicycle"];
const labServices = [
  "Blood Test",
  "Pathology",
  "Radiology",
  "Urine Analysis",
  "Imaging",
  "Multiple"
];
const availabilityOptions = [
  "Full Time",
  "Part Time",
  "Weekends Only",
  "Flexible",
];
const specializations = [
  "General Care",
  "Elderly Care",
  "Child Care",
  "Post-Surgery",
  "ICU Care",
  "Wound Care",
  "Physiotherapy",
];

const samplingQualifications = [
  "Matric",
  "Intermediate",
  "Bachelor's",
  "Master's",
  "DMLT",
  "B.Sc. MLT",
  "Phlebotomy Certified",
  "Nursing Diploma",
  "Paramedic",
];

const samplingExperiences = [
  "Less than 1 year",
  "1-2 years",
  "2-3 years",
  "3-5 years",
  "5+ years",
];

const AdditionalInfoScreen = () => {
  const router = useRouter();
  const toast = useToast();
  const { user, saveAdditionalInfo, logout } = useAuthContext();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedBloodGroup, setSelectedBloodGroup] = useState("");
  const [selectedVehicle, setSelectedVehicle] = useState("");
  const [selectedAvailability, setSelectedAvailability] = useState("");
  const [selectedSpecialization, setSelectedSpecialization] = useState("");
  const [selectedQualification, setSelectedQualification] = useState("");
  const [selectedExperience, setSelectedExperience] = useState("");
  const [homeSampling, setHomeSampling] = useState(false);
  const [openingTime, setOpeningTime] = useState<Date | null>(null);
  const [closingTime, setClosingTime] = useState<Date | null>(null);
  const [showOpeningPicker, setShowOpeningPicker] = useState(false);
  const [showClosingPicker, setShowClosingPicker] = useState(false);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [location, setLocation] = useState<LocationData | null>(null);
  const [locationError, setLocationError] = useState<string | undefined>(
    undefined,
  );

  // Certification image for home_sampling role
  const [homeSamplingCertImage, setHomeSamplingCertImage] = useState<
    string | null
  >(null);

  const role = user?.role || "user";
  const isHomeSamplingDelivery = role === "delivery" && user?.deliveryBoyType === "home_sampling";

  const getSchema = () => {
    switch (role) {
      case "nurse":
        return nurseSchema;
      case "lab":
        return labSchema;
      case "delivery":
        return isHomeSamplingDelivery ? homeSamplingSchema : deliverySchema;
      case "home_sampling":
        return homeSamplingSchema;
      default:
        return patientSchema;
    }
  };

  const getInitialValues = () => {
    switch (role) {
      case "nurse":
        return {
          experience: "",
          hourlyRate: "",
          certifications: "",
        };
      case "lab":
        return {
          labName: "",
          licenseNumber: "",
          operatingHours: "",
          servicesOffered: "",
        };
      case "delivery":
        return {
          vehicleNumber: "",
          licenseNumber: "",
        };
      case "home_sampling":
        return {
          vehicleNumber: "",
          licenseNumber: "",
        };
      default:
        return {
          emergencyContact: "",
        };
    }
  };

  const formik = useFormik({
    initialValues: getInitialValues(),
    validationSchema: getSchema(),
    onSubmit: async (values) => {
      // Validate location
      if (!location) {
        setLocationError("Please select your location");
        toast.show({
          type: "error",
          text1: "Location Required",
          text2: "Please select your location to continue.",
        });
        return;
      }
      setLocationError(undefined);

      // Validate dropdown selections based on role
      if (role === "user" && !selectedBloodGroup) {
        toast.show({
          type: "error",
          text1: "Blood Group Required",
          text2: "Please select your blood group.",
        });
        return;
      }

      if (role === "nurse" && !selectedSpecialization) {
        toast.show({
          type: "error",
          text1: "Specialization Required",
          text2: "Please select your specialization.",
        });
        return;
      }

      if (role === "nurse" && !selectedAvailability) {
        toast.show({
          type: "error",
          text1: "Availability Required",
          text2: "Please select your availability.",
        });
        return;
      }

      if (role === "delivery" && !selectedVehicle) {
        toast.show({
          type: "error",
          text1: "Vehicle Type Required",
          text2: "Please select your vehicle type.",
        });
        return;
      }

      if (role === "delivery" && !selectedAvailability) {
        toast.show({
          type: "error",
          text1: "Availability Required",
          text2: "Please select your availability.",
        });
        return;
      }

      if (role === "home_sampling" && !selectedQualification) {
        toast.show({
          type: "error",
          text1: "Qualification Required",
          text2: "Please select your qualification.",
        });
        return;
      }

      if (role === "home_sampling" && !selectedExperience) {
        toast.show({
          type: "error",
          text1: "Experience Required",
          text2: "Please select your experience level.",
        });
        return;
      }

      if (role === "delivery" && isHomeSamplingDelivery && !selectedQualification) {
        toast.show({
          type: "error",
          text1: "Qualification Required",
          text2: "Please select your qualification.",
        });
        return;
      }

      if (role === "delivery" && isHomeSamplingDelivery && !selectedExperience) {
        toast.show({
          type: "error",
          text1: "Experience Required",
          text2: "Please select your experience level.",
        });
        return;
      }

      if (role === "delivery" && isHomeSamplingDelivery && !homeSamplingCertImage) {
        toast.show({
          type: "error",
          text1: "Certification Required",
          text2: "Please upload your certification for approval.",
        });
        return;
      }

      if (role === "home_sampling" && !homeSamplingCertImage) {
        toast.show({
          type: "error",
          text1: "Certification Required",
          text2: "Please upload your home sampling certification.",
        });
        return;
      }

      if (role === "home_sampling" && !selectedAvailability) {
        toast.show({
          type: "error",
          text1: "Availability Required",
          text2: "Please select your availability.",
        });
        return;
      }

      try {
        setIsSubmitting(true);

        // Add selected values from dropdowns
        const additionalData: any = {
          ...values,
          address: location.address,
          city: location.city,
          coordinates:
            location.latitude && location.longitude
              ? {
                  latitude: location.latitude,
                  longitude: location.longitude,
                }
              : null,
          profileImage: profileImage,
        };

        if (role === "user") {
          additionalData.bloodGroup = selectedBloodGroup;
        } else if (role === "nurse") {
          additionalData.specialization = selectedSpecialization;
          additionalData.availability = selectedAvailability;
        } else if (role === "lab") {
          additionalData.homeSampling = homeSampling;
        } else if (role === "delivery") {
          additionalData.availability = selectedAvailability;
          if (isHomeSamplingDelivery) {
            additionalData.qualification = selectedQualification;
            additionalData.experience = selectedExperience;
            additionalData.certification = homeSamplingCertImage;
            additionalData.deliveryBoyType = "home_sampling";
            additionalData.vehicleType = selectedVehicle;
          } else {
            additionalData.vehicleType = selectedVehicle;
          }
        } else if (role === "home_sampling") {
          additionalData.qualification = selectedQualification;
          additionalData.experience = selectedExperience;
          additionalData.availability = selectedAvailability;
          additionalData.certification = homeSamplingCertImage;
        }

        await saveAdditionalInfo(additionalData);

        const needsApproval = role === "nurse" || isHomeSamplingDelivery || role === "home_sampling";
        if (needsApproval) {
          setShowApprovalModal(true);
          return;
        }

        toast.show({
          type: "success",
          text1: "Profile Updated",
          text2: "Your additional information has been saved.",
        });

        // Navigate to main screen based on role
        if (role === "nurse") {
          router.replace("/(nurse)/(tabs)");
        } else if (role === "lab") {
          router.replace("/(lab)/(tabs)");
        } else if (role === "delivery" || role === "home_sampling") {
          router.replace("/(delivery)/(tabs)");
        } else {
          router.replace("/(protected)/(tabs)");
        }
      } catch (error: any) {
        console.error("Save additional info error:", error);
        toast.show({
          type: "error",
          text1: error.text1 || "Error",
          text2: error.text2 || "Failed to save information. Please try again.",
        });
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  const { handleBlur, handleChange, values, touched, errors, handleSubmit } =
    formik;

  const getTitle = () => {
    switch (role) {
      case "nurse":
        return "Complete Your Nurse Profile";
      case "lab":
        return "Complete Your Lab Profile";
      case "delivery":
        return "Complete Your Delivery Profile";
      case "home_sampling":
        return "Complete Your Home Sampling Profile";
      default:
        return "Complete Your Profile";
    }
  };

  const getSubtitle = () => {
    switch (role) {
      case "nurse":
        return "Add your professional details to start receiving care requests";
      case "lab":
        return "Add your lab details to start accepting test bookings";
      case "delivery":
        return "Add your vehicle details to start accepting deliveries";
      case "home_sampling":
        return "Add your credentials to start collecting samples";
      default:
        return "Add your health information for better care";
    }
  };

  const renderSelectOption = (
    options: string[],
    selected: string,
    onSelect: (val: string) => void,
    placeholder: string,
  ) => (
    <View style={styles.selectContainer}>
      <Text style={styles.selectLabel}>{placeholder}</Text>
      <View style={styles.optionsRow}>
        {options.map((option) => (
          <TouchableOpacity
            key={option}
            style={[
              styles.optionChip,
              selected === option && styles.optionChipSelected,
            ]}
            onPress={() => onSelect(option)}
          >
            <Text
              style={[
                styles.optionText,
                selected === option && styles.optionTextSelected,
              ]}
            >
              {option}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderPatientFields = () => (
    <>
      {/* Location Picker */}
      <LocationPicker
        label="Home Address"
        value={location || undefined}
        onLocationSelect={(loc) => {
          setLocation(loc);
          setLocationError(undefined);
        }}
        placeholder="Select your home address"
        error={locationError}
      />

      <FormInput
        value={values.emergencyContact as string}
        onChangeText={handleChange("emergencyContact")}
        onBlur={handleBlur("emergencyContact")}
        placeholder="Emergency Contact Number"
        keyboardType="phone-pad"
        LeftIcon={() => (
          <Ionicons name="call-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.emergencyContact && errors.emergencyContact
            ? String(errors.emergencyContact)
            : undefined
        }
      />

      {renderSelectOption(
        bloodGroups,
        selectedBloodGroup,
        setSelectedBloodGroup,
        "Blood Group",
      )}
    </>
  );

  const renderNurseFields = () => (
    <>
      {renderSelectOption(
        specializations,
        selectedSpecialization,
        setSelectedSpecialization,
        "Specialization",
      )}

      <FormInput
        value={values.experience as string}
        onDropdownChange={(item) => formik.setFieldValue("experience", item.value)}
        placeholder="Select Experience"
        isDropdown
        data={samplingExperiences.map((e) => ({ label: e, value: e }))}
        LeftIcon={() => (
          <Ionicons name="briefcase-outline" size={20} color={colors.gray} />
        )}
        RightIcon={<Ionicons name="chevron-down" size={20} color={colors.gray} />}
        error={
          touched.experience && errors.experience
            ? String(errors.experience)
            : undefined
        }
      />

      <FormInput
        value={values.hourlyRate as string}
        onChangeText={handleChange("hourlyRate")}
        onBlur={handleBlur("hourlyRate")}
        placeholder="Hourly Rate (e.g., Rs. 500/hr)"
        keyboardType="numeric"
        LeftIcon={() => (
          <Ionicons name="cash-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.hourlyRate && errors.hourlyRate
            ? String(errors.hourlyRate)
            : undefined
        }
      />

      {renderSelectOption(
        availabilityOptions,
        selectedAvailability,
        setSelectedAvailability,
        "Availability",
      )}

      {/* Location Picker */}
      <LocationPicker
        label="Your Address"
        value={location || undefined}
        onLocationSelect={(loc) => {
          setLocation(loc);
          setLocationError(undefined);
        }}
        placeholder="Select your address"
        error={locationError}
      />

      {/* Certification Upload */}
      <Text style={styles.selectLabel}>Upload Certifications</Text>
      <TouchableOpacity
        style={styles.certUploadButton}
        onPress={async () => {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== "granted") return;
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.8,
          });
          if (!result.canceled && result.assets[0]) {
            formik.setFieldValue("certifications", result.assets[0].uri);
          }
        }}
      >
        {values.certifications ? (
          <View style={styles.certPreviewContainer}>
            <Image
              source={{ uri: values.certifications as string }}
              style={styles.certPreviewImage}
            />
            <View style={styles.certOverlay}>
              <Ionicons
                name="checkmark-circle"
                size={24}
                color={colors.primary}
              />
              <Text style={styles.certOverlayText}>Tap to change</Text>
            </View>
          </View>
        ) : (
          <View style={styles.certPlaceholder}>
            <Ionicons
              name="cloud-upload-outline"
              size={36}
              color={colors.primary}
            />
            <Text style={styles.certPlaceholderTitle}>Upload Certifications</Text>
            <Text style={styles.certPlaceholderText}>
              Tap to select your certification image
            </Text>
          </View>
        )}
      </TouchableOpacity>
      {touched.certifications && errors.certifications && (
        <Text style={{ color: colors.error, fontSize: 12, marginLeft: 16 }}>{String(errors.certifications)}</Text>
      )}
    </>
  );

  const renderLabFields = () => (
    <>
      <FormInput
        value={values.labName as string}
        onChangeText={handleChange("labName")}
        onBlur={handleBlur("labName")}
        placeholder="Lab Name"
        LeftIcon={() => (
          <Ionicons name="flask-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.labName && errors.labName ? String(errors.labName) : undefined
        }
      />

      {/* Location Picker */}
      <LocationPicker
        label="Lab Address"
        value={location || undefined}
        onLocationSelect={(loc) => {
          setLocation(loc);
          setLocationError(undefined);
        }}
        placeholder="Select your lab address"
        error={locationError}
      />

      <FormInput
        value={values.licenseNumber as string}
        onChangeText={handleChange("licenseNumber")}
        onBlur={handleBlur("licenseNumber")}
        placeholder="License Number"
        LeftIcon={() => (
          <Ionicons
            name="document-text-outline"
            size={20}
            color={colors.gray}
          />
        )}
        error={
          touched.licenseNumber && errors.licenseNumber
            ? String(errors.licenseNumber)
            : undefined
        }
      />

      <View style={styles.timeRow}>
        <TouchableOpacity
          style={styles.timeField}
          onPress={() => setShowOpeningPicker(true)}
        >
          <View style={styles.timeFieldInner}>
            <Ionicons name="time-outline" size={20} color={colors.gray} />
            <Text style={styles.timeFieldText}>
              {openingTime ? formatTime(openingTime) : "Opening Time (AM/PM)"}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.gray} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.timeField}
          onPress={() => setShowClosingPicker(true)}
        >
          <View style={styles.timeFieldInner}>
            <Ionicons name="time-outline" size={20} color={colors.gray} />
            <Text style={styles.timeFieldText}>
              {closingTime ? formatTime(closingTime) : "Closing Time (AM/PM)"}
            </Text>
            <Ionicons name="chevron-down" size={18} color={colors.gray} />
          </View>
        </TouchableOpacity>
      </View>
      {touched.operatingHours && errors.operatingHours && (
        <Text style={styles.timeErrorText}>
          {String(errors.operatingHours)}
        </Text>
      )}

      <DateTimePickerModal
        isVisible={showOpeningPicker}
        mode="time"
        onConfirm={(date) => {
          setOpeningTime(date);
          setShowOpeningPicker(false);
          formik.setFieldTouched("operatingHours", true);
          const startStr = formatTime(date);
          const endStr = closingTime ? formatTime(closingTime) : "...";
          formik.setFieldValue("operatingHours", `${startStr} - ${endStr}`);
        }}
        onCancel={() => setShowOpeningPicker(false)}
      />

      <DateTimePickerModal
        isVisible={showClosingPicker}
        mode="time"
        onConfirm={(date) => {
          setClosingTime(date);
          setShowClosingPicker(false);
          formik.setFieldTouched("operatingHours", true);
          const startStr = openingTime ? formatTime(openingTime) : "...";
          const endStr = formatTime(date);
          formik.setFieldValue("operatingHours", `${startStr} - ${endStr}`);
        }}
        onCancel={() => setShowClosingPicker(false)}
      />

      <FormInput
        value={values.servicesOffered as string}
        onDropdownChange={(item) => formik.setFieldValue("servicesOffered", item.value)}
        placeholder="Services Offered"
        isDropdown
        data={labServices.map((s) => ({ label: s, value: s }))}
        LeftIcon={() => (
          <Ionicons name="list-outline" size={20} color={colors.gray} />
        )}
        RightIcon={<Ionicons name="chevron-down" size={20} color={colors.gray} />}
        error={
          touched.servicesOffered && errors.servicesOffered
            ? String(errors.servicesOffered)
            : undefined
        }
      />

      {/* Home Sampling Toggle */}
      <TouchableOpacity
        style={styles.toggleContainer}
        onPress={() => setHomeSampling(!homeSampling)}
      >
        <View style={styles.toggleLeft}>
          <Ionicons name="car-outline" size={20} color={colors.gray} />
          <Text style={styles.toggleText}>Home Sampling Available</Text>
        </View>
        <View
          style={[
            styles.toggleSwitch,
            homeSampling && styles.toggleSwitchActive,
          ]}
        >
          <View
            style={[
              styles.toggleThumb,
              homeSampling && styles.toggleThumbActive,
            ]}
          />
        </View>
      </TouchableOpacity>
    </>
  );

  const renderDeliveryFields = () => (
    <>
      {renderSelectOption(
        vehicleTypes,
        selectedVehicle,
        setSelectedVehicle,
        "Vehicle Type",
      )}

      <FormInput
        value={values.vehicleNumber as string}
        onChangeText={handleChange("vehicleNumber")}
        onBlur={handleBlur("vehicleNumber")}
        placeholder="Vehicle Number"
        autoCapitalize="characters"
        LeftIcon={() => (
          <Ionicons name="car-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.vehicleNumber && errors.vehicleNumber
            ? String(errors.vehicleNumber)
            : undefined
        }
      />

      <FormInput
        value={values.licenseNumber as string}
        onChangeText={handleChange("licenseNumber")}
        onBlur={handleBlur("licenseNumber")}
        placeholder="Driving License Number"
        LeftIcon={() => (
          <Ionicons name="card-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.licenseNumber && errors.licenseNumber
            ? String(errors.licenseNumber)
            : undefined
        }
      />

      {/* Location Picker */}
      <LocationPicker
        label="Your Address"
        value={location || undefined}
        onLocationSelect={(loc) => {
          setLocation(loc);
          setLocationError(undefined);
        }}
        placeholder="Select your address"
        error={locationError}
      />

      {renderSelectOption(
        availabilityOptions,
        selectedAvailability,
        setSelectedAvailability,
        "Availability",
      )}
    </>
  );

  const qualificationDropdownData = samplingQualifications.map((q) => ({
    label: q,
    value: q,
  }));
  const experienceDropdownData = samplingExperiences.map((e) => ({
    label: e,
    value: e,
  }));

  const renderHomeSamplingFields = () => (
    <>
      {/* Vehicle Information */}
      {renderSelectOption(
        vehicleTypes,
        selectedVehicle,
        setSelectedVehicle,
        "Vehicle Type",
      )}

      <FormInput
        value={values.vehicleNumber as string}
        onChangeText={handleChange("vehicleNumber")}
        onBlur={handleBlur("vehicleNumber")}
        placeholder="Vehicle Number"
        autoCapitalize="characters"
        LeftIcon={() => (
          <Ionicons name="car-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.vehicleNumber && errors.vehicleNumber
            ? String(errors.vehicleNumber)
            : undefined
        }
      />

      <FormInput
        value={values.licenseNumber as string}
        onChangeText={handleChange("licenseNumber")}
        onBlur={handleBlur("licenseNumber")}
        placeholder="Driving License Number"
        LeftIcon={() => (
          <Ionicons name="card-outline" size={20} color={colors.gray} />
        )}
        error={
          touched.licenseNumber && errors.licenseNumber
            ? String(errors.licenseNumber)
            : undefined
        }
      />

      {/* Qualification & Experience */}
      <FormInput
        label="Qualification"
        placeholder="Select your qualification"
        isDropdown
        data={qualificationDropdownData}
        value={selectedQualification}
        onDropdownChange={(item) => setSelectedQualification(item.value)}
        RightIcon={
          <Ionicons name="chevron-down" size={20} color={colors.gray} />
        }
      />

      <FormInput
        label="Experience"
        placeholder="Select your experience"
        isDropdown
        data={experienceDropdownData}
        value={selectedExperience}
        onDropdownChange={(item) => setSelectedExperience(item.value)}
        RightIcon={
          <Ionicons name="chevron-down" size={20} color={colors.gray} />
        }
      />

      {renderSelectOption(
        availabilityOptions,
        selectedAvailability,
        setSelectedAvailability,
        "Availability",
      )}

      {/* Location Picker */}
      <LocationPicker
        label="Your Address"
        value={location || undefined}
        onLocationSelect={(loc) => {
          setLocation(loc);
          setLocationError(undefined);
        }}
        placeholder="Select your address"
        error={locationError}
      />

      {/* Certification Upload */}
      <Text style={styles.selectLabel}>Upload Certification (Required)</Text>
      <TouchableOpacity
        style={styles.certUploadButton}
        onPress={async () => {
          const { status } =
            await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (status !== "granted") return;
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.8,
          });
          if (!result.canceled && result.assets[0]) {
            setHomeSamplingCertImage(result.assets[0].uri);
          }
        }}
      >
        {homeSamplingCertImage ? (
          <View style={styles.certPreviewContainer}>
            <Image
              source={{ uri: homeSamplingCertImage }}
              style={styles.certPreviewImage}
            />
            <View style={styles.certOverlay}>
              <Ionicons
                name="checkmark-circle"
                size={24}
                color={colors.primary}
              />
              <Text style={styles.certOverlayText}>Tap to change</Text>
            </View>
          </View>
        ) : (
          <View style={styles.certPlaceholder}>
            <Ionicons
              name="cloud-upload-outline"
              size={36}
              color={colors.primary}
            />
            <Text style={styles.certPlaceholderTitle}>Upload Certificate</Text>
            <Text style={styles.certPlaceholderText}>
              Tap to select your certification image
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </>
  );

  const renderFields = () => {
    switch (role) {
      case "nurse":
        return renderNurseFields();
      case "lab":
        return renderLabFields();
      case "delivery":
        return isHomeSamplingDelivery ? renderHomeSamplingFields() : renderDeliveryFields();
      case "home_sampling":
        return renderHomeSamplingFields();
      default:
        return renderPatientFields();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          {/* Profile Image Picker */}
          <ProfileImagePicker
            value={profileImage}
            onImageSelect={setProfileImage}
            size={100}
          />
          <Text style={[appStyles.h3, styles.title]}>{getTitle()}</Text>
          <Text style={styles.subtitle}>{getSubtitle()}</Text>
        </View>

        {/* Form Fields */}
        <View style={styles.formContainer}>{renderFields()}</View>

        {/* Submit Button */}
        <AppButton
          title={isSubmitting ? "Saving..." : "Save & Continue"}
          onPress={handleSubmit}
          disabled={isSubmitting}
          containerStyle={styles.submitButton}
        >
          {isSubmitting && (
            <ActivityIndicator
              color="#fff"
              size="small"
              style={{ marginRight: 8 }}
            />
          )}
        </AppButton>
      </ScrollView>

      {/* Approval Modal */}
      <ConfirmationModal
        visible={showApprovalModal}
        onClose={() => {}}
        onConfirm={async () => {
          await logout();
          router.replace("/(auth)");
        }}
        onCancel={() => {}}
        title="Admin Approval Required"
        message="Request sent to admin for approval. You will be able to start receiving requests after your profile is approved."
        confirmText="Refresh"
        showCancelButton={false}
        type="info"
      />
    </SafeAreaView>
  );
};

export default AdditionalInfoScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: sizes.paddingHorizontal,
    paddingBottom: 30,
  },
  header: {
    alignItems: "center",
    marginTop: 30,
    marginBottom: 30,
  },
  title: {
    textAlign: "center",
    marginBottom: 8,
    marginTop: 16,
  },
  subtitle: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    color: colors.gray,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  formContainer: {
    gap: 16,
  },
  selectContainer: {
    marginBottom: 8,
  },
  selectLabel: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: colors.text,
    marginBottom: 10,
  },
  optionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderGray,
    backgroundColor: colors.lightGray,
  },
  optionChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: colors.text,
  },
  optionTextSelected: {
    color: colors.white,
  },
  toggleContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: colors.lightGray,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  toggleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  toggleText: {
    fontFamily: Fonts.medium,
    fontSize: 14,
    color: colors.text,
  },
  toggleSwitch: {
    width: 50,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.borderGray,
    padding: 2,
  },
  toggleSwitchActive: {
    backgroundColor: colors.primary,
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  toggleThumbActive: {
    transform: [{ translateX: 22 }],
  },
  submitButton: {
    marginTop: 30,
  },
  // Home Sampling Section Styles
  homeSamplingSection: {
    backgroundColor: colors.primary + "08",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.primary + "20",
    gap: 14,
  },
  homeSamplingSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  homeSamplingSectionTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: colors.primary,
  },
  certUploadButton: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.primary + "30",
    borderStyle: "dashed",
    overflow: "hidden",
  },
  certPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    gap: 6,
  },
  certPlaceholderTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: colors.primary,
  },
  certPlaceholderText: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: colors.gray,
  },
  timeRow: {
    width: "100%",
    flexDirection: "row",
    gap: 12,
    marginTop: 15,
  },
  timeField: {
    flex: 1,
    backgroundColor: "#E5F5F0",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.white,
    minHeight: 56,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  timeFieldInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  timeFieldText: {
    flex: 1,
    marginHorizontal: 8,
    color: colors.primary,
    fontFamily: Fonts.regular,
    fontSize: 14,
  },
  timeErrorText: {
    color: colors.error,
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  certPreviewContainer: {
    position: "relative",
    height: 160,
  },
  certPreviewImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  certOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(255,255,255,0.9)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    gap: 6,
  },
  certOverlayText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
});
