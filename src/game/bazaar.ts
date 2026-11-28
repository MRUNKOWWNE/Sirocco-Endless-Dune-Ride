export interface BazaarItem {
  id: string;
  name: string;
  category: 'scarf' | 'board' | 'trail';
  price: number;
  description: string;
  colorHex: string;
}

export const BAZAAR_ITEMS: BazaarItem[] = [
  {
    id: 'scarf-crimson',
    name: 'Crimson Sirocco Scarf',
    category: 'scarf',
    price: 450,
    description: 'Vibrant crimson scarf flowing in desert thermals',
    colorHex: '#e84a5f',
  },
  {
    id: 'scarf-obsidian',
    name: 'Obsidian Twilight Scarf',
    category: 'scarf',
    price: 1100,
    description: 'Deep obsidian silk woven from starlit night winds',
    colorHex: '#2d3238',
  },
  {
    id: 'board-gold',
    name: 'Solar Gilded Board',
    category: 'board',
    price: 1800,
    description: 'Polished teak and gilded rail for effortless floating',
    colorHex: '#f5be4f',
  },
  {
    id: 'trail-stardust',
    name: 'Stardust Carving Ribbon',
    category: 'trail',
    price: 3200,
    description: 'Carve luminous star-dusted trenches in the dunes',
    colorHex: '#f4e0c4',
  },
];

const CURRENCY_STORAGE = 'sirocco_bazaar_currency';
const UNLOCKED_STORAGE = 'sirocco_unlocked_items';
const ACTIVE_EQUIP_STORAGE = 'sirocco_active_equipment';

export function getBazaarCurrency(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  return Number(window.localStorage.getItem(CURRENCY_STORAGE) || '0');
}

export function addBazaarCurrency(amount: number): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  const current = getBazaarCurrency();
  const next = current + Math.max(0, amount);
  window.localStorage.setItem(CURRENCY_STORAGE, String(next));
  return next;
}

export function getUnlockedItems(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return ['scarf-crimson'];
  try {
    const raw = window.localStorage.getItem(UNLOCKED_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as string[];
    }
  } catch {
    // ignore
  }
  return ['scarf-crimson'];
}

export function unlockBazaarItem(itemId: string, price: number): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const currency = getBazaarCurrency();
  const unlocked = getUnlockedItems();
  if (unlocked.includes(itemId)) return true;
  if (currency < price) return false;

  window.localStorage.setItem(CURRENCY_STORAGE, String(currency - price));
  unlocked.push(itemId);
  window.localStorage.setItem(UNLOCKED_STORAGE, JSON.stringify(unlocked));
  return true;
}

export interface ActiveEquipment {
  scarfId: string;
  boardId: string;
  trailId: string;
}

export function getActiveEquipment(): ActiveEquipment {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { scarfId: 'scarf-crimson', boardId: 'board-gold', trailId: 'trail-stardust' };
  }
  try {
    const raw = window.localStorage.getItem(ACTIVE_EQUIP_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        scarfId: parsed.scarfId || 'scarf-crimson',
        boardId: parsed.boardId || 'board-gold',
        trailId: parsed.trailId || 'trail-stardust',
      };
    }
  } catch {
    // ignore
  }
  return { scarfId: 'scarf-crimson', boardId: 'board-gold', trailId: 'trail-stardust' };
}

export function setActiveEquipment(equip: ActiveEquipment): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(ACTIVE_EQUIP_STORAGE, JSON.stringify(equip));
}
