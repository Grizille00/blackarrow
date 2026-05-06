import TI from 'technicalindicators';

// bot/indicators.js - Pure JS indicators matching MQ5
// Input: candles = [{time (unix ms), open, high, low, close, volume?}] latest at end
// Output: buffer[0] = oldest, buffer[5] = latest (reverse series like MQ5 with ArraySetAsSeries)

const LOOKBACK = 500; // Max for TA lib

// Aggregate tick to candle util
let currentM1 = { open: 0, high: 0, low: Infinity, close: 0, time: 0, vol: 0 };
let m1Candles = [];
let m5Candles = [];

export function updateCandles(tick) {
  const tickTime = Math.floor(tick.time / 1000); // Assume tick.time ms unix
  const m1Minute = Math.floor(tickTime / 60) * 60;
  const m5Minute = Math.floor(tickTime / 300) * 300 * 1000;

  // Update current M1
  if (m1Minute !== currentM1.time / 1000) {
    if (currentM1.open !== 0) {
      m1Candles.push({ ...currentM1 });
      if (m1Candles.length > LOOKBACK) m1Candles.shift();
    }
    currentM1 = {
      time: m1Minute * 1000,
      open: tick.bid,
      high: tick.ask,
      low: Math.min(tick.bid, tick.ask),
      close: tick.close || (tick.bid + tick.ask)/2,
      vol: tick.volume || 1
    };
  } else {
    currentM1.high = Math.max(currentM1.high, tick.ask);
    currentM1.low = Math.min(currentM1.low, Math.min(tick.bid, tick.ask));
    currentM1.close = tick.close || (tick.bid + tick.ask)/2;
    currentM1.vol += tick.volume || 1;
  }

  // Update M5 every 5 M1
  // Simplified: push to m5 if new M5
  // For full: aggregate 5 M1 into M5 candle

  const inputM1 = m1Candles.slice(-26); // For M5 lookback
  const inputM5 = m5Candles.slice(-26);

  return { m1Candles: m1Candles.slice(-rates), m5Candles: m5Candles.slice(-rates) };
}

// rates = 6 from EA
const rates = 6;

export function computeIndicators(candles) {
  const m1Input = {
    open: candles.m1Candles.map(c => c.open),
    high: candles.m1Candles.map(c => c.high),
    low: candles.m1Candles.map(c => c.low),
    close: candles.m1Candles.map(c => c.close),
    volume: candles.m1Candles.map(c => c.vol) // optional
  };

  const m5Input = {
    open: candles.m5Candles.map(c => c.open),
    high: candles.m5Candles.map(c => c.high),
    low: candles.m5Candles.map(c => c.low),
    close: candles.m5Candles.map(c => c.close)
  };

  // AO on M1 (Awesome Oscillator: SMA5-SMA34 of (H+L)/2
  const aoResult = TI.AwesomeOscillator.calculate({
    high: m1Input.high,
    low: m1Input.low,
    period: 5, fastPeriod: 5, slowPeriod: 34
  });
  const AOBuffer = aoResult.slice(-rates).reverse(); // [0] latest

  // MACD on M5 fast12 slow26 sig9 PRICE_CLOSE
  const macdResult = TI.MACD.calculate({
    values: m5Input.close,
    fastPeriod: 12,
    slowPeriod: 26,
    signalPeriod: 9,
    SimpleMAOscillator: false,
    SimpleMASignal: false
  });
  const macdLen = macdResult.length;
  const rviBuffer = macdResult.slice(-rates).map(r => r.MACD).reverse();
  const signalBuffer = macdResult.slice(-rates).map(r => r.signal).reverse();

  // OSMA = MACD - Signal
  const OSMABuffer = rviBuffer.map((v, i) => v - signalBuffer[i]);

  return { AOBuffer, rviBuffer, signalBuffer, OSMABuffer };
}

// checkpoint fn from EA
export function checkpoint(val) {
  return (val > 0 && val < 0.2) || (val < 0 && val > -0.2);
}
