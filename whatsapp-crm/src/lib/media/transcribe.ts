/**
 * Voice-note transcription (Egyptian Arabic) through Groq's Whisper.
 * Best effort: returns null on any failure or when GROQ_API_KEY is unset.
 * Audio bytes go only to Groq; nothing else leaves the server.
 */
const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const MAX_AUDIO_BYTES = 6 * 1024 * 1024;

export async function transcribeAudio(
  bytes: Uint8Array,
  mimeType: string,
): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key || bytes.byteLength === 0 || bytes.byteLength > MAX_AUDIO_BYTES) return null;
  const base = mimeType.split(";")[0].trim().toLowerCase();
  const ext = base.includes("ogg") || base.includes("opus") ? "ogg" : base.includes("mpeg") ? "mp3" : "m4a";
  try {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(bytes)], { type: base }), `voice.${ext}`);
    form.append("model", "whisper-large-v3");
    form.append("language", "ar");
    form.append("response_format", "json");
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.warn("[transcribe] groq status", res.status);
      return null;
    }
    const data = (await res.json()) as { text?: unknown };
    const text = typeof data.text === "string" ? data.text.trim() : "";
    return text ? text.slice(0, 4000) : null;
  } catch (error) {
    console.warn("[transcribe] failed:", error instanceof Error ? error.message : error);
    return null;
  }
}
