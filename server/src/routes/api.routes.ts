import { Router, Request, Response } from 'express';
import multer from 'multer';
import {
  generatePassiveTurn,
  generateActiveFirstQuestion,
  generateActiveResponse,
  generateTTS,
} from '../services/ai.service';
import { saveHistory, getHistory, listHistories, SessionHistory } from '../services/history.service';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// Maximum message threshold before triggering natural wrap-up
const WRAP_UP_THRESHOLD = 44;

// ─── Passive Mode: Generate next turn ──────────────────────────────────────
router.post('/chat/passive', async (req: Request, res: Response): Promise<void> => {
  try {
    const { history, topic, level, context, interviewerVoice, candidateVoice } = req.body;

    if (!topic || !level) {
      res.status(400).json({ error: 'Missing required fields: topic, level' });
      return;
    }

    const messageHistory = history || [];
    const shouldWrapUp = messageHistory.length >= WRAP_UP_THRESHOLD;

    // 1. Generate text response
    const result = await generatePassiveTurn(messageHistory, topic, level, context, shouldWrapUp);

    // 2. Generate TTS audio (unless interview is finished with final goodbye already spoken)
    let audioData: string | null = null;
    let audioMimeType: string | null = null;
    const voice = result.sender === 'interviewer' ? interviewerVoice : candidateVoice;
    if (voice && result.textEn) {
      try {
        const tts = await generateTTS(result.textEn, voice, result.sender as 'interviewer' | 'candidate');
        audioData = tts.data;
        audioMimeType = tts.mimeType;
      } catch (ttsError) {
        console.error('TTS generation failed:', ttsError);
        // Continue without audio
      }
    }

    res.json({
      sender: result.sender,
      textEn: result.textEn,
      textVi: result.textVi,
      audioData,
      audioMimeType,
      isFinished: result.isFinished || false,
    });
  } catch (error: any) {
    console.error('Passive mode error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// ─── Active Mode: First question ───────────────────────────────────────────
router.post('/chat/active/start', async (req: Request, res: Response): Promise<void> => {
  try {
    const { topic, level, context, interviewerVoice } = req.body;

    if (!topic || !level) {
      res.status(400).json({ error: 'Missing required fields: topic, level' });
      return;
    }

    // 1. Generate first question
    const result = await generateActiveFirstQuestion(topic, level, context);

    // 2. Generate TTS
    let audioData: string | null = null;
    let audioMimeType: string | null = null;
    if (interviewerVoice && result.interviewerTextEn) {
      try {
        const tts = await generateTTS(result.interviewerTextEn, interviewerVoice);
        audioData = tts.data;
        audioMimeType = tts.mimeType;
      } catch (ttsError) {
        console.error('TTS generation failed:', ttsError);
      }
    }

    res.json({
      interviewerTextEn: result.interviewerTextEn,
      interviewerTextVi: result.interviewerTextVi,
      audioData,
      audioMimeType,
    });
  } catch (error: any) {
    console.error('Active start error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// ─── Active Mode: Process user audio ───────────────────────────────────────
router.post('/chat/active', upload.single('audio'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { history, topic, level, context, interviewerVoice } = req.body;

    if (!req.file) {
      res.status(400).json({ error: 'No audio file provided' });
      return;
    }
    if (!topic || !level) {
      res.status(400).json({ error: 'Missing required fields: topic, level' });
      return;
    }

    const audioBase64 = req.file.buffer.toString('base64');
    const inputAudioMimeType = req.file.mimetype || 'audio/webm';
    const messageHistory = history ? JSON.parse(history) : [];
    const shouldWrapUp = messageHistory.length >= WRAP_UP_THRESHOLD;

    // 1. Generate AI response from audio
    const result = await generateActiveResponse(
      messageHistory,
      audioBase64,
      inputAudioMimeType,
      topic,
      level,
      context,
      shouldWrapUp
    );

    // 2. Generate TTS for interviewer response (both during and at end of interview)
    let audioData: string | null = null;
    let audioMimeType: string | null = null;
    if (interviewerVoice && result.interviewerTextEn) {
      try {
        const tts = await generateTTS(result.interviewerTextEn, interviewerVoice);
        audioData = tts.data;
        audioMimeType = tts.mimeType;
      } catch (ttsError) {
        console.error('TTS generation failed:', ttsError);
      }
    }

    res.json({
      userTextEn: result.userTextEn,
      interviewerTextEn: result.interviewerTextEn,
      interviewerTextVi: result.interviewerTextVi,
      feedbackEn: result.feedbackEn,
      feedbackVi: result.feedbackVi,
      audioData,
      audioMimeType,
      isFinished: result.isFinished || false,
    });
  } catch (error: any) {
    console.error('Active mode error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// ─── TTS Only endpoint ─────────────────────────────────────────────────────
router.post('/tts', async (req: Request, res: Response): Promise<void> => {
  try {
    const { text, voiceName } = req.body;
    if (!text || !voiceName) {
      res.status(400).json({ error: 'Missing required fields: text, voiceName' });
      return;
    }
    const tts = await generateTTS(text, voiceName);
    res.json({ audioData: tts.data, audioMimeType: tts.mimeType });
  } catch (error: any) {
    console.error('TTS error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// ─── Save history ──────────────────────────────────────────────────────────
router.post('/history', async (req: Request, res: Response): Promise<void> => {
  try {
    const data: SessionHistory = req.body;
    if (!data.sessionId || !data.messages) {
      res.status(400).json({ error: 'Missing required fields: sessionId, messages' });
      return;
    }
    saveHistory(data);
    res.json({ success: true });
  } catch (error: any) {
    console.error('Save history error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// ─── Get history by sessionId ──────────────────────────────────────────────
router.get('/history/:sessionId', async (req: Request, res: Response): Promise<void> => {
  try {
    const data = getHistory(req.params.sessionId as string);
    if (!data) {
      res.status(404).json({ error: 'History not found' });
      return;
    }
    res.json(data);
  } catch (error: any) {
    console.error('Get history error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// ─── List all histories ────────────────────────────────────────────────────
router.get('/histories', async (_req: Request, res: Response): Promise<void> => {
  try {
    const list = listHistories();
    res.json(list);
  } catch (error: any) {
    console.error('List histories error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

export default router;
