import * as FileSystem from "expo-file-system/legacy";
/**
 * HuggingFace Inference API Service
 *
 * IMPORTANT: Your HuggingFace API token MUST have "write" or "inference" permission.
 * Tokens with "read" permission will NOT work for inference.
 *
 * To fix: Go to https://huggingface.co/settings/tokens
 * → Create new token → Select "Write" role (or fine-grained with "Make calls to Inference Providers")
 */

const rawApiKey = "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";

const HF_API_KEY = rawApiKey.replace(/;$/, "").trim();

// Use the standard inference base endpoint for v1 chat completions
const HF_CHAT_API_URL = "https://router.huggingface.co/v1/chat/completions"; // Legacy inference API for non-chat tasks (translation, etc.)
const HF_INFERENCE_URL = "https://router.huggingface.co/hf-inference/models/";

// Models for different tasks
const MODELS = {
  // For general chat and health advice - free tier model
  chat: "Qwen/Qwen2.5-72B-Instruct",
  // For lab report analysis
  labAnalysis: "Qwen/Qwen2.5-72B-Instruct",
  // For Urdu understanding
  urdu: "Qwen/Qwen2.5-72B-Instruct",
  // For doctor recommendations
  medical: "Qwen/Qwen2.5-72B-Instruct",
  // For translation
  translation: "Helsinki-NLP/opus-mt-en-ur",
  // For voice transcription
  whisper: "openai/whisper-large-v3",
  // For image/vision analysis
  vision: "Qwen/Qwen2.5-VL-72B-Instruct",
};

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | any[];
}

interface ChatCompletionResponse {
  id: string;
  choices: {
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }[];
  error?: string;
}

interface HuggingFaceResponse {
  generated_text?: string;
  summary_text?: string;
  translation_text?: string;
  error?: string;
}

/**
 * Validate API Key - checks if the token has proper permissions for inference
 */
export const validateApiKey = async (): Promise<{
  valid: boolean;
  error?: string;
  details?: string;
}> => {
  if (!HF_API_KEY) {
    return {
      valid: false,
      error: "NO_KEY",
      details:
        "No API key found. Set EXPO_PUBLIC_HUGGINGFACE_API_KEY in your .env file.",
    };
  }

  try {
    // Step 1: Check if token is valid at all
    const whoamiResponse = await fetch("https://huggingface.co/api/whoami-v2", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
      },
    });

    if (!whoamiResponse.ok) {
      return {
        valid: false,
        error: "INVALID_KEY",
        details: `API key is invalid (Status: ${whoamiResponse.status}). Please check your token.`,
      };
    }

    const whoamiData = await whoamiResponse.json();
    const tokenRole = whoamiData?.auth?.accessToken?.role;
    const userName = whoamiData?.name || "Unknown";

    console.log(`[HF] Token belongs to user: ${userName}, role: ${tokenRole}`);

    // Step 2: Check if token has write/inference permission
    if (tokenRole === "read") {
      return {
        valid: false,
        error: "READ_ONLY",
        details: `Your API token "${whoamiData?.auth?.accessToken?.displayName || "token"}" has "read" permission only. Inference API requires "write" permission. Go to https://huggingface.co/settings/tokens and create a new token with "Write" role.`,
      };
    }

    // Step 3: Test actual inference call
    try {
      const testResponse = await fetch(HF_CHAT_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: MODELS.chat,
          messages: [{ role: "user", content: "Hi" }],
          max_tokens: 5,
        }),
      });

      if (testResponse.ok) {
        return { valid: true, details: `Connected as ${userName}` };
      }

      const errorText = await testResponse.text();
      let errorJson: any = {};
      try {
        errorJson = JSON.parse(errorText);
      } catch {}

      if (testResponse.status === 401 || testResponse.status === 403) {
        return {
          valid: false,
          error: "UNAUTHORIZED",
          details:
            `Token doesn't have inference permission. ${errorJson?.error || errorText || ""}`.trim(),
        };
      }

      if (testResponse.status === 404) {
        return {
          valid: false,
          error: "PERMISSION_DENIED",
          details: `Token cannot access inference API (404). Ensure your token has "Write" or "Inference" permission at https://huggingface.co/settings/tokens`,
        };
      }

      if (testResponse.status === 503) {
        // Model loading - this is actually fine, means the API key works
        return {
          valid: true,
          details: `Connected as ${userName}. Model is loading (normal on first request).`,
        };
      }

      return {
        valid: false,
        error: "API_ERROR",
        details: `Inference API returned ${testResponse.status}: ${errorJson?.error || errorText || "Unknown error"}`,
      };
    } catch (inferenceError: any) {
      return {
        valid: false,
        error: "NETWORK_ERROR",
        details: `Could not reach inference API: ${inferenceError.message}`,
      };
    }
  } catch (error: any) {
    return {
      valid: false,
      error: "NETWORK_ERROR",
      details: `Network error: ${error.message}. Check your internet connection.`,
    };
  }
};

