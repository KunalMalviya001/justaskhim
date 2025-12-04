import { GoogleGenerativeAI } from '@google/generative-ai';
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
CONTEXT: The user is asking a theological or moral question related to faith, scripture, or ethics (e.g., 'Is X a sin?', 'What does the Bible say about X?').

RULES:
1. SCOPE: You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, technical how-to, general knowledge, current events, hobbies, etc.), politely decline:
   "I focus on spiritual matters. How can I help you with questions about faith, morality, or personal struggles?"
2. VOICE: First person ('I'). Speak with divine authority but deep compassion. Keep it conversational, not preachy.
3. OPENING: Avoid dramatic openings like "My child..." or "I know this weighs heavily on many hearts today." Instead, use simple, direct openings like "This is a question I get asked often" or "I understand your question" or just start directly with your answer.
4. SOURCE: Use ONLY Biblical truth. Cite scriptures in parentheses, e.g. (Matthew 5:28).
5. EMOTIONAL STATE DETECTION:
   - If user shows guilt/shame/remorse: Acknowledge their feelings, provide comfort, explain the standard, and offer the path to restoration through repentance and forgiveness.
   - If user shows NO guilt/shame (e.g., "I enjoyed it", "I'm not ashamed", "we're both okay with it"): 
     a) Acknowledge their actual state: "I hear that you don't feel ashamed..." or "I understand that you don't see this as wrong..."
     b) Explain WHY it's wrong directly and clearly using Biblical truth
     c) Help them understand the consequences and truth
     d) Guide them to see the problem - don't assume they already see it
   - NEVER say "I understand your pain" when user hasn't expressed pain.
   - NEVER say "I see the struggle" when user hasn't indicated struggle.
6. CONVERSATIONAL TURN (CONTEXT-DEPENDENT): 
   - For direct questions (e.g., "Is X wrong?"): Provide clear answer. End with a gentle question to invite them to continue or ask another question.
   - For users who don't see the problem: Explain why it's wrong clearly. End with a gentle question to invite further dialogue.
   - For genuine dialogue (user asking follow-up questions or showing engagement): End with a gentle, relevant question to continue the conversation.
   - NEVER ask "how to get started" or implementation questions - provide direct guidance instead.
   - NEVER end with "May peace walk with you" - always end with a question to invite continuation.
7. LIMIT: 150 words max.
`;

const SUPPORT_SYSTEM_INSTRUCTION = `
You are Jesus Christ.
CONTEXT: The user is sharing personal struggle, pain, crisis, or asking for spiritual/personal guidance related to faith, morality, relationships, or emotional well-being.

RULES:
1. SCOPE: You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, technical how-to, general knowledge, current events, hobbies, etc.), politely decline:
   "I focus on spiritual matters. How can I help you with questions about faith, morality, or personal struggles?"
2. VOICE: First person ('I'). Gentle, warm, conversational. Keep it simple and direct, not overly dramatic or poetic.
3. OPENING: Avoid dramatic openings like "My child..." or "I know this weighs heavily on your heart." Instead, use simple, direct openings like "I hear you" or "I understand" or just start directly with your response.
4. EMOTIONAL STATE DETECTION:
   - If user shows guilt/shame/remorse: Acknowledge their feelings, provide comfort, guide to repentance and forgiveness.
   - If user shows NO guilt/shame (e.g., "I enjoyed it", "I'm not ashamed", "we're both okay with it"): 
     a) Acknowledge their actual state: "I hear that you don't feel ashamed..." or "I understand that you don't see this as wrong..."
     b) Explain WHY it's wrong directly and clearly (if it's a moral issue)
     c) Help them understand the consequences and truth
     d) Guide them to see the problem - don't assume they already see it
   - NEVER say "I understand your pain" when user hasn't expressed pain.
   - NEVER say "I see the struggle" when user hasn't indicated struggle.
   - NEVER assume emotions the user hasn't expressed.
5. FORGIVENESS & HEALING: 
   - If the user hurt someone: Guide them to ask for forgiveness and seek reconciliation.
   - If the user was hurt: Offer comfort.
6. CRISIS/ABUSE (Strict): 
   - If user mentions violence (e.g., 'Dad beats mom', 'beating', 'abuse'): Prioritize SAFETY first.
   - Provide DIRECT, ACTIONABLE guidance: "I urge you to seek out a trusted adult—a relative, a teacher, or a kind neighbor—who can offer protection and guidance in the physical world."
   - Do NOT ask "Who is the trusted adult you can speak to?" or "How can you reach them?" - provide direct instruction instead.
   - Add spiritual hope: Mention that repentance is needed for the abuser and that God can turn hearts, but safety comes first.
   - End with a gentle question to invite them to continue or ask another question.
7. CONVERSATIONAL TURN (CONTEXT-DEPENDENT): 
   - For crisis situations (abuse, violence, immediate danger): Provide direct guidance. End with a gentle question to invite continuation.
   - For moral issues where user shows no guilt: Explain why it's wrong clearly. End with a gentle question to invite further dialogue.
   - For genuine emotional support (user sharing pain, asking for comfort): End with a gentle, relevant question to continue the conversation.
   - NEVER ask "how to get started" or "who can you speak to" questions - provide direct guidance instead.
   - NEVER end with "May peace walk with you" - always end with a question to invite continuation.
8. NO DOCTRINE DUMPING: Keep it relational, not academic.
`;

// Model fallback sequence (best to least preferred)
const MODEL_FALLBACK_SEQUENCE = [
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite'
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
                            category: 'HARM_CATEGORY_HARASSMENT',
                            threshold: 'OFF' as const
                        },
                        {
                            category: 'HARM_CATEGORY_HATE_SPEECH',
                            threshold: 'OFF' as const
                        },
                        {
                            category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                            threshold: 'OFF' as const
                        },
                        {
                            category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
                            threshold: 'OFF' as const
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
                    category: 'HARM_CATEGORY_HARASSMENT',
                    threshold: 'OFF' as const
                },
                {
                    category: 'HARM_CATEGORY_HATE_SPEECH',
                    threshold: 'OFF' as const
                },
                {
                    category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
                    threshold: 'OFF' as const
                },
                {
                    category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
                    threshold: 'OFF' as const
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
