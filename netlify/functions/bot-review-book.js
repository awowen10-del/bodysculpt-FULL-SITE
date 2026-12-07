// Netlify Function: bot-review-book  (v316.1)
//
// The WhatsApp bot review's scoreboard and change log (netlify/lib/bot-chats.js), as JSON, for Claude to
// read when Ash runs /6wc-bot-review. Behind the dashboard login like every /.netlify/ address. Read-only:
// Rapport writes to the book through the Grok connector (save_bot_score, log_bot_change).
import { readBook, bookText } from "../lib/bot-chats.js";
export default async (req) => {
  const book = await readBook();
  if (new URL(req.url).searchParams.get("text")) return new Response(bookText(book, 50), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return Response.json(book);
};
