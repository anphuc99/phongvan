import React, { useEffect, useState } from 'react';
import ChatBubble from './ChatBubble';
import { fetchHistory, SessionHistory } from '../services/api';

interface Props {
  sessionId: string;
  onClose: () => void;
}

const HistoryModal: React.FC<Props> = ({ sessionId, onClose }) => {
  const [history, setHistory] = useState<SessionHistory | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadHistory = async () => {
      try {
        setIsLoading(true);
        const data = await fetchHistory(sessionId);
        setHistory(data);
      } catch (err: any) {
        console.error(err);
        setError('Không thể tải lịch sử buổi phỏng vấn này.');
      } finally {
        setIsLoading(false);
      }
    };
    loadHistory();
  }, [sessionId]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content history-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>📚 Chi tiết phỏng vấn</h2>
            {history && (
              <div className="meta">
                Chủ đề: {history.topic} • Trình độ: {history.level} • {history.mode === 'passive' ? 'Thụ động' : 'Chủ động'}
                {history.context && ` • Bối cảnh: ${history.context}`}
              </div>
            )}
          </div>
          <button className="btn-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body chat-messages">
          {isLoading && (
            <div className="loading-container">
              <div className="loading-dots">
                <span></span><span></span><span></span>
              </div>
              <p>Đang tải lịch sử hội thoại...</p>
            </div>
          )}

          {error && <div className="error-message">{error}</div>}

          {history && history.messages.map((msg) => (
            <ChatBubble
              key={msg.id}
              message={{
                id: msg.id,
                sender: msg.sender as 'interviewer' | 'candidate' | 'user',
                textEn: msg.textEn,
                textVi: msg.textVi,
                feedbackEn: msg.feedbackEn,
                feedbackVi: msg.feedbackVi,
                timestamp: msg.timestamp
              }}
              isSpeaking={false}
            />
          ))}
        </div>

        <div className="modal-footer">
          <button className="btn-primary" onClick={onClose} style={{ marginTop: 0 }}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default HistoryModal;
