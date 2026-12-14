/**
 * What to put in a model's system prompt so it can draw: the always-on guidance for the catalogues
 * on offer. Use it with any model (your own, OpenAI, Anthropic, the AI SDK); the LigaX public API
 * adds it server-side for you.
 */

import { LIGAX_CATALOG, type Catalog } from '../catalog';
import { UI_FORCE_LINE, uiGuidance, type UiLevel } from '../catalog-prompt';
import { combineCatalogs } from '../define-catalog';

export interface GenuiInstructionsOptions {
  /**
   * The catalogues a view may use. Default: the LigaX catalogue. Several are combined (later ones win
   * on a shared type), e.g. `[LIGAX_CATALOG, bank]`.
   */
  catalogs?: readonly Catalog[];
  /** `visual`: diagrams and charts only. Default `interactive`. */
  level?: UiLevel;
  /** The person asked for a visual answer this turn. */
  force?: boolean;
}

export function genuiInstructions(options: GenuiInstructionsOptions = {}): string {
  const catalogs = options.catalogs?.length ? options.catalogs : [LIGAX_CATALOG];
  const catalog =
    catalogs.length === 1
      ? catalogs[0]!
      : combineCatalogs(catalogs.map((c) => c.id).join('+'), catalogs);
  const text = uiGuidance(options.level ?? 'interactive', { catalog });
  return options.force ? `${text}\n${UI_FORCE_LINE}` : text;
}
