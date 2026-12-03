/** Özgün, yuvarlak uçlu çizgi ikonlar (24×24). */
const wrap = (body: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  // DP hedef halkası üzerinde gemi
  shift: wrap(
    '<circle cx="12" cy="12" r="9" stroke-dasharray="2.2 2.6"/><path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3"/>' +
      '<path d="M6.6 13.2h10.8l-1.4 2.9a1.6 1.6 0 0 1-1.4.9H9.4a1.6 1.6 0 0 1-1.4-.9z" fill="currentColor" stroke="none"/>' +
      '<path d="M9.2 13.2v-2.6a1 1 0 0 1 1-1h3.6a1 1 0 0 1 1 1v2.6M12 9.6V7.4"/>',
  ),
  // Yuvarlak hatchback
  car: wrap(
    '<path d="M3 15.5v-2.2c0-.9.5-1.6 1.3-1.9l2-.7 2.2-3a2.4 2.4 0 0 1 1.9-.9h4.1c.8 0 1.5.4 1.9 1l2.1 3 1.4.4c.9.3 1.5 1.1 1.5 2v2.3"/>' +
      '<path d="M3 15.5h2.4M9.6 15.5h4.8M18.6 15.5H21"/><circle cx="7.5" cy="15.8" r="2.1"/><circle cx="16.5" cy="15.8" r="2.1"/>' +
      '<path d="M8.6 11h7.8M12.4 7.4V11"/>',
  ),
  // Yamuk çerçeve + büyüteç
  hunt: wrap(
    '<path d="M3.4 6.2l10.8-2.3 1.6 7.6" /><path d="M3.4 6.2l2.2 10.3 5.4-1.1"/><path d="M6.4 12.4l2.4-3 2 1.8 1.5-1.5"/>' +
      '<circle cx="16.2" cy="16" r="3.4"/><path d="M18.7 18.5l2.6 2.6"/>',
  ),
  // Kaptan şapkası
  cabin: wrap(
    '<path d="M4 12.6c0-3.4 3.6-6.1 8-6.1s8 2.7 8 6.1c0 .9-.6 1.5-1.4 1.6-4.4.6-8.8.6-13.2 0C4.6 14.1 4 13.5 4 12.6z"/>' +
      '<path d="M5.6 14.4l.6 2.4c3.8.9 7.8.9 11.6 0l.6-2.4"/><path d="M8 17.3c1.3 1.4 2.6 2 4 2s2.7-.6 4-2"/>' +
      '<path d="M10.6 9.8l1.4-1 1.4 1-.5 1.6h-1.8z" fill="currentColor"/>',
  ),
  trophy: wrap(
    '<path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H5.2a.7.7 0 0 0-.7.8c.3 2.2 1.5 3.6 3.3 4M16.5 6h2.3c.4 0 .7.4.7.8-.3 2.2-1.5 3.6-3.3 4"/>' +
      '<path d="M12 14v3.2M8.6 20.2h6.8l-.8-3H9.4z"/>',
  ),
  stats: wrap(
    '<path d="M4 20h16"/><rect x="5.2" y="12" width="3" height="5.6" rx="1.2"/><rect x="10.5" y="8.4" width="3" height="9.2" rx="1.2"/><rect x="15.8" y="10.6" width="3" height="7" rx="1.2"/>' +
      '<path d="M5.5 8.2l5-3.6 3.4 2.4 4.6-3.2"/>',
  ),
  settings: wrap(
    '<circle cx="12" cy="12" r="3.1"/>' +
      '<path d="M12 2.8l1.6 2.3 2.7-.7.7 2.7 2.7.8-.7 2.7 2.2 1.4-2.2 1.4.7 2.7-2.7.8-.7 2.7-2.7-.7L12 21.2l-1.6-2.3-2.7.7-.7-2.7-2.7-.8.7-2.7L2.8 12l2.2-1.4-.7-2.7 2.7-.8.7-2.7 2.7.7z"/>',
  ),
  lock: wrap('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  chevron: wrap('<path d="M9.5 6l6 6-6 6"/>'),
  phone: wrap('<rect x="6.5" y="2.5" width="11" height="19" rx="2.8"/><path d="M10.5 5.5h3"/><circle cx="12" cy="18" r=".9"/>'),
} as const;

export type IconName = keyof typeof ICONS;
