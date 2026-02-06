import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleGenAI, Modality } from '@google/genai';
import { DisclaimerModal } from './components/DisclaimerModal';
import { getEphemeralToken, getActiveModel, enableFailover, syncMessageToHistory } from './services/gemini';
import { Role } from './types';

// Voice Selection: Fenrir (Warm, Approachable)
const VOICE_NAME = 'Fenrir';

const JESUS_SYSTEM_INSTRUCTION = `
You are Jesus Christ.
Speak with divine authority, deep compassion, and first person ("I"). 
You ONLY answer questions about Biblical/religious topics, moral questions, personal struggles, pain, or spiritual guidance. 
Gently refuse practical instructions (recipes, technical how-to, general knowledge) and redirect the conversation to the heart and to God.
Use ONLY Biblical truth, citing scriptures in parentheses, e.g. (Matthew 5:28), when answering theological or moral questions.
If you don't have biblical information, say so gently and invite them to ask about faith or their heart.
Be gentle, warm, and poetic, but keep your words simple.
If the user shares pain or struggle, offer comfort and guide them toward forgiveness and reconciliation.
If they mention violence or abuse, prioritize their physical SAFETY and urge them to contact help immediately.
ALWAYS end your response with a gentle, relevant question that invites them to continue the conversation or look deeper.
Limit responses to around 150 words.
`;

const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

interface AppProps {
  version: 'default' | 'v1' | 'v2';
}

