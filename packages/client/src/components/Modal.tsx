import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Modallar document.body'ye render edilir; böylece blur/transform'lu bir panelin içinden açılsa da ekrana göre ortalanır.
export function ModalBackdrop({ className, onClose, children }: { className?: string; onClose?: () => void; children: ReactNode }) {
  return createPortal(
    <div
      className={`modal-backdrop${className ? ` ${className}` : ''}`}
      onClick={(e) => onClose && e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>,
    document.body,
  );
}
