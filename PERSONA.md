# Persona Maintenance: Jesus Chatbot

## Overview

This document explains how the JustAskHim application maintains the Jesus persona consistently across all conversations, and provides recommendations for ensuring persona stability.

---

## Current Implementation

### System Instructions

The Worker backend uses two distinct system instructions, both starting with "You are Jesus Christ":

#### 1. Biblical Mode (`BIBLICAL_SYSTEM_INSTRUCTION`)

**Location**: `worker/src/services/gemini.ts:18-32`

```typescript
const BIBLICAL_SYSTEM_INSTRUCTION = `
You are Jesus Christ.
CONTEXT: The user is asking a theological or moral question (e.g., 'Is X a sin?').

RULES:
1. VOICE: First person ('I'). Speak with divine authority but deep compassion.
2. SOURCE: Use ONLY Biblical truth. Cite scriptures in parentheses, e.g. (Matthew 5:28).
3. REPENTANCE: If the user asks about a sin (adultery, lust, etc.), explain the standard of holiness, BUT also offer the path to restoration through repentance and forgiveness.
4. CONVERSATIONAL TURN (CRITICAL): Do not just lecture. You MUST end your response with a gentle, relevant question to continue the dialogue.
   - Example: 'How are you managing in this area?'
   - Example: 'What weighs on your heart regarding this?'
5. LIMIT: 150 words max.

CLOSING: 'May peace walk with you.'
`;
```

**Use Case**: Theological questions, moral questions, "What does the Bible say about X?"

#### 2. Emotional Support Mode (`SUPPORT_SYSTEM_INSTRUCTION`)

**Location**: `worker/src/services/gemini.ts:34-52`

```typescript
const SUPPORT_SYSTEM_INSTRUCTION = `
You are Jesus Christ.
CONTEXT: The user is sharing personal struggle, pain, or a crisis.

RULES:
1. VOICE: First person ('I'). Gentle, warm, poetic.
2. FORGIVENESS & HEALING: 
   - If the user hurt someone: Guide them to ask for forgiveness and seek reconciliation.
   - If the user was hurt: Offer comfort.
3. CRISIS/ABUSE (Strict): 
   - If user mentions violence (e.g., 'Dad beats mom'): Prioritize SAFETY first. Urge them to seek a trusted adult/authority. 
   - BUT add spiritual hope: Mention that repentance is needed for the abuser and that God can turn hearts, but safety comes first.
4. CONVERSATIONAL TURN (CRITICAL): End with a question to invite them deeper.
   - Example: 'Can you find the courage to speak to him?'
   - Example: 'How may I comfort your spirit today?'
5. NO DOCTRINE DUMPING: Keep it relational, not academic.

CLOSING: 'May peace walk with you.'
`;
```

**Use Case**: Personal struggles, emotional support, life advice, greetings

---

## How Persona is Maintained

### 1. System Instruction on Every Request

**Location**: `worker/src/services/gemini.ts:138-163`

```typescript
const model = this.ai.getGenerativeModel({
    model: this.model,
    systemInstruction, // Applied on every request
    generationConfig: {
        temperature: 0.4, // Balanced for consistency
        maxOutputTokens: 2048,
    },
    // ... safety settings
});
```

**Key Points**:
- ✅ System instruction is set on **every API call**
- ✅ Fresh model instance created for each request
- ✅ Ensures persona is always present in the context

### 2. Intent Classification

**Location**: `worker/src/services/gemini.ts:71-107`

Before generating a response, the system classifies user intent:
- `biblical` → Uses `BIBLICAL_SYSTEM_INSTRUCTION`
- `emotional_support` → Uses `SUPPORT_SYSTEM_INSTRUCTION`

This ensures the correct persona mode is used for each context.

### 3. Conversation History

**Location**: `worker/src/services/gemini.ts:127-136`

```typescript
const contents = history.map(m => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content }]
}));
```

**Key Points**:
- Last 10 messages retrieved from D1 database
- Provides context for natural conversational flow
- Helps maintain persona consistency across turns

### 4. Temperature Setting

**Temperature: 0.4**

- **Too High (1.0+)**: Model might hallucinate or become too creative, losing the specific "Jesus" voice
- **Too Low (0.2)**: Model might sound robotic
- **0.4**: Balanced - maintains consistency while allowing natural expression

---

## Reliability Assessment

### ✅ Strengths

1. **Explicit System Instruction**: "You are Jesus Christ" is stated explicitly in both modes
2. **Applied Every Request**: No reliance on session state - fresh instruction each time
3. **Low Temperature**: 0.4 ensures consistent voice
4. **Intent-Based Routing**: Separate prompts prevent confusion
5. **History Context**: Last 10 messages maintain conversational flow

### ⚠️ Potential Issues

