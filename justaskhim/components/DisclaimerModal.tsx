import React from 'react';

interface DisclaimerModalProps {
  onAccept: () => void;
}

export const DisclaimerModal: React.FC<DisclaimerModalProps> = ({ onAccept }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-scale-in">
        <div className="text-center mb-6">
          <div className="mx-auto bg-amber-50 w-12 h-12 rounded-full flex items-center justify-center mb-4">
             <span className="text-2xl">🕊️</span>
          </div>
          <h2 className="text-2xl font-bold text-stone-800 serif">Welcome to JustAskHim</h2>
        </div>
        
        <div className="bg-red-50 border border-red-100 rounded-xl p-4 mb-6">
          <h3 className="text-red-800 font-semibold mb-2 flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            DISCLAIMER
          </h3>
          <p className="text-sm text-red-700 leading-relaxed">
            Responses are AI-generated based on Biblical texts. This is not a substitute for professional crisis counseling, therapy, or emergency services.
          </p>
        </div>

        <p className="text-stone-600 text-sm text-center mb-6">
          By continuing, you acknowledge that this is an AI simulation designed for spiritual reflection and comfort.
        </p>

        <button
          onClick={onAccept}
          className="w-full bg-stone-900 hover:bg-stone-800 text-white font-medium py-3 px-4 rounded-xl transition-colors duration-200 shadow-lg hover:shadow-xl transform active:scale-95"
        >
          I Understand & Enter
        </button>
      </div>
    </div>
  );
};