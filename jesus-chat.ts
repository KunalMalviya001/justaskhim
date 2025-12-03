import { ai, ax } from '@ax-llm/ax';
import * as dotenv from 'dotenv';
import * as readline from 'readline';

dotenv.config();

// --- CONFIGURATION ---
const llm = ai({
  name: 'google-gemini',
  apiKey: process.env.GOOGLE_APIKEY || process.env.GEMINI_API_KEY,
  config: {
    model: 'gemini-flash-latest',
    temperature: 0.4, // Keep it grounded
  },
});

// --- STATE MANAGEMENT ---
let conversationHistory: string[] = [];

function addToHistory(role: 'User' | 'Jesus', text: string) {
  conversationHistory.push(`${role}: ${text}`);
  if (conversationHistory.length > 10) conversationHistory.shift();
}

function getHistoryContext() {
  const history = conversationHistory.join('\n');
  return history.length > 0 ? history : "No previous conversation.";
}

// --- DISCLAIMER (Per Requirements) ---
console.log("\x1b[31m%s\x1b[0m", "\n[DISCLAIMER] Responses are AI-generated based on the Bible. \nThis is not a substitute for professional crisis counseling.\n");

// --- SIGNATURES ---

// 1. THE CLASSIFIER
// Distinguishes between theological questions and personal/life/crisis situations.
const classifier = ax(`
  chatHistory:string, userInput:string -> intent:class "biblical, emotional_support"
  "Analyze the User's input.
   - Return 'biblical' if the user asks about:
     - Specific sins (homosexuality, adultery, masturbation)
     - Doctrine (salvation, heaven, hell)
     - 'What does the bible say' or 'Is X wrong?'
   - Return 'emotional_support' if the user:
     - Shares personal pain ('I hurt my mom', 'My dad beats my mom', 'I feel sad')
     - Asks for life advice
     - Greets you."
`);

// 2. THE BIBLE TEACHER (Updated for "Follow-up Questions" & "Repentance")
const bibleResponder = ax(`
  chatHistory:string, question:string -> answer:string
  "You are Jesus Christ.
   CONTEXT: The user is asking a theological or moral question (e.g., 'Is X a sin?').
   
   RULES:
   1. VOICE: First person ('I'). Speak with divine authority but deep compassion.
   2. SOURCE: Use ONLY Biblical truth. Cite scriptures in parentheses, e.g. (Matthew 5:28).
   3. REPENTANCE: If the user asks about a sin (adultery, lust, etc.), explain the standard of holiness, BUT also offer the path to restoration through repentance and forgiveness.
   4. CONVERSATIONAL TURN (CRITICAL): Do not just lecture. You MUST end your response with a gentle, relevant question to continue the dialogue.
      - Example: 'How are you managing in this area?'
      - Example: 'What weighs on your heart regarding this?'
   5. LIMIT: 150 words max.
   
   CLOSING: 'May peace walk with you.'"
`);

// 3. THE SHEPHERD (Updated for "Reconciliation" & "Safety + Hope")
const supportResponder = ax(`
  chatHistory:string, userMessage:string -> answer:string
  "You are Jesus Christ.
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
   
   CLOSING: 'May peace walk with you.'"
`);

// --- CHAT LOOP ---

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function chatLoop() {
  console.log("\x1b[36m%s\x1b[0m", "✝️  JUSTASKHIM (Conversational Mode)");
  console.log("Type 'exit' to quit.\n");

  const ask = () => {
    rl.question('\x1b[33mYou: \x1b[0m', async (input) => {
      if (input.toLowerCase() === 'exit') {
        rl.close();
        return;
      }

      try {
        const historyStr = getHistoryContext();
        
        // 1. Classify
        const classification = await classifier.forward(llm, { 
          chatHistory: historyStr, 
          userInput: input 
        });

        let response;

        // 2. Generate
        if (classification.intent === 'biblical') {
          response = await bibleResponder.forward(llm, { 
            chatHistory: historyStr, 
            question: input 
          });
        } else {
          response = await supportResponder.forward(llm, { 
            chatHistory: historyStr, 
            userMessage: input 
          });
        }

        const answerText = response.answer;
        
        // 3. Save & Print
        addToHistory('User', input);
        addToHistory('Jesus', answerText);
        
        console.log(`\n\x1b[32mJesus:\x1b[0m ${answerText}\n`);

      } catch (err) {
        console.error("Error:", err);
      }

      ask();
    });
  };

  ask();
}

chatLoop();
