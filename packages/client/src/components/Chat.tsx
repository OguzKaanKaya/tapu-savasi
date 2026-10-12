import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../useConnection';

/** Sohbet kutusu: mesajlar üstte kayar, yazma alanı altta sabit. */
export function Chat({ messages, onSend }: { messages: ChatMessage[]; onSend: (t: string) => void }) {
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Sadece sohbet kutusunu kaydır, sayfayı değil
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages.length]);

  return (
    <div className="chat">
      <div className="messages" ref={box}>
        {messages.length === 0 && <p className="empty">Henüz mesaj yok</p>}
        {messages.map((m) => (
          <p key={m.id}>
            <b>{m.from}:</b> {m.text}
          </p>
        ))}
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onSend(text);
          setText('');
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Bir şey yaz..." />
        <button type="submit" aria-label="Gönder">
          Gönder
        </button>
      </form>
    </div>
  );
}
