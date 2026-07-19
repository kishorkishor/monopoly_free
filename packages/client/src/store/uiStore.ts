import { create } from "zustand";

interface UiStore {
  selectedTilePos: number | null;
  tradeOpen: boolean;
  tradePartnerId: string | null;
  selectTile(pos: number | null): void;
  openTrade(partnerId?: string | null): void;
  closeTrade(): void;
}

export const useUiStore = create<UiStore>((set) => ({
  selectedTilePos: null,
  tradeOpen: false,
  tradePartnerId: null,
  selectTile: (pos) => set({ selectedTilePos: pos }),
  openTrade: (partnerId = null) => set({ tradeOpen: true, tradePartnerId: partnerId }),
  closeTrade: () => set({ tradeOpen: false, tradePartnerId: null }),
}));