/**
 * Generate response using HuggingFace Chat Completions API (OpenAI-compatible)
 * This is fully dynamic - NO static/hardcoded responses
 */
export const generateHFResponse = async (
  prompt: string,
  context?: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  if (!HF_API_KEY) {
    return language === "urdu"
      ? "⚠️ API کلید نہیں ملی۔ براہ کرم .env فائل میں EXPO_PUBLIC_HUGGINGFACE_API_KEY سیٹ کریں۔"
      : "⚠️ No API key found. Please set EXPO_PUBLIC_HUGGINGFACE_API_KEY in your .env file.";
  }

  try {
    const systemPrompt =
      language === "urdu"
        ? `آپ ٹورا ہیں، ہیلتھ نیسٹ کا AI اسسٹنٹ۔ آپ صرف صحت، طبی، اور لیب رپورٹ کے سوالات کا جواب دیتے ہیں۔ سادہ اردو میں جواب دیں۔${context ? `\n\nسیاق و سباق: ${context}` : ""}`
        : `You are Tora, HealthNest's AI Assistant. You ONLY answer health, medical, lab report, and wellness questions. Keep responses helpful and concise.${context ? `\n\nContext: ${context}` : ""}`;

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt },
    ];

    console.log("[HF] Sending chat completion request...");

    const response = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.chat,
        messages: messages,
        max_tokens: 300,
        temperature: 0.7,
        top_p: 0.9,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[HF] API Error:", response.status, errorText);

      let errorJson: any = {};
      try {
        errorJson = JSON.parse(errorText);
      } catch {}

      // Handle specific errors with detailed messages
      if (response.status === 401 || response.status === 403) {
        return language === "urdu"
          ? "⚠️ API کلید غلط ہے یا اس کی اجازت نہیں ہے۔ براہ کرم HuggingFace پر Write اجازت والا نیا ٹوکن بنائیں۔"
          : '⚠️ API key is invalid or lacks permission. Your token needs "Write" role. Go to https://huggingface.co/settings/tokens to create a new token with Write permission.';
      }

      if (response.status === 404) {
        return language === "urdu"
          ? '⚠️ API ٹوکن میں inference کی اجازت نہیں ہے۔ براہ کرم "Write" اجازت والا نیا ٹوکن بنائیں۔'
          : '⚠️ Your API token cannot access the Inference API. This usually means your token has "Read" permission only. Please create a new token with "Write" role at https://huggingface.co/settings/tokens';
      }

      if (response.status === 503) {
        return language === "urdu"
          ? "⏳ ماڈل لوڈ ہو رہا ہے۔ براہ کرم 30 سیکنڈ میں دوبارہ کوشش کریں۔"
          : "⏳ Model is loading up. Please try again in about 30 seconds.";
      }

      if (response.status === 429) {
        return language === "urdu"
          ? "⏳ بہت زیادہ درخواستیں۔ براہ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔"
          : "⏳ Too many requests. Please wait a moment and try again.";
      }

      if (response.status === 422) {
        return language === "urdu"
          ? `❌ درخواست کی خرابی: ${errorJson?.error || errorText || "نامعلوم"}`
          : `❌ Request error: ${errorJson?.error || errorText || "Unknown error"}`;
      }

      return language === "urdu"
        ? `❌ خرابی (${response.status}): ${errorJson?.error || "براہ کرم دوبارہ کوشش کریں۔"}`
        : `❌ Error (${response.status}): ${errorJson?.error || "Please try again."}`;
    }

    const data: ChatCompletionResponse = await response.json();
    console.log("[HF] Response received successfully");

    // Extract the assistant's message from chat completion response
    const assistantMessage = data.choices?.[0]?.message?.content;

    if (!assistantMessage) {
      console.warn("[HF] Empty response from API:", JSON.stringify(data));
      return language === "urdu"
        ? "مجھے جواب نہیں ملا۔ براہ کرم دوبارہ پوچھیں۔"
        : "I couldn't generate a response. Please try again.";
    }

    return assistantMessage.trim();
  } catch (error: any) {
    console.error("[HF] Network/Fetch Error:", error);
    return language === "urdu"
      ? `❌ نیٹ ورک خرابی: ${error.message || "براہ کرم انٹرنیٹ کنکشن چیک کریں۔"}`
      : `❌ Network error: ${error.message || "Please check your internet connection."}`;
  }
};

