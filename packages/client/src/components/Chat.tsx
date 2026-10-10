import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../useConnection';

export function Chat({ messages, onSend, height = 200 }: { messages: ChatMessage[]; onSend: (t: string) => void; height?: number }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Sadece sohbet kutusunu kaydır, sayfayı değil
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages.length]);

  return (
    <section className="card chat">
      <h2>Sohbet</h2>
      <div className="messages" ref={box} style={{ height }}>
        {messages.map((m) => (
          <p key={m.id}>
            <b>{m.from}:</b> {m.text}
          </p>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onSend(text);
          setText('');
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Mesaj yaz" />
        <button type="submit">Gönder</button>
      </form>
    </section>
  );
}
