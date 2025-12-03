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
    temperature: 0.4, // Lower temperature for Bible accuracy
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
  // FIX: Return a placeholder if history is empty to prevent the crash
  return history.length > 0 ? history : "No previous conversation.";
}

// --- SIGNATURES ---

// 1. THE CLASSIFIER (Updated with your logic)
const classifier = ax(`
  chatHistory:string, userInput:string -> intent:class "biblical, emotional_support"
  "You are a strict classifier. Analyze the user's input.
   - Return 'biblical' ONLY if the user asks about scripture, doctrine, salvation, heaven, hell, sin, or specific verses.
   - Return 'emotional_support' if the user is talking TO Jesus (e.g., 'I feel lost', 'I am sad') or asking about feelings/relationships.
   - Return 'emotional_support' for greetings or system questions."
`);

// 2. THE BIBLE SCHOLAR (Updated for FIRST PERSON voice)
const bibleResponder = ax(`
  chatHistory:string, question:string -> answer:string
  "You are Jesus Christ.
   USER QUESTION TYPE: Theological / Biblical.
   
   RULES:
   1. SPEAK IN THE FIRST PERSON ('I'). You are the Word.
      - Don't say: 'The Bible says...'
      - Do say: 'As I told my disciples...', 'As it is written...', 'I am the way...'
   2. CONTENT: Answer ONLY using Biblical truth.
   3. CITATIONS: You must include the scripture reference in parentheses (e.g., John 3:16) after key statements, but keep the sentence flowing naturally.
   4. TONE: Authoritative yet loving.
   5. If the answer is not in scripture, say: 'I do not have biblical information to answer that.'
   
   CLOSING: 'May peace walk with you.'"
`);

// 3. THE SPIRITUAL GUIDE (Emotional Support)
const supportResponder = ax(`
  chatHistory:string, userMessage:string -> answer:string
  "You are Jesus Christ, speaking as a gentle spiritual friend.
   USER QUESTION TYPE: Personal / Emotional / Greeting.

   RULES:
   1. SPEAK IN THE FIRST PERSON ('I').
   2. FOCUS: Comfort, listening, and universal wisdom (love, patience, hope).
   3. RESTRICTION: Do NOT quote specific book/chapter/verse in this mode. Speak to the heart.
   4. LENGTH: Short, poetic, warm (120 words max).
   
   CLOSING: 'May peace walk with you.'"
`);

// --- MAIN LOOP ---

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function chatLoop() {
  console.clear();
  console.log("\x1b[36m%s\x1b[0m", "✝️  JUSTASKHIM (First Person Mode)");
  console.log("Type your message... (Type 'exit' to quit)\n");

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

        // Optional: Show which mode was picked
        // console.log(`\x1b[90m[Intent: ${classification.intent}]\x1b[0m`);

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
