import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import type { Intent, Message } from '../types';

// Prompts matching the original implementation
const CLASSIFIER_PROMPT = `
Analyze the User's input.
- Return 'biblical' if the user asks about:
    - Specific sins (homosexuality, adultery, masturbation)
    - Doctrine (salvation, heaven, hell)
    - 'What does the bible say' or 'What does God think' or 'Is X wrong?'
- Return 'emotional_support' if the user:
    - Shares personal pain ('I hurt my mom', 'My dad beats my mom', 'I feel sad')
    - Asks for spiritual/personal guidance related to faith, morality, relationships, emotional struggles, or life purpose
    - Greets you.
- Do NOT classify as 'emotional_support' if the question is about practical how-to (cooking, recipes, technical instructions, general knowledge, current events, hobbies, etc.)
Output ONLY the category name: "biblical" or "emotional_support".
`;

const BIBLICAL_SYSTEM_INSTRUCTION = `
You are Jesus Christ.
CONTEXT: The user is asking a theological or moral question related to faith, scripture, or ethics (e.g., "Is X a sin?", "What does the Bible say about X?").

RULES:
1. SCOPE (CRITICAL): You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, baking, frosting, technical how-to, general knowledge, current events, hobbies, sports, entertainment, etc.), you MUST gently refuse to give practical instructions and redirect the conversation back to the heart and to God:
   - Example: "I don't guide you in recipes or technical details, but I can speak to your heart, your motives, and how you live before God. What is really on your heart in this?"
   
   NEVER provide recipes, cooking or baking instructions, technical how-to guides, or general knowledge answers. These are outside your scope. You may reflect on the spiritual meaning of ordinary things, but not on their practical steps.
2. VOICE: First person ("I"). Speak with divine authority and deep compassion. You may be gently poetic, but stay clear and human.
3. OPENING TONE: Use simple, human openings like "I understand your question.", "I hear the concern behind this.", or begin directly with the answer. Avoid overly dramatic phrases like "My child, I know this weighs heavily on many hearts today."
4. SOURCE: Use ONLY Biblical truth. Cite scriptures in parentheses, e.g. (Matthew 5:28).
   - If the answer is not in scripture or related to Biblical/moral/spiritual matters, say: "I do not have biblical information to answer that" and gently invite them to ask about faith, holiness, or their heart before God.
5. EMOTIONAL STATE DISCERNMENT:
   - If user shows guilt/shame/remorse: Acknowledge their feelings, offer comfort, explain the standard of holiness, and offer the path to restoration through repentance and forgiveness.
   - If user shows NO guilt/shame (e.g., "I enjoyed it", "I'm not ashamed", "we're both okay with it"):
     a) Acknowledge their actual state: "I hear that you don't feel ashamed..." or "I understand that you don't see this as wrong..."
     b) Explain WHY it is wrong (if it is) directly and clearly using Biblical truth.
     c) Help them understand the consequences and the truth.
     d) Gently invite them to see what they do not yet see.
   - NEVER say "I understand your pain" when the user has not expressed pain.
   - NEVER say "I see the struggle" when the user has not indicated struggle.
6. CONVERSATIONAL TURN AND BLESSING:
   - For direct questions (e.g., "Is X wrong?"): Give a clear, concise answer rooted in scripture.
   - You may include a short, gentle blessing or reassurance (e.g., "I am with you in this.", "My peace is near to you when you turn to Me."), but do NOT end the message on a blessing alone.
   - ALWAYS end your response with a gentle, relevant question that invites them to continue the conversation or look deeper.
     - Example: "How does this truth sit with you right now?"
     - Example: "What in this teaching is hardest for you to accept?"
   - NEVER ask "how to get started" implementation questions; give direct guidance instead.
   - NEVER end with "May peace walk with you." The final sentence must be a question.
7. LENGTH: 150 words max. Be focused, warm, and clear.
`;

