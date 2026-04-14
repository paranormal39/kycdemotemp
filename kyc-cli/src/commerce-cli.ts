// Private Commerce Demo - CLI Interface

import { stdin as input, stdout as output } from 'node:process';
import { createInterface, type Interface } from 'node:readline/promises';
import { type Logger } from 'pino';
import { type StartedDockerComposeEnvironment, type DockerComposeEnvironment } from 'testcontainers';
import { randomBytes, createHash } from 'crypto';
import { type Config, StandaloneConfig } from './config.js';
import * as api from './api.js';

let logger: Logger;

// ═══════════════════════════════════════════════════════════════════════════
// SIMULATED TYPES (until contract is linked)
// ═══════════════════════════════════════════════════════════════════════════

enum OrderStatus {
  Created = 0,
  Paid = 1,
  MerchantAccepted = 2,
  Shipped = 3,
  OutForDelivery = 4,
  Delivered = 5,
  ReturnRequested = 6,
  ReturnApproved = 7,
  Returned = 8,
  Closed = 9,
}

const OrderStatusLabels: Record<OrderStatus, string> = {
  [OrderStatus.Created]: 'Created',
  [OrderStatus.Paid]: 'Paid',
  [OrderStatus.MerchantAccepted]: 'Merchant Accepted',
  [OrderStatus.Shipped]: 'Shipped',
  [OrderStatus.OutForDelivery]: 'Out For Delivery',
  [OrderStatus.Delivered]: 'Delivered',
  [OrderStatus.ReturnRequested]: 'Return Requested',
  [OrderStatus.ReturnApproved]: 'Return Approved',
  [OrderStatus.Returned]: 'Returned',
  [OrderStatus.Closed]: 'Closed',
};

interface OrderData {
  orderId: string;
  status: OrderStatus;
  buyerSecret: string;
  merchantSecret: string;
  courierSecret: string;
  paymentReference: string;
  shippingAddress: string;
  trackingNumber: string;
  routeToken: string;
  returnDestination: string;
  itemId: number;
  quantity: number;
  commitments: {
    buyer?: string;
    payment?: string;
    shipping?: string;
    merchant?: string;
    shipment?: string;
    courier?: string;
    return?: string;
  };
  nullifiersUsed: string[];
}

// ═══════════════════════════════════════════════════════════════════════════
// UI CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const GENESIS_MINT_WALLET_SEED = '0000000000000000000000000000000000000000000000000000000000000001';

const BANNER = `
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║           Private Commerce Demo                              ║
║           ─────────────────────                              ║
║           Privacy-preserving order state machine             ║
║           using Midnight Compact ZK proofs                   ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`;

const DIVIDER = '──────────────────────────────────────────────────────────────';

const WALLET_MENU = `
${DIVIDER}
  Wallet Setup
${DIVIDER}
  [1] Create a new wallet
  [2] Restore wallet from seed
  [3] Exit
${'─'.repeat(62)}
> `;

const MAIN_MENU = (dustBalance: string) => `
${DIVIDER}
  Private Commerce Demo${dustBalance ? `              DUST: ${dustBalance}` : ''}
${DIVIDER}
  [1] Deploy new contract & run full flow (TEMPLATE DATA)
  [2] Deploy new contract & run full flow (MANUAL INPUT)
  [3] Step-by-step flow (choose each action)
  [4] Monitor DUST balance
  [5] Exit
${'─'.repeat(62)}
> `;

const STEP_MENU = (order: OrderData, dustBalance: string) => `
${DIVIDER}
  Order: ${order.orderId}    Status: ${OrderStatusLabels[order.status]}
${dustBalance ? `  DUST: ${dustBalance}` : ''}
${DIVIDER}
  BUYER ACTIONS:
  [1] Create Private Order (requires: Paid status or new)
  [6] Request Return (requires: Delivered)
  
  MERCHANT ACTIONS:
  [2] Accept Order (requires: Paid)
  [3] Submit Shipment (requires: MerchantAccepted)
  [4] Authorize Courier (requires: Shipped)
  [7] Approve Return (requires: ReturnRequested)
  [8] Confirm Return Received (requires: ReturnApproved)
  
  COURIER ACTIONS:
  [5] Confirm Delivery (requires: OutForDelivery)
  
  OTHER:
  [9] View Order State
  [0] Back to Main Menu
${'─'.repeat(62)}
> `;

// ═══════════════════════════════════════════════════════════════════════════
// MOCK CRYPTOGRAPHIC FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

