import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { init, onTick } from './bot/logic.js';
import { state } from './bot/state.js';
import { BrokerClient } from './broker/client.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

let broker;
let isRunning = false;

// Health/status endpoint
app.get('/', (req, res) => {
  res.json({
    running: isRunning,
    symbol: process.env.SYMBOL || 'USDJPY',
    openPositions: state.positions.length,
    baseBalance: state.base_balance,
    baseLot: state.base_lot,
    spike: state.spike,
    // Add more state if needed
  });
});

// Simulate tick endpoint for testing (POST /tick {time, bid, ask, high, low, close, volume?})
app.post('/tick', async (req, res) => {
  const tick = req.body;
  if (isRunning) {
    await onTick(tick);
  }
  res.json({ received: true });
});

async function startBot() {
  broker = new BrokerClient();
  await init(); // EA OnInit
  isRunning = true;
  console.log('Blackarrow bot started');
  // TODO: Real: broker.subscribeTicks(onTick);
  // Simulate ticks for testing:
  // setInterval(() => {/* generate fake tick */}, 1000);
}

const server = app.listen(port, () => {
  console.log(`Server on http://localhost:${port}`);
  startBot().catch(console.error);
});

export { server };
