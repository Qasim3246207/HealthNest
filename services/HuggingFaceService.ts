const HF_API_KEY = process.env.EXPO_PUBLIC_HUGGINGFACE_API_KEY;

//const HF_API_KEY = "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";
const HF_API_URL = "https://api-inference.huggingface.co/models/";

// Models for different tasks
const MODELS = {
  // For general chat and health advice
  chat: "microsoft/DialoGPT-medium",
  // For lab report analysis
  labAnalysis: "google/flan-t5-large",
  // For Urdu understanding
  urdu: "Maliha/Urdu-Text-Summarization",
  // For doctor recommendations
  medical: "google/flan-t5-base", // More reliable than ClinicalBERT
  // For translation
  translation: "Helsinki-NLP/opus-mt-en-ur", // English to Urdu
};

interface HuggingFaceResponse {
  generated_text?: string;
  summary_text?: string;
  translation_text?: string;
  error?: string;
}

/**
 * Generate response using Hugging Face models
 */
export const generateHFResponse = async (
  prompt: string,
  context?: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  if (!HF_API_KEY || HF_API_KEY === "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") {
    return language === "urdu"
      ? "ترتیب کی خرابی: براہ کرم API کلید ترتیب دیں۔"
      : "Configuration Error: Please set up your Hugging Face API key.";
  }

  try {
    // Select model based on language
    let modelId = MODELS.chat;

    // For Urdu language, use Urdu-specific model
    if (language === "urdu") {
      modelId = MODELS.urdu;
    }

    // Create a structured prompt for better responses
    const systemPrompt =
      language === "urdu"
        ? `آپ ٹورا ہیں، ہیلتھ نیسٹ کا AI اسسٹنٹ۔ آپ صرف صحت، طبی، اور لیب رپورٹ کے سوالات کا جواب دیتے ہیں۔ سادہ اردو میں جواب دیں۔`
        : `You are Tora, HealthNest's AI Assistant. You ONLY answer health, medical, lab report, and wellness questions. Keep responses helpful and concise.`;

    const fullPrompt = context
      ? `${systemPrompt}\n\nContext: ${context}\n\nUser: ${prompt}\n\nAssistant:`
      : `${systemPrompt}\n\nUser: ${prompt}\n\nAssistant:`;

    console.log("Sending request to Hugging Face...");

    const response = await fetch(`${HF_API_URL}${modelId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: fullPrompt,
        parameters: {
          max_length: 200,
          min_length: 20,
          temperature: 0.7,
          top_p: 0.9,
          do_sample: true,
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Hugging Face API Error:", response.status, errorText);

      // Handle common errors
      if (response.status === 401) {
        return language === "urdu"
          ? "API کلید غلط ہے۔ براہ کرم چیک کریں۔"
          : "Invalid API key. Please check your Hugging Face token.";
      } else if (response.status === 503) {
        return language === "urdu"
          ? "ماڈل لوڈ ہو رہا ہے۔ براہ کرم چند سیکنڈ میں دوبارہ کوشش کریں۔"
          : "Model is loading. Please try again in a few seconds.";
      } else {
        return language === "urdu"
          ? `خرابی: ${response.status} - براہ کرم دوبارہ کوشش کریں۔`
          : `Error: ${response.status} - Please try again.`;
      }
    }

    const data = await response.json();
    console.log("Hugging Face Response received");

    // Handle different response formats
    let generatedText = "";

    if (Array.isArray(data) && data.length > 0) {
      // For text generation models
      generatedText = data[0]?.generated_text || data[0]?.summary_text || "";
    } else if (typeof data === "object") {
      generatedText = data.generated_text || data.summary_text || "";
    }

    // Clean up the response (remove the prompt part if included)
    if (generatedText.includes("Assistant:")) {
      generatedText =
        generatedText.split("Assistant:")[1]?.trim() || generatedText;
    }

    if (!generatedText) {
      return language === "urdu"
        ? "مجھے جواب نہیں ملا۔ براہ کرم دوبارہ پوچھیں۔"
        : "I couldn't generate a response. Please try again.";
    }

    return generatedText;
  } catch (error) {
    console.error("Hugging Face Error:", error);
    return language === "urdu"
      ? "معذرت، میں فی الحال جواب نہیں دے سکتا۔ نیٹ ورک کنکشن چیک کریں۔"
      : "Sorry, I'm having trouble connecting. Please check your network.";
  }
};

/**
 * Specialized function for lab report analysis
 */
export const analyzeLabReportHF = async (
  reportText: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  const prompt =
    language === "urdu"
      ? `اس لیب رپورٹ کا تجزیہ کریں:

${reportText}

بتائیں:
1. نارمل اور غیر نارمل ویلیوز
2. غیر نارمل ویلیوز کا مطلب
3. کیا خطرناک ہے؟
4. کیا کرنا چاہیے؟

اگر کوئی ویلیو خطرناک ہو تو "⚠️ فوری طور پر ڈاکٹر سے رجوع کریں" لکھیں۔`
      : `Analyze this lab report:

${reportText}

Tell:
1. Normal vs abnormal values
2. What abnormal values mean
3. Is it dangerous?
4. What to do?

If any value is dangerous, start with "⚠️ CONSULT DOCTOR IMMEDIATELY"`;

  try {
    // Use FLAN-T5 for better analysis
    const response = await fetch(`${HF_API_URL}${MODELS.labAnalysis}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: {
          max_length: 300,
          min_length: 100,
          temperature: 0.3, // Lower temperature for more focused analysis
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();

    if (Array.isArray(data) && data[0]?.generated_text) {
      return data[0].generated_text;
    } else if (data.generated_text) {
      return data.generated_text;
    } else {
      return language === "urdu"
        ? "رپورٹ کا تجزیہ نہیں کر سکا۔"
        : "Could not analyze the report.";
    }
  } catch (error) {
    console.error("Lab analysis error:", error);
    return language === "urdu"
      ? "رپورٹ کا تجزیہ کرنے میں خرابی۔"
      : "Error analyzing report.";
  }
};

/**
 * Doctor recommendation based on condition
 */
export const recommendDoctorHF = async (
  condition: string,
  symptoms: string,
  language: "english" | "urdu" = "english",
): Promise<string> => {
  const prompt =
    language === "urdu"
      ? `مریض کی حالت: ${condition}
علامات: ${symptoms}

بتائیں:
1. کس ڈاکٹر سے رجوع کریں؟
2. کتنی جلدی ملنا چاہیے؟
3. ڈاکٹر کو کیا بتائیں؟
4. کیا سوال پوچھیں؟`
      : `Patient condition: ${condition}
Symptoms: ${symptoms}

Recommend:
1. Which doctor to see?
2. How urgent?
3. What to tell doctor?
4. Questions to ask?`;

  try {
    const response = await fetch(`${HF_API_URL}${MODELS.medical}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: {
          max_length: 200,
          temperature: 0.5,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();

    if (Array.isArray(data) && data[0]?.generated_text) {
      return data[0].generated_text;
    }

    return language === "urdu"
      ? "ڈاکٹر تجویز نہیں کر سکا۔"
      : "Could not recommend doctor.";
  } catch (error) {
    console.error("Doctor recommendation error:", error);
    return language === "urdu"
      ? "ڈاکٹر تجویز کرنے میں خرابی۔"
      : "Error recommending doctor.";
  }
};

/**
 * Translate English to Urdu
 */
export const translateToUrduHF = async (
  englishText: string,
): Promise<string> => {
  try {
    const response = await fetch(`${HF_API_URL}${MODELS.translation}`, {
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
      throw new Error(`Translation API error: ${response.status}`);
    }

    const data = await response.json();

    if (Array.isArray(data) && data[0]?.translation_text) {
      return data[0].translation_text;
    }

    return englishText; // Return original if translation fails
  } catch (error) {
    console.error("Translation error:", error);
    return englishText;
  }
};

/**
 * Check if model is ready (useful for first-time loading)
 */
export const checkModelStatus = async (
  modelId: string = MODELS.chat,
): Promise<boolean> => {
  try {
    const response = await fetch(`${HF_API_URL}${modelId}`, {
      method: "HEAD",
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
      },
    });

    return response.status === 200;
  } catch {
    return false;
  }
};
