import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, X } from 'lucide-react';

type Toast = { id: number; kind: 'ok' | 'error'; text: string };
const Ctx = createContext<(text: string, kind?: Toast['kind']) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const drop = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));
  const show = useCallback((text: string, kind: Toast['kind'] = 'ok') => {
    const id = next.current++;
    setToasts((t) => [...t.slice(-2), { id, kind, text }]);
    setTimeout(() => drop(id), kind === 'error' ? 7000 : 3500);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-60 flex flex-col items-center gap-2 xl:bottom-6">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg">
              {t.kind === 'ok' ? <CircleCheck className="size-5 shrink-0 text-[#7fd698]" /> : <CircleAlert className="size-5 shrink-0 text-[#ffb27a]" />}
              <span>{t.text}</span>
              <button onClick={() => drop(t.id)} aria-label="Dismiss message" className="-mr-1 rounded p-1 text-white/70 hover:text-white"><X className="size-4" /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