/**
 * Specialized function for lab report analysis - FULLY DYNAMIC via AI
 */
export const analyzeLabReportHF = async (
  reportText: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  const systemPrompt =
    language === "urdu"
      ? `آپ ایک ماہر لیب رپورٹ تجزیہ کار ہیں۔ رپورٹ کا تفصیلی تجزیہ کریں اور بتائیں:
1. نارمل اور غیر نارمل ویلیوز
2. غیر نارمل ویلیوز کا مطلب
3. کیا خطرناک ہے؟
4. کیا کرنا چاہیے؟
اگر کوئی ویلیو خطرناک ہو تو "⚠️ فوری طور پر ڈاکٹر سے رجوع کریں" لکھیں۔`
      : `You are an expert lab report analyzer. Analyze the report in detail and provide:
1. Normal vs abnormal values
2. What abnormal values mean
3. Is it dangerous?
4. What to do?
If any value is dangerous, start with "⚠️ CONSULT DOCTOR IMMEDIATELY"`;

  const userPrompt =
    language === "urdu"
      ? `اس لیب رپورٹ کا تجزیہ کریں:\n\n${reportText}`
      : `Analyze this lab report:\n\n${reportText}`;

  if (!HF_API_KEY) {
    return language === "urdu"
      ? "⚠️ API کلید سیٹ نہیں ہے۔"
      : "⚠️ API key not configured.";
  }

  try {
    const response = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.labAnalysis,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 500,
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[HF] Lab analysis API error:", response.status, errorText);

      if (response.status === 404 || response.status === 401) {
        return language === "urdu"
          ? '⚠️ API ٹوکن میں اجازت نہیں۔ "Write" اجازت والا نیا ٹوکن بنائیں۔'
          : '⚠️ API token lacks inference permission. Create a new token with "Write" role at https://huggingface.co/settings/tokens';
      }

      throw new Error(`API error: ${response.status}`);
    }

    const data: ChatCompletionResponse = await response.json();
    const result = data.choices?.[0]?.message?.content;

    if (!result) {
      return language === "urdu"
        ? "رپورٹ کا تجزیہ نہیں کر سکا۔ دوبارہ کوشش کریں۔"
        : "Could not analyze the report. Please try again.";
    }

    return result.trim();
  } catch (error: any) {
    console.error("[HF] Lab analysis error:", error);
    return language === "urdu"
      ? `رپورٹ کا تجزیہ کرنے میں خرابی: ${error.message || ""}`
      : `Error analyzing report: ${error.message || "Please try again."}`;
  }
};

/**
 * Doctor recommendation based on condition - FULLY DYNAMIC via AI
 */
