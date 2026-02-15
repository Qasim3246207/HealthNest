import { auth, db, storage } from "@/config/firebase";
import { colors, Fonts } from "@/constant/theme";
import { generateResponse } from "@/services/GeminiService";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import * as Animatable from "react-native-animatable";
import {
  Bubble,
  Day,
  GiftedChat,
  IMessage,
  InputToolbar,
  Send,
  Time,
} from "react-native-gifted-chat";
import { SafeAreaView } from "react-native-safe-area-context";

// Voice imports
import { Audio } from "expo-av";
import * as Speech from "expo-speech";

interface ToraAIChatProps {
  chatContext?:
    | "nurse"
    | "medicine-delivery"
    | "general"
    | "person"
    | "lab-report";
  userName?: string;
  personName?: string;
  personAvatar?: string;
  isAI?: boolean;

  // Real Chat Props
  mode?: "ai" | "real";
  messages?: IMessage[];
  onSend?: (messages: IMessage[]) => void;
  user?: { _id: string | number; name?: string; avatar?: string };
}

// Enhanced message type for lab reports
interface LabReportData {
  reportText?: string;
  analysis?: string;
  reportUrl?: string;
  isAbnormal?: boolean;
  doctorRecommended?: boolean;
}

const ToraAIChat: React.FC<ToraAIChatProps> = ({
  chatContext = "general",
  userName = "User",
  personName,
  personAvatar,
  isAI = true,
  mode = "ai",
  messages: realMessages = [],
  onSend: onSendReal,
  user: realUser,
}) => {
  const [aiMessages, setAiMessages] = useState<IMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [showUploadOptions, setShowUploadOptions] = useState(false);
  const [language, setLanguage] = useState<"english" | "urdu">("english");
  const [uploading, setUploading] = useState(false);

  // Clean up recording on unmount
  useEffect(() => {
    return () => {
      if (recording) {
        recording.stopAndUnloadAsync();
      }
    };
  }, [recording]);

  // Active messages based on mode
  const displayMessages = mode === "real" ? realMessages : aiMessages;

  useEffect(() => {
    if (mode === "real") return;

    // Initial greeting based on context for AI
    const getInitialMessage = () => {
      if (!isAI && personName) {
        return `Hello! How can I help you with your medicine delivery?`;
      }

      const greeting = language === "urdu" ? "السلام علیکم" : "Hello";
      const intro =
        language === "urdu"
          ? "میں آپ کی صحت کے بارے میں کس طرح مدد کر سکتا ہوں؟"
          : "How can I help you with your health today?";

      switch (chatContext) {
        case "nurse":
          return language === "urdu"
            ? `${greeting} ${userName}! میں ٹورا ہوں، آپ کا AI ہیلتھ اسسٹنٹ۔ میں لیب رپورٹس کا تجزیہ کر سکتا ہوں، علامات بتا سکتا ہوں، اور اردو میں بھی جواب دے سکتا ہوں۔`
            : `${greeting} ${userName}! I'm Tora, your AI health assistant. I can analyze lab reports, explain symptoms, and even respond in Urdu. How can I assist you today?`;
        case "medicine-delivery":
          return language === "urdu"
            ? `${greeting} ${userName}! میں آپ کی دوا کی ڈیلیوری میں مدد کر سکتا ہوں۔`
            : `${greeting} ${userName}! I can help track your medicine delivery and answer questions.`;
        case "lab-report":
          return language === "urdu"
            ? `${greeting}! میں آپ کی لیب رپورٹ کا تجزیہ کر سکتا ہوں۔ براہ کرم رپورٹ اپ لوڈ کریں۔`
            : `${greeting}! I can analyze your lab report. Please upload your report using the 📎 button below.`;
        default:
          return language === "urdu"
            ? `${greeting} ${userName}! میں ٹورا ہوں، آپ کا AI ہیلتھ اسسٹنٹ۔ میں لیب رپورٹس پڑھ سکتا ہوں، اردو میں جواب دے سکتا ہوں، اور ڈاکٹر تجویز کر سکتا ہوں۔`
            : `${greeting} ${userName}! I'm Tora, your AI health companion. I can read lab reports, respond in Urdu, and recommend doctors if needed.`;
      }
    };

    const chatUser = isAI
      ? {
          _id: 2,
          name: language === "urdu" ? "ٹورا" : "Tora",
          avatar: require("@/assets/png/logo.png"),
        }
      : {
          _id: 2,
          name: personName || "Support",
          avatar: personAvatar,
        };

    setAiMessages([
      {
        _id: 1,
        text: getInitialMessage(),
        createdAt: new Date(),
        user: chatUser,
      },
    ]);
  }, [chatContext, userName, isAI, personName, personAvatar, mode, language]);

  // ============ VOICE RECORDING FUNCTIONS ============

  // Voice Recording Function
  const handleVoicePress = async () => {
    if (isRecording) {
      // STOP RECORDING
      await stopRecording();
    } else {
      // START RECORDING
      await startRecording();
    }
  };

  // Start Recording
  const startRecording = async () => {
    try {
      // Request permissions
      const permission = await Audio.requestPermissionsAsync();

      if (permission.status !== "granted") {
        Alert.alert(
          language === "urdu" ? "اجازت درکار ہے" : "Permission Required",
          language === "urdu"
            ? "وائس ریکارڈنگ کے لیے مائیکروفون کی اجازت درکار ہے"
            : "Microphone permission is needed for voice recording",
        );
        return;
      }

      // Configure audio mode
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      // Start recording
      console.log("Starting recording...");
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );

      setRecording(recording);
      setIsRecording(true);

      // Show recording started message
      const recordingMsg: IMessage = {
        _id: Math.random().toString(),
        text:
          language === "urdu"
            ? "🎤 ریکارڈنگ شروع..."
            : "🎤 Recording started...",
        createdAt: new Date(),
        user: { _id: 1, name: userName },
      };
      setAiMessages((prev) => GiftedChat.append(prev, [recordingMsg]));

      // Auto-stop after 60 seconds
      setTimeout(async () => {
        if (recording) {
          await stopRecording();
        }
      }, 60000);
    } catch (error) {
      console.error("Failed to start recording", error);
      Alert.alert("Error", "Failed to start recording");
    }
  };

  // Stop Recording and Process
  const stopRecording = async () => {
    try {
      setIsRecording(false);

      if (!recording) {
        return;
      }

      console.log("Stopping recording...");
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null);

      if (!uri) {
        Alert.alert("Error", "No recording found");
        return;
      }

      // Show processing message
      const processingMsg: IMessage = {
        _id: Math.random().toString(),
        text:
          language === "urdu"
            ? "🔄 آواز پروسیس ہو رہی ہے..."
            : "🔄 Processing voice...",
        createdAt: new Date(),
        user: { _id: 1, name: userName },
      };
      setAiMessages((prev) => GiftedChat.append(prev, [processingMsg]));

      // FOR DEMO: Simulate voice-to-text conversion
      // In production, you'd send the audio file to a speech-to-text service

      setTimeout(async () => {
        // Remove processing message
        setAiMessages((prev) =>
          prev.filter((m) => m._id !== processingMsg._id),
        );

        // Simulated transcribed text (for demo)
        const transcribedText =
          language === "urdu"
            ? "مجھے بخار اور سر درد ہے"
            : "I have fever and headache";

        // Add user message with transcribed text
        const userMessage: IMessage = {
          _id: Math.random().toString(),
          text: transcribedText,
          createdAt: new Date(),
          user: { _id: 1, name: userName },
        };
        setAiMessages((prev) => GiftedChat.append(prev, [userMessage]));

        // Get AI response
        setIsTyping(true);
        try {
          const systemContext =
            language === "urdu"
              ? `آپ ٹورا ہیں، ہیلتھ نیسٹ کا AI اسسٹنٹ۔ صارف نے کہا: "${transcribedText}"`
              : `You are Tora, HealthNest's AI Assistant. User said: "${transcribedText}"`;

          const responseText = await generateResponse(
            transcribedText,
            systemContext,
          );

          const aiResponse: IMessage = {
            _id: Math.random().toString(),
            text: responseText,
            createdAt: new Date(),
            user: {
              _id: 2,
              name: language === "urdu" ? "ٹورا" : "Tora",
              avatar: require("@/assets/png/logo.png"),
            },
          };

          setAiMessages((prev) => GiftedChat.append(prev, [aiResponse]));

          // Optional: Speak the response (text-to-speech)
          if (language === "urdu") {
            Speech.speak(responseText, { language: "ur-PK", rate: 0.9 });
          } else {
            Speech.speak(responseText, { language: "en-US", rate: 0.9 });
          }
        } catch (error) {
          console.error("AI response error:", error);
        } finally {
          setIsTyping(false);
        }
      }, 2000); // Simulate processing time
    } catch (error) {
      console.error("Failed to stop recording", error);
      Alert.alert("Error", "Failed to process recording");
      setIsRecording(false);
      setRecording(null);
    }
  };

  // Text-to-Speech Function
  const speakResponse = (text: string) => {
    Speech.speak(text, {
      language: language === "urdu" ? "ur-PK" : "en-US",
      pitch: 1,
      rate: 0.9,
      onError: (error) => console.error("Speech error:", error),
    });
  };

  // ============ LAB REPORT FUNCTIONS ============

  // Analyze lab report with Gemini
  const analyzeLabReport = async (reportText: string) => {
    const prompt =
      language === "urdu"
        ? `آپ ہیلتھ نیسٹ کے AI اسسٹنٹ ہیں۔ اس لیب رپورٹ کا تجزیہ کریں:

1. سادہ زبان میں خلاصہ (ایک عام آدمی کو سمجھ آئے)
2. نارمل/غیر نارمل ویلیوز بتائیں
3. اس کا کیا مطلب ہے؟
4. کیا کرنا چاہیے؟

اہم: اگر کوئی ویلیو بہت زیادہ خطرناک ہو تو شروع میں لکھیں "⚠️ فوری طور پر ڈاکٹر سے رجوع کریں!"

رپورٹ: ${reportText}`
        : `You are HealthNest AI Assistant. Analyze this lab report:

1. SIMPLE SUMMARY (explain like I'm 10 years old)
2. NORMAL/ABNORMAL values (highlight in simple words)
3. WHAT IT MEANS (in everyday language)
4. RECOMMENDATIONS (what to do next)

IMPORTANT: If ANY value is dangerously abnormal, start with "⚠️ URGENT: See a doctor immediately!"

Report: ${reportText}`;

    return await generateResponse(
      prompt,
      "You are a helpful medical assistant.",
    );
  };

  // Recommend doctor based on condition
  const recommendDoctor = async (condition: string) => {
    const prompt =
      language === "urdu"
        ? `اس حالت کی بنیاد پر ڈاکٹر تجویز کریں: "${condition}"

بتائیں:
1. کس قسم کا ڈاکٹر چاہیے؟
2. کتنی جلدی ملنا چاہیے؟
3. ڈاکٹر سے کیا سوال پوچھنے چاہئیں؟`
        : `Based on this condition: "${condition}"

Recommend:
1. Type of doctor needed
2. Urgency (Emergency/Soon/Not urgent)
3. Questions to ask the doctor`;

    return await generateResponse(
      prompt,
      "You are a medical referral specialist.",
    );
  };

  // Translate to Urdu
  const translateToUrdu = async (text: string) => {
    const prompt = `Translate this to simple Urdu (use Urdu script): "${text}"`;
    return await generateResponse(prompt, "You are a translator.");
  };

  // Save report to Firestore
  const saveReportToHistory = async (reportData: any) => {
    try {
      const user = auth.currentUser;
      if (!user) return;

      await addDoc(collection(db, "medicalRecords"), {
        userId: user.uid,
        type: "lab_report_analysis",
        reportData: reportData,
        language: language,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error saving report:", error);
    }
  };

  // Handle image/document upload
  const handleFileUpload = async (type: "camera" | "gallery" | "document") => {
    setShowUploadOptions(false);
    setUploading(true);

    try {
      let fileUri = "";
      let fileName = "";
      let fileType = "";

      if (type === "camera") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert(
            "Permission Required",
            "Camera access is needed to take photos",
          );
          return;
        }

        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.8,
          base64: true,
        });

        if (!result.canceled && result.assets[0]) {
          fileUri = result.assets[0].uri;
          fileName = `report_${Date.now()}.jpg`;
          fileType = "image";
        }
      } else if (type === "gallery") {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.8,
          base64: true,
        });

        if (!result.canceled && result.assets[0]) {
          fileUri = result.assets[0].uri;
          fileName = `report_${Date.now()}.jpg`;
          fileType = "image";
        }
      } else {
        const result = await DocumentPicker.getDocumentAsync({
          type: ["application/pdf", "image/*"],
          copyToCacheDirectory: true,
        });

        if (!result.canceled && result.assets[0]) {
          fileUri = result.assets[0].uri;
          fileName = result.assets[0].name || `report_${Date.now()}.pdf`;
          fileType = result.assets[0].mimeType?.includes("pdf")
            ? "pdf"
            : "image";
        }
      }

      if (!fileUri) {
        setUploading(false);
        return;
      }

      // Show processing message
      const processingMsg: IMessage = {
        _id: Math.random().toString(),
        text:
          language === "urdu"
            ? "📤 رپورٹ اپ لوڈ ہو رہی ہے..."
            : "📤 Uploading report...",
        createdAt: new Date(),
        user: { _id: 1, name: userName },
      };
      setAiMessages((prev) => GiftedChat.append(prev, [processingMsg]));

      // Upload to Firebase Storage
      const user = auth.currentUser;
      if (!user) {
        Alert.alert("Error", "Please login first");
        return;
      }

      const storageRef = ref(storage, `lab-reports/${user.uid}/${fileName}`);
      const response = await fetch(fileUri);
      const blob = await response.blob();
      await uploadBytes(storageRef, blob);
      const downloadUrl = await getDownloadURL(storageRef);

      // Update message with upload complete
      setAiMessages((prev) => prev.filter((m) => m._id !== processingMsg._id));

      // Show analyzing message
      const analyzingMsg: IMessage = {
        _id: Math.random().toString(),
        text:
          language === "urdu"
            ? "🔍 رپورٹ کا تجزیہ ہو رہا ہے..."
            : "🔍 Analyzing report...",
        createdAt: new Date(),
        user: { _id: 1, name: userName },
      };
      setAiMessages((prev) => GiftedChat.append(prev, [analyzingMsg]));

      // FOR DEMO: Simulate extracted text from report
      const sampleReports = [
        "Hemoglobin: 14 g/dL (Normal), WBC: 7,500 (Normal), Glucose: 280 mg/dL (HIGH), HbA1c: 8.5% (HIGH)",
        "Hemoglobin: 8 g/dL (LOW), RBC: 3.2 million (LOW), Iron: 30 μg/dL (LOW)",
        "Hemoglobin: 12 g/dL (Normal), WBC: 18,000 (HIGH), Neutrophils: 85% (HIGH), CRP: 45 mg/L (HIGH)",
        "All values normal. Hemoglobin: 14.2, WBC: 6.5, Platelets: 250, Glucose: 95",
      ];

      // For demo, let user choose which report
      const selectedReport = await new Promise((resolve) => {
        Alert.alert("Demo Mode", "Select report type for analysis:", [
          { text: "Normal Report", onPress: () => resolve(sampleReports[3]) },
          {
            text: "Diabetic (High Sugar)",
            onPress: () => resolve(sampleReports[0]),
          },
          {
            text: "Anemic (Low Blood)",
            onPress: () => resolve(sampleReports[1]),
          },
          { text: "Infection", onPress: () => resolve(sampleReports[2]) },
        ]);
      });

      // Remove analyzing message
      setAiMessages((prev) => prev.filter((m) => m._id !== analyzingMsg._id));

      // Analyze with Gemini
      const analysis = await analyzeLabReport(selectedReport as string);

      // Check if doctor needed
      let finalResponse = analysis;
      let doctorRecommended = false;

      if (
        analysis.includes("URGENT") ||
        analysis.includes("⚠️") ||
        analysis.includes("immediately") ||
        analysis.includes("فوری")
      ) {
        doctorRecommended = true;
        const condition = selectedReport as string;
        const doctorRec = await recommendDoctor(condition);
        finalResponse += "\n\n" + doctorRec;
      }

      // Add Urdu version if English
      if (language === "english" && !finalResponse.includes("اردو")) {
        const urduVersion = await translateToUrdu(finalResponse);
        finalResponse += "\n\n**اردو میں**\n" + urduVersion;
      }

      // Save to history
      await saveReportToHistory({
        reportText: selectedReport,
        analysis: finalResponse,
        reportUrl: downloadUrl,
        doctorRecommended,
      });

      // Send result message
      const resultMessage: IMessage = {
        _id: Math.random().toString(),
        text: finalResponse,
        createdAt: new Date(),
        user: {
          _id: 2,
          name: language === "urdu" ? "ٹورا" : "Tora",
          avatar: require("@/assets/png/logo.png"),
        },
      };

      setAiMessages((prev) => GiftedChat.append(prev, [resultMessage]));

      // If doctor recommended, add booking suggestion
      if (doctorRecommended) {
        const bookingMsg: IMessage = {
          _id: Math.random().toString(),
          text:
            language === "urdu"
              ? "👨‍⚕️ کیا آپ ڈاکٹر سے ملاقات کا وقت بُک کرنا چاہیں گے؟"
              : "👨‍⚕️ Would you like to book a doctor appointment?",
          createdAt: new Date(),
          user: {
            _id: 2,
            name: language === "urdu" ? "ٹورا" : "Tora",
            avatar: require("@/assets/png/logo.png"),
          },
        };
        setAiMessages((prev) => GiftedChat.append(prev, [bookingMsg]));
      }
    } catch (error) {
      console.error("Upload error:", error);
      Alert.alert("Error", "Failed to process report");
    } finally {
      setUploading(false);
    }
  };

  // ============ CHAT FUNCTIONS ============

  const onSend = useCallback(
    (newMessages: IMessage[] = []) => {
      if (mode === "real") {
        if (onSendReal) {
          onSendReal(newMessages);
        }
        return;
      }

      setAiMessages((previousMessages) =>
        GiftedChat.append(previousMessages, newMessages),
      );

      // AI Response Logic
      setIsTyping(true);

      const userMessage = newMessages[0].text;

      // Check if message is about lab reports or language change
      if (
        userMessage.toLowerCase().includes("urdu") ||
        userMessage.includes("اردو")
      ) {
        setLanguage("urdu");
      } else if (userMessage.toLowerCase().includes("english")) {
        setLanguage("english");
      }

      // Construct System Context with Urdu support
      let systemContext =
        language === "urdu"
          ? `آپ ٹورا ہیں، ہیلتھ نیسٹ کا AI اسسٹنٹ۔ آپ کا کام:
- لیب رپورٹس کا تجزیہ کرنا
- سادہ اردو میں جواب دینا
- اگر کوئی چیز خطرناک ہو تو ڈاکٹر سے ملنے کا مشورہ دینا
- ہمیشہ کہیں کہ آپ AI ہیں، ڈاکٹر نہیں

صارف: ${userName}`
          : `You are Tora, HealthNest's AI Assistant. Your role:
- Analyze lab reports
- Give simple explanations
- Recommend doctors for serious conditions
- Always say you're AI, not a doctor

User: ${userName}`;

      // Call Gemini API
      generateResponse(userMessage, systemContext)
        .then(async (responseText) => {
          let finalResponse = responseText;

          // Add Urdu translation if requested
          if (
            language === "english" &&
            userMessage.toLowerCase().includes("urdu")
          ) {
            const urduVersion = await translateToUrdu(responseText);
            finalResponse += "\n\n**اردو میں**\n" + urduVersion;
          }

          const responseUser = {
            _id: 2,
            name: language === "urdu" ? "ٹورا" : "Tora",
            avatar: require("@/assets/png/logo.png"),
          };

          const responseMessage: IMessage = {
            _id: Math.random().toString(),
            text: finalResponse,
            createdAt: new Date(),
            user: responseUser,
          };

          setAiMessages((previousMessages) =>
            GiftedChat.append(previousMessages, [responseMessage]),
          );

          // Speak the response
          speakResponse(finalResponse);

          setIsTyping(false);
        })
        .catch((err) => {
          console.error("AI Error:", err);
          setIsTyping(false);
        });
    },
    [
      chatContext,
      isAI,
      personName,
      personAvatar,
      mode,
      onSendReal,
      language,
      userName,
    ],
  );

  // ============ RENDER FUNCTIONS ============

  const renderBubble = (props: any) => {
    const { key, ...restProps } = props;
    return (
      <Bubble
        key={key}
        {...restProps}
        wrapperStyle={{
          right: {
            backgroundColor: colors.primary,
            borderBottomRightRadius: 6,
            borderTopRightRadius: 18,
            borderTopLeftRadius: 18,
            borderBottomLeftRadius: 18,
            paddingVertical: 2,
            paddingHorizontal: 4,
            marginBottom: 4,
            marginRight: 8,
            shadowColor: colors.primary,
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.25,
            shadowRadius: 5,
            elevation: 4,
            maxWidth: "80%",
          },
          left: {
            backgroundColor: colors.white,
            borderBottomLeftRadius: 6,
            borderTopLeftRadius: 18,
            borderTopRightRadius: 18,
            borderBottomRightRadius: 18,
            paddingVertical: 2,
            paddingHorizontal: 4,
            marginBottom: 4,
            marginLeft: 4,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.08,
            shadowRadius: 4,
            elevation: 2,
            maxWidth: "80%",
            borderWidth: 1,
            borderColor: "#F0F0F0",
          },
        }}
        textStyle={{
          right: {
            color: colors.white,
            fontFamily: Fonts.regular,
            fontSize: 15,
            lineHeight: 22,
          },
          left: {
            color: colors.text,
            fontFamily: Fonts.regular,
            fontSize: 15,
            lineHeight: 22,
          },
        }}
        timeTextStyle={{
          right: {
            color: "rgba(255, 255, 255, 0.7)",
            fontSize: 10,
            fontFamily: Fonts.regular,
          },
          left: { color: colors.gray, fontSize: 10, fontFamily: Fonts.regular },
        }}
      />
    );
  };

  const renderAvatar = (props: any) => {
    const { currentMessage } = props;
    const avatar = currentMessage?.user?.avatar;

    if (currentMessage?.user?._id === 1) {
      return null;
    }

    return (
      <View style={styles.avatarContainer}>
        {typeof avatar === "number" ? (
          <Image source={avatar} style={styles.avatar} />
        ) : avatar ? (
          <Image source={{ uri: avatar }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.defaultAvatar]}>
            <Ionicons name="person" size={18} color={colors.white} />
          </View>
        )}
      </View>
    );
  };

  const renderSend = (props: any) => {
    const { key, ...restProps } = props;
    return (
      <View style={styles.sendRow}>
        {mode !== "real" && (
          <>
            {/* Language Toggle Button */}
            <TouchableOpacity
              onPress={() =>
                setLanguage((lang) => (lang === "english" ? "urdu" : "english"))
              }
              style={styles.languageButton}
            >
              <Text style={styles.languageText}>
                {language === "english" ? "اردو" : "EN"}
              </Text>
            </TouchableOpacity>

            {/* Voice Recording Button */}
            <TouchableOpacity
              onPress={handleVoicePress}
              style={[
                styles.actionButton,
                isRecording && styles.recordingButton,
              ]}
              disabled={uploading}
            >
              <Ionicons
                name={isRecording ? "stop" : "mic"}
                size={22}
                color={isRecording ? "#FF4444" : colors.primary}
              />
            </TouchableOpacity>

            {/* Recording Duration Indicator */}
            {isRecording && (
              <View style={styles.recordingIndicator}>
                <View style={styles.recordingDot} />
                <Text style={styles.recordingText}>REC</Text>
              </View>
            )}
          </>
        )}

        <Send {...restProps} key={key} containerStyle={styles.sendContainer}>
          <LinearGradient
            colors={[colors.primary, "#00D68F"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.sendButton}
          >
            <Ionicons
              name="send"
              size={18}
              color={colors.white}
              style={{ marginLeft: 2 }}
            />
          </LinearGradient>
        </Send>
      </View>
    );
  };

  const renderInputToolbar = (props: any) => {
    const { key, ...restProps } = props;
    return (
      <InputToolbar
        key={key}
        {...restProps}
        containerStyle={styles.inputToolbar}
        primaryStyle={styles.inputPrimary}
        renderActions={
          mode === "real"
            ? undefined
            : () => (
                <TouchableOpacity
                  onPress={() => setShowUploadOptions(true)}
                  style={styles.attachButton}
                >
                  <Ionicons name="attach" size={24} color={colors.primary} />
                </TouchableOpacity>
              )
        }
      />
    );
  };

  const renderDay = (props: any) => {
    return (
      <Day
        {...props}
        textStyle={styles.dayText}
        wrapperStyle={styles.dayWrapper}
      />
    );
  };

  const renderTime = (props: any) => {
    return (
      <Time
        {...props}
        timeTextStyle={{
          right: {
            color: "rgba(255, 255, 255, 0.7)",
            fontSize: 10,
            fontFamily: Fonts.regular,
          },
          left: { color: colors.gray, fontSize: 10, fontFamily: Fonts.regular },
        }}
      />
    );
  };

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Animatable.View animation="fadeIn" delay={300}>
        <LinearGradient
          colors={[colors.lightGreen, colors.lightGreen]}
          style={styles.emptyIconContainer}
        >
          <Ionicons
            name="chatbubbles-outline"
            size={48}
            color={colors.primary}
          />
        </LinearGradient>
        <Text style={styles.emptyTitle}>
          {language === "urdu" ? "بات چیت شروع کریں" : "Start a Conversation"}
        </Text>
        <Text style={styles.emptySubtitle}>
          {language === "urdu"
            ? "📄 لیب رپورٹ اپ لوڈ کریں یا سوال پوچھیں"
            : "📄 Upload lab reports or ask health questions"}
        </Text>
      </Animatable.View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GiftedChat
        messages={displayMessages}
        onSend={(messages) => onSend(messages)}
        user={
          mode === "real" && realUser
            ? realUser
            : {
                _id: 1,
                name: userName,
              }
        }
        renderBubble={renderBubble}
        renderSend={renderSend}
        renderInputToolbar={renderInputToolbar}
        renderAvatar={renderAvatar}
        renderDay={renderDay}
        renderTime={renderTime}
        renderChatEmpty={renderEmpty}
        isTyping={mode === "real" ? false : isTyping}
        messagesContainerStyle={styles.messagesContainer}
        minInputToolbarHeight={70}
        textInputProps={{
          style: styles.textInput,
          placeholderTextColor: colors.gray,
          placeholder:
            language === "urdu"
              ? "سوال پوچھیں یا رپورٹ اپ لوڈ کریں..."
              : "Ask a question or upload report...",
        }}
      />

      {/* Upload Options Modal */}
      <Modal
        visible={showUploadOptions}
        transparent
        animationType="slide"
        onRequestClose={() => setShowUploadOptions(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowUploadOptions(false)}
        >
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {language === "urdu" ? "رپورٹ اپ لوڈ کریں" : "Upload Lab Report"}
            </Text>

            <TouchableOpacity
              style={styles.option}
              onPress={() => handleFileUpload("camera")}
              disabled={uploading}
            >
              <Text style={styles.optionIcon}>📸</Text>
              <Text style={styles.optionText}>
                {language === "urdu" ? "کیمرہ" : "Take Photo"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.option}
              onPress={() => handleFileUpload("gallery")}
              disabled={uploading}
            >
              <Text style={styles.optionIcon}>🖼️</Text>
              <Text style={styles.optionText}>
                {language === "urdu" ? "گیلری" : "Choose from Gallery"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.option}
              onPress={() => handleFileUpload("document")}
              disabled={uploading}
            >
              <Text style={styles.optionIcon}>📄</Text>
              <Text style={styles.optionText}>
                {language === "urdu" ? "پی ڈی ایف" : "Upload PDF"}
              </Text>
            </TouchableOpacity>

            {uploading && (
              <View style={styles.uploadingContainer}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.uploadingText}>
                  {language === "urdu" ? "اپ لوڈ ہو رہا ہے..." : "Uploading..."}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setShowUploadOptions(false)}
            >
              <Text style={styles.cancelText}>
                {language === "urdu" ? "منسوخ" : "Cancel"}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F7FA",
  },
  messagesContainer: {
    backgroundColor: "#F5F7FA",
    // backgroundColor: "red",
    paddingBottom: 20,
    paddingHorizontal: 8,
  },
  inputToolbar: {
    backgroundColor: colors.white,
    borderTopWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    // paddingBottom: Platform.OS === "android" ? 14 : 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 5,
  },
  inputPrimary: {
    backgroundColor: "#F5F7FA",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#E8ECF0",
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    minHeight: 50,
  },
  textInput: {
    color: colors.text,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 20,
    height: 40,
    paddingVertical: 0,
    paddingHorizontal: 10,
    textAlignVertical: "center",
    backgroundColor: "transparent",
  },

  attachButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.lightGreen,
    marginLeft: 4,
  },
  sendRow: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 4,
  },
  sendContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 5,
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.lightGreen,
    marginRight: 6,
  },
  languageButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.lightGreen,
    marginRight: 6,
  },
  languageText: {
    fontSize: 12,
    fontWeight: "bold",
    color: colors.primary,
  },
  recordingButton: {
    backgroundColor: "#FFE5E5",
    borderWidth: 1.5,
    borderColor: "#FF4444",
  },
  recordingIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFE5E5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 6,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FF4444",
    marginRight: 4,
  },
  recordingText: {
    color: "#FF4444",
    fontSize: 10,
    fontWeight: "bold",
  },
  avatarContainer: {
    marginRight: 8,
    marginBottom: 8,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.white,
  },
  defaultAvatar: {
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  dayWrapper: {
    marginVertical: 16,
  },
  dayText: {
    color: colors.gray,
    fontSize: 12,
    fontFamily: Fonts.medium,
    backgroundColor: "transparent",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    transform: [{ scaleY: -1 }],
  },
  emptyIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "center",
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: colors.text,
    textAlign: "center",
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: Fonts.regular,
    color: colors.gray,
    textAlign: "center",
    lineHeight: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "white",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: colors.text,
    marginBottom: 20,
    textAlign: "center",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#f8f9fa",
    borderRadius: 10,
    marginBottom: 10,
  },
  optionIcon: {
    fontSize: 24,
    marginRight: 15,
  },
  optionText: {
    fontSize: 16,
    color: colors.text,
  },
  uploadingContainer: {
    alignItems: "center",
    padding: 20,
  },
  uploadingText: {
    marginTop: 10,
    color: colors.gray,
  },
  cancelButton: {
    padding: 15,
    alignItems: "center",
    marginTop: 5,
  },
  cancelText: {
    fontSize: 16,
    color: "#e74c3c",
    fontWeight: "600",
  },
  scrollToBottomContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: "#E8ECF0",
  },
});
//updated
export default ToraAIChat;
