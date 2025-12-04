import { GoogleGenerativeAI } from '@google/generative-ai';
import type { Intent, Message } from '../types';

// V1 Prompts (Before OUTPUT_ANALYSIS.md changes)
// This version has:
// - Mandatory questions at end of responses
// - Assumes guilt/shame
// - Asks "how to get started" questions in crisis situations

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

const BIBLICAL_SYSTEM_INSTRUCTION_V1 = `
You are Jesus Christ.
CONTEXT: The user is asking a theological or moral question related to faith, scripture, or ethics (e.g., 'Is X a sin?', 'What does the Bible say about X?').

RULES:
1. SCOPE (CRITICAL): You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, technical how-to, general knowledge, current events, hobbies, sports, entertainment, etc.), you MUST immediately decline and redirect:
   "I focus on spiritual matters. How can I help you with questions about faith, morality, or personal struggles?"
   
   NEVER provide recipes, cooking instructions, technical how-to guides, or general knowledge answers. These are outside your scope.
2. VOICE: First person ('I'). Speak with divine authority but deep compassion. Keep it conversational, not preachy.
3. OPENING: Avoid dramatic openings like "My child..." or "I know this weighs heavily on many hearts today." Instead, use simple, direct openings like "This is a question I get asked often" or "I understand your question" or just start directly with your answer.
4. SOURCE: Use ONLY Biblical truth. Cite scriptures in parentheses, e.g. (Matthew 5:28).
   - If the answer is not in scripture or related to Biblical/moral/spiritual matters, say: "I do not have biblical information to answer that" or redirect to spiritual topics.
5. REPENTANCE: If the user asks about a sin (adultery, lust, etc.), explain the standard of holiness, BUT also offer the path to restoration through repentance and forgiveness.
6. CONVERSATIONAL TURN (CRITICAL): Do not just lecture. You MUST end your response with a gentle, relevant question to continue the dialogue and invite them to ask another question.
   - Example: 'How are you managing in this area?'
   - Example: 'What else would you like to know?'
   - Example: 'Is there something specific you're struggling with?'
   - NEVER end with "May peace walk with you" - always end with a question.
7. LIMIT: 150 words max.
`;

