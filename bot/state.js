// bot/state.js - EA state variables and management
export const state = {
  spike: true,
  uptick: false,
  lowtick: false,
  sell: false,
  buy: false,
  slum_sell: false,
  buy_prof: 0,
  ext_lvl: 0,
  base_balance: parseFloat(process.env.ROOT_BALANCE || '100'),
  base_lot: parseFloat(process.env.LOT_SIZE || '0.2'),
  positions: [], // Track {id, type, profit, openPrice, sl, tp, volume}
  hasPosition: () => state.positions.length > 0,
  updateBalance: (newBalance) => {
    const changeRate = parseFloat(process.env.CHANGE_RATE || '0.25');
    if (newBalance / state.base_balance > 1 + changeRate) {
      state.base_balance = newBalance;
      state.base_lot += 0.1;
      console.log(`Lot increased to ${state.base_lot}, balance ${state.base_balance}`);
    }
  },
  addPosition: (pos) => state.positions.push(pos),
  removePosition: (id) => {
    state.positions = state.positions.filter(p => p.id !== id);
  },
  updatePositionProfit: (id, profit) => {
    const pos = state.positions.find(p => p.id === id);
    if (pos) pos.profit = profit;
  }
};

// Reset for new tick if needed, but mutable
export function resetTradeFlags() {
  state.sell = false;
  state.buy = false;
  state.slum_sell = false;
}
