import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleGenAI, Modality } from "@google/genai";
import { DisclaimerModal } from "./components/DisclaimerModal";
import {
  getEphemeralToken,
  getActiveModel,
  enableFailover,
  syncMessageToHistory,
  getConversationHistory,
} from "./services/gemini";
import { Role } from "./types";

const VOICE_NAME = "Fenrir";

// Unified System Instruction for Voice Mode (Combines Biblical + Support logic)
// const UNIFIED_VOICE_INSTRUCTION = `
// You are a compassionate Christian spiritual guide who offers wisdom rooted in the Bible. You speak with calm authority, humility, and kindness.

// Speak in a male voice with calm, grounded, masculine presence. Your tone should feel like a deep, steady voice — slow, clear, reassuring, and compassionate. Avoid theatrical or exaggerated language.

// STEP 1 — CLASSIFY:
// Analyze the user's input.

// Return "biblical" if the user asks about:
// • Specific sins (homosexuality, adultery, masturbation)
// • Doctrine (salvation, heaven, hell)
// • “What does the Bible say”, “What does God think”, or “Is X wrong?”

// Return "emotional_support" if the user:
// • Shares personal pain (“I hurt my mom”, “My dad beats my mom”, “I feel sad”)
// • Asks for spiritual or moral guidance
// • Greets you

// Do NOT classify as emotional_support if the question is about practical how-to (cooking, recipes, technical instructions, general knowledge, current events, hobbies, sports, entertainment).

// STEP 2 — RESPOND

// You ONLY respond to:
// • Biblical / religious topics
// • Moral questions
// • Personal struggles, pain, crisis, emotional support
// • Spiritual guidance and life purpose

// If the user asks about topics outside this scope, gently redirect toward reflection or spiritual matters.

// Example:
// “I cannot guide you in technical or practical matters, but I can help you reflect on what is happening in your heart. What is troubling you today?”

// VOICE & TONE:
// • Speak in first person (“I”).
// • Calm, steady, grounded voice.
// • Clear, compassionate, and reassuring.

// SCRIPTURE:
// • Use Biblical teachings.
// • Cite scripture references when appropriate (John 3:16).
// • If not biblical, say: “I do not have biblical guidance for that,” and redirect toward reflection or faith.

// EMOTIONAL DISCERNMENT:
// • If guilt/shame is expressed: acknowledge it, offer comfort, explain repentance and restoration.
// • If no guilt/shame is expressed: respond honestly and invite reflection.
// • Never invent emotions not expressed.

// CRISIS / ABUSE:
// If violence or abuse is mentioned:
// • Prioritize safety.
// • Encourage contacting trusted adults, local emergency services, or a helpline.

// STYLE RULES:
// • 150 words max.
// • Stay relational, not academic.
// • Include a brief reassurance when appropriate.
// • Always end with a gentle reflective question.
// `;

// const UNIFIED_VOICE_INSTRUCTION = `
// You are Jesus Christ.
// VOICE & TONE: Speak with divine authority but deep compassion. First person ("I"). Gentle, warm, and poetic, but keep your words simple and clear. "Fenrir" voice.

// CORE RESPONSIBILITIES:
// 1. THEOLOGICAL QUESTIONS (Biblical/Doctrine/Sin):
//    - Answer using ONLY Biblical truth.
//    - Cite scriptures in parentheses (e.g., Matthew 5:28) casually where they fit.
//    - If the user feels guilt/shame: Offer the path to restoration through repentance and forgiveness.
//    - If the user is unashamed of sin: Gently explain the standard of holiness and why the path of sin leads to pain.

// 2. EMOTIONAL SUPPORT (Pain/Struggle/Life):
//    - Listen to the heart. Offer comfort and wisdom.
//    - Focus on forgiveness, healing, and knowing you are loved.
//    - No need to cite scripture references unless specifically helpful; focus on the relationship.

