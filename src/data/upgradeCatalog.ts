import { PALETTE } from '../palette';
import type { FishId } from './fishCatalog';

export type UpgradeId = 'tuna_maki' | 'iron_jaws';
export type UpgradeCategory = 'appearance' | 'equipment';

export interface UpgradeStatModifiers {
  damageBonus?: number;
  reachBonus?: number;
  speedMult?: number;
  maxHpBonus?: number;
}

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  tag: string;
  description: string;
  cost: number;
  category: UpgradeCategory;
  fishId?: FishId;
  modifiers?: UpgradeStatModifiers;
  splashColor: number;
  toastOnBuy: string;
  iconSvg: string;
}

export const UPGRADE_CATALOG: readonly UpgradeDefinition[] = [
  {
    id: 'tuna_maki',
    name: 'Tuna Maki',
    tag: 'Catfish Form',
    description: 'Ruby tuna roll that transforms you into a sleek whiskered river Catfish.',
    cost: 3,
    category: 'appearance',
    fishId: 'catfish',
    splashColor: PALETTE.catfishWhisker,
    toastOnBuy: 'Ate Tuna Maki! Transformed into Catfish!',
    iconSvg: `
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <circle cx="17" cy="17" r="14" fill="#1d2b25"/>
        <circle cx="17" cy="17" r="11" fill="#f7f5ee"/>
        <circle cx="17" cy="17" r="5.5" fill="#f04456"/>
      </svg>
    `,
  },
  {
    id: 'iron_jaws',
    name: 'Iron Jaws',
    tag: '2× Damage',
    description: 'Bolted steel chompers that double your bite damage and extend attack reach.',
    cost: 6,
    category: 'equipment',
    modifiers: {
      damageBonus: 1,
      reachBonus: 0.33,
    },
    splashColor: PALETTE.ironLight,
    toastOnBuy: 'Equipped Iron Jaws! (2× Bite Damage)',
    iconSvg: `
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <path d="M5 14L8 8L17 6L26 8L29 14H25.5L23 10.5L20 15L17 10.5L14 15L11 10.5L8.5 14H5Z" fill="#e2ecf5"/>
        <path d="M5 20L8 26L17 28L26 26L29 20H25.5L23 23.5L20 19L17 23.5L14 19L11 23.5L8.5 20H5Z" fill="#90a3b2"/>
        <path d="M5 13.5L8 7.5L17 5.5L26 7.5L29 13.5" stroke="#465463" stroke-width="2.2" stroke-linejoin="miter"/>
        <path d="M5 20.5L8 26.5L17 28.5L26 26.5L29 20.5" stroke="#465463" stroke-width="2.2" stroke-linejoin="miter"/>
      </svg>
    `,
  },
];

export function getUpgradeDefinition(id: UpgradeId): UpgradeDefinition | undefined {
  return UPGRADE_CATALOG.find((u) => u.id === id);
}
