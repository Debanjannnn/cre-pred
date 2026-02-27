# Chomp CRE Market

**AI-Powered Multi-Option Prediction Markets with Chainlink CRE Settlement**

A full-stack prediction market platform combining Chomp-Market's rich multi-option UI with Chainlink Runtime Environment (CRE) for automated AI-powered settlement. The CRE workflow uses Gemini 2.5 Flash with Google Search to determine market outcomes, achieving decentralized consensus across CRE nodes before settling on-chain.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Next.js 16)                     │
│  Create Market → Buy Shares → Request Settlement → Claim    │
└────────────┬────────────────────────────┬───────────────────┘
             │                            │
             ▼                            ▼
┌────────────────────────┐   ┌─────────────────────────────┐
│     Arc Testnet        │   │       MongoDB + API          │
│                        │   │   Polls, Comments, Activity  │
│  PredictionMarketFactory│   └─────────────────────────────┘
│    ├── createMarket()  │
│    ├── requestSettlement()──┐
│    └── SettlementRequested  │ (event)
│         event              │
│                            ▼
│  ┌─────────────────────────────────────────────┐
│  │         CRE Workflow (Chainlink)             │
│  │                                              │
│  │  1. Log Trigger: SettlementRequested event   │
│  │  2. Gemini AI: Query with Google Search      │
│  │  3. Consensus: Identical aggregation         │
│  │  4. Settlement: writeReport → onReport()     │
│  │  5. Audit: Write to Firestore                │
│  └──────────────────┬──────────────────────────┘
│                     │
│                     ▼
│  PredictionMarket (per market)
│    ├── _processReport()  ← CRE settlement
│    ├── buyShares()       ← USDC
│    ├── sellShares()      ← USDC
│    ├── claimWinnings()   ← USDC
│    └── settleMarketManually() ← fallback
└────────────────────────────────────────────────┘
```

## Chainlink Files (★)

All files using Chainlink CRE technology:

### Smart Contracts
| File | Description |
|------|-------------|
| [`contracts/src/interfaces/IERC165.sol`](contracts/src/interfaces/IERC165.sol) | ERC-165 interface for CRE receiver |
| [`contracts/src/interfaces/IReceiver.sol`](contracts/src/interfaces/IReceiver.sol) | CRE receiver interface - `onReport()` |
| [`contracts/src/interfaces/ReceiverTemplate.sol`](contracts/src/interfaces/ReceiverTemplate.sol) | Abstract CRE receiver with forwarder whitelist + workflow identity validation |
| [`contracts/src/PredictionMarket.sol`](contracts/src/PredictionMarket.sol) | Multi-option market inheriting `ReceiverTemplate` - `_processReport()` handles AI settlement |
| [`contracts/src/PredictionMarketFactory.sol`](contracts/src/PredictionMarketFactory.sol) | Factory emitting `SettlementRequested` event that CRE monitors |

### CRE Workflow
| File | Description |
|------|-------------|
| [`cre-workflow/project.yaml`](cre-workflow/project.yaml) | CRE project configuration with RPC endpoints |
| [`cre-workflow/secrets.yaml`](cre-workflow/secrets.yaml) | CRE secrets mapping (Gemini API key, Firebase) |
| [`cre-workflow/prediction-market/workflow.yaml`](cre-workflow/prediction-market/workflow.yaml) | Workflow settings and artifact paths |
| [`cre-workflow/prediction-market/main.ts`](cre-workflow/prediction-market/main.ts) | Entry point - EVM log trigger + orchestration |
| [`cre-workflow/prediction-market/gemini.ts`](cre-workflow/prediction-market/gemini.ts) | Gemini 2.5 Flash with Google Search grounding |
| [`cre-workflow/prediction-market/evm.ts`](cre-workflow/prediction-market/evm.ts) | On-chain settlement via `writeReport` |
| [`cre-workflow/prediction-market/firebase.ts`](cre-workflow/prediction-market/firebase.ts) | Firestore audit trail |
| [`cre-workflow/prediction-market/types.ts`](cre-workflow/prediction-market/types.ts) | Zod schemas and type definitions |
| [`cre-workflow/prediction-market/config.json`](cre-workflow/prediction-market/config.json) | Factory address and chain config |

## Key Features

- **Multi-Option Markets**: 2-4 custom options per market (not just Yes/No)
- **USDC Collateral**: Native USDC on Arc Testnet (ERC-20 at `0x3600000000000000000000000000000000000000`, 6 decimals)
- **AI Settlement**: Gemini 2.5 Flash with Google Search determines outcomes
- **CRE Integration**: Decentralized consensus across CRE nodes
- **Fallback**: Manual settlement when AI is inconclusive (index 255)
- **Full UI**: Market creation wizard, trading, settlement, claims, watchlist

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Smart Contracts | Solidity 0.8.20, Foundry, OpenZeppelin |
| CRE Workflow | TypeScript, @chainlink/cre-sdk, Gemini API |
| Frontend | Next.js 16, React 19, TailwindCSS 4, ethers.js 6 |
| Auth | Privy (wallet connection) |
| Database | MongoDB (polls, comments, activity) |
| Audit | Firebase Firestore (settlement evidence) |
| Chain | Arc Testnet (chainId: 5042002) |
| Token | USDC (`0x3600000000000000000000000000000000000000`) |
| CRE Forwarder | Set via `CRE_FORWARDER` env var (configurable) |

## Setup

### 1. Smart Contracts

```bash
cd contracts

