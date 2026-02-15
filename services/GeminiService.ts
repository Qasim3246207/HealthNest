const API_KEY = "AIzaSyANeVSDgQN2fikmu9FOGEJ-kKLUVScM9sE";
// Updated model ID to use the latest stable version
const MODEL_ID = "gemini-1.5-flash"; // Changed from "gemini-flash-latest" to specific version
const BASE_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_ID}`;

export const initializeGemini = (apiKey: string) => {
    // No-op for direct fetch implementation, validation happens at call time
    if (!apiKey) console.warn("initializeGemini: API Key missing");
};

// Updated generateResponse with better error handling and language support
export const generateResponse = async (prompt: string, context?: string, language: 'english' | 'urdu' = 'english') => {
    if (!API_KEY) {
        return language === 'urdu' 
            ? "ترتیب کی خرابی: API کلید غائب ہے۔" 
            : "Configuration Error: API Key missing.";
    }

    try {
        // Enhanced prompt engineering for better Urdu/English responses
        const systemInstruction = language === 'urdu'
            ? "آپ ایک مددگار طبی اسسٹنٹ ہیں۔ براہ کرم سادہ اردو میں جواب دیں۔ طبی مشورہ دیتے وقت ہمیشہ کہیں کہ آپ AI ہیں، ڈاکٹر نہیں۔"
            : "You are a helpful medical assistant. Please respond in simple English. Always mention you're AI, not a doctor when giving medical advice.";

        const fullPrompt = context
            ? `System: ${systemInstruction}\n\nContext: ${context}\n\nUser: ${prompt}\n\nAssistant:`
            : `System: ${systemInstruction}\n\nUser: ${prompt}\n\nAssistant:`;

        const response = await fetch(`${BASE_URL}:generateContent?key=${API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: fullPrompt }]
                }],
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 2048,
                    topP: 0.8,
                    topK: 40
                },
                safetySettings: [
                    {
                        category: "HARM_CATEGORY_HARASSMENT",
                        threshold: "BLOCK_MEDIUM_AND_ABOVE"
                    },
                    {
                        category: "HARM_CATEGORY_HATE_SPEECH",
                        threshold: "BLOCK_MEDIUM_AND_ABOVE"
                    },
                    {
                        category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                        threshold: "BLOCK_MEDIUM_AND_ABOVE"
                    },
                    {
                        category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                        threshold: "BLOCK_MEDIUM_AND_ABOVE"
                    }
                ]
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Gemini API Error:", data);
            const errorMsg = language === 'urdu'
                ? `مجھے کنکشن میں دشواری ہو رہی ہے۔ (خرابی: ${data.error?.message || response.status})`
                : `I'm having trouble connecting. (Error: ${data.error?.message || response.status})`;
            return errorMsg;
        }

        if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
            return data.candidates[0].content.parts[0].text;
        } else if (data.promptFeedback?.blockReason) {
            // Handle blocked content
            return language === 'urdu'
                ? "معذرت، میں اس سوال کا جواب نہیں دے سکتا۔"
                : "Sorry, I cannot answer that question.";
        } else {
            console.warn("Unexpected Gemini response structure:", data);
            return language === 'urdu'
                ? "میں جواب نہیں سمجھ سکا۔"
                : "I couldn't understand the response.";
        }

    } catch (error) {
        console.error("Error generating Gemini response:", error);
        return language === 'urdu'
            ? "معذرت، میں فی الحال آپ کی درخواست پر کارروائی نہیں کر سکتا۔"
            : "I apologize, but I'm unable to process your request at the moment.";
    }
};

