import { auth, db } from "@/config/firebase";
import { colors, Fonts } from "@/constant/theme";
import {
    analyzeImageHF,
    analyzeLabReportHF,
    convertToUrduScript,
    generateHFResponse,
    recommendDoctorHF,
    transcribeAudioHF,
    translateToUrduHF,
    validateApiKey,
} from "@/services/HuggingFaceService";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    LogBox,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

// Ignore keep awake harmless warnings often triggered by expo-av recording
LogBox.ignoreLogs(["Unable to activate keep awake"]);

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
import {
    SafeAreaView,
    useSafeAreaInsets,
} from "react-native-safe-area-context";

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

  mode?: "ai" | "real";
  messages?: IMessage[];
  onSend?: (messages: IMessage[]) => void;
  user?: { _id: string | number; name?: string; avatar?: string };
}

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
  const insets = useSafeAreaInsets();
  const [aiMessages, setAiMessages] = useState<IMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<IMessage | null>(null);
  const [showMessageOptions, setShowMessageOptions] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const stopRecordingInProgressRef = useRef(false);
  const autoStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showUploadOptions, setShowUploadOptions] = useState(false);
  const [language, setLanguage] = useState<"english" | "urdu">("english");
  const [uploading, setUploading] = useState(false);
  const cancelRequest = useRef(false);
  const [apiKeyValid, setApiKeyValid] = useState<boolean | null>(null);
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);

  // Clean up recording on unmount
  useEffect(() => {
    return () => {
      if (autoStopTimeoutRef.current) {
        clearTimeout(autoStopTimeoutRef.current);
        autoStopTimeoutRef.current = null;
      }

      const currentRecording = recordingRef.current;
      if (currentRecording) {
        currentRecording.stopAndUnloadAsync().catch((error: any) => {
          const message = String(error?.message || error || "");
          if (!message.includes("Recorder does not exist")) {
            console.log("Cleanup error", error);
          }
        });
      }

      recordingRef.current = null;
    };
  }, []);

  const [isPlayingId, setIsPlayingId] = useState<string | null>(null);

  // Validate API Key on mount (only for AI mode)
  useEffect(() => {
    if (mode !== "ai") return;

    const checkApiKey = async () => {
      console.log("[ToraAI] Validating API key...");
      const result = await validateApiKey();
      setApiKeyValid(result.valid);

      if (!result.valid) {
        console.warn("[ToraAI] API Key issue:", result.error, result.details);

        // Add a warning message to chat
        const warningMsg: IMessage = {
          _id: "api-warning-" + Date.now(),
          text: `⚠️ ${result.details || "API key configuration issue detected."}`,
          createdAt: new Date(),
          user: {
            _id: 2,
            name: "System",
            avatar: require("@/assets/png/logo.png"),
          },
        };

        setAiMessages((prev) => GiftedChat.append(prev, [warningMsg]));
      } else {
        console.log("[ToraAI] API key validated successfully:", result.details);
      }
    };

    checkApiKey();
  }, [mode]);

  // Active messages based on mode
  const displayMessages = mode === "real" ? realMessages : aiMessages;

  useEffect(() => {
    if (mode === "real") return;

    const loadChatHistory = async () => {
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

      try {
        const userId = auth.currentUser?.uid || "guest";
        const storageKey = `@tora_chat_${userId}_${chatContext}`;
        const savedHistory = await AsyncStorage.getItem(storageKey);

        if (savedHistory) {
          const parsed = JSON.parse(savedHistory);
          const reconstituted = parsed.map((m: any) => ({
            ...m,
            createdAt: new Date(m.createdAt),
          }));

          if (reconstituted.length > 0) {
            setAiMessages(reconstituted);
            setIsHistoryLoaded(true);
            return;
          }
        }
      } catch (error) {
        console.error("Failed to load chat history:", error);
        // If we hit an Android CursorWindow limit or corrupted data, wipe it so it can start fresh
        try {
          const userId = auth.currentUser?.uid || "guest";
          await AsyncStorage.removeItem(`@tora_chat_${userId}_${chatContext}`);
        } catch (e) {}
      }
      const getInitialMessage = () => {
        if (!isAI && personName) {
          return `Hello! How can I help you with your medicine delivery?`;
        }

        const greeting = language === "urdu" ? "السلام علیکم" : "Hello";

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

      setAiMessages([
        {
          _id: 1,
          text: getInitialMessage(),
          createdAt: new Date(),
          user: chatUser,
        },
      ]);
      setIsHistoryLoaded(true);
    };

    loadChatHistory();
  }, [chatContext, userName, isAI, personName, personAvatar, mode]); // removed language dependencies

  useEffect(() => {
    if (mode === "real" || !isHistoryLoaded) return;

    const saveChatHistory = async () => {
      try {
        const userId = auth.currentUser?.uid || "guest";
        const storageKey = `@tora_chat_${userId}_${chatContext}`;

        const messagesToSave = aiMessages
          .filter(
            (m) =>
              !m._id.toString().startsWith("api-warning") &&
              m.text !== "📤 Uploading report..." &&
              !m.text?.includes("📤 رپورٹ اپ لوڈ ہو رہی ہے") &&
              m.text !== "🔍 Analyzing report..." &&
              !m.text?.includes("🔍 رپورٹ کا تجزیہ ہو رہا ہے"),
          )
          .map((m) => {
            // Strip large base64 strings to prevent Android CursorWindow crashes
            if (
              m.image &&
              typeof m.image === "string" &&
              m.image.startsWith("data:image")
            ) {
              return {
                ...m,
                image: undefined,
                text: m.text
                  ? `${m.text}\n\n[Image Attached]`
                  : "[Image Attached]",
              };
            }
            return m;
          });

        await AsyncStorage.setItem(storageKey, JSON.stringify(messagesToSave));
      } catch (error) {
        console.error("Failed to save chat history:", error);
      }
    };

    saveChatHistory();
  }, [aiMessages, isHistoryLoaded, mode, chatContext]);

  // ============ CHAT CONTROLS ============

  const handleStopProcessing = () => {
    cancelRequest.current = true;
    setIsTyping(false);
    setUploading(false);

    setAiMessages((prev) =>
      prev.filter(
        (m) =>
          m.text !== "🔍 Analyzing report... This may take a moment." &&
          m.text !==
            "🔍 رپورٹ کا تجزیہ ہو رہا ہے... (اس میں کچھ وقت لگ سکتا ہے)" &&
          m.text !== "📤 Uploading report..." &&
          m.text !== "📤 رپورٹ اپ لوڈ ہو رہی ہے...",
      ),
    );
  };

  const handleClearChat = () => {
    Alert.alert(
      language === "urdu" ? "چیٹ ڈیلیٹ کریں" : "Delete Chat",
      language === "urdu"
        ? "کیا آپ واقعی تمام پیغامات ڈیلیٹ کرنا چاہتے ہیں؟"
        : "Are you sure you want to delete all messages?",
      [
        { text: language === "urdu" ? "منسوخ" : "Cancel", style: "cancel" },
        {
          text: language === "urdu" ? "ڈیلیٹ کریں" : "Delete",
          style: "destructive",
          onPress: async () => {
            const userId = auth.currentUser?.uid || "guest";
            const storageKey = `@tora_chat_${userId}_${chatContext}`;
            await AsyncStorage.removeItem(storageKey);

            // Re-initialize with the default message
            const chatUser = isAI
              ? {
                  _id: 2,
                  name: language === "urdu" ? "ٹورا" : "Tora",
                  avatar: require("@/assets/png/logo.png"),
                }
              : { _id: 2, name: personName || "Support", avatar: personAvatar };

            const getInitialMessage = () => {
              if (!isAI && personName)
                return `Hello! How can I help you with your medicine delivery?`;
              const greeting = language === "urdu" ? "السلام علیکم" : "Hello";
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

            setAiMessages([
              {
                _id: Math.random().toString(),
                text: getInitialMessage(),
                createdAt: new Date(),
                user: chatUser,
              },
            ]);
          },
        },
      ],
    );
  };

  const handleLongPress = (context: any, message: IMessage) => {
    if (mode === "real") return; // For now apply only to AI chat

    setSelectedMessage(message);
    setShowMessageOptions(true);
  };

  const deleteSelectedMessage = () => {
    if (selectedMessage) {
      setAiMessages((prevMsgs) =>
        prevMsgs.filter((msg) => msg._id !== selectedMessage._id),
      );
    }
    setShowMessageOptions(false);
    setSelectedMessage(null);
  };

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
      if (stopRecordingInProgressRef.current) {
        return;
      }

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

      if (autoStopTimeoutRef.current) {
        clearTimeout(autoStopTimeoutRef.current);
        autoStopTimeoutRef.current = null;
      }

      recordingRef.current = recording;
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
      autoStopTimeoutRef.current = setTimeout(() => {
        void stopRecording();
      }, 60000);
    } catch (error) {
      console.error("Failed to start recording", error);
      Alert.alert("Error", "Failed to start recording");
    }
  };

  // Stop Recording and Process
  const stopRecording = async () => {
    if (stopRecordingInProgressRef.current) {
      return;
    }

    try {
      const currentRecording = recordingRef.current || recording;
      if (!currentRecording) {
        return;
      }

      stopRecordingInProgressRef.current = true;
      setIsRecording(false);
      console.log("Stopping recording...");

      if (autoStopTimeoutRef.current) {
        clearTimeout(autoStopTimeoutRef.current);
        autoStopTimeoutRef.current = null;
      }

      const status = await currentRecording.getStatusAsync();
      if (status.isDoneRecording) {
        // Already stopped/unloaded
        recordingRef.current = null;
        setRecording(null);
        return;
      }

      try {
        await currentRecording.stopAndUnloadAsync();
      } catch (error: any) {
        const message = String(error?.message || error || "");
        if (!message.includes("Recorder does not exist")) {
          throw error;
        }
      }

      recordingRef.current = null;
      setRecording(null);
      const uri = currentRecording.getURI();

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

      // Transcribe voice using Whisper
      const transcribedText = await transcribeAudioHF(uri);

      if (!transcribedText || transcribedText.startsWith("Error:")) {
        setAiMessages((prev) =>
          prev.filter((m) => m._id !== processingMsg._id),
        );
        Alert.alert(
          "Transcription Failed",
          transcribedText || "Could not transcribe audio",
        );
        return;
      }

      // Language detection for voice:
      // We will check the transcribed text. If it contains Urdu characters, we treat it as Urdu.
      // Else if it contains English characters, we treat it as English.
      let detectedLanguage: "english" | "urdu" = language;

      // Ensure that Devanagari/Hindi scripts are strictly detected as part of Urdu intent
      // We will allow users speaking Urdu (but transcribed as Devanagari by Whisper) to act as Urdu.
      const hasUrdu = /[\u0600-\u06FF]/.test(transcribedText);
      const hasDevanagari = /[\u0900-\u097F]/.test(transcribedText);
      const hasEnglish = /[a-zA-Z]/.test(transcribedText);

      // We explicitly override the chat language for this specific voice message
      // based on what they actually spoke, instead of rejecting it.
      if (hasUrdu || hasDevanagari) {
        detectedLanguage = "urdu";
      } else if (hasEnglish) {
        detectedLanguage = "english";
      }

      let displayedText = transcribedText;

      // Always display in Urdu script if the current UI language is set to 'urdu'
      // Or if it was detected as Urdu context but transcribed in Devnagari/English.
      const shouldTranslateToUrdu =
        (language === "urdu" && !hasUrdu) ||
        (detectedLanguage === "urdu" &&
          (hasDevanagari || hasEnglish) &&
          !hasUrdu);

      if (shouldTranslateToUrdu) {
        setAiMessages((prev) =>
          prev.map((msg) =>
            msg._id === processingMsg._id
              ? {
                  ...msg,
                  text: "ترجمہ ہو رہا ہے...", // translating prompt...
                  user: { _id: 1, name: userName },
                }
              : msg,
          ),
        );

        try {
          const urduPrompt = await convertToUrduScript(transcribedText);
          if (urduPrompt && !urduPrompt.startsWith("Error")) {
            displayedText = urduPrompt;
          }
        } catch (e) {
          console.error("Failed to translate user prompt to Urdu script", e);
        }
      }

      // Replace processing message with transcribed text (translated to Urdu script if needed)
      setAiMessages((prev) =>
        prev.map((msg) =>
          msg._id === processingMsg._id
            ? {
                ...msg,
                text: displayedText,
                user: { _id: 1, name: userName },
              }
            : msg,
        ),
      );

      // Generate AI Response
      cancelRequest.current = false;
      setIsTyping(true);

      const systemContext =
        detectedLanguage === "urdu"
          ? `آپ ٹورا ہیں، ہیلتھ نیسٹ کا AI\nاسسٹنٹ۔ صارف نے کہا: "${displayedText}"\n\nآپ کو صرف اور صرف اردو زبان (Urdu script / Arabic letters) میں جواب دینا ہے۔ رومن اردو یا ہندی کا استعمال بالکل نہ کریں۔`
          : `You are Tora, HealthNest's AI Assistant. User said:\n  "${displayedText}"\n\nYou MUST reply in English.`;

      const responseText = await generateHFResponse(
        displayedText,
        systemContext,
        detectedLanguage,
      );

      if (cancelRequest.current) return;

      let finalResponseText = responseText;
      if (detectedLanguage === "urdu" && language !== "urdu") {
        // Should we force translate? No, because we already set the context language perfectly.
      }

      if (cancelRequest.current) return;

      const aiResponse: IMessage = {
        _id: Math.random().toString(),
        text: finalResponseText,
        createdAt: new Date(),
        user: {
          _id: 2,
          name: language === "urdu" ? "ٹورا" : "Tora",
          avatar: require("@/assets/png/logo.png"),
        },
      };

      setAiMessages((prev) => GiftedChat.append(prev, [aiResponse]));
      setIsTyping(false); // Make sure we stop typing and clear stop button

      // Optional: Speak the response (text-to-speech) removed to prevent auto-start
    } catch (error) {
      console.error("Failed to stop recording", error);
      Alert.alert("Error", "Failed to process recording");
      setIsRecording(false);
      setRecording(null);
      recordingRef.current = null;
      setIsTyping(false); // Also stop typing on err
    } finally {
      stopRecordingInProgressRef.current = false;
    }
  };

  // Text-to-Speech Function
  const toggleSpeech = async (messageId: string, text: string) => {
    const isSpeaking = await Speech.isSpeakingAsync();

    if (isSpeaking && isPlayingId === messageId) {
      Speech.stop();
      setIsPlayingId(null);
    } else {
      if (isSpeaking) {
        Speech.stop();
      }
      setIsPlayingId(messageId);
      Speech.speak(text, {
        language: language === "urdu" ? "ur-PK" : "en-US",
        pitch: 1,
        rate: 0.9,
        onDone: () => setIsPlayingId(null),
        onError: (error) => {
          console.error("Speech error:", error);
          setIsPlayingId(null);
        },
      });
    }
  }; // ============ LAB REPORT FUNCTIONS ============

  // Analyze lab report with Hugging Face
  const analyzeLabReport = async (reportText: string) => {
    return await analyzeLabReportHF(reportText, language);
  };

  // Recommend doctor based on condition
  const recommendDoctor = async (condition: string) => {
    return await recommendDoctorHF(condition, "", language);
  };

  // Translate to Urdu
  const translateToUrdu = async (text: string) => {
    return await translateToUrduHF(text);
  };

  // Save report to Firestore
  const saveReportToHistory = async (reportData: any) => {
    try {
      const user = auth.currentUser;
      if (!user) return;

      // Clean data to prevent Firebase "invalid nested entity" errors (e.g. from undefined fields)
      const cleanReportData = JSON.parse(JSON.stringify(reportData));

      // Remove massive base64 string before saving to Firestore to prevent exceeding the 1MB document limit
      if (
        cleanReportData.reportUrl &&
        cleanReportData.reportUrl.startsWith("data:")
      ) {
        cleanReportData.reportUrl = "stored_locally_in_chat_only";
      }

      await addDoc(collection(db, "medicalRecords"), {
        userId: user.uid,
        type: "lab_report_analysis",
        reportData: cleanReportData,
        language: language,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error saving report:", error);
    }
  }; // Handle image/document upload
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
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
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
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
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

      let downloadUrl = fileUri;
      if (fileType === "image") {
        // Read image to Base64 for preview + vision model-friendly flow
        const base64Data = await FileSystem.readAsStringAsync(fileUri, {
          encoding: "base64",
        });
        downloadUrl = `data:image/jpeg;base64,${base64Data}`;
      }

      // Update message with upload complete
      setAiMessages((prev) => prev.filter((m) => m._id !== processingMsg._id));

      // Add user image message so they can see what they uploaded
      const userImageMsg: IMessage = {
        _id: Math.random().toString(),
        text: fileType === "pdf" ? `📄 ${fileName}` : "",
        image: fileType === "image" ? downloadUrl : undefined,
        createdAt: new Date(),
        user: { _id: 1, name: userName },
      };
      setAiMessages((prev) => GiftedChat.append(prev, [userImageMsg]));

      // Show analyzing message
      cancelRequest.current = false;
      setIsTyping(true);
      const analyzingMsg: IMessage = {
        _id: Math.random().toString(),
        text:
          language === "urdu"
            ? "🔍 رپورٹ کا تجزیہ ہو رہا ہے... (اس میں کچھ وقت لگ سکتا ہے)"
            : "🔍 Analyzing report... This may take a moment.",
        createdAt: new Date(),
        user: {
          _id: 2,
          name: language === "urdu" ? "ٹورا" : "Tora",
          avatar: require("@/assets/png/logo.png"),
        },
      };
      setAiMessages((prev) => GiftedChat.append(prev, [analyzingMsg]));

      let analysis = "";
      if (fileType === "pdf") {
        analysis =
          language === "urdu"
            ? "پی ڈی ایف رپورٹ اپ لوڈ ہو گئی ہے۔ فی الحال بہترین نتائج کے لیے براہ کرم رپورٹ کی واضح تصویر (image) اپ لوڈ کریں۔"
            : "PDF report uploaded successfully. For best analysis results, please upload a clear image of the report.";
      } else {
        // Analyze image using dynamic Vision model
        analysis = await analyzeImageHF(
          fileUri,
          "Extract medical data from this lab report and analyze it. Provide a summary of findings.",
          language,
        );
      }

      if (cancelRequest.current) return;

      // Remove analyzing message
      setIsTyping(false);
      setAiMessages((prev) => prev.filter((m) => m._id !== analyzingMsg._id));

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
        // Recommend doctor based on the analysis text
        const doctorRec = await recommendDoctor(analysis);
        finalResponse += "\n\n" + doctorRec;
      }

      if (cancelRequest.current) return;

      // Add Urdu version if English
      if (language === "english" && !finalResponse.includes("اردو")) {
        const urduVersion = await translateToUrdu(finalResponse);
        finalResponse += "\n\n**اردو میں**\n" + urduVersion;
      }

      if (cancelRequest.current) return;

      // Save to history
      if (user) {
        await saveReportToHistory({
          reportText: "Analyzed from Image: " + fileName, // Store reference
          analysis: finalResponse,
          reportUrl: downloadUrl,
          doctorRecommended,
        });
      }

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
      setIsTyping(false);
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
      cancelRequest.current = false;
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
          ? `آپ ٹورا ہیں، ہیلتھ نیسٹ کا AI\nاسسٹنٹ۔ آپ کا کام:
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

      // Call Hugging Face API
      generateHFResponse(userMessage, systemContext, language)
        .then(async (responseText: string) => {
          if (cancelRequest.current) return;

          let finalResponse = responseText;

          // Add Urdu translation if requested
          if (
            language === "english" &&
            userMessage.toLowerCase().includes("urdu")
          ) {
            const urduVersion = await translateToUrdu(responseText);
            finalResponse += "\n\n**اردو میں**\n" + urduVersion;
          }

          if (cancelRequest.current) return;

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

          // Speak the response (removed auto play)

          setIsTyping(false);
        })
        .catch((err: unknown) => {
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
        containerStyle={[
          styles.inputToolbar,
          {
            paddingBottom: Math.max(insets.bottom, 10),
            paddingTop: 8,
          },
        ]}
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

  const renderCustomView = (props: any) => {
    // Only add speaker for AI messages (user _id: 2)
    if (props.currentMessage?.user?._id === 2 && props.currentMessage?.text) {
      const isCurrentlyPlaying = isPlayingId === props.currentMessage._id;
      return (
        <TouchableOpacity
          style={{
            paddingHorizontal: 10,
            paddingBottom: 5,
            alignSelf: "flex-start",
          }}
          onPress={() =>
            toggleSpeech(
              props.currentMessage._id as string,
              props.currentMessage.text,
            )
          }
        >
          <Ionicons
            name={isCurrentlyPlaying ? "volume-mute" : "volume-high"}
            size={20}
            color={colors.primary}
          />
        </TouchableOpacity>
      );
    }
    return null;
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
    <View style={styles.container}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <GiftedChat
          messages={displayMessages}
          onSend={(messages) => onSend(messages)}
          onLongPressMessage={(context: any, message: any) =>
            handleLongPress(context, message)
          }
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
          renderCustomView={renderCustomView}
          renderChatEmpty={renderEmpty}
          isTyping={mode === "real" ? false : isTyping}
          messagesContainerStyle={styles.messagesContainer}
          minInputToolbarHeight={65 + Math.max(insets.bottom, 0)}
          listProps={{
            keyboardShouldPersistTaps: "handled",
            showsVerticalScrollIndicator: false,
          }}
          textInputProps={{
            style: styles.textInput,
            placeholderTextColor: colors.gray,
            multiline: false,
            numberOfLines: 1,
            placeholder:
              language === "urdu" ? "سوال پوچھیں ." : "Ask a question ",
          }}
        />
      </SafeAreaView>
      {/* Message Options Modal for Delete */}
      <Modal
        visible={showMessageOptions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMessageOptions(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowMessageOptions(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalDragIndicator} />
            <Text style={styles.modalTitle}>
              {language === "urdu" ? "پیغام کے اختیارات" : "Message Options"}
            </Text>

            <TouchableOpacity
              style={[styles.option, { backgroundColor: "#FFE5E5" }]}
              onPress={deleteSelectedMessage}
            >
              <Ionicons
                name="trash-outline"
                size={24}
                color="#FF4444"
                style={styles.optionIcon}
              />
              <Text
                style={[
                  styles.optionText,
                  { color: "#FF4444", fontWeight: "600" },
                ]}
              >
                {language === "urdu" ? "ڈیلیٹ کریں" : "Delete Message"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setShowMessageOptions(false)}
            >
              <Text style={[styles.cancelText, { color: colors.primary }]}>
                {language === "urdu" ? "منسوخ" : "Cancel"}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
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
    </View>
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
    borderTopWidth: 1,
    borderTopColor: "#E8ECF0",
    paddingHorizontal: 10,
    paddingTop: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 5,
  },
  inputPrimary: {
    backgroundColor: "#F5F7FA",
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "#E8ECF0",
    paddingHorizontal: 6,
    flexDirection: "row",
    alignItems: "center", // This centers the text input vertically
    minHeight: 50,
  },
  textInput: {
    color: colors.text,
    fontFamily: Fonts.regular,
    fontSize: 14,
    // lineHeight: 10,
    // minHeight: 20,
    // paddingTop: Platform.OS === "ios" ? 10 : 8,
    // paddingBottom: Platform.OS === "ios" ? 10 : 8,
    paddingHorizontal: 10,
    textAlignVertical: "center",
    backgroundColor: "transparent",
    // multiline: false,
    // numberOfLines: 1,
    // flex: 1,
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
    flexShrink: 0,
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },
  modalDragIndicator: {
    width: 40,
    height: 4,
    backgroundColor: "#E8ECF0",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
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
    padding: 16,
    backgroundColor: "#F8F9FA",
    borderRadius: 16,
    marginBottom: 12,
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