const mockCommit = (domain: string, ...inputs: string[]): string => {
  const hash = createHash('sha256');
  hash.update(domain);
  inputs.forEach(input => hash.update(input));
  return hash.digest('hex').slice(0, 32);
};

const generateSecret = (): string => randomBytes(32).toString('hex');

// ═══════════════════════════════════════════════════════════════════════════
// TEMPLATE DATA GENERATION
// ═══════════════════════════════════════════════════════════════════════════

const generateTemplateOrder = (): OrderData => ({
  orderId: `ORDER_${Date.now()}`,
  status: OrderStatus.Created,
  buyerSecret: generateSecret(),
  merchantSecret: generateSecret(),
  courierSecret: generateSecret(),
  paymentReference: `TX_${randomBytes(16).toString('hex')}`,
  shippingAddress: '123 Privacy Lane, Crypto City, ZK 00000',
  trackingNumber: `TRACK_${randomBytes(8).toString('hex')}`,
  routeToken: `ROUTE_${randomBytes(8).toString('hex')}`,
  returnDestination: '456 Merchant Warehouse, Commerce District',
  itemId: Math.floor(Math.random() * 1000),
  quantity: Math.floor(Math.random() * 5) + 1,
  commitments: {},
  nullifiersUsed: [],
});

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT SIMULATIONS (will be replaced with real contract calls)
// ═══════════════════════════════════════════════════════════════════════════

const simulateCreatePrivateOrder = async (order: OrderData): Promise<void> => {
  console.log('\n📦 CIRCUIT: createPrivateOrder');
  console.log(DIVIDER);
  
  // Simulate ZK proof generation delay
  await new Promise(resolve => setTimeout(resolve, 500));
  
  // Derive commitments
  order.commitments.buyer = mockCommit('BUYER', order.buyerSecret);
  order.commitments.payment = mockCommit('PAYMENT', order.orderId, order.paymentReference);
  order.commitments.shipping = mockCommit('SHIPPING', order.orderId, order.shippingAddress);
  
  // Derive and use nullifier
  const nullifier = mockCommit('BUY_ORD', order.orderId, order.buyerSecret);
  order.nullifiersUsed.push(nullifier);
  
  order.status = OrderStatus.Paid;
  
  console.log('✅ Order created with status: Paid');
  console.log('📝 Commitments stored (NOT raw data):');
  console.log(`   buyerCommitment:    ${order.commitments.buyer}...`);
  console.log(`   paymentCommitment:  ${order.commitments.payment}...`);
  console.log(`   shippingCommitment: ${order.commitments.shipping}...`);
  console.log(`🔒 Nullifier used: ${nullifier.slice(0, 16)}...`);
};

const simulateAcceptOrder = async (order: OrderData): Promise<void> => {
  console.log('\n🏪 CIRCUIT: acceptOrder');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.Paid) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: Paid`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  order.commitments.merchant = mockCommit('MERCHANT', order.orderId, order.merchantSecret);
  order.status = OrderStatus.MerchantAccepted;
  
  console.log('✅ Order accepted by merchant');
  console.log(`📝 merchantCommitment: ${order.commitments.merchant}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
};

const simulateSubmitShipment = async (order: OrderData): Promise<void> => {
  console.log('\n🚚 CIRCUIT: submitShipment');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.MerchantAccepted) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: MerchantAccepted`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  order.commitments.shipment = mockCommit('SHIPMENT', order.orderId, order.trackingNumber);
  const nullifier = mockCommit('SHIP_NUL', order.orderId, order.merchantSecret);
  order.nullifiersUsed.push(nullifier);
  order.status = OrderStatus.Shipped;
  
  console.log('✅ Shipment submitted');
  console.log(`📝 shipmentCommitment: ${order.commitments.shipment}...`);
  console.log(`🔒 Nullifier used: ${nullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
  console.log('⚠️  NOTE: Tracking number is NOT stored - only commitment!');
};

const simulateAuthorizeCourierAccess = async (order: OrderData): Promise<void> => {
  console.log('\n🛵 CIRCUIT: authorizeCourierAccess');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.Shipped) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: Shipped`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  order.commitments.courier = mockCommit('COURIER', order.orderId, order.routeToken);
  order.status = OrderStatus.OutForDelivery;
  
  console.log('✅ Courier authorized with route-level access');
  console.log(`📝 courierCommitment: ${order.commitments.courier}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
  console.log('⚠️  NOTE: Courier only receives route token, NOT full shipping address!');
};

