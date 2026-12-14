"use client";

/**
 * Singleton voice-preview player. Plays short server-synthesized samples
 * through one shared <audio> element so only one preview runs at a time.
 */

let audioEl: HTMLAudioElement | null = null;
let currentId: string | null = null;
const listeners = new Set<(id: string | null) => void>();

function emit() {
  listeners.forEach((l) => l(currentId));
}

export function onPreviewState(listener: (id: string | null) => void): () => void {
  listeners.add(listener);
  listener(currentId);
  return () => listeners.delete(listener);
}

export function isPreviewing(id: string): boolean {
  return currentId === id;
}

export function stopPreview() {
  if (audioEl) {
    audioEl.pause();
    audioEl.src = "";
  }
  currentId = null;
  emit();
}

export async function playVoicePreview(voiceId: string, onError?: (message: string) => void): Promise<void> {
  if (currentId === voiceId) {
    stopPreview();
    return;
  }
  stopPreview();
  try {
    const res = await fetch(`/api/preview?voiceId=${encodeURIComponent(voiceId)}`);
    if (!res.ok) {
      // graceful fallback: speak with the on-device voice
      const spoke = speakOnDevice("This is how I sound — warm, natural and alive.");
      if (!spoke && onError) onError("Preview unavailable — the synthesis engine could not be reached.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    audioEl = audioEl ?? new Audio();
    audioEl.src = url;
    audioEl.onended = () => { currentId = null; emit(); URL.revokeObjectURL(url); };
    audioEl.onerror = () => { currentId = null; emit(); if (onError) onError("Could not play the preview."); };
    currentId = voiceId;
    emit();
    await audioEl.play();
  } catch {
    currentId = null;
    emit();
    const spoke = speakOnDevice("This is how I sound — warm, natural and alive.");
    if (!spoke && onError) onError("Preview unavailable — the synthesis engine could not be reached.");
  }
}

function speakOnDevice(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.onstart = () => { currentId = "__ondevice__"; emit(); };
    utterance.onend = () => { currentId = null; emit(); };
    utterance.onerror = () => { currentId = null; emit(); };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
