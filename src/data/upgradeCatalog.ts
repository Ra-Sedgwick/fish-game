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
        <path d="M5 15C5 8.5 10.2 5.5 17 5.5C23.8 5.5 29 8.5 29 15H25L22.5 12L20 15.5L17 12L14 15.5L11.5 12L9 15H5Z" fill="#e2ecf5"/>
        <path d="M5 19C5 25.5 10.2 28.5 17 28.5C23.8 28.5 29 25.5 29 19H25L22.5 22L20 18.5L17 22L14 18.5L11.5 22L9 19H5Z" fill="#90a3b2"/>
        <path d="M5.5 13.5C6.8 8.8 11.2 6.2 17 6.2C22.8 6.2 27.2 8.8 28.5 13.5" stroke="#465463" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M5.5 20.5C6.8 25.2 11.2 27.8 17 27.8C22.8 27.8 27.2 25.2 28.5 20.5" stroke="#465463" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    `,
  },
];

export function getUpgradeDefinition(id: UpgradeId): UpgradeDefinition | undefined {
  return UPGRADE_CATALOG.find((u) => u.id === id);
}
