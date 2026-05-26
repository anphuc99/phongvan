import { useRef, useCallback } from 'react';

/**
 * Converts raw PCM L16 (16-bit signed, little-endian) base64 data to a WAV blob URL.
 * The Gemini TTS returns audio/l16 at 24000Hz mono.
 */
function pcmBase64ToWavBlobUrl(base64Data: string, sampleRate = 24000, channels = 1): string {
  // Decode base64 to binary
  const binaryString = atob(base64Data);
  const pcmBytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    pcmBytes[i] = binaryString.charCodeAt(i);
  }

  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const dataSize = pcmBytes.length;

  // Create WAV header (44 bytes)
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // "RIFF" chunk descriptor
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true); // file size - 8
  writeString(view, 8, 'WAVE');

  // "fmt " sub-chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
  view.setUint16(20, 1, true); // AudioFormat (1 = PCM)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // "data" sub-chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Copy PCM data
  const wavBytes = new Uint8Array(buffer);
  wavBytes.set(pcmBytes, 44);

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Custom hook to play Base64-encoded audio data through the browser.
 * Supports both standard audio formats and raw PCM L16 from Gemini TTS.
 */
export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const playAudio = useCallback((base64Data: string, mimeType = 'audio/mp3'): Promise<void> => {
    return new Promise((resolve, reject) => {
      try {
        // Stop any currently playing audio
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = '';
        }
        // Revoke old blob URL
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
          blobUrlRef.current = null;
        }

        let audioSrc: string;

        // Gemini TTS returns audio/l16 (raw PCM) — need to convert to WAV
        if (mimeType.includes('l16') || mimeType.includes('pcm') || mimeType.includes('raw')) {
          // Parse sample rate from mimeType, e.g. "audio/l16; rate=24000; channels=1"
          const rateMatch = mimeType.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? parseInt(rateMatch[1]) : 24000;
          audioSrc = pcmBase64ToWavBlobUrl(base64Data, sampleRate, 1);
          blobUrlRef.current = audioSrc;
        } else {
          audioSrc = `data:${mimeType};base64,${base64Data}`;
        }

        const audio = new Audio(audioSrc);
        audioRef.current = audio;

        audio.onended = () => resolve();
        audio.onerror = (e) => {
          console.error('Audio element error:', e);
          resolve(); // Resolve instead of reject so the loop continues
        };
        audio.play().catch((err) => {
          console.error('Audio play() failed:', err);
          resolve(); // Resolve instead of reject so the loop continues
        });
      } catch (err) {
        console.error('Audio setup error:', err);
        resolve(); // Resolve instead of reject so the loop continues
      }
    });
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  return { playAudio, stopAudio };
}