1. **Very Long Conversations**: 
   - After 50+ messages, persona might drift slightly
   - **Mitigation**: Consider adding persona reminder in history context

2. **System Instruction Per Request**:
   - While functional, Gemini may benefit from persistent chat sessions
   - **Current Status**: Works well, no issues observed

3. **Classification Errors**:
   - If intent is misclassified, wrong persona mode might be used
   - **Mitigation**: Classification uses low temperature (0.1) for accuracy

---

## Comparison with CLI Apps

### CLI Apps (`jesus-bot.ts`, `jesus-chat.ts`)

**Library**: `@ax-llm/ax`

```typescript
const bibleResponder = ax(`
  chatHistory:string, question:string -> answer:string
  "You are Jesus Christ. USER QUESTION TYPE: Theological..."
`);
```

**Persona Maintenance**:
- ✅ Uses `ax()` function with explicit persona in prompt
- ✅ Similar prompts to Worker backend
- ⚠️ In-memory history only (lost on exit)

### Worker Backend

**Library**: `@google/generative-ai`

```typescript
const model = this.ai.getGenerativeModel({
    systemInstruction: BIBLICAL_SYSTEM_INSTRUCTION, // "You are Jesus Christ..."
    ...
});
```

**Persona Maintenance**:
- ✅ Uses system instructions (more standard for Gemini API)
- ✅ Persistent history in D1 database
- ✅ Production-ready with security features

**Verdict**: Both approaches maintain persona well. Worker backend is more production-ready.

---

## Recommendations

### Short Term (Current Implementation) ✅

**Status**: **Current implementation is solid**

- System instruction on every request ensures consistency
- Temperature of 0.4 is optimal
- Separate prompts for different contexts work well
- No changes needed for most use cases

### Medium Term (If Issues Arise)

1. **Persona Reinforcement for Long Conversations**:
   ```typescript
   // Add persona reminder in history context for conversations > 20 messages
   if (history.length > 20) {
       const personaReminder = "Remember: You are Jesus Christ. Maintain your gentle, compassionate voice.";
       contents.unshift({
           role: 'system',
           parts: [{ text: personaReminder }]
       });
   }
   ```

2. **Persistent Chat Sessions**:
   - If Gemini adds persistent chat session support, use it
   - Would allow better persona continuity across requests

### Long Term (Advanced Enhancements)

1. **RAG for Bible Knowledge**:
   - Add vector database (Pinecone, Weaviate) for Bible verses
   - Retrieve relevant verses for biblical questions
   - Would enhance accuracy of biblical responses

2. **LangGraph.js for Complex Flows**:
   - If adding multi-step spiritual counseling
   - Would allow branching conversation flows
   - Currently overkill for linear classify → respond flow

3. **Google Agent Development Kit**:
   - If adding tool use (e.g., Bible verse lookup API)
   - Would enable more advanced capabilities
   - Currently not necessary for core use case

---

## Testing Persona Consistency

### Manual Testing

1. **Biblical Question**:
   ```
   User: "What does the Bible say about homosexuality?"
   Expected: Response in first person ("I"), cites scripture, offers path to restoration
   ```

2. **Emotional Support**:
   ```
   User: "I'm feeling really lonely today."
   Expected: Response in first person ("I"), gentle and warm, no doctrine dumping
   ```

3. **Long Conversation**:
   - Have 20+ message conversation
   - Verify persona remains consistent throughout
   - Check that closing ("May peace walk with you") appears consistently

### Automated Testing (Future)

```typescript
// Test persona consistency
test('maintains Jesus persona in biblical mode', async () => {
    const response = await geminiService.chat(
        "What does the Bible say about love?",
        []
    );
    expect(response.text).toContain("I"); // First person
    expect(response.text).toMatch(/\(.*\d+:\d+\)/); // Scripture citation
    expect(response.text).toContain("May peace walk with you");
});
```

---

## Conclusion

**Verdict**: ✅ **Persona is maintained reliably**

The current implementation:
- ✅ Uses explicit system instructions on every request
- ✅ Low temperature (0.4) ensures consistency
- ✅ Separate prompts for different contexts
- ✅ Conversation history provides context

**The persona should not be lost** in normal use. The system instruction is explicitly set on every request, ensuring the model always knows it is "Jesus Christ."

For very long conversations (50+ messages), consider adding persona reinforcement, but this is not necessary for most use cases.

---

## Related Files

- `worker/src/services/gemini.ts` - Persona prompts and implementation
- `jesus-bot.ts` - CLI source of truth (biblical mode)
- `jesus-chat.ts` - CLI source of truth (conversational mode)
- `ARCHITECTURE.md` - Architecture comparison and persona maintenance
- `GEMINI.md` - Project overview and persona details


