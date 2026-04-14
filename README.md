# Private Commerce Demo - KYC CLI

[![Generic badge](https://img.shields.io/badge/Compact%20Toolchain-0.5.1-1abc9c.svg)](https://shields.io/) [![Generic badge](https://img.shields.io/badge/Runtime-0.15.0-green.svg)](https://shields.io/) [![Generic badge](https://img.shields.io/badge/TypeScript-5.8.3-blue.svg)](https://shields.io/) [![Generic badge](https://img.shields.io/badge/Network-Preprod-purple.svg)](https://shields.io/)

A **privacy-preserving commerce demo** built on **Midnight** using real zero-knowledge proofs. This CLI demonstrates a private order state machine where each participant proves they completed their role **without exposing sensitive data**.

## 🎯 What This Demonstrates

This is NOT a full ecommerce platform. It's a **working ZK proof demo** that proves:

- ✅ **Buyer paid and submitted shipping info** (without revealing it)
- ✅ **Merchant fulfilled and shipped an order** (tracking number hidden)
- ✅ **Courier only receives route-level access** (not full address)
- ✅ **Return flow does NOT expose merchant address to buyer**

## Order Flow

```
Buyer → Merchant → Courier → Return

┌─────────┐    ┌───────────────────┐    ┌─────────┐    ┌────────────────┐    ┌───────────┐
│  Paid   │ → │ MerchantAccepted  │ → │ Shipped │ → │ OutForDelivery │ → │ Delivered │
└─────────┘    └───────────────────┘    └─────────┘    └────────────────┘    └───────────┘
                                                                                    │
                                                                                    ▼
                                                              ┌─────────────────────────┐
                                                              │    ReturnRequested      │
                                                              └─────────────────────────┘
                                                                          │
                                                                          ▼
                                                              ┌─────────────────────────┐
                                                              │    ReturnApproved       │
                                                              └─────────────────────────┘
                                                                          │
                                                                          ▼
                                                              ┌─────────────────────────┐
                                                              │       Returned          │
                                                              └─────────────────────────┘
```

## Privacy Model

### What's Stored On-Chain (Public but Privacy-Preserving)

| Data | Storage | Privacy |
|------|---------|---------|
| Order status | Plain enum | Public (necessary for state machine) |
| Buyer identity | **Commitment only** | Hidden (hash of secret) |
| Payment reference | **Commitment only** | Hidden (hash of tx reference) |
| Shipping address | **Commitment only** | Hidden (hash of address) |
| Merchant identity | **Commitment only** | Hidden (hash of secret) |
| Tracking number | **Commitment only** | Hidden (hash of tracking) |
| Courier route | **Commitment only** | Hidden (hash of route token) |
| Return destination | **Commitment only** | Hidden (hash of address) |

### What's NEVER Stored

- ❌ Raw shipping addresses
- ❌ Raw tracking numbers
- ❌ Raw payment references
- ❌ Merchant warehouse addresses
- ❌ Any plaintext sensitive data

### Selective Disclosure

Each participant only learns what they need:

| Participant | Learns | Does NOT Learn |
|-------------|--------|----------------|
| **Buyer** | Order status, their own data | Merchant address, courier route |
| **Merchant** | Shipping commitment (can verify), payment proof | Buyer's raw address (unless shared off-chain) |
| **Courier** | Route token only | Full shipping address, merchant identity |
| **Return flow** | Return approved status | Merchant's return warehouse address |

## Commitments Explained

A **commitment** is a cryptographic hash that:
1. **Hides** the original data (you can't reverse the hash)
2. **Binds** to the data (you can prove you know the original)

```
commitment = hash(domain_separator + data + secret)
```

Example:
```
paymentCommitment = hash("PAYMENT" + orderId + paymentReference)
```

The contract stores `paymentCommitment`, not `paymentReference`. Later, the buyer can prove they made the payment by recomputing the same commitment.

## Nullifiers Explained

A **nullifier** prevents replay attacks:
1. Derived deterministically from secret + orderId
2. Stored on-chain after use
3. Same action = same nullifier = rejected

```
nullifier = hash(domain_separator + orderId + secret)
```

This ensures:
- A buyer can't create the same order twice
- A merchant can't ship the same order twice
- A courier can't confirm delivery twice

## Project Structure

```
private-commerce-demo/
├── contract/                              # Smart contracts (Compact language)
│   ├── src/PrivateCommerce.compact        # Private commerce contract
│   ├── src/commerce-witnesses.ts          # Witness functions for ZK circuits
│   └── src/managed/                       # Compiled circuit outputs (keys, zkir)
├── kyc-cli/                               # CLI for real ZK proof generation
│   ├── src/commerce-real-cli.ts           # Main CLI with real proofs
│   ├── src/api.ts                         # Wallet and provider setup
│   ├── src/config.ts                      # Network configuration
│   └── proof-server.yml                   # Proof server Docker config
└── README.md
```

## Prerequisites

- [Node.js v22.15+](https://nodejs.org/) — `node --version` to check
- [Docker](https://docs.docker.com/get-docker/) with `docker compose` — for proof server

### Compact Developer Tools

```bash
# Install Compact devtools (v0.5.1)
curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/download/compact-v0.5.1/compact-installer.sh | sh

# Add to PATH
source $HOME/.local/bin/env

# Verify
compact --version
```

## 🚀 Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Build the smart contract

```bash
cd contract
npm run compact    # Compiles PrivateCommerce.compact (downloads ~500MB ZK params first time)
npm run build      # Compiles TypeScript
```

Expected output from `npm run compact`:
```
Compiling 9 circuits:
  circuit "initialize_contract" (k=10, rows=...)
  circuit "createPrivateOrder" (k=14, rows=...)
  circuit "acceptOrder" (k=13, rows=...)
  ...
```

### 3. Start the Proof Server

The proof server generates ZK proofs. Start it in a separate terminal:

```bash
cd kyc-cli
docker compose -f proof-server.yml up
```

Wait for:
```
INFO actix_server::server: starting service: "actix-web-service-0.0.0.0:6300"
```

### 4. Run the CLI

In another terminal:

```bash
cd kyc-cli
npm run start
```

### 5. Wallet Setup

1. Choose **[1] Create a new wallet** or **[2] Restore from seed**
2. Copy your **unshielded address** (`mn_addr_preprod1...`)
3. Get test tokens from the [Preprod Faucet](https://faucet.preprod.midnight.network)
4. Wait for DUST to generate (automatic)

### 6. Run the Demo

Once your wallet has DUST, you'll see:

```
──────────────────────────────────────────────────────────────
  Private Commerce Demo              DUST: 4,891,261,701,999,999,907
──────────────────────────────────────────────────────────────
  [1] Deploy new contract
  [2] Run full flow (TEMPLATE DATA) - generates real ZK proofs
  [3] Run full flow (MANUAL INPUT) - generates real ZK proofs
  [4] Step-by-step flow (choose each action)
  [5] View contract state
  [6] Monitor DUST balance
  [7] Exit
```

**Recommended flow:**
1. **Option 1** - Deploy the contract first
2. **Option 2** - Run the full order lifecycle with template data

This executes 8 ZK circuits end-to-end:
- `createPrivateOrder` → `acceptOrder` → `submitShipment` → `authorizeCourierAccess` → `confirmDelivery` → `requestReturn` → `approveReturn` → `confirmReturnReceived`

## Contract Circuits

| Circuit | Who Calls | What It Does |
|---------|-----------|--------------|
| `createPrivateOrder` | Buyer | Creates order with payment + shipping commitments |
| `acceptOrder` | Merchant | Accepts order, stores merchant commitment |
| `submitShipment` | Merchant | Submits tracking commitment |
| `authorizeCourierAccess` | Merchant | Grants courier route-level access |
| `confirmDelivery` | Courier | Confirms delivery |
| `requestReturn` | Buyer | Initiates return |
| `approveReturn` | Merchant | Approves return with hidden destination |
| `confirmReturnReceived` | Merchant | Confirms return received |
| `closeOrder` | Anyone | Closes completed order |

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `compact: command not found` | Run `source $HOME/.local/bin/env` |
| `connect ECONNREFUSED 127.0.0.1:6300` | Start the proof server first |
| Wallet shows 0 balance | Wait for sync, or check you sent to the correct address |
| `Custom error: 170` | Proof server may not be running, or contract issue |
| Proof server hangs (Mac ARM) | Docker Desktop → Settings → General → select **Docker VMM** |

## Known Good Stack

| Component | Version |
|-----------|---------|
| Compact devtools | 0.5.1 |
| Compact runtime | 0.15.0 |
| Midnight.js | 4.0.4 |
| Node.js | 22.15+ |
| Network | Preprod |

## Useful Links

- [Midnight Documentation](https://docs.midnight.network/)
- [Compact Language Guide](https://docs.midnight.network/compact)
- [Preprod Faucet](https://faucet.preprod.midnight.network)

## License

Apache-2.0
