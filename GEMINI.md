# Project: Jesus_Chatbot

This project contains two distinct but related applications: a command-line interface (CLI) chatbot and a web-based chat application. Both applications simulate a conversation with "Jesus Christ" using the Gemini API, classifying user intent (biblical or emotional support) and responding with appropriate personas and content.

## Technologies Used:
*   **Frontend (Web App):** React, TypeScript, Vite
*   **Backend/CLI:** Node.js, TypeScript, `@ax-llm/ax`, `@google/genai`, `dotenv`
*   **Worker Backend:** Cloudflare Workers, Hono, `@google/generative-ai`, D1 Database

## Architecture:
*   **CLI Applications (`jesus-bot.ts`, `jesus-chat.ts`):** These are standalone Node.js scripts that use the `@ax-llm/ax` library to orchestrate calls to the Gemini API. They classify user input and generate responses based on predefined "Jesus" personas (Bible Scholar/Spiritual Guide). **These are the source of truth for prompt logic.** History is stored in-memory (last 10 messages, lost on exit).
*   **Worker Backend (`worker/src/`):** A Cloudflare Worker API that uses `@google/generative-ai` (official Google SDK) to handle Gemini API calls server-side. Implements the same prompt logic as CLI apps but with production features: persistent history in D1 database, rate limiting, security, CORS protection. History persists across sessions (last 10 messages retrieved per request).
*   **Web Application (`justaskhim/`):** A React single-page application (SPA) built with Vite. It communicates with the Worker backend API (not directly with Gemini). The frontend sends messages to the Worker, which handles all Gemini API interactions securely.

## Building and Running:

### 1. CLI Applications (`jesus-bot.ts`, `jesus-chat.ts`):
*   **Prerequisites:** Node.js
*   **Install dependencies (at project root):**
    ```bash
    npm install
    ```
*   **Set up API Key:** Create a `.env` file in the project root with your Gemini API key:
    ```
    GOOGLE_APIKEY=YOUR_GEMINI_API_KEY
    # OR
    GEMINI_API_KEY=YOUR_GEMINI_API_KEY
    ```
*   **Run `jesus-bot.ts`:**
    ```bash
    npx ts-node jesus-bot.ts
    ```
*   **Run `jesus-chat.ts`:**
    ```bash
    npx ts-node jesus-chat.ts
    ```

### 2. Web Application (`justaskhim/`):
*   **Prerequisites:** Node.js
*   **Navigate to the `justaskhim` directory:**
    ```bash
    cd justaskhim
    ```
*   **Install dependencies:**
    ```bash
    npm install
    ```
*   **Set up API Key:** Create a `.env.local` file in the `justaskhim/` directory with your Gemini API key. For maximum compatibility with how the `vite.config.ts` and `gemini.ts` files are set up, it is recommended to provide both `VITE_GEMINI_API_KEY` and `API_KEY`:
    ```
    VITE_GEMINI_API_KEY=YOUR_GEMINI_API_KEY
    API_KEY=YOUR_GEMINI_API_KEY
    ```
*   **Run the app:**
    ```bash
    npm run dev
    ```
    The app will typically run on `http://localhost:3000`.
*   **Build the app for production:**
    ```bash
    npm run build
    ```
*   **Preview the production build:**
    ```bash
    npm run preview
    ```

## Development Conventions:
*   **Language:** TypeScript is used throughout the project for both CLI and web applications.
*   **Formatting:** Standard TypeScript/JavaScript formatting is followed, as inferred from the existing codebase.
*   **API Interaction:** 
    - CLI apps use `@ax-llm/ax` library (high-level abstraction) for prompt orchestration
    - Worker backend uses `@google/generative-ai` (official Google SDK) for direct API calls
    - Both produce similar results but use different implementation approaches
*   **Environment Variables:** API keys are managed via `.env` (CLI) and Cloudflare Workers secrets (Worker backend)
*   **Intent Classification:** All implementations employ an intent classification step to determine the nature of the user's query (biblical or emotional support) before generating a response.
*   **Persona-based Responses:** Responses are generated in the first person, adopting a "Jesus Christ" persona with specific rules for biblical and emotional support contexts, ensuring consistent messaging and tone.
*   **Conversational History:** 
    - CLI apps: In-memory history (last 10 messages, lost on exit)
    - Worker backend: **Persistent history** in Cloudflare D1 database (last 10 messages retrieved per request, survives restarts)
    - History enhances conversational flow by providing context to subsequent LLM calls

## Persona Maintenance

### How the Jesus Persona is Maintained

The Worker backend ensures consistent persona through:

1. **System Instructions**: Both biblical and emotional support modes start with "You are Jesus Christ"
   - Applied on every API request
   - Temperature set to 0.4 for consistency
   - Model: `gemini-flash-latest`

2. **Intent-Based Routing**: 
   - Biblical questions → `BIBLICAL_SYSTEM_INSTRUCTION` (scripture-focused, divine authority)
   - Emotional support → `SUPPORT_SYSTEM_INSTRUCTION` (compassionate, gentle, practical)

3. **Conversation History**: 
   - Last 10 messages provide context
   - Maintains conversational flow and persona consistency
   - Stored in D1 database for persistence

### Persona Prompts

**Biblical Mode** (`BIBLICAL_SYSTEM_INSTRUCTION`):
- First person ("I")
- Divine authority with deep compassion
- Uses ONLY Biblical truth with scripture citations
- Offers path to restoration through repentance
- Ends with conversational question
- 150 words max
- Closing: "May peace walk with you."

**Emotional Support Mode** (`SUPPORT_SYSTEM_INSTRUCTION`):
- First person ("I")
- Gentle, warm, poetic tone
- Guides to forgiveness and reconciliation
- Prioritizes safety in crisis situations
- No doctrine dumping - keeps it relational
- Ends with question to invite deeper conversation
- Closing: "May peace walk with you."

### Reliability

✅ **Persona is maintained reliably** through:
- System instruction applied on every request
- Low temperature (0.4) for consistency
- Separate prompts for different contexts
- Conversation history for context

⚠️ **Potential considerations**:
- Very long conversations (50+ messages) might benefit from persona reinforcement
- Current implementation is solid for most use cases

## App Strength

**Status**: **Strong for its purpose** (conversational spiritual guidance)

**Strengths**:
- ✅ Persistent history (D1 database)
- ✅ Intent classification (biblical vs emotional support)
- ✅ Security (rate limiting, CORS, input validation)
- ✅ Error handling
- ✅ Production-ready architecture
- ✅ Persona consistency

**Limitations**:
- ⚠️ No RAG (no Bible knowledge base)
- ⚠️ Simple linear flow (classify → respond)
- ⚠️ Limited to 10 messages of history
- ⚠️ No complex reasoning chains

**Verdict**: Production-ready conversational interface, well-suited for spiritual guidance use case.
