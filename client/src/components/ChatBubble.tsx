import React, { useState } from 'react';
import { useAudioPlayer } from '../hooks/useAudioPlayer';

export interface ChatMessage {
  id: string;
  sender: 'interviewer' | 'candidate' | 'user';
  textEn: string;
  textVi: string;
  feedbackEn?: string;
  feedbackVi?: string;
  audioData?: string | null;
  audioMimeType?: string | null;
  timestamp: number;
}

interface Props {
  message: ChatMessage;
  isSpeaking: boolean;
  hideText?: boolean;
}

const ChatBubble: React.FC<Props> = ({ message, isSpeaking, hideText }) => {
  const [showTranslation, setShowTranslation] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [isPlayingLocal, setIsPlayingLocal] = useState(false);
  const { playAudio, stopAudio } = useAudioPlayer();

  console.log("ChatBubble render:", message);

  const normalizedSender = (message.sender || '').toLowerCase();
  
  const senderLabel: Record<string, string> = {
    interviewer: '👔 Interviewer',
    candidate: '👤 Candidate',
    user: '🎤 You',
  };

  return (
    <div className={`chat-bubble ${normalizedSender}`}>
      <div className="bubble-sender">
        {senderLabel[normalizedSender] || '👤 Unknown'}
        {isSpeaking && (
          <span className="speaking-indicator">
            <span></span><span></span><span></span>
          </span>
        )}
      </div>

      <div className="bubble-text" style={{ position: 'relative' }}>
        <div 
          style={hideText && normalizedSender !== 'user' && !isRevealed ? {
            filter: 'blur(6px)',
            opacity: 0.5,
            userSelect: 'none',
            transition: 'all 0.3s ease'
          } : {}}
        >
          {message.textEn}
        </div>
        
        {hideText && normalizedSender !== 'user' && !isRevealed && (
          <div 
            style={{ 
              position: 'absolute', 
              inset: 0, 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              cursor: 'pointer',
              zIndex: 1
            }}
            onClick={() => setIsRevealed(true)}
            title="Nhấn để xem text"
          >
            <span style={{ 
              background: 'var(--bg-card)', 
              padding: '6px 12px', 
              borderRadius: '20px', 
              fontSize: 'var(--font-size-sm)',
              border: '1px solid var(--border-subtle)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
            }}>
              👁️ Hiện text
            </span>
          </div>
        )}
      </div>

      {showTranslation && message.textVi && (!hideText || normalizedSender === 'user' || isRevealed) && (
        <div className="bubble-translation">
          🇻🇳 {message.textVi}
        </div>
      )}

      {showFeedback && message.feedbackEn && (
        <div className="bubble-feedback">
          <div className="feedback-label">💡 Feedback</div>
          <div>{message.feedbackEn}</div>
          {message.feedbackVi && (
            <div style={{ marginTop: 6, color: 'var(--text-secondary)' }}>
              🇻🇳 {message.feedbackVi}
            </div>
          )}
        </div>
      )}

      <div className="bubble-actions">
        <button
          className={`btn-bubble ${showTranslation ? 'active' : ''}`}
          onClick={() => setShowTranslation(!showTranslation)}
        >
          🌐 Dịch
        </button>

        {message.feedbackEn && (
          <button
            className={`btn-bubble ${showFeedback ? 'active' : ''}`}
            onClick={() => setShowFeedback(!showFeedback)}
          >
            💡 Feedback
          </button>
        )}

        {message.audioData && (
          <button
            className={`btn-bubble ${isPlayingLocal ? 'active' : ''}`}
            onClick={async () => {
              if (isPlayingLocal) {
                stopAudio();
                setIsPlayingLocal(false);
              } else {
                setIsPlayingLocal(true);
                try {
                  await playAudio(message.audioData!, message.audioMimeType || undefined);
                } catch (e) {
                  console.error("Replay error:", e);
                }
                setIsPlayingLocal(false);
              }
            }}
          >
            {isPlayingLocal ? '⏹ Dừng' : '🔊 Nghe lại'}
          </button>
        )}
      </div>
    </div>
  );
};

export default ChatBubble;
