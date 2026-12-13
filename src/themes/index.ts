import { fantasy } from './fantasy';
import { soldier } from './soldier';
import type { Theme } from './theme';

export const THEMES: Theme[] = [soldier, fantasy];

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? soldier;
}
