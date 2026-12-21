import { useEffect, useState } from "react";

type ToastKind = "success" | "info" | "error";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

type Listener = (items: ToastItem[]) => void;

let toastItems: ToastItem[] = [];
let listeners: Listener[] = [];
let nextId = 1;

function emit() {
  for (const listener of listeners) listener(toastItems);
}

function dismiss(id: number) {
  toastItems = toastItems.filter((item) => item.id !== id);
  emit();
}

function push(kind: ToastKind, message: string) {
  const id = nextId;
  nextId += 1;
  toastItems = [...toastItems, { id, kind, message }];
  emit();
  window.setTimeout(() => dismiss(id), 3200);
}

export const toast = {
  success: (message: string) => push("success", message),
  info: (message: string) => push("info", message),
  error: (message: string) => push("error", message),
};

export function ToastViewport() {
  const [items, setItems] = useState<ToastItem[]>(toastItems);

  useEffect(() => {
    listeners.push(setItems);
    return () => {
      listeners = listeners.filter((listener) => listener !== setItems);
    };
  }, []);

  return (
    <div className="ui-toast-viewport" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`ui-toast ui-toast-${item.kind}`} role="status">
          <span className="ui-toast-dot" />
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}
