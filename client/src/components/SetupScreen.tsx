import React, { useState, useEffect } from 'react';
import { fetchHistories, HistorySummary } from '../services/api';
import HistoryModal from './HistoryModal';

const SUGGESTED_TOPICS = [
  'Frontend React',
  'Backend Node.js',
  'Backend Java Spring',
  'Database SQL',
  'System Design',
  'DevOps CI/CD',
  'Cloud AWS',
  'QA Testing'
];

const LEVELS = [
  { value: 'A1', label: 'A1 - Beginner' },
  { value: 'A2', label: 'A2 - Elementary' },
  { value: 'B1', label: 'B1 - Intermediate' },
];

const VOICES = [
  { value: 'Kore', label: 'Kore (Nữ)' },
  { value: 'Charon', label: 'Charon (Nam)' },
  { value: 'Fenrir', label: 'Fenrir (Nam)' },
  { value: 'Aoede', label: 'Aoede (Nữ)' },
  { value: 'Puck', label: 'Puck (Nam)' },
  { value: 'Leda', label: 'Leda (Nữ)' },
];

export interface SessionConfig {
  mode: 'passive' | 'active';
  topic: string;
  level: string;
  context: string;
  interviewerVoice: string;
  candidateVoice: string;
}

interface Props {
  onStart: (config: SessionConfig) => void;
}

const SetupScreen: React.FC<Props> = ({ onStart }) => {
  const [mode, setMode] = useState<'passive' | 'active'>('passive');
  const [topic, setTopic] = useState(SUGGESTED_TOPICS[0]);
  const [level, setLevel] = useState('A2');
  const [context, setContext] = useState('');
  const [interviewerVoice, setInterviewerVoice] = useState('Kore');
  const [candidateVoice, setCandidateVoice] = useState('Charon');

  const [histories, setHistories] = useState<HistorySummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  useEffect(() => {
    const loadHistories = async () => {
      try {
        const data = await fetchHistories();
        setHistories(data);
      } catch (err) {
        console.error('Không thể tải lịch sử:', err);
      }
    };
    loadHistories();
  }, []);

  const handleStart = () => {
    if (!topic.trim()) {
      alert('Vui lòng nhập chủ đề phỏng vấn!');
      return;
    }
    onStart({ mode, topic: topic.trim(), level, context: context.trim(), interviewerVoice, candidateVoice });
  };

  return (
    <div className="setup-screen">
      <div className="setup-container">
        {/* Setup Card */}
        <div className="setup-card">
          <h1>🎯 AI Interview</h1>
          <p className="subtitle">Luyện phỏng vấn IT bằng tiếng Anh với AI</p>

          <div className="form-group">
            <label>Chế độ</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as 'passive' | 'active')}>
              <option value="passive">🎧 Thụ động - Nghe AI phỏng vấn</option>
              <option value="active">🎤 Chủ động - Bạn trả lời phỏng vấn</option>
            </select>
          </div>

          <div className="form-group">
            <label>Chủ đề IT</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Nhập chủ đề (Ví dụ: React Native, Golang, Python...)"
              className="input-text"
            />
            <div className="suggested-badges">
              {SUGGESTED_TOPICS.map(t => (
                <span
                  key={t}
                  className={`badge-suggest ${topic === t ? 'active' : ''}`}
                  onClick={() => setTopic(t)}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label>Bối cảnh phỏng vấn (Tùy chọn)</label>
            <input
              type="text"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="VD: Phỏng vấn vòng 2 tập trung hỏi giải quyết vấn đề..."
              className="input-text"
            />
          </div>

          <div className="form-group">
            <label>Trình độ tiếng Anh</label>
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map(l => (
                <option key={l.value} value={l.value}>{l.label}</option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Giọng nhà tuyển dụng</label>
              <select value={interviewerVoice} onChange={(e) => setInterviewerVoice(e.target.value)}>
                {VOICES.map(v => (
                  <option key={v.value} value={v.value}>{v.label}</option>
                ))}
              </select>
            </div>

            {mode === 'passive' && (
              <div className="form-group">
                <label>Giọng ứng viên</label>
                <select value={candidateVoice} onChange={(e) => setCandidateVoice(e.target.value)}>
                  {VOICES.map(v => (
                    <option key={v.value} value={v.value}>{v.label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <button className="btn-primary" onClick={handleStart}>
            {mode === 'passive' ? '🎧 Bắt đầu lắng nghe' : '🎤 Bắt đầu phỏng vấn'}
          </button>
        </div>

        {/* Histories Card */}
        <div className="history-card">
          <h2>📜 Lịch sử phỏng vấn</h2>
          <div className="history-list">
            {histories.map(h => (
              <div
                className="history-item"
                key={h.sessionId}
                onClick={() => setSelectedSessionId(h.sessionId)}
              >
                <h3>{h.topic}</h3>
                <div className="meta">
                  {h.mode === 'passive' ? '🎧 Thụ động' : '🎤 Chủ động'} • Level {h.level} • {h.messageCount} tin nhắn
                </div>
                {h.context && (
                  <div className="meta" style={{ fontStyle: 'italic', marginTop: 2 }}>
                    Bối cảnh: {h.context}
                  </div>
                )}
                <div className="meta" style={{ marginTop: 4 }}>
                  {new Date(h.createdAt).toLocaleString('vi-VN')}
                </div>
              </div>
            ))}

            {histories.length === 0 && (
              <p className="no-history">Chưa có lịch sử phỏng vấn nào.</p>
            )}
          </div>
        </div>
      </div>

      {selectedSessionId && (
        <HistoryModal
          sessionId={selectedSessionId}
          onClose={() => setSelectedSessionId(null)}
        />
      )}
    </div>
  );
};

export default SetupScreen;