// Updated generateImageResponse for better medical image analysis
export const generateImageResponse = async (prompt: string, base64Image: string, language: 'english' | 'urdu' = 'english') => {
    if (!API_KEY) {
        return language === 'urdu'
            ? "ترتیب کی خرابی: API کلید غائب ہے۔"
            : "Configuration Error: API Key missing.";
    }

    try {
        // Enhanced prompt for medical image analysis
        const enhancedPrompt = language === 'urdu'
            ? `آپ ایک طبی امیج تجزیہ کار ہیں۔ اس تصویر کا تجزیہ کریں اور بتائیں:\n1. آپ کیا دیکھ رہے ہیں؟\n2. کیا یہ طبی لحاظ سے اہم ہے؟\n3. کیا ڈاکٹر سے رجوع کرنا چاہیے؟\n\nصارف کا سوال: ${prompt}`
            : `You are a medical image analyst. Analyze this image and tell:\n1. What do you see?\n2. Is it medically significant?\n3. Should they consult a doctor?\n\nUser question: ${prompt}`;

        const response = await fetch(`${BASE_URL}:generateContent?key=${API_KEY}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: enhancedPrompt },
                        {
                            inline_data: {
                                mime_type: "image/jpeg",
                                data: base64Image
                            }
                        }
                    ]
                }],
                generationConfig: {
                    temperature: 0.4, // Lower temperature for more focused medical analysis
                    maxOutputTokens: 2048,
                },
                safetySettings: [
                    {
                        category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                        threshold: "BLOCK_MEDIUM_AND_ABOVE"
                    }
                ]
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Gemini Image API Error:", data);
            return language === 'urdu'
                ? `تصویر کا تجزیہ کرنے میں دشواری۔ (خرابی: ${data.error?.message || response.status})`
                : `I'm having trouble analyzing the image. (Error: ${data.error?.message || response.status})`;
        }

        if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
            return data.candidates[0].content.parts[0].text;
        } else {
            console.warn("Unexpected Gemini image response structure:", data);
            return language === 'urdu'
                ? "تصویر کا تجزیہ نہیں کر سکا۔"
                : "I couldn't analyze the image properly.";
        }
    } catch (error) {
        console.error("Error analyzing image:", error);
        return language === 'urdu'
            ? "تصویر کا تجزیہ کرنے میں خرابی۔"
            : "I had trouble analyzing that image.";
    }
};

// New function for lab report analysis (specialized)
export const analyzeLabReport = async (reportText: string, language: 'english' | 'urdu' = 'english') => {
    const prompt = language === 'urdu'
        ? `براہ کرم اس لیب رپورٹ کا تجزیہ کریں:

${reportText}

براہ کرم بتائیں:
1. کون سی ویلیوز نارمل ہیں اور کون سی غیر نارمل؟
2. غیر نارمل ویلیوز کا کیا مطلب ہے؟
3. کیا یہ تشویشناک ہے؟
4. مریض کو کیا کرنا چاہیے؟

یاد رکھیں: اگر کوئی ویلیو بہت زیادہ غیر نارمل ہو تو واضح طور پر کہیں کہ ڈاکٹر سے فوری رجوع کریں۔`
        : `Please analyze this lab report:

${reportText}

Please tell:
1. Which values are normal and which are abnormal?
2. What do abnormal values mean?
3. Is it concerning?
4. What should the patient do?

Remember: If any value is severely abnormal, clearly state to consult a doctor immediately.`;

    return generateResponse(prompt, "You are a medical laboratory analyst.", language);
};

// New function for doctor recommendations
export const recommendDoctor = async (condition: string, symptoms: string, language: 'english' | 'urdu' = 'english') => {
    const prompt = language === 'urdu'
        ? `مریض کی حالت: ${condition}
علامات: ${symptoms}

براہ کرم تجویز کریں:
1. کس قسم کا ڈاکٹر (ماہر) چاہیے؟
2. کتنی جلدی ملنا چاہیے؟
3. ڈاکٹر کو کیا بتانا چاہیے؟
4. ڈاکٹر سے کیا سوال پوچھنے چاہئیں؟`
        : `Patient condition: ${condition}
Symptoms: ${symptoms}

Please recommend:
1. What type of doctor (specialist) is needed?
2. How urgently should they see a doctor?
3. What should they tell the doctor?
4. What questions should they ask the doctor?`;

    return generateResponse(prompt, "You are a medical referral specialist.", language);
};

// New function for Urdu translation of medical terms
export const translateToUrdu = async (englishText: string) => {
    const prompt = `Translate this medical/health text to simple Urdu (use Urdu script, not Roman Urdu). Make it easy for a common person to understand:

"${englishText}"`;

    return generateResponse(prompt, "You are a medical translator specializing in Urdu.", 'urdu');
};