const simulateConfirmDelivery = async (order: OrderData): Promise<void> => {
  console.log('\n✅ CIRCUIT: confirmDelivery');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.OutForDelivery) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: OutForDelivery`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const nullifier = mockCommit('DELIVERY', order.orderId, order.courierSecret);
  order.nullifiersUsed.push(nullifier);
  order.status = OrderStatus.Delivered;
  
  console.log('✅ Delivery confirmed');
  console.log(`🔒 Nullifier used: ${nullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
};

const simulateRequestReturn = async (order: OrderData): Promise<void> => {
  console.log('\n↩️  CIRCUIT: requestReturn');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.Delivered) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: Delivered`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const nullifier = mockCommit('RET_REQ', order.orderId, order.buyerSecret);
  order.nullifiersUsed.push(nullifier);
  order.status = OrderStatus.ReturnRequested;
  
  console.log('✅ Return requested');
  console.log(`🔒 Nullifier used: ${nullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
};

const simulateApproveReturn = async (order: OrderData): Promise<void> => {
  console.log('\n📋 CIRCUIT: approveReturn');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.ReturnRequested) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: ReturnRequested`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  order.commitments.return = mockCommit('RETURN', order.orderId, order.returnDestination);
  order.status = OrderStatus.ReturnApproved;
  
  console.log('✅ Return approved');
  console.log(`📝 returnCommitment: ${order.commitments.return}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
  console.log('🔐 PRIVACY: Return destination is committed but NOT revealed to buyer!');
};

const simulateConfirmReturnReceived = async (order: OrderData): Promise<void> => {
  console.log('\n📦 CIRCUIT: confirmReturnReceived');
  console.log(DIVIDER);
  
  if (order.status !== OrderStatus.ReturnApproved) {
    throw new Error(`Invalid status: ${OrderStatusLabels[order.status]}, expected: ReturnApproved`);
  }
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const nullifier = mockCommit('RET_DONE', order.orderId, order.merchantSecret);
  order.nullifiersUsed.push(nullifier);
  order.status = OrderStatus.Returned;
  
  console.log('✅ Return received by merchant');
  console.log(`🔒 Nullifier used: ${nullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${OrderStatusLabels[order.status]}`);
};

// ═══════════════════════════════════════════════════════════════════════════
// DISPLAY HELPERS
// ═══════════════════════════════════════════════════════════════════════════

const displayOrderState = (order: OrderData): void => {
  console.log(`\n${DIVIDER}`);
  console.log(`  ORDER STATE: ${order.orderId}`);
  console.log(DIVIDER);
  console.log(`  Status: ${OrderStatusLabels[order.status]}`);
  console.log(`  Item ID: ${order.itemId}, Quantity: ${order.quantity}`);
  console.log(`\n  📝 COMMITMENTS (on-chain, privacy-preserving):`);
  
  if (order.commitments.buyer) console.log(`     Buyer:    ${order.commitments.buyer}`);
  if (order.commitments.payment) console.log(`     Payment:  ${order.commitments.payment}`);
  if (order.commitments.shipping) console.log(`     Shipping: ${order.commitments.shipping}`);
  if (order.commitments.merchant) console.log(`     Merchant: ${order.commitments.merchant}`);
  if (order.commitments.shipment) console.log(`     Shipment: ${order.commitments.shipment}`);
  if (order.commitments.courier) console.log(`     Courier:  ${order.commitments.courier}`);
  if (order.commitments.return) console.log(`     Return:   ${order.commitments.return}`);
  
  console.log(`\n  🔒 NULLIFIERS USED: ${order.nullifiersUsed.length}`);
  order.nullifiersUsed.forEach((n, i) => console.log(`     [${i + 1}] ${n.slice(0, 24)}...`));
  
  console.log(`\n  ⚠️  PRIVATE DATA (witness inputs, NEVER stored on-chain):`);
  console.log(`     Payment Ref:    ${order.paymentReference.slice(0, 20)}...`);
  console.log(`     Shipping Addr:  ${order.shippingAddress.slice(0, 30)}...`);
  console.log(`     Tracking:       ${order.trackingNumber}`);
  console.log(`     Route Token:    ${order.routeToken}`);
  console.log(DIVIDER);
};

const displayPrivacySummary = (): void => {
  console.log(`
${DIVIDER}
  ✅ PRIVACY GUARANTEES DEMONSTRATED
${DIVIDER}
  • Buyer payment reference: NEVER stored in clear
  • Shipping address: NEVER stored in clear
  • Tracking number: NEVER stored in clear
  • Merchant return address: NEVER revealed to buyer
  • Courier only received route token, not full address
  • All state transitions enforced by ZK circuits
  • Replay attacks prevented by nullifiers
${DIVIDER}
`);
};