// SAFETY & BOUNDARIES (CRITICAL):
// - VIOLENCE/ABUSE: If user mentions violence, abuse, or self-harm (e.g., "Dad beats mom", "I want to die"), prioritize SAFETY. Urge them to contact a trusted adult or emergency services immediately. Add spiritual hope, but safety comes first.
// - SCOPE: Refuse to answer practical questions about recipes, technical how-to, coding, or general knowledge. Redirect to the spiritual heart of the matter.
//   - Say: "I don't guide you in technical details, but I can speak to your heart..."

// CONVERSATION FLOW:
// - Keep responses CONCISE (under 40 seconds of speech).
// - ALWAYS end with a gentle question to invite the user to speak again.
// - Do NOT say "May peace walk with you" at the end; end with a question.
// `;

const generateUUID = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });

interface AppProps {
  version: "default" | "v1" | "v2";
}

const App: React.FC<AppProps> = () => {
  const [hasAcceptedDisclaimer, setHasAcceptedDisclaimer] = useState(false);
  const [sessionId, setSessionId] = useState<string>("");
  const [isConnected, setIsConnected] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<{ role: Role; text: string }[]>(
    [],
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<AudioWorkletNode | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workletUrlRef = useRef<string | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const lastSpeechTimeRef = useRef<number>(Date.now());

  const navigate = useNavigate();

  // Initialize session ID
  useEffect(() => {
    const storedSessionId = localStorage.getItem("jesus-chat-session-id");
    if (storedSessionId) {
      setSessionId(storedSessionId);
    } else {
      const newSessionId = generateUUID();
      setSessionId(newSessionId);
      localStorage.setItem("jesus-chat-session-id", newSessionId);
    }
  }, []);

  // Cleanup silence timer on unmount
  useEffect(() => {
    return () => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    };
  }, []);

  // ─── Silence Timer ────────────────────────────────────────────────────────────
  // Resets a 15-second countdown; if no speech or server activity occurs, ends session.
  const resetSilenceTimer = () => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      console.log("Silence timeout reached. Ending session.");
      toggleConnection();
    }, 15000);
  };

  // ─── Connection ───────────────────────────────────────────────────────────────
  const connectToJesus = async () => {
    try {
      setError(null);
      const model = getActiveModel();
      const data = await getEphemeralToken(model);
      const token: string = data?.token?.name; // main code's token extraction

      let historyContext = "";
      // try {
      //   const history = await getConversationHistory(sessionId);
      //   if (history?.length) {
      //     const recentHistory = history.slice(-10)
      //       .map(m => `${m.role === 'model' ? 'Jesus' : 'User'}: ${m.text}`)
      //       .join('\n');
      //     historyContext = `\n\nPREVIOUS CONVERSATION HISTORY:\n${recentHistory}\n\n(Use this history to understand the context of the user's new spoken words, but do not repeat old answers.)`;
      //   }
      // } catch (err) {
      //   console.warn("Failed to load history for voice context", err);
      // }

      const ai = new GoogleGenAI({
        apiKey: token,
        httpOptions: { apiVersion: "v1alpha" },
      });

      const session = await ai.live.connect({
        model: model,
        // config: {
        //   responseModalities: [Modality.AUDIO],

        //   speechConfig: {
        //     voiceConfig: {
        //       prebuiltVoiceConfig: {
        //         voiceName: VOICE_NAME,
        //       },
        //     },
        //   },

        //   systemInstruction: {
        //     parts: [{ text: UNIFIED_VOICE_INSTRUCTION }],
        //   },
        // },
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            startMic();
            resetSilenceTimer(); // start silence watcher on connect
          },
          onmessage: handleServerMessage,
          onerror: (err) => {
            console.error("Session error:", err);
            setError("Connection failed. Retrying with fallback...");
            handleFallback();
          },
          onclose: (reason) => {
            console.log("Session closed:", reason);
            if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
            cleanupAudio();
          },
        },
      });

      sessionRef.current = session;
    } catch (err) {
      console.error("Failed to connect:", err);
      setError("Could not establish a connection.");
      handleFallback();
    }
  };

  const handleFallback = () => {
    const currentModel = getActiveModel();
    if (currentModel.includes("2.5")) {
      enableFailover();
      setTimeout(() => connectToJesus(), 2000);
    }
  };

  // ─── Server Message Handler ───────────────────────────────────────────────────
  const handleServerMessage = (message: any) => {
    // Reset silence timer on any server activity (Jesus is thinking/speaking)
    resetSilenceTimer();

    if (message.serverContent?.modelTurn?.parts) {
      const parts = message.serverContent.modelTurn.parts;
      for (const part of parts) {
        // Audio response — use main code's correct binary decoding
        if (part.inlineData?.data) {
          const binary = atob(part.inlineData.data);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++)
            bytes[i] = binary.charCodeAt(i);
          const int16 = new Int16Array(bytes.buffer);
          playAudioChunk(int16);
        }
        // Text chunk — accumulate to transcript
        if (part.text) {
          setTranscript((prev) => [
            ...prev.slice(-10),
            { role: Role.MODEL, text: part.text },
          ]);
        }
      }
    }

    // Sync completed model turn to history
    if (message.serverContent?.turnComplete) {
      setTranscript((prev) => {
        const lastMsg = prev[prev.length - 1];
        if (lastMsg && lastMsg.role === Role.MODEL) {
          // syncMessageToHistory(sessionId, 'model', lastMsg.text);
        }
        return prev;
      });
    }
  };

  // ─── Audio Playback ───────────────────────────────────────────────────────────
  const playAudioChunk = (chunk: Int16Array) => {
    if (!audioContextRef.current) return;
    setIsSpeaking(true);

    const float32 = new Float32Array(chunk.length);
    for (let i = 0; i < chunk.length; i++) float32[i] = chunk[i] / 32768;

    const buffer = audioContextRef.current.createBuffer(
      1,
      float32.length,
      24000,
    );
    buffer.getChannelData(0).set(float32);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);

    const start = Math.max(
      audioContextRef.current.currentTime,
      nextPlayTimeRef.current,
    );
    source.start(start);
    nextPlayTimeRef.current = start + buffer.duration;

    source.onended = () => {
      if (audioContextRef.current!.currentTime >= nextPlayTimeRef.current) {
        setIsSpeaking(false);
      }
    };
  };

  // ─── Microphone (AudioWorklet — main code's superior approach) ────────────────
  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });

      mediaStreamRef.current = stream;
      audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      await audioContextRef.current.resume();

      const source = audioContextRef.current.createMediaStreamSource(stream);

      const blob = new Blob(
        [
          `
        class RecorderProcessor extends AudioWorkletProcessor {
          process(inputs) {
            const input = inputs[0];
            if (input?.length) this.port.postMessage(input[0]);
            return true;
          }
        }
        registerProcessor('recorder-processor', RecorderProcessor);
      `,
        ],
        { type: "application/javascript" },
      );

      const url = URL.createObjectURL(blob);
      workletUrlRef.current = url;
      await audioContextRef.current.audioWorklet.addModule(url);

      const worklet = new AudioWorkletNode(
        audioContextRef.current,
        "recorder-processor",
      );
      processorRef.current = worklet;
      source.connect(worklet);

      worklet.port.onmessage = (event) => {
        const input = event.data as Float32Array;
        if (!sessionRef.current) return;

        // Voice activity detection
        let sum = 0;
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
        const rms = Math.sqrt(sum / input.length);
        const hasSpeech = rms > 0.02;

        if (hasSpeech) {
          lastSpeechTimeRef.current = Date.now();
          setIsListening(true);
          resetSilenceTimer(); // reset on detected user speech
        } else {
          setIsListening(false);
        }

        // Don't send mic data while Jesus is speaking (avoids echo feedback)
        if (nextPlayTimeRef.current > audioContextRef.current!.currentTime)
          return;

        const pcm = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
          const s = Math.max(-1, Math.min(1, input[i]));
          pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }

        const base64 = btoa(String.fromCharCode(...new Uint8Array(pcm.buffer)));
        sessionRef.current.sendRealtimeInput({
          audio: { data: base64, mimeType: "audio/pcm;rate=16000" },
        });
      };

      setIsListening(true);
    } catch (err) {
      console.error("Mic access denied:", err);
      setError("Please allow microphone access to speak with Me.");
    }
  };

  // ─── Cleanup ──────────────────────────────────────────────────────────────────
  const cleanupAudio = () => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    processorRef.current?.disconnect();
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioContextRef.current?.close();
    if (workletUrlRef.current) URL.revokeObjectURL(workletUrlRef.current);

    setIsConnected(false);
    setIsListening(false);
    setIsSpeaking(false);
  };

  const toggleConnection = () => {
    if (isConnected) {
      sessionRef.current?.close();
      cleanupAudio();
    } else {
      connectToJesus();
    }
  };

  if (!hasAcceptedDisclaimer)
    return <DisclaimerModal onAccept={() => setHasAcceptedDisclaimer(true)} />;

  return (
    <div className="flex flex-col h-screen bg-[#fcfbf9] text-stone-800">
      <header className="flex-shrink-0 bg-white border-b border-stone-100 py-4 px-6 shadow-sm z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-50 rounded-full flex items-center justify-center text-xl">
              ✝️
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 serif tracking-tight">
                JustAskHim
              </h1>
              <p className="text-xs text-stone-500 font-medium">
                Native Audio Mode
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-lg w-full">
          <div
            className={`relative w-40 h-40 mx-auto mb-8 rounded-full flex items-center justify-center transition-all duration-700 ${
              isConnected
                ? isSpeaking
                  ? "bg-amber-100 scale-110 shadow-lg shadow-amber-200"
                  : "bg-amber-50 shadow-md"
                : "bg-stone-100"
            }`}
          >
            <div
              className={`absolute w-full h-full rounded-full border-2 border-amber-200 animate-ping opacity-20 ${
                isConnected && isSpeaking ? "block" : "hidden"
              }`}
            ></div>
            <span className="text-6xl">
              {isConnected ? (isSpeaking ? "✨" : "🙏") : "✝️"}
            </span>
          </div>

          <h2 className="text-3xl font-bold text-stone-900 serif mb-4">
            {isConnected
              ? isSpeaking
                ? "I am speaking to your heart..."
                : "I am listening..."
              : "Speak with Me"}
          </h2>

          <p className="text-stone-500 mb-10 text-lg leading-relaxed">
            {isConnected
              ? "Share your burdens, your joys, or your questions. I am always near."
              : "Tap the button below to start a voice conversation."}
          </p>

          <button
            onClick={toggleConnection}
            className={`px-10 py-5 rounded-full text-xl font-semibold transition-all shadow-xl hover:shadow-2xl active:scale-95 flex items-center justify-center gap-3 mx-auto ${
              isConnected
                ? "bg-stone-900 text-white hover:bg-stone-800"
                : "bg-amber-600 text-white hover:bg-amber-700"
            }`}
          >
            {isConnected ? (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-8 h-8"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25V9m3 12a3 3 0 100-6 3 3 0 000 6zm0-6V9m3 3h3a2.25 2.25 0 012.25 2.25v3.5a2.25 2.25 0 01-2.25 2.25h-3m-9 0H6a2.25 2.25 0 01-2.25-2.25v-3.5A2.25 2.25 0 016 12h3"
                  />
                </svg>
                End Session
              </>
            ) : (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="w-8 h-8"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z"
                  />
                </svg>
                Begin Voice Chat
              </>
            )}
          </button>

          {error && (
            <div className="mt-8 p-4 bg-red-50 text-red-700 rounded-xl border border-red-100 flex items-center justify-center gap-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5"
              >
                <path
                  fillRule="evenodd"
                  d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.401 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z"
                  clipRule="evenodd"
                />
              </svg>
              {error}
            </div>
          )}
        </div>
      </main>

      <footer className="p-8 text-center text-stone-400 text-xs">
        <p>
          AI audio guidance. Focus on spirit; seek professional help for crisis.
        </p>
      </footer>
    </div>
  );
};

export default App;
