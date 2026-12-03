import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot, Step, Trace } from "../engine/types";

/** Fraction of a one-way step spent travelling; the rest is a pause to read. */
export const ARRIVE = 0.7;
/** For round trips: out until 0.42, back until 0.84. */
export const RT_OUT = 0.42;
export const RT_BACK = 0.84;

export const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

export function stepDuration(s: Step): number {
  if (s.packets.some((p) => p.back)) return 2600;
  if (s.packets.length) return 1700;
  if (s.at.length) return 1400;
  return 1800;
}

/** Progress at which the step's state change becomes visible. */
export function applyAt(s: Step): number {
  if (s.packets.some((p) => p.back)) return RT_OUT;
  if (s.packets.length) return ARRIVE;
  return 0.35;
}

export function snapshotAt(trace: Trace, i: number, p: number): Snapshot {
  if (i < 0) return trace.initial;
  const s = trace.steps[Math.min(i, trace.steps.length - 1)];
  if (!s) return trace.initial;
  if (p >= applyAt(s)) return s.snap;
  return i > 0 ? trace.steps[i - 1].snap : trace.initial;
}

export interface Player {
  i: number;
  p: number;
  playing: boolean;
  speed: number;
  stepMode: boolean;
  atEnd: boolean;
  setSpeed: (s: number) => void;
  setStepMode: (b: boolean) => void;
  toggle: () => void;
  back: () => void;
  fwd: () => void;
  restart: () => void;
  jump: (k: number) => void;
  end: () => void;
}

/** Plays a trace step by step with requestAnimationFrame, at a chosen speed. */
export function usePlayer(trace: Trace | null): Player {
  const [pos, setPos] = useState({ i: -1, p: 1 });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [stepMode, setStepMode] = useState(false);
  const posRef = useRef(pos);
  const stopAfterStep = useRef(false);
  const stepModeRef = useRef(stepMode);
  stepModeRef.current = stepMode;

  const set = useCallback((v: { i: number; p: number }) => {
    posRef.current = v;
    setPos(v);
  }, []);

  useEffect(() => {
    stopAfterStep.current = false;
    if (trace) {
      set({ i: 0, p: 0 });
      setPlaying(true);
    } else {
      set({ i: -1, p: 1 });
      setPlaying(false);
    }
  }, [trace, set]);

  useEffect(() => {
    if (!playing || !trace || !trace.steps.length) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      let { i, p } = posRef.current;
      if (i < 0) {
        i = 0;
        p = 0;
      }
      p += (dt * speed) / stepDuration(trace.steps[i]);
      if (p >= 1) {
        const lastStep = i >= trace.steps.length - 1;
        if (lastStep || stepModeRef.current || stopAfterStep.current) {
          stopAfterStep.current = false;
          set({ i, p: 1 });
          setPlaying(false);
          return;
        }
        i++;
        p = 0;
      }
      set({ i, p });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, trace, set]);

  const n = trace?.steps.length ?? 0;
  // Right after a switch to a shorter trace, the old position is still set for one render.
  const i = Math.min(pos.i, n - 1);
  const atEnd = !trace || (i >= n - 1 && pos.p >= 1);

  const toggle = useCallback(() => {
    if (!trace || !n) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    const { i, p } = posRef.current;
    if (i >= n - 1 && p >= 1) set({ i: 0, p: 0 });
    else if (p >= 1) set({ i: i + 1, p: 0 });
    setPlaying(true);
  }, [trace, n, playing, set]);

  const back = useCallback(() => {
    setPlaying(false);
    const { i } = posRef.current;
    set({ i: Math.max(-1, i - 1), p: 1 });
  }, [set]);

  const fwd = useCallback(() => {
    if (!trace) return;
    const { i, p } = posRef.current;
    if (i >= n - 1 && p >= 1) return;
    if (p < 1) {
      set({ i, p: 1 });
      setPlaying(false);
      return;
    }
    set({ i: i + 1, p: 0 });
    stopAfterStep.current = true;
    setPlaying(true);
  }, [trace, n, set]);

  const restart = useCallback(() => {
    if (!trace) return;
    stopAfterStep.current = false;
    set({ i: 0, p: 0 });
    setPlaying(true);
  }, [trace, set]);

  const jump = useCallback(
    (k: number) => {
      setPlaying(false);
      set({ i: k, p: 1 });
    },
    [set],
  );

  const end = useCallback(() => {
    setPlaying(false);
    set({ i: n - 1, p: 1 });
  }, [n, set]);

  return {
    i,
    p: pos.p,
    playing,
    speed,
    stepMode,
    atEnd,
    setSpeed,
    setStepMode,
    toggle,
    back,
    fwd,
    restart,
    jump,
    end,
  };
}