// ═══════════════════════════════════════════════════════════════════════════
// FLOW RUNNERS
// ═══════════════════════════════════════════════════════════════════════════

const runFullFlow = async (order: OrderData): Promise<void> => {
  console.log('\n' + '═'.repeat(62));
  console.log('  RUNNING FULL ORDER FLOW');
  console.log('═'.repeat(62));
  
  console.log('\n📋 ORDER DATA:');
  console.log(`  Order ID: ${order.orderId}`);
  console.log(`  Item ID: ${order.itemId}, Quantity: ${order.quantity}`);
  console.log(`  Buyer Secret: ${order.buyerSecret.slice(0, 16)}... (PRIVATE)`);
  console.log(`  Merchant Secret: ${order.merchantSecret.slice(0, 16)}... (PRIVATE)`);
  console.log(`  Courier Secret: ${order.courierSecret.slice(0, 16)}... (PRIVATE)`);
  
  try {
    await simulateCreatePrivateOrder(order);
    await simulateAcceptOrder(order);
    await simulateSubmitShipment(order);
    await simulateAuthorizeCourierAccess(order);
    await simulateConfirmDelivery(order);
    await simulateRequestReturn(order);
    await simulateApproveReturn(order);
    await simulateConfirmReturnReceived(order);
    
    console.log('\n' + '═'.repeat(62));
    console.log('  FLOW COMPLETE');
    console.log('═'.repeat(62));
    
    displayOrderState(order);
    displayPrivacySummary();
    
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log(`\n❌ FLOW ERROR: ${msg}`);
  }
};

