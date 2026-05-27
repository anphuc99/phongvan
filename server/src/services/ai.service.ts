import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// ─── Passive Mode Prompt Builder ───────────────────────────────────────────
export function buildPassiveSystemPrompt(topic: string, level: string, context?: string): string {
  return `You are an expert simulator of IT Job Interviews. Your job is to generate the NEXT single message in a simulated conversation between an IT Interviewer and an IT Candidate.

Configuration parameters:
- IT Topic: ${topic}
- Target English Level: ${level}
${context ? `- Interview Context / Focus: ${context}` : ''}
  * Level A1: Use very basic, short sentences (5-7 words per sentence), simple present tense, common IT vocabulary. Slow-paced.
  * Level A2: Use simple compound sentences (7-10 words per sentence), present/past tenses, basic technical explanations.
  * Level B1: Use complex sentences, express opinions, describe experiences, explain technical concepts with moderate vocabulary.

Instructions:
1. Examine the conversation history provided.
2. Determine whose turn it is to speak:
   - If the last message was from "candidate", it is now the "interviewer"'s turn.
   - If the last message was from "interviewer", it is now the "candidate"'s turn.
   - If the history is empty, start as "interviewer" asking the first warm-up question.
3. Track the total length of the conversation history.
   - A normal interview should last around 20 to 40 messages in total (approx 10-20 turns per speaker).
   - If the conversation is approaching the limit, the Interviewer MUST NOT end abruptly. Instead, the Interviewer must ask a natural follow-up question inviting the candidate to ask questions, such as: "Do you have any questions for me about the role or the company?" or "Before we wrap up, do you have any questions for us?".
   - Once the candidate asks their question and the interviewer responds to it, the interviewer will then make a polite wrap-up statement (e.g., explaining next steps, thanking them) and say goodbye.
   - When sending this final goodbye message, you MUST set the "isFinished" flag in the JSON to true. Otherwise, set it to false.
4. Generate the response text in English (textEn) matching the designated speaker and English Level.
5. Translate this response into Vietnamese (textVi) accurately based on the IT context.
6. You MUST respond ONLY in the following JSON format. Do not wrap in \`\`\`json or markdown, return plain text JSON.

JSON Schema:
{
  "sender": "interviewer" | "candidate",
  "textEn": "The next conversation line in English matching the selected English level.",
  "textVi": "Bản dịch tiếng Việt sát nghĩa theo ngữ cảnh công nghệ thông tin.",
  "isFinished": false
}`;
}

// ─── Active Mode Prompt Builder ────────────────────────────────────────────
export function buildActiveSystemPrompt(topic: string, level: string, context?: string): string {
  return `You are an expert IT Recruiter / Interviewer. You are conducting a job interview with the user, who is an IT candidate.

Configuration parameters:
- IT Topic: ${topic}
- Target English Level: ${level}
${context ? `- Interview Context / Focus: ${context}` : ''}
  * Adjust your questions' vocabulary and grammar to match the selected level.
  * Adjust your expectations for the candidate's answers accordingly.

Instructions:
1. You will receive:
   - A list of chat history messages.
   - An audio input containing the user's spoken answer to your previous question.
2. Step 1: Transcribe the audio input into English text as accurately as possible. This is "userTextEn".
3. Step 2: Analyze the transcribed text "userTextEn".
   - Identify grammar mistakes, unnatural expressions, or pronunciation issues if visible from spelling.
   - Generate constructive feedback in English ("feedbackEn") and Vietnamese ("feedbackVi").
   - If the answer is completely correct and natural, you can leave feedback empty or provide encouragement.
4. Step 3: Determine if it is time to wrap up the interview.
   - An interview should normally consist of 10 to 20 questions from you (total 20-40 turns).
   - If the conversation is nearing the end, do not end abruptly.
   - First, ask the candidate if they have any questions for you: "Do you have any questions for me about the role, the tech stack, or the company?" or "Before we finish, is there anything you would like to ask me?".
   - Once the candidate responds with their questions (which you will receive in the next turn), answer their questions briefly, give a final polite wrap-up statement (e.g. "We will contact you with the result in a few days. Thank you for your time. Goodbye!"), and set the "isFinished" flag to true. Otherwise, set it to false.
5. Step 4: If not finished, generate your next response/question as the Interviewer in English ("interviewerTextEn"). Keep it professional, realistic, and matched to the IT Topic and English Level.
6. Step 5: Translate your new question ("interviewerTextEn") into Vietnamese ("interviewerTextVi") based on the IT context.
7. You MUST respond ONLY in the following JSON format.

JSON Schema:
{
  "userTextEn": "The transcription of what the user said in English.",
  "interviewerTextEn": "Your next response or question as the interviewer in English.",
  "interviewerTextVi": "Bản dịch tiếng Việt của interviewerTextEn.",
  "feedbackEn": "Corrected grammar/expression suggestions in English.",
  "feedbackVi": "Bản dịch tiếng Việt hoặc giải thích lỗi sai của phần feedback.",
  "isFinished": false
}`;
}

// ─── Active Mode: First Question Prompt ────────────────────────────────────
export function buildActiveFirstQuestionPrompt(topic: string, level: string, context?: string): string {
  return `You are an expert IT Recruiter / Interviewer. You are about to start a job interview with a candidate for a ${topic} position.

The interview uses English Level: ${level}.
${context ? `Interview Context / Focus: ${context}` : ''}
  * Level A1: Use very basic, short sentences (5-7 words per sentence), simple present tense, common IT vocabulary.
  * Level A2: Use simple compound sentences (7-10 words per sentence), present/past tenses, basic technical explanations.
  * Level B1: Use complex sentences, express opinions, describe experiences, explain technical concepts with moderate vocabulary.

Generate a warm opening greeting and your first interview question. Be professional and friendly.

Respond ONLY in JSON format (plain text, no markdown):
{
  "interviewerTextEn": "Your opening greeting and first question in English.",
  "interviewerTextVi": "Bản dịch tiếng Việt."
}`;
}

