// Vibrazioni brevi sui momenti importanti (telefoni Android e WebView; iOS Safari le ignora, nell'app per iPhone il plugin Haptics).
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { audioSettings } from '../audio/engine';

export function buzz(ms: number | number[]) {
  if (!audioSettings().vibration) return; // spenta dalle impostazioni audio
  if (Capacitor.getPlatform() === 'ios') { // navigator.vibrate non esiste su iPhone: colpo leggero, medio o forte secondo la durata
    const d = Array.isArray(ms) ? Math.max(...ms) : ms;
    void Haptics.impact({ style: d < 25 ? ImpactStyle.Light : d < 60 ? ImpactStyle.Medium : ImpactStyle.Heavy }).catch(() => {});
    return;
  }
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* non supportato: nessun problema */
  }
}
