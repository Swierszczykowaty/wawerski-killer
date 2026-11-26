"use client";

import { createContext, useCallback, useContext, useState } from "react";

const ToastContext = createContext(() => {});

// Powiadomienia w rogu ekranu, znikają same po kilku sekundach.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (text, type = "info", ms = 3500) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((list) => [...list.filter((t) => t.text !== text), { id, text, type }]);
      setTimeout(() => remove(id), ms);
    },
    [remove]
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`} onClick={() => remove(t.id)}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