# Install dependencies (already done via git submodules)
# forge install OpenZeppelin/openzeppelin-contracts
# forge install foundry-rs/forge-std

# Run tests
forge test

# Deploy factory to Arc Testnet
CRE_FORWARDER=0xYOUR_FORWARDER \
USDC_TOKEN=0x3600000000000000000000000000000000000000 \
PRIVATE_KEY=your_key \
forge script script/1_DeployFactory.s.sol --rpc-url arc_testnet --broadcast
```

### 2. CRE Workflow

```bash
cd cre-workflow

# Install CRE CLI
# See: https://docs.chain.link/cre/getting-started

# Update config.json with your factory address
# Set secrets in environment

# Simulate locally
cre workflow simulate prediction-market --target local-simulation

# Deploy to staging
cre workflow deploy prediction-market --target staging
```

### 3. Frontend

```bash
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env.local
# Edit .env.local with your values

# Run development server
npm run dev
```

### 4. Firebase Setup

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com)
2. Enable Firestore Database
3. Enable Anonymous Authentication
4. Create a `settlements` collection
5. Set Firestore rules to allow anonymous reads/writes to `settlements`
6. Copy API key and project ID to your environment variables

## Contract Addresses (Arc Testnet)

| Contract | Address |
|----------|---------|
| USDC | `0x3600000000000000000000000000000000000000` |
| CRE Forwarder | Set via `CRE_FORWARDER` env var |
| Factory | Deploy your own via `1_DeployFactory.s.sol` |

## How It Works

### Market Lifecycle

1. **Create**: Creator deploys market via factory with question, options, and end time
2. **Trade**: Users buy/sell shares with USDC (approve + buy)
3. **End**: Market reaches end time, trading stops
4. **Request Settlement**: Anyone calls `factory.requestSettlement(marketId)`
5. **CRE Processes**: Workflow detects event → queries Gemini AI → submits report
6. **Settlement**: Contract receives report via `onReport()` → sets winner
7. **Claim**: Winners claim proportional share of the pool

### CRE Settlement Flow

```
SettlementRequested event
    → CRE Log Trigger detects event
    → Decode: marketId, marketAddress, question, options[]
    → Gemini 2.5 Flash: "Which option won?" + Google Search
    → Parse: { winningOptionIndex: 0-3 or -1, confidence: 0-10000 }
    → Consensus: All CRE nodes must agree
    → writeReport → PredictionMarket.onReport()
    → _processReport: set winner or NeedsManual (if -1/255)
    → Firestore: save evidence for frontend display
```

### Inconclusive Handling

When Gemini returns `winningOptionIndex: -1` (encoded as 255 on-chain):
- Market status → `NeedsManual`
- Creator can call `settleMarketManually(winnerIndices[])`
- Supports multiple winners for split payouts

## License

MIT
