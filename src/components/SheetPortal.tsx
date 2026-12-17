/**
 * SheetPortal — lets a sheet be declared where its state lives and drawn where a
 * sheet belongs: over the whole screen.
 *
 * ── THE BUG THIS EXISTS FOR (4.1.0) ───────────────────────────────────────
 *
 * `SheetFrame` is an absolute layer that fills its PARENT. That is right when
 * the parent is the screen, which is where every sheet used to be drawn. 4.1
 * gave Settings rows that open a sheet from inside its `ScrollView` — and there
 * the parent is the scroll's content: the scrim dimmed the whole long page, the
 * pane sat at the foot of the CONTENT rather than of the screen, and every
 * section after it painted over the pane, which made it look see-through.
 *
 * ── WHY A PORTAL, AND WHY OPT-IN ──────────────────────────────────────────
 *
 * Lifting each sheet's state up to the screen root would fix it one sheet at a
 * time and tangle every settings row into the screen. A portal keeps the row
 * owning its sheet. Rejected: a React Native `Modal` (its own window, which
 * breaks this app's own keyboard handling — see `overlay.ts`), and routing
 * EVERY sheet through the host automatically: a portalled element is rendered
 * under the host, so it loses any context provided between the host and where
 * it was written (Focus mode's pending Done, a parent sheet's dismiss). Sheets
 * that already render at the screen root are correct where they are, so only a
 * sheet written inside a scroll or a row opts in, by wrapping itself here.
 *
 * ── WHERE THE HOST IS ─────────────────────────────────────────────────────
 *
 * One per navigation layer: each root's (`navigation/ShellStage.tsx`, inside
 * that layer's blur gate, so a portalled pane still draws its glass) and each
 * pushed screen's (`navigation/PushHost.tsx` — Settings is one) — so a pane
 * leaves with its screen. With no host above it — a render test of a lone component — a portal
 * draws its children in place, which is what they did before.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { View } from 'react-native';

type Slots = Readonly<Record<string, ReactNode>>;

interface HostApi {
  mount: (key: string, node: ReactNode) => void;
  unmount: (key: string) => void;
}

const HostContext = createContext<HostApi | null>(null);

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** A slot table with one entry set — a new object, so React sees the change. */
export function withSlot(slots: Slots, key: string, node: ReactNode): Slots {
  return { ...slots, [key]: node };
}

/** A slot table without `key`; the same object when it was not there. */
export function withoutSlot(slots: Slots, key: string): Slots {
  if (!(key in slots)) return slots;
  const rest: Record<string, ReactNode> = { ...slots };
  delete rest[key];
  return rest;
}

/**
 * Draws its children, then every portalled node above them. `children` is
 * passed through untouched, so a slot changing re-renders only the overlay,
 * never the screen under it.
 */
export function SheetHost({ children }: { children: ReactNode }) {
  const [slots, setSlots] = useState<Slots>({});
  const mount = useCallback((key: string, node: ReactNode) => {
    setSlots((current) => withSlot(current, key, node));
  }, []);
  const unmount = useCallback((key: string) => {
    setSlots((current) => withoutSlot(current, key));
  }, []);
  const api = useMemo(() => ({ mount, unmount }), [mount, unmount]);
  const keys = Object.keys(slots);

  return (
    <HostContext.Provider value={api}>
      {children}
      {keys.map((key) => (
        <View key={key} pointerEvents="box-none" style={FILL}>
          {slots[key]}
        </View>
      ))}
    </HostContext.Provider>
  );
}

/** Draws `children` in the nearest `SheetHost`, or in place when there is none. */
export function SheetPortal({ children }: { children: ReactNode }) {
  const host = useContext(HostContext);
  const key = useId();

  /* Every render hands the host the latest element, so the portalled sheet
     sees new props exactly as it would in place. No loop: the host renders its
     own `children` by reference, so its update does not re-render this. */
  useEffect(() => {
    host?.mount(key, children);
  }, [host, key, children]);
  useEffect(() => {
    if (!host) return undefined;
    return () => host.unmount(key);
  }, [host, key]);

  return host ? null : <>{children}</>;
}
