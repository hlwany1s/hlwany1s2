-- 7lwany: text transcript of inbound voice notes (filled by the webhook via Groq Whisper).
alter table public.messages add column if not exists transcript text;
