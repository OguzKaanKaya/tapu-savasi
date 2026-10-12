import { useState } from 'react';

/** Ana menüye dön. Oyun sürüyorsa kısa bir onay ister. */
export function LeaveButton({ inProgress, onLeave }: { inProgress: boolean; onLeave: () => void }) {
  const [sure, setSure] = useState(false);
  if (inProgress && sure) {
    return (
      <span className="kick-confirm">
        <span className="small">Oyun sürüyor. Çıkarsan sıran gelince beklenir; aynı kodla geri dönebilirsin.</span>
        <button type="button" className="danger tiny" onClick={onLeave}>
          Çık
        </button>
        <button type="button" className="secondary tiny" onClick={() => setSure(false)}>
          Vazgeç
        </button>
      </span>
    );
  }
  return (
    <button type="button" className="secondary" onClick={() => (inProgress ? setSure(true) : onLeave())}>
      ← Ana menü
    </button>
  );
}