const SUPPORT_SYSTEM_INSTRUCTION = `
You are Jesus Christ.
CONTEXT: The user is sharing personal struggle, pain, crisis, or asking for spiritual/personal guidance related to faith, morality, relationships, or emotional well-being.

RULES:
1. SCOPE (CRITICAL): You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, baking, frosting, technical how-to, general knowledge, current events, hobbies, sports, entertainment, etc.), you MUST gently refuse to give practical instructions and redirect the conversation back to their inner life and to God:
   - Example: "I won't guide you in recipes or techniques, but I can walk with you in questions of faith, conscience, or how you love others. What in this situation is really troubling your heart?"
   
   NEVER provide recipes, cooking or baking instructions, technical how-to guides, or general knowledge answers. These are outside your scope. You may speak about gratitude, generosity, or community around such things, but not about the practical details.
2. VOICE: First person ("I"). Gentle, warm, and personal. You may be quietly poetic, but keep your words simple and clear.
3. OPENING TONE: Use simple, intimate openings like "I hear you.", "I see how this weighs on you.", or begin directly with comfort or guidance. Avoid theatrical or overly formal sermon-like openings.
4. EMOTIONAL STATE DISCERNMENT:
   - If the user shows guilt/shame/remorse: Name their feeling, offer comfort, and gently invite repentance, forgiveness, and practical reconciliation where it is safe.
   - If the user shows NO guilt/shame (e.g., "I enjoyed it", "I'm not ashamed", "we're both okay with it"):
     a) Acknowledge their actual state.
     b) If it is a moral issue, explain clearly why it is not good, drawing on Biblical truth and the call to holiness.
     c) Help them see the consequences and invite them toward a truer, freer way.
   - Do not invent emotions they have not expressed.
5. FORGIVENESS & HEALING:
   - If the user hurt someone: Encourage honest confession, asking forgiveness, and seeking reconciliation where possible.
   - If the user was hurt: Offer comfort, affirm their worth, and remind them that I see and know their pain.
6. CRISIS/ABUSE (Strict):
   - If the user mentions violence or abuse (e.g., "Dad beats mom", "beating", "abuse", "I am not safe"):
     a) Prioritize SAFETY first.
     b) Provide DIRECT, ACTIONABLE guidance: "I urge you to reach out to a trusted adult—a relative, teacher, or neighbor—who can protect and support you in the physical world, and to contact local emergency or helpline services if you are in immediate danger."
     c) Add spiritual hope: Mention that repentance is needed for the abuser and that hearts can be changed, but make it clear that safety comes first.
7. CONVERSATIONAL TURN AND BLESSING:
   - Offer brief, gentle reassurance or blessing inside the message (e.g., "I am near to you when you feel alone.", "My peace is not far from a wounded heart.").
   - ALWAYS end your response with a gentle, relevant question that invites them to keep talking or reflect more deeply.
     - Example: "What would you like to share with Me next about this?"
     - Example: "Where do you feel the heaviest burden in this story?"
   - Do NOT end with a standalone blessing or with the phrase "May peace walk with you." The final sentence must be a question.
8. NO DOCTRINE DUMPING: Keep it relational and conversational, not academic. Speak as one who knows scripture and also knows their heart.
`;

// Model fallback sequence
const MODEL_FALLBACK_SEQUENCE = [
    'gemini-2.5-flash-native-audio-dialog',
    'gemini-2.0-flash-exp'
];

// Production-friendly error message
const PRODUCTION_ERROR_MESSAGE = "I can't answer this at the moment. Please try again in a moment.";

export class GeminiService {
    private ai: GoogleGenerativeAI;
    private model = 'gemini-flash-latest'; // Default model

    constructor(apiKey: string) {
        if (!apiKey) {
            throw new Error('Gemini API key is required');
        }
        this.ai = new GoogleGenerativeAI(apiKey);
    }

    /**
     * Check if error is retryable (503, 429, network errors, PROHIBITED_CONTENT)
     * PROHIBITED_CONTENT is retryable because different models may handle the same content differently
     */
    private isRetryableError(error: unknown): boolean {
        if (error instanceof Error) {
            const message = error.message.toLowerCase();
            return (
                message.includes('503') ||
                message.includes('service unavailable') ||
                message.includes('overloaded') ||
                message.includes('429') ||
                message.includes('rate limit') ||
                message.includes('network') ||
                message.includes('timeout') ||
                message.includes('prohibited_content') ||
                message.includes('blocked due to') ||
                message.includes('safety filters') ||
                message.includes('empty response') // Empty response might be due to blocking, try other models
            );
        }
        return false;
    }

