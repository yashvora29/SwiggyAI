import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Dish, Me } from '../../../shared/types.ts';
import { Button, Modal } from '../components/ui.tsx';
import { api, currentStudentId, errorText, RequestError, setStudentId } from '../lib/api.ts';
import { useToast } from './useToast.tsx';

interface StudentCtx {
  me: Me | null;
  error: string | null;
  studentId: string;
  reload: () => void;
  setMe: (me: Me) => void;
  switchTo: (id: string) => void;
  /** Send a change that answers with the refreshed student. Shows errors as a toast and returns whether it worked. */
  save: (method: string, path: string, body?: unknown, done?: string) => Promise<boolean>;
  /** Add to cart, asking first when it would replace the cart or break a dietary need. */
  addToCart: (dish: Dish, qty?: number) => Promise<void>;
}
const Ctx = createContext<StudentCtx | null>(null);
export const useStudent = () => useContext(Ctx)!;
/** For pages, which only render once the student has loaded. */
export const useMe = () => useStudent().me!;

type Ask = { dish: Dish; qty: number; code: string; message: string; opts: { replace?: boolean; acknowledgeConflicts?: boolean } };

export function StudentProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [studentId, setId] = useState(currentStudentId);
  const [question, setQuestion] = useState<Ask | null>(null);

  const reload = useCallback(() => {
    setError(null);
    api<Me>('GET', '/me').then(
      (m) => { if (m.student.id === currentStudentId()) setMe(m); },
      (e) => {
        // A remembered student that no longer exists should not lock the app.
        if (e instanceof RequestError && e.status === 404 && currentStudentId() !== 'riya') { setStudentId('riya'); setId('riya'); }
        else setError(errorText(e));
      },
    );
  }, []);
  useEffect(reload, [reload, studentId]);

  const switchTo = useCallback((id: string) => { setStudentId(id); setMe(null); setId(id); }, []);

  const save = useCallback(async (method: string, path: string, body?: unknown, done?: string) => {
    try {
      setMe(await api<Me>(method, path, body));
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(errorText(e), 'error');
      return false;
    }
  }, [toast]);

  const add = useCallback(async (dish: Dish, qty: number, opts: Ask['opts']) => {
    try {
      setMe(await api<Me>('POST', '/cart/items', { dishId: dish.id, qty, ...opts }));
      setQuestion(null);
      toast(`${dish.name} added to your cart.`);
    } catch (e) {
      if (e instanceof RequestError && (e.code === 'different_restaurant' || e.code === 'dietary_conflict')) {
        setQuestion({ dish, qty, code: e.code, message: e.message, opts });
      } else {
        setQuestion(null);
        toast(errorText(e), 'error');
      }
    }
  }, [toast]);

  const value = useMemo<StudentCtx>(
    () => ({ me, error, studentId, reload, setMe, switchTo, save, addToCart: (d, q = 1) => add(d, q, {}) }),
    [me, error, studentId, reload, switchTo, save, add],
  );
  const dietary = question?.code === 'dietary_conflict';
  return (
    <Ctx.Provider value={value}>
      {children}
      <Modal open={!!question} onClose={() => setQuestion(null)} title={dietary ? 'This may not be safe for you' : 'Start a new cart?'}>
        {question && (
          <>
            <p className={dietary ? 'rounded-xl bg-bad-tint p-4 font-medium text-bad' : 'text-soft'}>{question.message}</p>
            <p className="mt-3 text-soft">{dietary ? 'Only continue if this is for someone else.' : `Adding ${question.dish.name} will empty your current cart.`}</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button look="secondary" onClick={() => setQuestion(null)}>{dietary ? 'Go back' : 'Keep my cart'}</Button>
              <Button
                look={dietary ? 'danger' : 'primary'}
                onClick={() => add(question.dish, question.qty, { ...question.opts, ...(dietary ? { acknowledgeConflicts: true } : { replace: true }) })}
              >
                {dietary ? 'Add anyway' : 'Empty cart and add'}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </Ctx.Provider>
  );
}
