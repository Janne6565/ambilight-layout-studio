import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";

const DURATION_MS = 4500;
const ToastContext = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const element = useRef<HTMLDivElement>(null);
  const show = useCallback((text: string) => setToast({ text }), []);

  useEffect(() => {
    if (!toast) return;
    const target = element.current;
    // A popover shown last lies above everything, also above an open dialog.
    target?.showPopover?.();
    const timer = setTimeout(() => setToast(null), DURATION_MS);
    return () => {
      clearTimeout(timer);
      target?.hidePopover?.();
    };
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div
        ref={element}
        popover="manual"
        role="status"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-6 m-auto w-fit max-w-[80vw] rounded-3xl bg-ink px-5.5 py-3 font-semibold text-[14px] text-ground shadow-[0_12px_40px_rgb(0_0_0/50%)]"
      >
        {toast?.text}
      </div>
    </ToastContext>
  );
}
