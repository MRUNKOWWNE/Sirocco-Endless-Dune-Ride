import React, { useState } from 'react';
import {
  BAZAAR_ITEMS,
  getActiveEquipment,
  getBazaarCurrency,
  getUnlockedItems,
  setActiveEquipment,
  unlockBazaarItem,
} from '../game/bazaar';

interface ShopModalProps {
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({ onClose }) => {
  const [currency, setCurrency] = useState(() => getBazaarCurrency());
  const [unlocked, setUnlocked] = useState(() => getUnlockedItems());
  const [equip, setEquip] = useState(() => getActiveEquipment());

  const handleBuyOrEquip = (itemId: string, price: number, category: 'scarf' | 'board' | 'trail') => {
    if (!unlocked.includes(itemId)) {
      const success = unlockBazaarItem(itemId, price);
      if (success) {
        setCurrency(getBazaarCurrency());
        setUnlocked(getUnlockedItems());
      }
    } else {
      const nextEquip = { ...equip };
      if (category === 'scarf') nextEquip.scarfId = itemId;
      else if (category === 'board') nextEquip.boardId = itemId;
      else if (category === 'trail') nextEquip.trailId = itemId;
      setActiveEquipment(nextEquip);
      setEquip(nextEquip);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(18, 14, 12, 0.65)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bazaar-heading"
    >
      <div
        className="w-full max-w-lg rounded-2xl p-6 sm:p-7 text-[#fbf3e8]"
        style={{
          background: 'rgba(28, 22, 20, 0.96)',
          border: '1px solid rgba(255, 244, 228, 0.18)',
          boxShadow: '0 24px 60px rgba(10, 6, 4, 0.5)',
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="bazaar-heading" className="font-display text-2xl font-semibold tracking-tight">
              Nomad Bazaar
            </h2>
            <p className="text-xs text-[#d6bfa3] mt-0.5">
              Spend score points to unlock cosmetic gear &amp; trails.
            </p>
          </div>
          <div
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#f6c778] tabular-nums"
            style={{
              background: 'rgba(212, 93, 59, 0.22)',
              border: '1px solid rgba(246, 199, 120, 0.4)',
            }}
            data-testid="bazaar-currency"
          >
            {currency.toLocaleString()} pts available
          </div>
        </div>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {BAZAAR_ITEMS.map((item) => {
            const isUnlocked = unlocked.includes(item.id);
            const isEquipped =
              (item.category === 'scarf' && equip.scarfId === item.id) ||
              (item.category === 'board' && equip.boardId === item.id) ||
              (item.category === 'trail' && equip.trailId === item.id);
            const canAfford = currency >= item.price;

            return (
              <div
                key={item.id}
                className="rounded-xl p-3.5 flex items-center justify-between gap-4 border"
                style={{
                  background: isEquipped ? 'rgba(212, 93, 59, 0.16)' : 'rgba(38, 31, 28, 0.85)',
                  borderColor: isEquipped ? 'rgba(245, 190, 79, 0.45)' : 'rgba(251, 243, 232, 0.1)',
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center font-bold text-sm shadow-inner"
                    style={{ backgroundColor: item.colorHex, color: '#fffaf2' }}
                  >
                    ✨
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#fbf3e8] truncate">
                      {item.name}
                    </div>
                    <div className="text-xs text-[#d6bfa3] mt-0.5 truncate">
                      {item.description}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleBuyOrEquip(item.id, item.price, item.category)}
                  disabled={!isUnlocked && !canAfford}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isEquipped
                      ? 'bg-[#9ee0b8] text-[#122218]'
                      : isUnlocked
                        ? 'bg-[#312824] hover:bg-[#3d322d] text-[#efe0cd]'
                        : canAfford
                          ? 'bg-[#d45d3b] hover:bg-[#c14d2c] text-[#fffaf2]'
                          : 'bg-[#261f1c] text-[#8a7258] opacity-60 cursor-not-allowed'
                  }`}
                >
                  {isEquipped ? 'Equipped' : isUnlocked ? 'Equip' : `Unlock (${item.price} pts)`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl font-display font-semibold text-sm bg-[#312824] hover:bg-[#3d322d] text-[#fffaf2] transition-colors cursor-pointer"
          >
            Return to Desert
          </button>
        </div>
      </div>
    </div>
  );
};
