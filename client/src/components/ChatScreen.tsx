import React, { useState, useEffect, useRef } from 'react';
import ChatBubble, { ChatMessage } from './ChatBubble';
import { useAudioPlayer } from '../hooks/useAudioPlayer';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { SessionConfig } from './SetupScreen';
import {
  fetchPassiveTurn,
  fetchActiveStart,
  fetchActiveResponse,
  saveSessionHistory,
} from '../services/api';

interface Props {
  config: SessionConfig;
  onBack: () => void;
}

const ChatScreen: React.FC<Props> = ({ config, onBack }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isHideTextMode, setIsHideTextMode] = useState(false);
  const [sessionId] = useState(() => `session_${Date.now()}`);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef(false);
  // Use a ref to track messages inside async loops to avoid stale closures
  const messagesRef = useRef<ChatMessage[]>([]);
  const isFinishedRef = useRef(false);

  const { playAudio, stopAudio } = useAudioPlayer();
  const { isRecording, startRecording, stopRecording } = useAudioRecorder();

  // Keep refs in sync with state
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    isFinishedRef.current = isFinished;
  }, [isFinished]);

  // Scroll to bottom on new messages (use scrollTop to prevent whole-page scrolling bugs)
  useEffect(() => {
    if (messagesEndRef.current) {
      const container = messagesEndRef.current.closest('.chat-messages');
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messages, isLoading]);

  // ─── Save history helper ──────────────────────────────────────────────
  const saveHistory = async (msgs: ChatMessage[]) => {
    try {
      await saveSessionHistory({
        sessionId,
        mode: config.mode,
        topic: config.topic,
        level: config.level,
        context: config.context,
        interviewerVoice: config.interviewerVoice,
        candidateVoice: config.candidateVoice,
        createdAt: new Date().toISOString(),
        messages: msgs.map(m => ({
          id: m.id,
          sender: m.sender,
          textEn: m.textEn,
          textVi: m.textVi,
          feedbackEn: m.feedbackEn,
          feedbackVi: m.feedbackVi,
          timestamp: m.timestamp,
        })),
      });
    } catch (err) {
      console.error('Failed to save history:', err);
    }
  };

  // ─── PASSIVE MODE LOGIC ──────────────────────────────────────────────
  const runPassiveTurn = async (currentMessages: ChatMessage[], shouldAbort: () => boolean): Promise<ChatMessage[]> => {
    if (shouldAbort()) return currentMessages;

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const history = currentMessages.map(m => ({ sender: m.sender, textEn: m.textEn }));

      console.log('[Passive] Fetching turn...', { historyLength: history.length });

      const result = await fetchPassiveTurn(
        history,
        config.topic,
        config.level,
        config.context,
        config.interviewerVoice,
        config.candidateVoice
      );

      console.log('[Passive] Got result:', result);

      if (shouldAbort()) return currentMessages;

      const newMsg: ChatMessage = {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        sender: result.sender as 'interviewer' | 'candidate',
        textEn: result.textEn,
        textVi: result.textVi,
        audioData: result.audioData,
        audioMimeType: result.audioMimeType,
        timestamp: Date.now(),
      };

      const updatedMessages = [...currentMessages, newMsg];
      setMessages(updatedMessages);
      messagesRef.current = updatedMessages;
      setIsLoading(false);

      console.log('[Passive] Added message, total:', updatedMessages.length);

      // Play audio
      if (result.audioData && !shouldAbort()) {
        setSpeakingId(newMsg.id);
        try {
          await playAudio(result.audioData, result.audioMimeType || undefined);
        } catch (err) {
          console.error('Audio playback failed:', err);
        }
        setSpeakingId(null);
      }

      if (result.isFinished) {
        setIsFinished(true);
        isFinishedRef.current = true;
        setIsPlaying(false);
        await saveHistory(updatedMessages);
        return updatedMessages;
      }

      return updatedMessages;
    } catch (err: any) {
      console.error('Passive turn error:', err);
      setErrorMsg(err.message || 'Lỗi kết nối API. Vui lòng kiểm tra mạng hoặc API Key.');
      setIsLoading(false);
      return currentMessages;
    }
  };

  const runPassiveLoop = async (isActiveCheck: () => boolean) => {
    abortRef.current = false;
    setIsPlaying(true);
    setIsPaused(false);

    let currentMessages: ChatMessage[] = [];

    console.log('[Passive] Starting loop...');

    while (!abortRef.current && isActiveCheck()) {
      currentMessages = await runPassiveTurn(currentMessages, () => abortRef.current || !isActiveCheck());

      if (abortRef.current || !isActiveCheck()) break;

      // Check for finished
      if (isFinishedRef.current) break;

      // If error happened and no new messages were added, break to prevent infinite loop
      if (currentMessages.length === 0 && messagesRef.current.length === 0) {
        console.log('[Passive] No messages after first turn, breaking loop');
        break;
      }

      // Wait between turns
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    console.log('[Passive] Loop ended');
  };

  // Start passive mode on mount
  useEffect(() => {
    let isActive = true;
    if (config.mode === 'passive') {
      runPassiveLoop(() => isActive);
    }
    return () => {
      isActive = false;
      abortRef.current = true;
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePauseResume = () => {
    if (isPaused) {
      // Resume
      setIsPaused(false);
      abortRef.current = false;
      const continueLoop = async () => {
        setIsPlaying(true);
        let currentMessages = [...messagesRef.current];
        while (!abortRef.current && !isFinishedRef.current) {
          currentMessages = await runPassiveTurn(currentMessages, () => abortRef.current);
          if (abortRef.current) break;
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
      };
      continueLoop();
    } else {
      // Pause
      setIsPaused(true);
      abortRef.current = true;
      stopAudio();
      setSpeakingId(null);
      setIsPlaying(false);
    }
  };

  const handleStop = () => {
    abortRef.current = true;
    stopAudio();
    setSpeakingId(null);
    setIsPlaying(false);
    setIsFinished(true);
    isFinishedRef.current = true;
    saveHistory(messagesRef.current);
  };

  // ─── ACTIVE MODE LOGIC ───────────────────────────────────────────────
  useEffect(() => {
    if (config.mode === 'active') {
      const initActive = async () => {
        setIsLoading(true);
        setErrorMsg(null);
        try {
          console.log('[Active] Starting...');
          const result = await fetchActiveStart(
            config.topic,
            config.level,
            config.context,
            config.interviewerVoice
          );

          console.log('[Active] Got first question:', result);

          const firstMsg: ChatMessage = {
            id: `msg_start_${Date.now()}`,
            sender: 'interviewer',
            textEn: result.interviewerTextEn,
            textVi: result.interviewerTextVi,
            audioData: result.audioData,
            audioMimeType: result.audioMimeType,
            timestamp: Date.now(),
          };

          setMessages([firstMsg]);
          messagesRef.current = [firstMsg];
          setIsLoading(false);

          // Play audio
          if (result.audioData) {
            setSpeakingId(firstMsg.id);
            try {
              await playAudio(result.audioData, result.audioMimeType || undefined);
            } catch (err) {
              console.error('Audio playback failed:', err);
            }
            setSpeakingId(null);
          }
        } catch (err: any) {
          console.error('Active start error:', err);
          setErrorMsg(err.message || 'Lỗi kết nối API. Vui lòng kiểm tra mạng hoặc API Key.');
          setIsLoading(false);
        }
      };
      initActive();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMicToggle = async () => {
    if (isRecording) {
      // Stop recording and send
      try {
        const audioBlob = await stopRecording();
        setIsLoading(true);
        setErrorMsg(null);

        const currentMsgs = messagesRef.current;
        const history = currentMsgs.map(m => ({ sender: m.sender, textEn: m.textEn }));
        const result = await fetchActiveResponse(
          audioBlob,
          history,
          config.topic,
          config.level,
          config.context,
          config.interviewerVoice
        );

        console.log('[Active] Got response:', result);

        // Add user message
        const userMsg: ChatMessage = {
          id: `msg_user_${Date.now()}`,
          sender: 'user',
          textEn: result.userTextEn,
          textVi: '',
          feedbackEn: result.feedbackEn,
          feedbackVi: result.feedbackVi,
          timestamp: Date.now(),
        };

        // Add AI response
        const aiMsg: ChatMessage = {
          id: `msg_ai_${Date.now()}`,
          sender: 'interviewer',
          textEn: result.interviewerTextEn,
          textVi: result.interviewerTextVi,
          audioData: result.audioData,
          audioMimeType: result.audioMimeType,
          timestamp: Date.now() + 1,
        };

        const updatedMessages = [...currentMsgs, userMsg, aiMsg];
        setMessages(updatedMessages);
        messagesRef.current = updatedMessages;
        setIsLoading(false);

        // Play AI response audio
        if (result.audioData) {
          setSpeakingId(aiMsg.id);
          try {
            await playAudio(result.audioData, result.audioMimeType || undefined);
          } catch (err) {
            console.error('Audio playback failed:', err);
          }
          setSpeakingId(null);
        }

        if (result.isFinished) {
          setIsFinished(true);
          isFinishedRef.current = true;
          await saveHistory(updatedMessages);
        }
      } catch (err: any) {
        console.error('Active response error:', err);
        setErrorMsg(err.message || 'Lỗi kết nối API. Vui lòng kiểm tra mạng hoặc API Key.');
        setIsLoading(false);
      }
    } else {
      // Start recording
      try {
        await startRecording();
      } catch (err) {
        console.error('Failed to start recording:', err);
      }
    }
  };

  // ─── RENDER ──────────────────────────────────────────────────────────
  return (
    <div className="chat-screen">
      {/* Header */}
      <div className="chat-header">
        <div className="chat-header-info">
          <h2>
            {config.mode === 'passive' ? '🎧' : '🎤'} {config.topic}
          </h2>
          <div className="meta">
            Level {config.level} • {config.mode === 'passive' ? 'Chế độ thụ động' : 'Chế độ chủ động'}
            {config.context && ` • ${config.context}`}
            • {messages.length} tin nhắn
          </div>
        </div>
        <div className="chat-header-actions">
          <button 
            className={`btn-icon ${isHideTextMode ? 'active' : ''}`} 
            onClick={() => setIsHideTextMode(!isHideTextMode)} 
            title={isHideTextMode ? 'Hiển thị chữ' : 'Ẩn chữ (Luyện nghe)'}
            style={isHideTextMode ? { color: 'var(--accent-primary)', borderColor: 'var(--accent-primary)' } : {}}
          >
            {isHideTextMode ? '👁️' : '🙈'}
          </button>
          <button className="btn-icon" onClick={onBack} title="Quay lại">
            ✕
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="chat-messages">
        {messages.map(msg => (
          <ChatBubble
            key={msg.id}
            message={msg}
            isSpeaking={speakingId === msg.id}
            hideText={isHideTextMode}
          />
        ))}

        {isLoading && (
          <div className="loading-dots">
            <span></span><span></span><span></span>
          </div>
        )}

        {errorMsg && (
          <div className="session-finished" style={{ marginTop: 'auto' }}>
            <div className="badge" style={{ background: 'rgba(239, 68, 68, 0.2)', color: 'var(--danger)', border: '1px solid rgba(239, 68, 68, 0.4)' }}>
              ⚠️ {errorMsg}
            </div>
          </div>
        )}

        {isFinished && (
          <div className="session-finished">
            <div className="badge">✅ Buổi phỏng vấn đã kết thúc</div>
          </div>
        )}

        <div ref={messagesEndRef} style={{ float: 'left', clear: 'both' }} />
      </div>

      {/* Control Panel */}
      <div className="control-panel">
        {config.mode === 'passive' ? (
          <div className="passive-controls">
            {!isFinished ? (
              <>
                <button
                  className={`btn-control primary`}
                  onClick={handlePauseResume}
                  title={isPaused ? 'Tiếp tục' : 'Tạm dừng'}
                >
                  {isPaused ? '▶' : '⏸'}
                </button>
                <button
                  className="btn-control danger"
                  onClick={handleStop}
                  title="Dừng hẳn"
                >
                  ⏹
                </button>
              </>
            ) : (
              <button
                className="btn-control finished"
                onClick={onBack}
                title="Kết thúc"
              >
                ✓
              </button>
            )}
          </div>
        ) : (
          <div className="mic-container">
            {!isFinished ? (
              <>
                <button
                  className={`btn-mic ${isRecording ? 'recording' : ''}`}
                  onClick={handleMicToggle}
                  disabled={isLoading}
                  title={isRecording ? 'Dừng ghi âm & Gửi' : 'Bắt đầu ghi âm'}
                >
                  {isRecording ? '⏹' : '🎤'}
                </button>
                <span className="mic-label">
                  {isRecording
                    ? 'Đang ghi âm... Nhấn để gửi'
                    : isLoading
                      ? 'Đang xử lý...'
                      : 'Nhấn để nói'}
                </span>
              </>
            ) : (
              <>
                <button
                  className="btn-control finished"
                  onClick={onBack}
                  title="Kết thúc"
                >
                  ✓
                </button>
                <span className="mic-label">Buổi phỏng vấn đã kết thúc</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatScreen;