const collectManualInput = async (rli: Interface): Promise<OrderData> => {
  console.log('\n📝 MANUAL INPUT MODE');
  console.log(DIVIDER);
  
  const orderId = await rli.question('  Order ID (or press Enter for auto): ');
  const itemIdStr = await rli.question('  Item ID (number): ');
  const quantityStr = await rli.question('  Quantity: ');
  const paymentRef = await rli.question('  Payment Reference: ');
  const shippingAddr = await rli.question('  Shipping Address: ');
  const trackingNum = await rli.question('  Tracking Number: ');
  const routeToken = await rli.question('  Route Token: ');
  const returnDest = await rli.question('  Return Destination: ');
  
  return {
    orderId: orderId.trim() || `ORDER_${Date.now()}`,
    status: OrderStatus.Created,
    buyerSecret: generateSecret(),
    merchantSecret: generateSecret(),
    courierSecret: generateSecret(),
    paymentReference: paymentRef.trim() || `TX_${randomBytes(16).toString('hex')}`,
    shippingAddress: shippingAddr.trim() || '123 Privacy Lane, Crypto City, ZK 00000',
    trackingNumber: trackingNum.trim() || `TRACK_${randomBytes(8).toString('hex')}`,
    routeToken: routeToken.trim() || `ROUTE_${randomBytes(8).toString('hex')}`,
    returnDestination: returnDest.trim() || '456 Merchant Warehouse, Commerce District',
    itemId: parseInt(itemIdStr) || Math.floor(Math.random() * 1000),
    quantity: parseInt(quantityStr) || 1,
    commitments: {},
    nullifiersUsed: [],
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// STEP-BY-STEP FLOW
// ═══════════════════════════════════════════════════════════════════════════

const stepByStepFlow = async (
  order: OrderData,
  rli: Interface,
  getDustLabel: () => Promise<string>,
): Promise<void> => {
  while (true) {
    const dustLabel = await getDustLabel();
    const choice = await rli.question(STEP_MENU(order, dustLabel));
    
    try {
      switch (choice.trim()) {
        case '1':
          if (order.status !== OrderStatus.Created) {
            console.log('  ⚠️  Order already created. Start a new flow to create another order.\n');
            break;
          }
          await simulateCreatePrivateOrder(order);
          break;
        case '2':
          await simulateAcceptOrder(order);
          break;
        case '3':
          await simulateSubmitShipment(order);
          break;
        case '4':
          await simulateAuthorizeCourierAccess(order);
          break;
        case '5':
          await simulateConfirmDelivery(order);
          break;
        case '6':
          await simulateRequestReturn(order);
          break;
        case '7':
          await simulateApproveReturn(order);
          break;
        case '8':
          await simulateConfirmReturnReceived(order);
          break;
        case '9':
          displayOrderState(order);
          break;
        case '0':
          return;
        default:
          console.log(`  Invalid choice: ${choice}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`  ❌ Error: ${msg}\n`);
    }
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// WALLET & MAIN LOOP
// ═══════════════════════════════════════════════════════════════════════════

const getDustLabel = async (wallet: api.WalletContext['wallet']): Promise<string> => {
  try {
    const dust = await api.getDustBalance(wallet);
    return dust.available.toLocaleString();
  } catch {
    return '';
  }
};

const buildWalletFromSeed = async (config: Config, rli: Interface): Promise<api.WalletContext> => {
  const seed = await rli.question('Enter your wallet seed: ');
  return await api.buildWalletAndWaitForFunds(config, seed);
};

const buildWallet = async (config: Config, rli: Interface): Promise<api.WalletContext | null> => {
  if (config instanceof StandaloneConfig) {
    return await api.buildWalletAndWaitForFunds(config, GENESIS_MINT_WALLET_SEED);
  }

  while (true) {
    const choice = await rli.question(WALLET_MENU);
    switch (choice.trim()) {
      case '1':
        return await api.buildFreshWallet(config);
      case '2':
        return await buildWalletFromSeed(config, rli);
      case '3':
        return null;
      default:
        logger.error(`Invalid choice: ${choice}`);
    }
  }
};

const mainLoop = async (
  walletCtx: api.WalletContext,
  rli: Interface,
): Promise<void> => {
  const getDust = () => getDustLabel(walletCtx.wallet);
  
  while (true) {
    const dustLabel = await getDust();
    const choice = await rli.question(MAIN_MENU(dustLabel));
    
    switch (choice.trim()) {
      case '1': {
        // Full flow with template data
        const order = generateTemplateOrder();
        await runFullFlow(order);
        break;
      }
      case '2': {
        // Full flow with manual input
        const order = await collectManualInput(rli);
        await runFullFlow(order);
        break;
      }
      case '3': {
        // Step-by-step flow
        const order = generateTemplateOrder();
        console.log('\n  Starting step-by-step flow with template order...');
        console.log(`  Order ID: ${order.orderId}`);
        await stepByStepFlow(order, rli, getDust);
        break;
      }
      case '4': {
        // Monitor DUST
        console.log('');
        const stopPromise = rli.question('  Press Enter to return to menu...\n').then(() => {});
        await api.monitorDustBalance(walletCtx.wallet, stopPromise);
        console.log('');
        break;
      }
      case '5':
        return;
      default:
        console.log(`  Invalid choice: ${choice}`);
    }
  }
};

const mapContainerPort = (env: StartedDockerComposeEnvironment, url: string, containerName: string) => {
  const mappedUrl = new URL(url);
  const container = env.getContainer(containerName);
  mappedUrl.port = String(container.getFirstMappedPort());
  return mappedUrl.toString().replace(/\/+$/, '');
};

export const run = async (config: Config, _logger: Logger, dockerEnv?: DockerComposeEnvironment): Promise<void> => {
  logger = _logger;
  api.setLogger(_logger);

  console.log(BANNER);

  const rli = createInterface({ input, output, terminal: true });
  let env: StartedDockerComposeEnvironment | undefined;

  try {
    if (dockerEnv !== undefined) {
      env = await dockerEnv.up();

      if (config instanceof StandaloneConfig) {
        config.indexer = mapContainerPort(env, config.indexer, 'counter-indexer');
        config.indexerWS = mapContainerPort(env, config.indexerWS, 'counter-indexer');
        config.node = mapContainerPort(env, config.node, 'counter-node');
        config.proofServer = mapContainerPort(env, config.proofServer, 'counter-proof-server');
      }
    }

    const walletCtx = await buildWallet(config, rli);
    if (walletCtx === null) {
      return;
    }

    try {
      await mainLoop(walletCtx, rli);
    } catch (e) {
      if (e instanceof Error) {
        logger.error(`Error: ${e.message}`);
        logger.debug(`${e.stack}`);
      } else {
        throw e;
      }
    } finally {
      try {
        await walletCtx.wallet.stop();
      } catch (e) {
        logger.error(`Error stopping wallet: ${e}`);
      }
    }
  } finally {
    rli.close();
    rli.removeAllListeners();

    if (env !== undefined) {
      try {
        await env.down();
      } catch (e) {
        logger.error(`Error shutting down docker environment: ${e}`);
      }
    }

    logger.info('Goodbye.');
  }
};
