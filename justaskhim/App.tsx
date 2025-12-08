import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChatBubble } from './components/ChatBubble';
import { DisclaimerModal } from './components/DisclaimerModal';
import { sendMessageToJesus, clearConversationHistory } from './services/gemini';
import { Message, Role } from './types';

// Generate UUID v4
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [hasAcceptedDisclaimer, setHasAcceptedDisclaimer] = useState(false);
  const [sessionId, setSessionId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Initialize session ID on mount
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

  // Clear messages when version changes (different API behavior)
  useEffect(() => {
    setMessages([]);
  }, [version]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();

    if (!input.trim() || isLoading || !sessionId) return;

    const userText = input.trim();
    setInput('');
    setError(null);

    const newMessage: Message = {
      id: `${sessionId}-${Date.now()}-user`,
      role: Role.USER,
      text: userText,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, newMessage]);
    setIsLoading(true);

    try {
      // API call with session ID and version
      const response = await sendMessageToJesus(userText, sessionId, messages, version);

      const botMessage: Message = {
        id: `${sessionId}-${Date.now()}-model`,
        role: Role.MODEL,
        text: response.text,
        timestamp: response.timestamp,
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch (error) {
      console.error("Failed to send message", error);
      setError(error instanceof Error ? error.message : 'Failed to send message');

      // Show error message in chat
      const errorMessage: Message = {
        id: `${sessionId}-${Date.now()}-error`,
        role: Role.MODEL,
        text: error instanceof Error ? error.message : 'Peace be with you. I am having trouble connecting at this moment. Please try again.',
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (!hasAcceptedDisclaimer) {
    return <DisclaimerModal onAccept={() => setHasAcceptedDisclaimer(true)} />;
  }

  return (
    <div className="flex flex-col h-screen bg-[#fcfbf9] text-stone-800">
      {/* Header */}
      <header className="flex-shrink-0 bg-white border-b border-stone-100 py-4 px-6 shadow-sm z-10 sticky top-0">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-50 rounded-full flex items-center justify-center text-xl">
              ✝️
            </div>
            <div>
              <h1 className="text-xl font-bold text-stone-900 serif tracking-tight">JustAskHim</h1>
              <p className="text-xs text-stone-500 font-medium">
                Conversational Mode {version === 'v1' && <span className="text-amber-600">(V1)</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Version Selector */}
            <div className="flex items-center gap-2">
              <label htmlFor="version-select" className="text-xs text-stone-500 font-medium sr-only">
                API Version
              </label>
              <select
                id="version-select"
                value={version}
                onChange={(e) => {
                  const newVersion = e.target.value;
                  // Navigate to the version route
                  if (newVersion === 'v1') {
                    navigate('/v1');
                  } else {
                    navigate('/');
                  }
                }}
                className="text-xs text-stone-700 bg-stone-50 border border-stone-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-300 transition-all cursor-pointer"
                title="Select API Version"
                aria-label="Select API Version"
              >
                <option value="default">Default</option>
                <option value="v1">V1</option>
              </select>
            </div>
            <button
              onClick={async () => {
                if (window.confirm("Clear conversation history?")) {
                  try {
                    // Clear server-side history
                    await clearConversationHistory(sessionId);

                    // Clear local messages
                    setMessages([]);

                    // Create new session
                    const newSessionId = generateUUID();
                    setSessionId(newSessionId);
                    localStorage.setItem('jesus-chat-session-id', newSessionId);
                  } catch (error) {
                    console.error('Failed to clear history:', error);
                    // Still clear local messages even if server clear fails
                    setMessages([]);
                  }
                }
              }}
              className="text-stone-400 hover:text-red-500 transition-colors p-2"
              title="Clear Chat"
              aria-label="Clear Chat"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 scroll-smooth">
        <div className="max-w-4xl mx-auto min-h-full flex flex-col justify-end">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 opacity-60">
              <div className="w-20 h-20 bg-stone-100 rounded-full flex items-center justify-center text-4xl mb-6">
                ✨
              </div>
              <h2 className="text-2xl font-semibold text-stone-800 mb-2 serif">How may I comfort your spirit today?</h2>
              <p className="text-stone-500 max-w-md">
                Ask about scripture, share your burdens, or simply seek peace. I am here to listen.
              </p>
            </div>
          ) : (
            <div className="flex flex-col pt-4">
              {messages.map((msg) => (
                <ChatBubble key={msg.id} message={msg} />
              ))}

              {isLoading && (
                <div className="flex justify-start mb-6 w-full animate-pulse">
                  <div className="flex flex-row items-end gap-2">
                    <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center">
                      <span className="text-sm">✝️</span>
                    </div>
                    <div className="bg-white border border-stone-100 px-5 py-4 rounded-2xl rounded-bl-none shadow-sm">
                      <div className="flex space-x-2">
                        <div className="w-2 h-2 bg-stone-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                        <div className="w-2 h-2 bg-stone-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                        <div className="w-2 h-2 bg-stone-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* Input Area */}
      <footer className="bg-white border-t border-stone-100 p-4 md:p-6 sticky bottom-0 z-10">
        <div className="max-w-4xl mx-auto">
          <div className="relative flex items-end gap-2 bg-stone-50 border border-stone-200 rounded-2xl p-2 shadow-sm focus-within:ring-2 focus-within:ring-indigo-100 focus-within:border-indigo-300 transition-all">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message..."
              className="w-full bg-transparent border-none focus:ring-0 resize-none max-h-32 py-3 px-3 text-stone-800 placeholder-stone-400 scrollbar-hide"
              rows={1}
              style={{ minHeight: '44px' }}
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={!input.trim() || isLoading}
              className={`p-2.5 rounded-xl flex-shrink-0 transition-all duration-200 ${!input.trim() || isLoading
                ? 'bg-stone-200 text-stone-400 cursor-not-allowed'
                : 'bg-stone-900 text-white hover:bg-stone-800 shadow-md'
                }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
              </svg>
            </button>
          </div>
          <div className="text-center mt-3">
            <p className="text-[10px] text-stone-400">
              AI responses are for guidance only. Prioritize safety and professional help for crises.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;