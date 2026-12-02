/**
 * تفريغ الرسائل الصوتية عبر Cloudflare Workers AI (Whisper) — ضمن الحصة المجانية اليومية.
 */
import { getCfEnv } from "./cfEnv";
import { mediaKeyFromUrl, storageGet } from "../storage";

export type TranscribeOptions = {
  audioUrl: string;
  language?: string;
  prompt?: string;
};

export type WhisperSegment = { id: number; start: number; end: number; text: string };

export type WhisperResponse = {
  task: "transcribe";
  language: string;
  duration: number;
  text: string;
  segments: WhisperSegment[];
};

export type TranscriptionResponse = WhisperResponse;

export type TranscriptionError = {
  error: string;
  code: "FILE_TOO_LARGE" | "INVALID_FORMAT" | "TRANSCRIPTION_FAILED" | "UPLOAD_FAILED" | "SERVICE_ERROR";
  details?: string;
};

const MAX_AUDIO_BYTES = 16 * 1024 * 1024;

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(binary);
}

export async function transcribeAudio(options: TranscribeOptions): Promise<TranscriptionResponse | TranscriptionError> {
  const ai = getCfEnv()?.AI;
  if (!ai) return { error: "ميزة تفريغ الصوت غير مفعّلة على هذا الخادم", code: "SERVICE_ERROR" };
  const key = mediaKeyFromUrl(options.audioUrl) ?? options.audioUrl.replace(/^\/+/, "");
  const file = await storageGet(key);
  if (!file) return { error: "الملف الصوتي غير موجود", code: "UPLOAD_FAILED" };
  if (file.body.byteLength > MAX_AUDIO_BYTES) return { error: "الملف الصوتي كبير جداً للتفريغ", code: "FILE_TOO_LARGE" };
  try {
    const result = (await ai.run("@cf/openai/whisper-large-v3-turbo", {
      audio: toBase64(file.body),
      language: options.language,
      initial_prompt: options.prompt,
    })) as { text?: string; transcription_info?: { language?: string; duration?: number }; segments?: WhisperSegment[] };
    return {
      task: "transcribe",
      language: result.transcription_info?.language ?? options.language ?? "ar",
      duration: result.transcription_info?.duration ?? 0,
      text: result.text ?? "",
      segments: result.segments ?? [],
    };
  } catch (err) {
    return { error: "تعذّر تفريغ الرسالة الصوتية", code: "TRANSCRIPTION_FAILED", details: err instanceof Error ? err.message : String(err) };
  }
}