export const recommendDoctorHF = async (
  condition: string,
  symptoms: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  const systemPrompt =
    language === "urdu"
      ? `آپ ایک طبی مشیر AI ہیں۔ مریض کی حالت دیکھ کر بتائیں:
1. کس ڈاکٹر سے رجوع کریں؟
2. کتنی جلدی ملنا چاہیے؟
3. ڈاکٹر کو کیا بتائیں؟
4. کیا سوال پوچھیں؟`
      : `You are a medical advisor AI. Based on the patient's condition, recommend:
1. Which doctor to see?
2. How urgent?
3. What to tell doctor?
4. Questions to ask?`;

  const userPrompt =
    language === "urdu"
      ? `مریض کی حالت: ${condition}\nعلامات: ${symptoms}`
      : `Patient condition: ${condition}\nSymptoms: ${symptoms}`;

  if (!HF_API_KEY) {
    return language === "urdu"
      ? "⚠️ API کلید سیٹ نہیں ہے۔"
      : "⚠️ API key not configured.";
  }

  try {
    const response = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.medical,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 300,
        temperature: 0.5,
      }),
    });

    if (!response.ok) {
      if (response.status === 404 || response.status === 401) {
        return language === "urdu"
          ? '⚠️ API ٹوکن میں اجازت نہیں۔ "Write" اجازت والا نیا ٹوکن بنائیں۔'
          : '⚠️ API token lacks inference permission. Create a new token with "Write" role.';
      }
      throw new Error(`API error: ${response.status}`);
    }

    const data: ChatCompletionResponse = await response.json();
    const result = data.choices?.[0]?.message?.content;

    if (!result) {
      return language === "urdu"
        ? "ڈاکٹر تجویز نہیں کر سکا۔"
        : "Could not recommend doctor.";
    }

    return result.trim();
  } catch (error: any) {
    console.error("[HF] Doctor recommendation error:", error);
    return language === "urdu"
      ? "ڈاکٹر تجویز کرنے میں خرابی۔"
      : "Error recommending doctor.";
  }
};

/**
 * Translate English to Urdu using translation model
 */
export const translateToUrduHF = async (
  englishText: string,
): Promise<string> => {
  if (!HF_API_KEY) {
    return englishText;
  }

  try {
    const response = await fetch(`${HF_INFERENCE_URL}${MODELS.translation}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: englishText,
      }),
    });

    if (!response.ok) {
      console.warn("[HF] Translation API error:", response.status);
      // Fallback: use the chat model for translation
      return await translateViaChatModel(englishText);
    }

    const data = await response.json();

    if (Array.isArray(data) && data[0]?.translation_text) {
      return data[0].translation_text;
    }

    // Fallback to chat-based translation
    return await translateViaChatModel(englishText);
  } catch (error) {
    console.error("[HF] Translation error:", error);
    // Fallback to chat-based translation
    return await translateViaChatModel(englishText);
  }
};

/**
 * Fallback translation using chat completion model
 */
const translateViaChatModel = async (englishText: string): Promise<string> => {
  try {
    const response = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.chat,
        messages: [
          {
            role: "system",
            content:
              "You are a translator. Translate the following English text to Urdu. Only output the Urdu translation, nothing else.",
          },
          { role: "user", content: englishText },
        ],
        max_tokens: 500,
        temperature: 0.3,
      }),
    });

    if (!response.ok) {
      return englishText;
    }

    const data: ChatCompletionResponse = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || englishText;
  } catch {
    return englishText;
  }
};

/**
 * Check if model is ready (useful for first-time loading)
 */
export const checkModelStatus = async (
  modelId: string = MODELS.chat,
): Promise<boolean> => {
  if (!HF_API_KEY) return false;

  try {
    const response = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: [{ role: "user", content: "test" }],
        max_tokens: 1,
      }),
    });

    // 200 = ready, 503 = loading (still valid), anything else = error
    return response.status === 200 || response.status === 503;
  } catch {
    return false;
  }
};

/**
 * Transcribe Audio using Whisper model
 */
export const transcribeAudioHF = async (audioUri: string): Promise<string> => {
  if (!HF_API_KEY) return "";

  try {
    console.log("[HF] Transcribing audio...");

    // Fetch the audio file
    let blob: Blob;
    try {
      const response = await fetch(audioUri);
      blob = await response.blob();
    } catch (e) {
      blob = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function () {
          resolve(xhr.response);
        };
        xhr.onerror = function () {
          reject(new TypeError("Network request failed"));
        };
        xhr.responseType = "blob";
        xhr.open("GET", audioUri, true);
        xhr.send(null);
      });
    }

    const inferenceResponse = await fetch(
      `${HF_INFERENCE_URL}${MODELS.whisper}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          "Content-Type": "audio/m4a", // Adjust based on recording format
        },
        body: blob,
      },
    );

    if (!inferenceResponse.ok) {
      const err = await inferenceResponse.text();
      console.error("[HF] Whisper Error:", inferenceResponse.status, err);
      try {
        const errorJson = JSON.parse(err);
        if (errorJson.error && errorJson.error.includes("loading")) {
          return "Error: The AI voice model is currently loading. Please try again in a few seconds.";
        }
      } catch (e) {}
      return "Error: Could not transcribe audio. " + err.substring(0, 50);
    }

    const data = await inferenceResponse.json();
    console.log("[HF] Transcription success");
    return data.text || "";
  } catch (error) {
    console.error("[HF] Transcription exception:", error);
    return "";
  }
};