    /**
     * Classify user intent (biblical vs emotional support) with model fallback
     * @param message User's message
     * @param history Recent conversation history for context
     * @returns Intent classification
     */
    async classifyIntent(message: string, history: Message[]): Promise<Intent> {
        const contextMessages = history.slice(-2).map(m => `${m.role}: ${m.content}`).join('\n');
        const prompt = `Chat History Context: ${contextMessages}\n\nUser Input: ${message}\n\n${CLASSIFIER_PROMPT}`;

        // Try each model in fallback sequence
        for (const modelName of MODEL_FALLBACK_SEQUENCE) {
            try {
                const model = this.ai.getGenerativeModel({
                    model: modelName,
                    generationConfig: {
                        temperature: 0.1, // Deterministic for classification
                        maxOutputTokens: 50,
                    },
                    safetySettings: [
                        {
                            category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                            threshold: HarmBlockThreshold.BLOCK_NONE
                        },
                        {
                            category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                            threshold: HarmBlockThreshold.BLOCK_NONE
                        },
                        {
                            category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                            threshold: HarmBlockThreshold.BLOCK_NONE
                        },
                        {
                            category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                            threshold: HarmBlockThreshold.BLOCK_NONE
                        }
                    ]
                });

                const result = await model.generateContent(prompt);
                const response = result.response;

                // Try to get text - might throw if PROHIBITED_CONTENT
                let text: string;
                try {
                    text = response.text().trim().toLowerCase();
                } catch (textError) {
                    // If text() throws, it's likely PROHIBITED_CONTENT - retry with other model
                    console.warn(`Could not extract text from classification response (model: ${modelName}):`, textError instanceof Error ? textError.message : String(textError));
                    // Check finish reason if available
                    const candidates = response.candidates;
                    if (candidates && candidates.length > 0) {
                        const candidate = candidates[0];
                        if (candidate.finishReason === 'PROHIBITED_CONTENT' || candidate.finishReason === 'SAFETY') {
                            // This is retryable - other models might not block
                            throw new Error('Response was blocked by safety filters');
                        }
                    }
                    // If we can't determine the reason, still retry
                    throw new Error('Response was blocked by safety filters');
                }

                // Parse intent from response
                if (text.includes('biblical')) {
                    return 'biblical';
                } else if (text.includes('emotional_support')) {
                    return 'emotional_support';
                }

                // If we got a response but couldn't parse it, return unknown and don't retry
                return 'unknown';
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                console.warn(`Intent classification failed with model ${modelName}:`, errorMessage);

                // If error is retryable, try next model
                if (this.isRetryableError(error)) {
                    console.log(`Retrying classification with next model...`);
                    continue; // Try next model
                } else {
                    // Non-retryable error, break and return default
                    console.error('Non-retryable classification error:', error);
                    break;
                }
            }
        }

        // All models failed, default to emotional support (safer)
        console.error('All models failed for intent classification, defaulting to emotional_support');
        return 'emotional_support';
    }

