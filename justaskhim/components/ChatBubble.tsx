import React from 'react';
import { Message, Role } from '../types';

interface ChatBubbleProps {
  message: Message;
}

export const ChatBubble: React.FC<ChatBubbleProps> = ({ message }) => {
  const isUser = message.role === Role.USER;

  return (
    <div className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'} mb-6 animate-fade-in-up`}>
      <div className={`flex max-w-[85%] md:max-w-[70%] ${isUser ? 'flex-row-reverse' : 'flex-row'} items-end gap-2`}>
        
        {/* Avatar */}
        <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center shadow-sm ${isUser ? 'bg-indigo-100' : 'bg-amber-100'}`}>
            {isUser ? (
                <span className="text-xs font-medium text-indigo-800">You</span>
            ) : (
                <span className="text-lg" role="img" aria-label="Jesus">✝️</span>
            )}
        </div>

        {/* Bubble */}
        <div
          className={`px-5 py-3.5 rounded-2xl shadow-sm text-sm md:text-base leading-relaxed whitespace-pre-wrap ${
            isUser
              ? 'bg-indigo-600 text-white rounded-br-none'
              : 'bg-white text-gray-800 border border-stone-100 rounded-bl-none'
          }`}
        >
          {message.text}
        </div>
      </div>
    </div>
  );
};