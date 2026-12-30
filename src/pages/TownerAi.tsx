import { useState } from "react";
import { supabase } from "../lib/supabase";
import { Spinner } from "../components/Loader";

interface Msg { role: "user" | "assistant"; content: string }

export default function TownerAi() {
  const [messages, setMessages] = useState<Msg[]>([{ role: "assistant", content: "Hi! I'm PORTER AI. Ask me about booking a vehicle, fares, cancellations, loyalty points, or the status of your own bookings." }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setError(""); setInput("");
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("You need to be signed in.");
      const res = await fetch("/api/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: next }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "The assistant is unavailable right now.");
      setMessages((m) => [...m, { role: "assistant", content: body.reply }]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-6rem)] max-w-xl flex-col">
      <h1 className="font-display mb-3 text-2xl font-extrabold">PORTER AI</h1>
      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.map((m, i) => (
          <div key={i} className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "ml-auto bg-brand-500 text-white" : "card"}`}>{m.content}</div>
        ))}
        {busy && <div className="card max-w-[85%] px-4 py-2.5 text-sm"><Spinner size={14} /></div>}
      </div>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
      <div className="mt-3 flex gap-2">
        <input className="input" placeholder="Ask PORTER AI…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
        <button className="btn-primary !px-5" onClick={send} disabled={busy}>Send</button>
      </div>
      <p className="muted mt-2 text-xs">Answers about your bookings come only from your actual database records — the assistant never invents a status, driver or fare.</p>
    </div>
  );
}