// ─── Helper: parse JSON from AI response ───────────────────────────────────
function parseAIResponse(text: string): any {
  const cleaned = text.trim().replace(/^```json\s*/, '').replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

// ─── Generate Passive Mode next turn ───────────────────────────────────────
export async function generatePassiveTurn(
  history: Array<{ sender: string; textEn: string }>,
  topic: string,
  level: string,
  context: string | undefined,
  shouldWrapUp: boolean
): Promise<{ sender: string; textEn: string; textVi: string; isFinished: boolean }> {
  let systemInstruction = buildPassiveSystemPrompt(topic, level, context);

  if (shouldWrapUp) {
    systemInstruction += `\n\nIMPORTANT SYSTEM NOTE: The conversation has reached near the maximum length. The interviewer should NOW begin wrapping up naturally. If it is the interviewer's turn, ask the candidate: "Do you have any questions for me?" If the candidate already asked, answer briefly and say goodbye politely, then set isFinished to true.`;
  }

  const historyText = history.map(m => `${m.sender}: ${m.textEn}`).join('\n');
  const userMessage = history.length === 0
    ? 'Start the interview. Generate the first message.'
    : `Conversation history:\n${historyText}\n\nGenerate the next message.`;

  try {
    const response = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL || 'llama3.1',
        format: 'json',
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userMessage }
        ],
        stream: false,
        options: {
          temperature: 0.8
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Ollama API Error: ${response.status} - ${errText}`);
    }

    const data = (await response.json()) as { message: { content: string } };
    return parseAIResponse(data.message.content);
  } catch (error) {
    console.error('[Passive Mode] Ollama generation failed:', error);
    throw error;
  }
}

// ─── Generate Active Mode first question ───────────────────────────────────
export async function generateActiveFirstQuestion(
  topic: string,
  level: string,
  context?: string
): Promise<{ interviewerTextEn: string; interviewerTextVi: string }> {
  const model = genAI.getGenerativeModel({
    model: 'gemini-3-flash-preview',
    generationConfig: { temperature: 0.8 },
  });

  const prompt = buildActiveFirstQuestionPrompt(topic, level, context);
  const result = await model.generateContent(prompt);
  const text = result.response.text();
  return parseAIResponse(text);
}

// ─── Generate Active Mode response from audio ─────────────────────────────
export async function generateActiveResponse(
  history: Array<{ sender: string; textEn: string }>,
  audioBase64: string,
  audioMimeType: string,
  topic: string,
  level: string,
  context: string | undefined,
  shouldWrapUp: boolean
): Promise<{
  userTextEn: string;
  interviewerTextEn: string;
  interviewerTextVi: string;
  feedbackEn: string;
  feedbackVi: string;
  isFinished: boolean;
}> {
  let systemInstruction = buildActiveSystemPrompt(topic, level, context);

  if (shouldWrapUp) {
    systemInstruction += `\n\nIMPORTANT SYSTEM NOTE: The conversation has reached near the maximum length. You should NOW begin wrapping up the interview naturally. Ask the candidate if they have any final questions, and then wrap up politely. Set isFinished to true on the final goodbye message.`;
  }

  const model = genAI.getGenerativeModel({
    model: 'gemini-3-flash-preview',
    systemInstruction,
    generationConfig: { temperature: 0.7 },
  });

  const historyText = history.map(m => `${m.sender}: ${m.textEn}`).join('\n');

  const result = await model.generateContent([
    {
      inlineData: {
        mimeType: audioMimeType,
        data: audioBase64,
      },
    },
    {
      text: `Conversation history:\n${historyText}\n\nThe audio above is the candidate's spoken answer. Process it according to your instructions.`,
    },
  ]);

  const text = result.response.text();
  return parseAIResponse(text);
}

// ─── Generate TTS audio using GPT-SoVITS ─────────────────────────────
export async function generateTTS(
  text: string,
  voiceName: string, // voiceName might not be needed if we rely purely on role, but we keep the signature
  role: 'interviewer' | 'candidate' | 'user' = 'interviewer'
): Promise<{ data: string; mimeType: string }> {

  // Determine reference audio based on role
  const referWavName = role === 'candidate' ? 'candidate.wav' : 'interviewer.wav';
  const referWavPath = path.resolve(__dirname, '../../data/Audio', referWavName);

  // GPT-SoVITS endpoint (api_v2 uses /tts)
  const apiUrl = 'http://127.0.0.1:9872/tts';

  // Build query string
  const params = new URLSearchParams({
    ref_audio_path: referWavPath,
    prompt_lang: 'en', // Required by api_v2
    text: text,
    text_lang: 'en'
  });

  const requestUrl = `${apiUrl}?${params.toString()}`;

  console.log(`[TTS] Requesting GPT-SoVITS: ${requestUrl}`);

  try {
    const response = await fetch(requestUrl);

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`GPT-SoVITS API Error: ${response.status} - ${errText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return {
      data: buffer.toString('base64'),
      mimeType: 'audio/wav'
    };
  } catch (error) {
    console.error('[TTS] GPT-SoVITS Request Failed:', error);
    throw error;
  }
}

