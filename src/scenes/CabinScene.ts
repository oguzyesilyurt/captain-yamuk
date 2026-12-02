import type { UI } from '../ui/ui';
import { HuntScene } from './HuntScene';

/** Kabin ve Av, aynı bağlantılı gemi içini ve etkileşimleri kullanır. */
export class CabinScene extends HuntScene {
  constructor(ui: UI) { super(ui, 'cabin', 'cabin'); }
}