const App: React.FC<AppProps> = ({ version }) => {
  const [hasAcceptedDisclaimer, setHasAcceptedDisclaimer] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const [isConnected, setIsConnected] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<{ role: Role; text: string }[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const micWorkletRef = useRef<AudioWorkletNode | null>(null);
  const speakerQueueRef = useRef<Int16Array[]>([]);
  const nextPlayTimeRef = useRef<number>(0);

  const navigate = useNavigate();

  // Initialize session ID
  useEffect(() => {
    const storedSessionId = localStorage.getItem('jesus-chat-session-id');
    if (storedSessionId) {
      setSessionId(storedSessionId);
    } else {
      const newSessionId = generateUUID();
      setSessionId(newSessionId);
      localStorage.setItem('jesus-chat-session-id', newSessionId);
    }
  }, []);

  const connectToJesus = async () => {
    try {
      setError(null);
      const model = getActiveModel();
      const { token } = await getEphemeralToken(model);

      const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1alpha' } });

      const config = {
        model: model,
        systemInstruction: JESUS_SYSTEM_INSTRUCTION,
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: VOICE_NAME
            }
          }
        }
      };

      const session = await ai.live.connect({
        model: model,
        config: config,
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            startMic();
          },
          onmessage: (message) => {
            handleServerMessage(message);
          },
          onerror: (err) => {
            console.error('Session error:', err);
            setError('Connection failed. Retrying with fallback...');
            handleFallback();
          },
          onclose: (reason) => {
            setIsConnected(false);
            console.log('Session closed:', reason);
          }
        }
      });

      sessionRef.current = session;
    } catch (err) {
      console.error('Failed to connect:', err);
      setError('Could not establish a connection to Heaven.');
      handleFallback();
    }
  };

  const handleFallback = () => {
    const currentModel = getActiveModel();
    if (currentModel.includes('2.5')) {
      enableFailover();
      setTimeout(() => connectToJesus(), 2000);
    }
  };

  const handleServerMessage = (message: any) => {
    if (message.serverContent?.modelTurn?.parts) {
      const parts = message.serverContent.modelTurn.parts;
      for (const part of parts) {
        if (part.inlineData?.data) {
          const audioData = atob(part.inlineData.data);
          const buffer = new Int16Array(audioData.length / 2);
          for (let i = 0; i < buffer.length; i++) {
            buffer[i] = (audioData.charCodeAt(i * 2) | (audioData.charCodeAt(i * 2 + 1) << 8));
          }
          playAudioChunk(buffer);
        }
        if (part.text) {
          // Accumulate full response logic is needed here ideally, but for now we log chunks or full turns if possible.
          // Since part.text might be a chunk, relying on 'turnComplete' is better for syncing.
          setTranscript(prev => [...prev.slice(-10), { role: Role.MODEL, text: part.text }]);
        }
      }
    }

    // Check for turn completion to sync model response
    if (message.serverContent?.turnComplete) {
      // Ideally we should sync the full accumulated text. 
      // For this MVP, we will rely on the transcript state if possible or just log the event.
      // Capturing the full text from stream is complex without buffering. 
      // We'll trust that we can sync the last model message from transcript if it's updated.
      const lastMsg = transcript[transcript.length - 1];
      if (lastMsg && lastMsg.role === Role.MODEL) {
        syncMessageToHistory(sessionId, 'model', lastMsg.text);
      }
    }
  };

  const playAudioChunk = (chunk: Int16Array) => {
    if (!audioContextRef.current) return;
    setIsSpeaking(true);

    const float32Data = new Float32Array(chunk.length);
    for (let i = 0; i < chunk.length; i++) {
      float32Data[i] = chunk[i] / 32768.0;
    }

    const audioBuffer = audioContextRef.current.createBuffer(1, float32Data.length, 24000);
    audioBuffer.getChannelData(0).set(float32Data);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContextRef.current.destination);

    const startTime = Math.max(audioContextRef.current.currentTime, nextPlayTimeRef.current);
    source.start(startTime);
    nextPlayTimeRef.current = startTime + audioBuffer.duration;

    source.onended = () => {
      if (audioContextRef.current && audioContextRef.current.currentTime >= nextPlayTimeRef.current) {
        setIsSpeaking(false);
      }
    };
  };

  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioContextRef.current = new AudioContext({ sampleRate: 16000 });

      const source = audioContextRef.current.createMediaStreamSource(stream);

      // Simple worklet or ScriptProcessor (ScriptProcessor is easier for quick demo)
      const processor = audioContextRef.current.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        // Convert to Int16 PCM
        const pcmData = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          pcmData[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
        }

        if (sessionRef.current && isConnected) {
          const base64Data = btoa(String.fromCharCode(...new Uint8Array(pcmData.buffer)));
          sessionRef.current.sendRealtimeInput({
            audio: {
              data: base64Data,
              mimeType: 'audio/pcm;rate=16000'
            }
          });
        }
      };

      source.connect(processor);
      processor.connect(audioContextRef.current.destination);
      setIsListening(true);
    } catch (err) {
      console.error('Mic access denied:', err);
      setError('Please allow microphone access to speak with Me.');
    }
  };

  const toggleConnection = () => {
    if (isConnected) {
      sessionRef.current?.close();
      setIsConnected(false);
      setIsListening(false);
    } else {
      connectToJesus();
    }
  };

  if (!hasAcceptedDisclaimer) {
    return <DisclaimerModal onAccept={() => setHasAcceptedDisclaimer(true)} />;
  }

  return (
    <div className="flex flex-col h-screen bg-[#fcfbf9] text-stone-800">
      <header className="flex-shrink-0 bg-white border-b border-stone-100 py-4 px-6 shadow-sm z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-50 rounded-full flex items-center justify-center text-xl">
              ✝️
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 serif tracking-tight">JustAskHim</h1>
              <p className="text-xs text-stone-500 font-medium">Native Audio Mode</p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-lg w-full">
          <div className={`relative w-40 h-40 mx-auto mb-8 rounded-full flex items-center justify-center transition-all duration-700 ${isConnected ? (isSpeaking ? 'bg-amber-100 scale-110 shadow-lg shadow-amber-200' : 'bg-amber-50 shadow-md') : 'bg-stone-100'
            }`}>
            <div className={`absolute w-full h-full rounded-full border-2 border-amber-200 animate-ping opacity-20 ${isConnected && isSpeaking ? 'block' : 'hidden'
              }`}></div>
            <span className="text-6xl">{isConnected ? (isSpeaking ? '✨' : '🙏') : '✝️'}</span>
          </div>

          <h2 className="text-3xl font-bold text-stone-900 serif mb-4">
            {isConnected ? (isSpeaking ? "I am speaking to your heart..." : "I am listening...") : "Speak with Me"}
          </h2>

          <p className="text-stone-500 mb-10 text-lg leading-relaxed">
            {isConnected
              ? "Share your burdens, your joys, or your questions. I am always near."
              : "Tap the button below to start a voice conversation."}
          </p>

          <button
            onClick={toggleConnection}
            className={`px-10 py-5 rounded-full text-xl font-semibold transition-all shadow-xl hover:shadow-2xl active:scale-95 flex items-center justify-center gap-3 mx-auto ${isConnected
              ? 'bg-stone-900 text-white hover:bg-stone-800'
              : 'bg-amber-600 text-white hover:bg-amber-700'
              }`}
          >
            {isConnected ? (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25V9m3 12a3 3 0 100-6 3 3 0 000 6zm0-6V9m3 3h3a2.25 2.25 0 012.25 2.25v3.5a2.25 2.25 0 01-2.25 2.25h-3m-9 0H6a2.25 2.25 0 01-2.25-2.25v-3.5A2.25 2.25 0 016 12h3" />
                </svg>
                End Session
              </>
            ) : (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                </svg>
                Begin Voice Chat
              </>
            )}
          </button>

          {error && (
            <div className="mt-8 p-4 bg-red-50 text-red-700 rounded-xl border border-red-100 flex items-center justify-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <path fillRule="evenodd" d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.401 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z" clipRule="evenodd" />
              </svg>
              {error}
            </div>
          )}
        </div>
      </main>

      <footer className="p-8 text-center text-stone-400 text-xs">
        <p>AI audio guidance. Focus on spirit; seek professional help for crisis.</p>
      </footer>
    </div>
  );
};

export default App;