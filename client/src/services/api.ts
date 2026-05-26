const API_BASE = '/api';

export interface PassiveResponse {
  sender: string;
  textEn: string;
  textVi: string;
  audioData: string | null;
  audioMimeType: string | null;
  isFinished: boolean;
}

export interface ActiveStartResponse {
  interviewerTextEn: string;
  interviewerTextVi: string;
  audioData: string | null;
  audioMimeType: string | null;
}

export interface ActiveResponse {
  userTextEn: string;
  interviewerTextEn: string;
  interviewerTextVi: string;
  feedbackEn: string;
  feedbackVi: string;
  audioData: string | null;
  audioMimeType: string | null;
  isFinished: boolean;
}

export interface HistorySummary {
  sessionId: string;
  mode: string;
  topic: string;
  level: string;
  context?: string;
  createdAt: string;
  messageCount: number;
}

export interface SessionHistory {
  sessionId: string;
  mode: string;
  topic: string;
  level: string;
  context?: string;
  interviewerVoice: string;
  candidateVoice?: string;
  createdAt: string;
  messages: Array<{
    id: string;
    sender: string;
    textEn: string;
    textVi: string;
    feedbackEn?: string;
    feedbackVi?: string;
    timestamp: number;
  }>;
}

export async function fetchPassiveTurn(
  history: Array<{ sender: string; textEn: string }>,
  topic: string,
  level: string,
  context: string,
  interviewerVoice: string,
  candidateVoice: string
): Promise<PassiveResponse> {
  const res = await fetch(`${API_BASE}/chat/passive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ history, topic, level, context, interviewerVoice, candidateVoice }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function fetchActiveStart(
  topic: string,
  level: string,
  context: string,
  interviewerVoice: string
): Promise<ActiveStartResponse> {
  const res = await fetch(`${API_BASE}/chat/active/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, level, context, interviewerVoice }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function fetchActiveResponse(
  audioBlob: Blob,
  history: Array<{ sender: string; textEn: string }>,
  topic: string,
  level: string,
  context: string,
  interviewerVoice: string
): Promise<ActiveResponse> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'recording.webm');
  formData.append('history', JSON.stringify(history));
  formData.append('topic', topic);
  formData.append('level', level);
  formData.append('context', context);
  formData.append('interviewerVoice', interviewerVoice);

  const res = await fetch(`${API_BASE}/chat/active`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function saveSessionHistory(data: SessionHistory): Promise<void> {
  const res = await fetch(`${API_BASE}/history`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
}

export async function fetchHistories(): Promise<HistorySummary[]> {
  const res = await fetch(`${API_BASE}/histories`);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function fetchHistory(sessionId: string): Promise<SessionHistory> {
  const res = await fetch(`${API_BASE}/history/${sessionId}`);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}
