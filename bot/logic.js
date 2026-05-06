import { state, resetTradeFlags } from './state.js';
import { BrokerClient } from '../broker/client.js';
import { updateCandles, computeIndicators, checkpoint } from './indicators.js';

let broker;
const rates = 6;
const sl = parseFloat(process.env.SL || '1');
const total_trades = parseInt(process.env.TOTAL_TRADES || '3');
const base_profit = parseFloat(process.env.BASE_PROFIT || '2');

// Entry levels from inputs
const Base1_Entry = parseFloat(process.env.BASE1_ENTRY || '1');
const Base2_Entry = parseFloat(process.env.BASE2_Entry || '0.7');
const Base3_Entry = parseFloat(process.env.BASE3_ENTRY || '0.5');
const Base4_Entry = parseFloat(process.env.BASE4_ENTRY || '0.3');
const Base5_Entry = parseFloat(process.env.BASE5_ENTRY || '0.2');

// OnInit equivalent
export async function init() {
  broker = new BrokerClient();
  await broker.connect();
  // broker.subscribeTicks(onTick); // Wired in server.js
  state.spike = true; // Init
  console.log('EA logic init complete');
}

// OnTick equivalent
export async function onTick(tick) {
  // Update candles (M1/M5)
  const candles = updateCandles(tick);

  // Compute buffers (latest at [0])
  const { AOBuffer, rviBuffer, signalBuffer, OSMABuffer } = computeIndicators(candles);

  // EA logic
  CheckAO(AOBuffer);
  if (state.hasPosition()) {
    CheckForClose();
  } else {
    CheckForOpen(AOBuffer, rviBuffer, signalBuffer, tick.bid, tick.ask);
  }
}

// CheckAO port
function CheckAO(AOBuffer) {
  if (AOBuffer[0] > 0) {
    state.spike = true;
  }
  if (AOBuffer[1] > 2) {
    state.uptick = true;
  }
  if (AOBuffer[1] < -2) {
    state.lowtick = true;
  }
}

// CheckForOpen port
async function CheckForOpen(AOBuffer, rviBuffer, signalBuffer, bid, ask) {
  let signal = null;
  let stop = ask + sl;
  let tprof = 0;

  if (state.spike) {
    if (state.uptick && state.lowtick) {
      state.sell = true;
      state.ext_lvl = base_profit * Base3_Entry * total_trades * state.base_lot;
      console.log('Entry 1');
    }

    if (AOBuffer[0] < -2 && AOBuffer[0] < AOBuffer[1] && AOBuffer[1] < 0 && AOBuffer[2] > 0 && AOBuffer[2] < AOBuffer[3]) {
      state.sell = true;
      state.ext_lvl = base_profit * Base3_Entry * total_trades * state.base_lot;
      console.log('Entry 2');
    }

    if (checkpoint(AOBuffer[0]) && checkpoint(AOBuffer[1]) && checkpoint(AOBuffer[2])) {
      state.buy = true;
      state.ext_lvl = base_profit * Base2_Entry * total_trades * state.base_lot;
      console.log('Entry 3 BUY');
    }

    if (AOBuffer[0] < AOBuffer[1] && AOBuffer[1] > AOBuffer[2] && AOBuffer[1] < 0) {
      state.sell = true;
      state.ext_lvl = base_profit * Base1_Entry * total_trades * state.base_lot;
      console.log('Entry 4');
    }

    if (AOBuffer[0] < AOBuffer[1] && AOBuffer[1] < AOBuffer[2] && AOBuffer[2] < AOBuffer[3] && AOBuffer[3] > AOBuffer[4] && AOBuffer[4] > AOBuffer[5]) {
      state.buy = true;
      state.ext_lvl = base_profit * Base3_Entry * total_trades * state.base_lot;
      console.log('Entry 5 BUY');
    }
  }

  if (state.sell || state.slum_sell) {
    if (rviBuffer[0] < signalBuffer[0]) {
      signal = 'sell';
    }
    resetTradeFlags();
    state.spike = false;
    state.uptick = false;
    state.lowtick = false;
  }

  if (state.slum_sell) {
    signal = 'sell';
    state.slum_sell = false;
  }

  if (state.buy) {
    if (rviBuffer[0] > signalBuffer[0]) {
      signal = 'buy';
    }
    resetTradeFlags();
    state.spike = false;
    state.uptick = false;
    state.lowtick = false;
    stop = bid - 10; // Hardcoded
  }

  // Execute
  if (signal) {
    const lot = state.base_lot;
    // Loop for total_trades
    for (let i = 0; i < total_trades; i++) {
      await broker.openPosition(signal, lot, stop, tprof, { bid, ask });
    }
  }
}

// CheckForClose port
async function CheckForClose() {
  let closeSignal = false;
  state.positions.forEach(pos => {
    const profit = pos.profit;
    if (pos.type === 'SELL') {
      if (profit > state.ext_lvl) {
        closeSignal = true;
      }
    } else if (pos.type === 'BUY') {
      if (profit > 0) {
        if (state.buy_prof === 0) {
          state.buy_prof = profit;
        }
        console.log(`Trail Profit: ${profit / state.buy_prof}`);
        if (profit / state.buy_prof < 0.7) {
          closeSignal = true;
          state.slum_sell = true;
        }
        if (profit > state.buy_prof) {
          state.buy_prof = profit;
        }
      }
    }
  });

  if (closeSignal) {
    // Close all positions (like PositionClose(_Symbol))
    for (const pos of state.positions) {
      await broker.closePosition(pos.id);
    }
    state.buy_prof = 0;
  }
}

