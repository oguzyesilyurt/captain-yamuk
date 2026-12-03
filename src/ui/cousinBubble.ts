import { COUSINS, GROUP_NAME, cousinOf, type CousinLine } from '../game/cousins/cousins';
import { mediaEl } from '../game/cousins/media';
import { h } from './ui';

/** Kuzenler balonunun başlığı ve gövdesi (DP, TikTuk ve telefon ortak kullanır). */
export function cousinBody(line: Pick<CousinLine, 'from' | 'text' | 'media'>, opts: { group?: boolean; px?: number } = {}): HTMLElement[] {
  const id = cousinOf(line.from);
  const color = id ? COUSINS[id].color : '#2e9a63';
  const head = h(
    'div',
    { class: 'cz-head' },
    h('span', { class: 'cz-av', style: `background:${color}` }, line.from[0]),
    ...(opts.group === false ? [h('b', {}, line.from)] : [h('b', {}, GROUP_NAME), h('span', {}, `· ${line.from}`)]),
  );
  const body: HTMLElement[] = [head];
  if (line.text) body.push(h('p', {}, line.text));
  if (line.media) {
    const img = mediaEl(line.media, opts.px ?? (line.media.startsWith('st:') ? 64 : 84), line.media.startsWith('st:') ? `${line.from} sticker gönderdi` : `${line.from} fotoğraf gönderdi`);
    if (img) body.push(img);
  }
  return body;
}
