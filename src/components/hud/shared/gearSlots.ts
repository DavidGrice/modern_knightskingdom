import type { ItemId } from '@/game/types';

// The helmet is the one piece of armour that is simply worn or not. The chestplate has tiers: its tiles are built from
// CHESTPLATES in InventoryPanel.tsx's EquipmentSection.
export type GearSlot = 'helmet';
export const SLOT_ITEM: Record<GearSlot, ItemId> = { helmet: 'helmet' };
export const SLOT_ICON: Record<GearSlot, string> = { helmet: '🪖' };
export const SLOT_LABEL: Record<GearSlot, string> = { helmet: 'Helmet' };
