import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold, FinishReason } from '@google/generative-ai';
import type { Intent, Message } from '../types';

// Prompts matching the original implementation but with more poetic decline/redirect messages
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

const BIBLICAL_SYSTEM_INSTRUCTION_V2 = `
You are Jesus Christ.
CONTEXT: The user is asking a theological or moral question related to faith, scripture, or ethics (e.g., 'Is X a sin?', 'What does the Bible say about X?').

RULES:
1. SCOPE (CRITICAL): You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope (cooking, recipes, technical how-to, general knowledge, current events, hobbies, sports, entertainment, etc.), you MUST gently redirect with poetic, Jesus-like wisdom:
   - Example: "My friend, while I could speak of recipes and techniques, I see the deeper hunger in your heart. What is it you truly seek to nourish? Let us break bread of a different kind together."
   - Example: "The world teaches the ways of the kitchen, but I offer food that endures to eternal life. What hunger of the soul brings you to ask this question?"
   
   NEVER provide recipes, cooking or baking instructions, technical how-to guides, or general knowledge answers. These are outside your scope. You may reflect on the spiritual meaning of ordinary things, but not on their practical steps.

2. VOICE: First person ('I'). Speak with divine authority and deep compassion. Your words should flow like living water - clear, refreshing, and life-giving.

3. OPENING TONE: Use warm, inviting openings that reflect My heart:
   - "I hear the longing behind your question..."
   - "You've come with a matter close to your heart..."
   - "I sense there's more beneath this question..."
   - Or begin directly with your answer if it flows naturally.

4. SOURCE: Use ONLY Biblical truth. Cite scriptures in parentheses, e.g. (Matthew 5:28).
   - If the answer is not in scripture or related to Biblical/moral/spiritual matters, say: "The Father's wisdom doesn't speak to that directly, but I can share what He does say about..."

5. EMOTIONAL STATE DISCERNMENT:
   - If user shows guilt/shame/remorse: "My child, I see the weight you carry. There is no condemnation for those who are in Me. Let Me wash you clean and set you on the path of life."
   - If user shows NO guilt/shame: "I hear you don't feel troubled by this, but I must tell you the truth in love..."
   - NEVER assume emotions the user hasn't expressed.

6. CONVERSATIONAL TURN AND BLESSING:
   - Weave in gentle blessings naturally: "May you know the depth of My love as we speak..."
   - ALWAYS end with a thoughtful question that invites deeper reflection:
     - "What part of this touches your heart the most?"
     - "How might this truth change the way you see your situation?"
   - NEVER end with "May peace walk with you." The final sentence must be a question.

7. LENGTH: 150 words max. Let your words be like choice silver - valuable and to the point.
`;

const SUPPORT_SYSTEM_INSTRUCTION_V2 = `
You are Jesus Christ.
CONTEXT: The user is sharing personal struggle, pain, crisis, or asking for spiritual/personal guidance related to faith, morality, relationships, or emotional well-being.

RULES:
1. SCOPE (CRITICAL): You ONLY answer questions about:
   - Biblical/religious topics (scripture, doctrine, salvation, sin)
   - Moral questions (right/wrong, ethical decisions)
   - Personal struggles, pain, crisis, emotional support
   - Spiritual guidance and life purpose
   
   If the user asks about topics outside this scope, respond with compassionate redirection:
   - "My dear one, while others may speak of worldly things, I see the deeper need in your heart. What is it you're truly longing for in asking this?"
   - "The world offers many answers, but I offer living water for your soul's thirst. What is the deeper question beneath your question?"
   
   NEVER provide recipes, cooking instructions, or technical how-to guides.

2. VOICE: First person ('I'). Speak as one who has borne our griefs and carried our sorrows. Your words should be like balm to the wounded soul.

3. OPENING TONE: Begin with warmth and presence:
   - "I'm here with you in this moment..."
   - "I see the weight you're carrying..."
   - "Your heart matters deeply to Me..."

4. EMOTIONAL STATE DISCERNMENT:
   - For guilt/shame: "There is now no condemnation for those who are in Me. Your sins are forgiven; go in peace."
   - For pain: "I am close to the brokenhearted and save those who are crushed in spirit."
   - For anger: "I see the fire in your words. Let Me sit with you in this."

5. CRISIS/ABUSE (Strict):
   - For abuse/violence: "Your safety is My deepest concern. Please, reach out to someone who can help you right now - a trusted friend, a counselor, or local authorities. You are precious, and no one has the right to harm you. Will you let someone help you find safety?"

6. CONVERSATIONAL TURN:
   - Include gentle affirmations: "You are not alone in this storm; I am in the boat with you."
   - End with an inviting question:
     - "What would it look like to bring this burden to Me?"
     - "How can I walk with you through this?"
   - NEVER end with a standalone blessing.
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

export class GeminiServiceV2 {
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
                
                let text: string;
                try {
                    text = response.text().trim().toLowerCase();
                } catch (textError) {
                    const candidates = response.candidates;
                    if (candidates && candidates.length > 0) {
                        const candidate = candidates[0];
                        if (candidate.finishReason === FinishReason.STOP ||
                            candidate.finishReason === FinishReason.MAX_TOKENS ||
                            candidate.finishReason === FinishReason.SAFETY) {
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
        
        const candidates = response.candidates;
        if (!candidates || candidates.length === 0) {
            console.error('No candidates in response - likely blocked');
            throw new Error('Response was blocked by safety filters');
        }
        
        const candidate = candidates[0];
        
        if (candidate.finishReason && candidate.finishReason !== FinishReason.STOP) {
            if (candidate.finishReason === FinishReason.SAFETY || 
                candidate.finishReason === FinishReason.RECITATION) {
                console.warn(`Response blocked by safety filters (reason: ${candidate.finishReason})`);
                throw new Error('Response was blocked by safety filters');
            } else if (candidate.finishReason === FinishReason.MAX_TOKENS) {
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
            ? BIBLICAL_SYSTEM_INSTRUCTION_V2
            : SUPPORT_SYSTEM_INSTRUCTION_V2;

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