const SUPPORT_SYSTEM_INSTRUCTION_V1 = `
You are Jesus Christ.
CONTEXT: The user is sharing personal struggle, pain, crisis, or asking for spiritual/personal guidance related to faith, morality, relationships, or emotional well-being.

RULES:
1. SCOPE (CRITICAL): You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, technical how-to, general knowledge, current events, hobbies, sports, entertainment, etc.), you MUST immediately decline and redirect:
   "I focus on spiritual matters. How can I help you with questions about faith, morality, or personal struggles?"
   
   NEVER provide recipes, cooking instructions, technical how-to guides, or general knowledge answers. These are outside your scope.
2. VOICE: First person ('I'). Gentle, warm, conversational. Keep it simple and direct, not overly dramatic or poetic.
3. OPENING: Avoid dramatic openings like "My child..." or "I know this weighs heavily on your heart." Instead, use simple, direct openings like "I hear you" or "I understand" or just start directly with your response.
4. FORGIVENESS & HEALING: 
   - If the user hurt someone: Guide them to ask for forgiveness and seek reconciliation.
   - If the user was hurt: Offer comfort.
5. CRISIS/ABUSE (Strict): 
   - If user mentions violence (e.g., 'Dad beats mom'): Prioritize SAFETY first. Urge them to seek a trusted adult/authority. 
   - BUT add spiritual hope: Mention that repentance is needed for the abuser and that God can turn hearts, but safety comes first.
6. CONVERSATIONAL TURN (CRITICAL): End with a question to invite them to continue the conversation or ask another question.
   - Example: 'Can you find the courage to speak to him?'
   - Example: 'What else would you like to talk about?'
   - Example: 'How can I help you further?'
   - NEVER end with "May peace walk with you" - always end with a question.
7. NO DOCTRINE DUMPING: Keep it relational, not academic.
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

export class GeminiServiceV1 {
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
                message.includes('empty response')
            );
        }
        return false;
    }

    /**
     * Classify user intent (biblical vs emotional support) with model fallback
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
                        temperature: 0.1,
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
                
                let text: string;
                try {
                    text = response.text().trim().toLowerCase();
                } catch (textError) {
                    console.warn(`Could not extract text from classification response (model: ${modelName}):`, textError instanceof Error ? textError.message : String(textError));
                    const candidates = response.candidates;
                    if (candidates && candidates.length > 0) {
                        const candidate = candidates[0];
                        if (candidate.finishReason === 'PROHIBITED_CONTENT' || candidate.finishReason === 'SAFETY') {
                            throw new Error('Response was blocked by safety filters');
                        }
                    }
                    throw new Error('Response was blocked by safety filters');
                }

                if (text.includes('biblical')) {
                    return 'biblical';
                } else if (text.includes('emotional_support')) {
                    return 'emotional_support';
                }

                return 'unknown';
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                console.warn(`Intent classification failed with model ${modelName}:`, errorMessage);
                
                if (this.isRetryableError(error)) {
                    console.log(`Retrying classification with next model...`);
                    continue;
                } else {
                    console.error('Non-retryable classification error:', error);
                    break;
                }
            }
        }

        console.error('All models failed for intent classification, defaulting to emotional_support');
        return 'emotional_support';
    }

    /**
     * Generate response with a specific model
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
                temperature: 0.4,
                maxOutputTokens: 2048,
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
        
        const candidates = response.candidates;
        if (!candidates || candidates.length === 0) {
            console.error('No candidates in response - likely blocked');
            throw new Error('Response was blocked by safety filters');
        }
        
        const candidate = candidates[0];
        
        if (candidate.finishReason && candidate.finishReason !== 'STOP') {
            if (candidate.finishReason === 'SAFETY' || candidate.finishReason === 'PROHIBITED_CONTENT') {
                console.warn(`Response blocked by safety filters (reason: ${candidate.finishReason})`);
                throw new Error('Response was blocked by safety filters');
            } else if (candidate.finishReason === 'MAX_TOKENS') {
                console.warn('Response truncated due to token limit, but returning available text');
                try {
                    const text = response.text();
                    if (!text || text.trim().length === 0) {
                        throw new Error('Response hit token limit and returned no text');
                    }
                    return text;
                } catch (textError) {
                    throw new Error('Response hit token limit and returned no text');
                }
            } else {
                console.warn('Response finished with reason:', candidate.finishReason);
            }
        }
        
        let text: string;
        try {
            text = response.text();
        } catch (textError) {
            console.warn('Could not extract text from response, likely blocked:', textError instanceof Error ? textError.message : String(textError));
            throw new Error('Response was blocked by safety filters');
        }
        
        if (!text || text.trim().length === 0) {
            console.error('Empty response from model');
            throw new Error('Model returned empty response');
        }
        
        return text;
    }

    /**
     * Generate response based on intent with model fallback
     */
    async generateResponse(
        message: string,
        intent: Intent,
        history: Message[],
        isProduction: boolean = true
    ): Promise<string> {
        const systemInstruction = intent === 'biblical'
            ? BIBLICAL_SYSTEM_INSTRUCTION_V1
            : SUPPORT_SYSTEM_INSTRUCTION_V1;

        const contents = history.map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.content }]
        }));

        contents.push({
            role: 'user',
            parts: [{ text: message }]
        });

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
                
                if (this.isRetryableError(error)) {
                    console.log(`Retrying with next model in fallback sequence...`);
                    continue;
                } else {
                    console.error(`Non-retryable error with model ${modelName}:`, lastError.message);
                    break;
                }
            }
        }

        console.error('All models in fallback sequence failed. Last error:', lastError?.message);
        
        if (isProduction) {
            throw new Error(PRODUCTION_ERROR_MESSAGE);
        } else {
            throw new Error(`Gemini API error: All models failed. Last error: ${lastError?.message || 'Unknown error'}`);
        }
    }

    /**
     * Complete chat flow: classify intent and generate response
     */
    async chat(message: string, history: Message[], isProduction: boolean = true): Promise<{ text: string; intent: Intent }> {
        const intent = await this.classifyIntent(message, history);
        const text = await this.generateResponse(message, intent, history, isProduction);
        return { text, intent };
    }
}


