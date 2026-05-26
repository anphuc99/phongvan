import fs from 'fs';
import path from 'path';

const HISTORIES_DIR = path.join(__dirname, '..', '..', 'data', 'histories');

// Ensure the directory exists
if (!fs.existsSync(HISTORIES_DIR)) {
  fs.mkdirSync(HISTORIES_DIR, { recursive: true });
}

export interface HistoryMessage {
  id: string;
  sender: string; // "interviewer" | "candidate" | "user"
  textEn: string;
  textVi: string;
  feedbackEn?: string;
  feedbackVi?: string;
  timestamp: number;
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
  messages: HistoryMessage[];
}

export function saveHistory(data: SessionHistory): void {
  const filePath = path.join(HISTORIES_DIR, `${data.sessionId}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

export function getHistory(sessionId: string): SessionHistory | null {
  const filePath = path.join(HISTORIES_DIR, `${sessionId}.json`);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(raw);
}

export function listHistories(): Array<{
  sessionId: string;
  mode: string;
  topic: string;
  level: string;
  context?: string;
  createdAt: string;
  messageCount: number;
}> {
  const files = fs.readdirSync(HISTORIES_DIR).filter(f => f.endsWith('.json'));
  return files.map(f => {
    const raw = fs.readFileSync(path.join(HISTORIES_DIR, f), 'utf-8');
    const data: SessionHistory = JSON.parse(raw);
    return {
      sessionId: data.sessionId,
      mode: data.mode,
      topic: data.topic,
      level: data.level,
      context: data.context,
      createdAt: data.createdAt,
      messageCount: data.messages.length,
    };
  }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
