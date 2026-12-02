import type { QualitySetting } from './save';

export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityProfile {
  level: QualityLevel;
  /** devicePixelRatio üst sınırı */
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Ek efektler (parçacık, köpük, post-process vb.) açık mı */
  effects: boolean;
  /** Dinamik çözünürlük ölçeği aralığı */
  minScale: number;
  maxScale: number;
}

export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', maxPixelRatio: 1, shadows: false, shadowMapSize: 0, effects: false, minScale: 0.6, maxScale: 1 },
  medium: { level: 'medium', maxPixelRatio: 1.5, shadows: true, shadowMapSize: 1024, effects: false, minScale: 0.65, maxScale: 1 },
  // Yüksek: kullanıcı seçtiyse dinamik çözünürlük netliği ezmez (en fazla %10 iner)
  high: { level: 'high', maxPixelRatio: 2, shadows: true, shadowMapSize: 2048, effects: true, minScale: 0.9, maxScale: 1 },
};

export const QUALITY_LABELS: Record<QualitySetting, string> = {
  auto: 'Otomatik',
  low: 'Düşük',
  medium: 'Orta',
  high: 'Yüksek',
};

export const isTouchDevice = (): boolean =>
  window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

/** "Otomatik" için cihaz tahmini. */
export function detectLevel(): QualityLevel {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency || 4;
  if (!isTouchDevice()) return cores >= 4 ? 'high' : 'medium';
  if ((mem !== undefined && mem <= 3) || cores <= 4) return 'low';
  return 'medium';
}

export function resolveQuality(setting: QualitySetting): QualityProfile {
  return QUALITY_PROFILES[setting === 'auto' ? detectLevel() : setting];
}