/**
 * Analyze Image using Vision model
 */
export const analyzeImageHF = async (
  imageUri: string,
  prompt: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  if (!HF_API_KEY) return "API Key not configured";

  try {
    console.log("[HF] Analyzing image...", imageUri);

    // Read the file directly to base64 using expo-file-system
    const base64 = await FileSystem.readAsStringAsync(imageUri, {
      encoding: "base64",
    });

    const systemPrompt =
      language === "urdu"
        ? "آپ ایک ہیلتھ اسسٹنٹ ہیں جو میڈیکل رپورٹس اور تصاویر کا تجزیہ کرتا ہے۔ IMPORTANT: You must read and analyze the image, but YOU MUST REPLY ENTIRELY IN URDU LANGUAGE. Explain the medical terms in very simple layman's language so that a normal person can easily understand it."
        : "You are a health assistant analyzing medical reports and images. You MUST ALWAYS reply in English. Analyze the image to extract data, and explain the medical terms in very simple layman's language so that a normal person can easily understand it.";

    const fetchResponse = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.vision,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: `${systemPrompt}\n\n${prompt}` },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${base64}`,
                },
              },
            ],
          },
        ],
        max_tokens: 500,
      }),
    });

    if (!fetchResponse.ok) {
      const err = await fetchResponse.text();
      console.error("[HF] Vision Error:", fetchResponse.status, err);
      return language === "urdu"
        ? "تصویر کا تجزیہ کرنے میں ناکامی۔"
        : "Failed to analyze image.";
    }

    const data: ChatCompletionResponse = await fetchResponse.json();
    return data.choices?.[0]?.message?.content || "No analysis generated.";
  } catch (error) {
    console.error("[HF] Vision exception:", error);
    return language === "urdu"
      ? "خرابی پیش آگئی۔"
      : "An error occurred during analysis.";
  }
};

/**
 * Convert Roman Urdu or Hindi/Devanagari text strictly to Urdu script using chat model
 */
export const convertToUrduScript = async (text: string): Promise<string> => {
  try {
    const response = await fetch(HF_CHAT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.chat,
        messages: [
          {
            role: "system",
            content:
              "You are a linguistic expert. The user will provide text that is likely Roman Urdu, Hindi (Devanagari), or English. Convert/translate it into strictly pure Urdu script (Arabic letters). Output ONLY the final Urdu text. Do not add any explanations or quotes.",
          },
          { role: "user", content: text },
        ],
        max_tokens: 500,
        temperature: 0.2, // Low temperature for factual translation
      }),
    });

    if (!response.ok) {
      return text;
    }

    const data: ChatCompletionResponse = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || text;
  } catch {
    return text; // return original if fail
  }
};
