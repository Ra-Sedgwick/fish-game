import { PALETTE } from '../palette';
import type { FishId } from './fishCatalog';

export type UpgradeId = 'tuna_maki' | 'iron_jaws' | 'tesla_coil';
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
  /** Restricts an equipment upgrade to a specific fish species when set. */
  targetFish?: FishId;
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
    tag: 'Koi · 2× DMG',
    description: 'Bolted steel chompers for the Koi that double bite damage and extend attack reach.',
    cost: 6,
    category: 'equipment',
    targetFish: 'koi',
    modifiers: {
      damageBonus: 1,
      reachBonus: 0.33,
    },
    splashColor: PALETTE.ironLight,
    toastOnBuy: 'Equipped Iron Jaws! (Koi 2× Bite)',
    iconSvg: `
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <path d="M5 14L8 8L17 6L26 8L29 14H25.5L23 10.5L20 15L17 10.5L14 15L11 10.5L8.5 14H5Z" fill="#e2ecf5"/>
        <path d="M5 20L8 26L17 28L26 26L29 20H25.5L23 23.5L20 19L17 23.5L14 19L11 23.5L8.5 20H5Z" fill="#90a3b2"/>
        <path d="M5 13.5L8 7.5L17 5.5L26 7.5L29 13.5" stroke="#465463" stroke-width="2.2" stroke-linejoin="miter"/>
        <path d="M5 20.5L8 26.5L17 28.5L26 26.5L29 20.5" stroke="#465463" stroke-width="2.2" stroke-linejoin="miter"/>
      </svg>
    `,
  },
  {
    id: 'tesla_coil',
    name: 'Tesla Coil',
    tag: 'Catfish · 2× DMG',
    description: 'Bolted battery & copper Tesla spire for the Catfish that unleashes 2× damage electric shocks.',
    cost: 6,
    category: 'equipment',
    targetFish: 'catfish',
    modifiers: {
      damageBonus: 1,
      reachBonus: 0.33,
    },
    splashColor: PALETTE.electricCyan,
    toastOnBuy: 'Bolted on Tesla Coil! (Catfish 2× Shock)',
    iconSvg: `
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <rect x="13" y="13" width="8" height="14" rx="1.5" fill="#d98744" stroke="#8f4c24" stroke-width="1.5"/>
        <line x1="12" y1="16.5" x2="22" y2="16.5" stroke="#3ef2ff" stroke-width="1.8"/>
        <line x1="12" y1="20.5" x2="22" y2="20.5" stroke="#3ef2ff" stroke-width="1.8"/>
        <circle cx="17" cy="9" r="3" fill="#e8b948"/>
        <path d="M8 7L12 12L9 13L13 18" stroke="#fff05a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M26 7L22 12L25 13L21 18" stroke="#3ef2ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
  },
];

export function getUpgradeDefinition(id: UpgradeId): UpgradeDefinition | undefined {
  return UPGRADE_CATALOG.find((u) => u.id === id);
}