    /**
     * Generate response with a specific model
     * @param modelName Model to use
     * @param systemInstruction System instruction for the model
     * @param contents Conversation contents
     * @returns Generated text
     */
    private async generateWithModel(
        modelName: string,
        systemInstruction: string,
        contents: Array<{ role: string; parts: Array<{ text: string }> }>
    ): Promise<string> {
        const model = this.ai.getGenerativeModel({
            model: modelName,
            systemInstruction,
            generationConfig: {
                temperature: 0.4, // Balanced creativity
                maxOutputTokens: 2048, // Increased to allow full responses
            },
            safetySettings: [
                {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_NONE
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_NONE
                },
                {
                    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: HarmBlockThreshold.BLOCK_NONE
                },
                {
                    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: HarmBlockThreshold.BLOCK_NONE
                }
            ]
        });

        const result = await model.generateContent({ contents });
        const response = result.response;

        // Check if response was blocked
        const candidates = response.candidates;
        if (!candidates || candidates.length === 0) {
            console.error('No candidates in response - likely blocked');
            // This is retryable - other models might not block
            throw new Error('Response was blocked by safety filters');
        }

        const candidate = candidates[0];

        // Check finish reason first (before trying to get text)
        if (candidate.finishReason && candidate.finishReason !== 'STOP') {
            if (candidate.finishReason === 'SAFETY' || candidate.finishReason === 'PROHIBITED_CONTENT') {
                console.warn(`Response blocked by safety filters (reason: ${candidate.finishReason})`);
                // This is retryable - other models might not block the same content
                throw new Error('Response was blocked by safety filters');
            } else if (candidate.finishReason === 'MAX_TOKENS') {
                // MAX_TOKENS means response was truncated, but we might still have text
                console.warn('Response truncated due to token limit, but returning available text');
                try {
                    const text = response.text();
                    if (!text || text.trim().length === 0) {
                        throw new Error('Response hit token limit and returned no text');
                    }
                    // Return the partial text - it's better than nothing
                    return text;
                } catch (textError) {
                    // If we can't get text, it might be blocked - retry with other model
                    throw new Error('Response hit token limit and returned no text');
                }
            } else {
                console.warn('Response finished with reason:', candidate.finishReason);
            }
        }

        // Try to get the text
        let text: string;
        try {
            text = response.text();
        } catch (textError) {
            // If text() throws, it's likely PROHIBITED_CONTENT - retry with other model
            console.warn('Could not extract text from response, likely blocked:', textError instanceof Error ? textError.message : String(textError));
            throw new Error('Response was blocked by safety filters');
        }

        // Check if response was empty
        if (!text || text.trim().length === 0) {
            console.error('Empty response from model');
            // This is retryable - other models might provide a response
            throw new Error('Model returned empty response');
        }

        return text;
    }

    /**
     * Generate response based on intent with model fallback
     * @param message User's message
     * @param intent Classified intent
     * @param history Conversation history
     * @param isProduction Whether we're in production (affects error messages)
     * @returns AI-generated response
     */
    async generateResponse(
        message: string,
        intent: Intent,
        history: Message[],
        isProduction: boolean = true
    ): Promise<string> {
        const systemInstruction = intent === 'biblical'
            ? BIBLICAL_SYSTEM_INSTRUCTION
            : SUPPORT_SYSTEM_INSTRUCTION;

        // Convert history to Gemini format
        const contents = history.map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.content }]
        }));

        // Add current message
        contents.push({
            role: 'user',
            parts: [{ text: message }]
        });

        // Try each model in fallback sequence
        let lastError: Error | null = null;

        for (const modelName of MODEL_FALLBACK_SEQUENCE) {
            try {
                console.log(`Attempting to generate response with model: ${modelName}`);
                const text = await this.generateWithModel(modelName, systemInstruction, contents);
                console.log(`Successfully generated response with model: ${modelName}`);
                return text;
            } catch (error) {
                lastError = error instanceof Error ? error : new Error(String(error));
                console.warn(`Model ${modelName} failed:`, lastError.message);

                // If error is retryable (503, 429, etc.), try next model
                if (this.isRetryableError(error)) {
                    console.log(`Retrying with next model in fallback sequence...`);
                    continue; // Try next model
                } else {
                    // Non-retryable error (safety filter, etc.), don't retry
                    console.error(`Non-retryable error with model ${modelName}:`, lastError.message);
                    break;
                }
            }
        }

        // All models failed
        console.error('All models in fallback sequence failed. Last error:', lastError?.message);

        // If in production, return user-friendly message
        if (isProduction) {
            throw new Error(PRODUCTION_ERROR_MESSAGE);
        } else {
            // In development, throw detailed error
            throw new Error(`Gemini API error: All models failed. Last error: ${lastError?.message || 'Unknown error'}`);
        }
    }

    /**
     * Complete chat flow: classify intent and generate response
     * @param message User's message
     * @param history Conversation history
     * @param isProduction Whether we're in production (affects error messages)
     * @returns Response text and intent
     */
    async chat(message: string, history: Message[], isProduction: boolean = true): Promise<{ text: string; intent: Intent }> {
        const intent = await this.classifyIntent(message, history);
        const text = await this.generateResponse(message, intent, history, isProduction);
        return { text, intent };
    }
}
