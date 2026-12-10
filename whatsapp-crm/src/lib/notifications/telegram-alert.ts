/**
 * 7lwany: phone alert on Telegram when a customer starts / reopens a chat.
 * Plain text only (no parse_mode) so customer text can't inject markup.
 * Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID; silently does nothing otherwise.
 */
export async function sendTelegramAlert(args: {
  name: string | null | undefined;
  phone: string | null | undefined;
  preview: string | null | undefined;
  link?: string | null;
}): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;
  const clean = (v: string | null | undefined, max: number) =>
    (v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
  const lines = [
    "💬 رسالة واتساب جديدة",
    `👤 ${clean(args.name, 60) || "عميل"}${args.phone ? ` (+${clean(args.phone, 20)})` : ""}`,
    clean(args.preview, 200),
    args.link ?? "",
  ].filter(Boolean);
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: lines.join("\n"), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    console.warn("[telegram-alert] failed:", error instanceof Error ? error.message : error);
  }
}
