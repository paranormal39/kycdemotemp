// Private Commerce Demo - Real ZK CLI
// This CLI uses the actual PrivateCommerce contract with real ZK proof generation

import { stdin as input, stdout as output } from 'node:process';
import { createInterface, type Interface } from 'node:readline/promises';
import { type Logger } from 'pino';
import { type StartedDockerComposeEnvironment, type DockerComposeEnvironment } from 'testcontainers';
import { randomBytes, createHash } from 'crypto';
import path from 'node:path';
import { type Config, StandaloneConfig, commerceContractConfig } from './config.js';
import * as api from './api.js';

// Import contract and witnesses from the built contract package
import { PrivateCommerce, commerceWitnesses, createCommercePrivateState, withBuyerData, withMerchantData, withCourierData, type CommercePrivateState } from '../../contract/dist/index.js';

// Import Midnight SDK components
import { deployContract, findDeployedContract } from '@midnight-ntwrk/midnight-js/contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { type Providers } from '@midnight-ntwrk/midnight-js/types';
import { type DeployedContract, type FoundContract } from '@midnight-ntwrk/midnight-js/contracts';
import { CompiledContract } from '@midnight-ntwrk/compact-js';
import type { ContractAddress } from '@midnight-ntwrk/compact-runtime';

let logger: Logger;

// ═══════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════

type CommerceContract = PrivateCommerce.Contract<CommercePrivateState>;
type CommerceCircuits = string; // Circuit names as strings
type CommerceProviders = Providers<CommerceCircuits, CommercePrivateState>;
type DeployedCommerceContract = DeployedContract<CommerceContract> | FoundContract<CommerceContract>;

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

const OrderStatusLabels: Record<number, string> = {
  0: 'Created',
  1: 'Paid',
  2: 'Merchant Accepted',
  3: 'Shipped',
  4: 'Out For Delivery',
  5: 'Delivered',
  6: 'Return Requested',
  7: 'Return Approved',
  8: 'Returned',
  9: 'Closed',
};

interface OrderData {
  orderId: bigint;
  buyerSecret: Uint8Array;
  merchantSecret: Uint8Array;
  courierSecret: Uint8Array;
  paymentReference: Uint8Array;
  shippingAddress: Uint8Array;
  trackingNumber: Uint8Array;
  routeToken: Uint8Array;
  returnDestination: Uint8Array;
  itemId: bigint;
  quantity: bigint;
}

// ═══════════════════════════════════════════════════════════════════════════
// UI CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const GENESIS_MINT_WALLET_SEED = '0000000000000000000000000000000000000000000000000000000000000001';

const BANNER = `
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║        Private Commerce Demo - REAL ZK PROOFS                ║
║        ──────────────────────────────────────                ║
║        Privacy-preserving order state machine                ║
║        with zero-knowledge proof generation                  ║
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

const MAIN_MENU = (dustBalance: string, contractAddr?: string) => `
${DIVIDER}
  Private Commerce Demo${dustBalance ? `              DUST: ${dustBalance}` : ''}
${contractAddr ? `  Contract: ${contractAddr.slice(0, 20)}...` : ''}
${DIVIDER}
  [1] Deploy new contract
  [2] Run full flow (TEMPLATE DATA) - generates real ZK proofs
  [3] Run full flow (MANUAL INPUT) - generates real ZK proofs
  [4] Step-by-step flow (choose each action)
  [5] View contract state
  [6] Monitor DUST balance
  [7] Exit
${'─'.repeat(62)}
> `;

const STEP_MENU = (orderId: bigint, status: string, dustBalance: string) => `
${DIVIDER}
  Order: ${orderId}    Status: ${status}
${dustBalance ? `  DUST: ${dustBalance}` : ''}
${DIVIDER}
  BUYER ACTIONS:
  [1] Create Private Order (ZK proof)
  [6] Request Return (ZK proof)
  
  MERCHANT ACTIONS:
  [2] Accept Order (ZK proof)
  [3] Submit Shipment (ZK proof)
  [4] Authorize Courier (ZK proof)
  [7] Approve Return (ZK proof)
  [8] Confirm Return Received (ZK proof)
  
  COURIER ACTIONS:
  [5] Confirm Delivery (ZK proof)
  
  OTHER:
  [9] View Order State (on-chain)
  [0] Back to Main Menu
${'─'.repeat(62)}
> `;

// ═══════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════

const stringToBytes32 = (str: string): Uint8Array => {
  const hash = createHash('sha256').update(str).digest();
  return new Uint8Array(hash);
};

const generateTemplateOrder = (): OrderData => ({
  orderId: BigInt(Date.now()),
  buyerSecret: randomBytes(32),
  merchantSecret: randomBytes(32),
  courierSecret: randomBytes(32),
  paymentReference: stringToBytes32(`TX_${randomBytes(16).toString('hex')}`),
  shippingAddress: stringToBytes32('123 Privacy Lane, Crypto City, ZK 00000'),
  trackingNumber: stringToBytes32(`TRACK_${randomBytes(8).toString('hex')}`),
  routeToken: stringToBytes32(`ROUTE_${randomBytes(8).toString('hex')}`),
  returnDestination: stringToBytes32('456 Merchant Warehouse, Commerce District'),
  itemId: BigInt(Math.floor(Math.random() * 1000)),
  quantity: BigInt(Math.floor(Math.random() * 5) + 1),
});

const formatCommitment = (commitment: Uint8Array): string => {
  return Buffer.from(commitment).toString('hex').slice(0, 24) + '...';
};

// ═══════════════════════════════════════════════════════════════════════════
// CONTRACT SETUP
// ═══════════════════════════════════════════════════════════════════════════

const commerceCompiledContract = CompiledContract.make('private-commerce', PrivateCommerce.Contract).pipe(
  CompiledContract.withWitnesses(commerceWitnesses),
  CompiledContract.withCompiledFileAssets(commerceContractConfig.zkConfigPath),
);

const configureCommerceProviders = async (
  walletCtx: api.WalletContext,
  config: Config,
): Promise<CommerceProviders> => {
  const walletAndMidnightProvider = await api.createWalletAndMidnightProvider(walletCtx);
  const zkConfigProvider = new NodeZkConfigProvider<CommerceCircuits>(commerceContractConfig.zkConfigPath);
  
  // accountId and privateStoragePasswordProvider are required by levelPrivateStateProvider.
  const accountId = walletAndMidnightProvider.getCoinPublicKey();
  const storagePassword = `${Buffer.from(accountId, 'hex').toString('base64')}!`;
  
  return {
    privateStateProvider: levelPrivateStateProvider<'commercePrivateState'>({
      privateStateStoreName: commerceContractConfig.privateStateStoreName,
      accountId,
      privateStoragePasswordProvider: () => storagePassword,
    }),
    publicDataProvider: indexerPublicDataProvider(config.indexer, config.indexerWS),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(config.proofServer, zkConfigProvider),
    walletProvider: walletAndMidnightProvider,
    midnightProvider: walletAndMidnightProvider,
  } as unknown as CommerceProviders;
};

// ═══════════════════════════════════════════════════════════════════════════
// CONTRACT OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════

const deployCommerceContract = async (
  providers: CommerceProviders,
  privateState: CommercePrivateState,
): Promise<DeployedCommerceContract> => {
  console.log('\n🚀 Deploying Private Commerce contract...');
  console.log('   This will generate a ZK proof for the deployment transaction.\n');
  
  const deployResult = await deployContract(providers, {
    compiledContract: commerceCompiledContract,
    privateStateId: 'commercePrivateState',
    initialPrivateState: privateState,
  });

  const contractAddress = deployResult.deployTxData.public.contractAddress;
  console.log(`✅ Contract deployed at: ${contractAddress}\n`);
  return deployResult as DeployedCommerceContract;
};

const initializeContract = async (contract: DeployedCommerceContract): Promise<void> => {
  console.log('🔧 Initializing contract...');
  await contract.callTx.initialize_contract();
  console.log('✅ Contract initialized\n');
};

const getOrderState = async (
  providers: CommerceProviders,
  contractAddress: string,
  orderId: bigint,
): Promise<{ status: number; commitments: any } | null> => {
  const contractState = await providers.publicDataProvider.queryContractState(contractAddress as ContractAddress);
  if (!contractState) return null;
  
  const ledgerState = PrivateCommerce.ledger(contractState.data);
  
  if (!ledgerState.orders.member(orderId)) {
    return null;
  }
  
  const order = ledgerState.orders.lookup(orderId);
  return {
    status: order.status,
    commitments: {
      buyer: order.buyerCommitment,
      payment: order.paymentCommitment,
      shipping: order.shippingCommitment,
      merchant: order.merchantCommitment,
      shipment: order.shipmentCommitment,
      courier: order.courierCommitment,
      return: order.returnCommitment,
    },
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT CALLS (REAL ZK PROOFS)
// ═══════════════════════════════════════════════════════════════════════════

const createPrivateOrder = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n📦 CIRCUIT: createPrivateOrder');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof... (this may take a moment)');
  
  await contract.callTx.createPrivateOrder(orderId);
  
  console.log('✅ Order created with status: Paid');
  console.log('📝 Commitments stored on-chain (raw data remains private)');
};

const acceptOrder = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n🏪 CIRCUIT: acceptOrder');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.acceptOrder(orderId);
  
  console.log('✅ Order accepted by merchant');
};

const submitShipment = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n🚚 CIRCUIT: submitShipment');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.submitShipment(orderId);
  
  console.log('✅ Shipment submitted');
  console.log('⚠️  NOTE: Tracking number is NOT stored - only commitment!');
};

const authorizeCourierAccess = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n🛵 CIRCUIT: authorizeCourierAccess');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.authorizeCourierAccess(orderId);
  
  console.log('✅ Courier authorized with route-level access');
  console.log('⚠️  NOTE: Courier only receives route token, NOT full shipping address!');
};

const confirmDelivery = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n✅ CIRCUIT: confirmDelivery');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.confirmDelivery(orderId);
  
  console.log('✅ Delivery confirmed');
};

const requestReturn = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n↩️  CIRCUIT: requestReturn');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.requestReturn(orderId);
  
  console.log('✅ Return requested');
};

const approveReturn = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n📋 CIRCUIT: approveReturn');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.approveReturn(orderId);
  
  console.log('✅ Return approved');
  console.log('🔐 PRIVACY: Return destination is committed but NOT revealed to buyer!');
};

const confirmReturnReceived = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  console.log('\n📦 CIRCUIT: confirmReturnReceived');
  console.log(DIVIDER);
  console.log('🔐 Generating ZK proof...');
  
  await contract.callTx.confirmReturnReceived(orderId);
  
  console.log('✅ Return received by merchant');
};

// ═══════════════════════════════════════════════════════════════════════════
// DISPLAY HELPERS
// ═══════════════════════════════════════════════════════════════════════════

const displayOrderState = async (
  providers: CommerceProviders,
  contractAddress: string,
  orderId: bigint,
): Promise<void> => {
  const order = await getOrderState(providers, contractAddress, orderId);
  
  if (!order) {
    console.log(`\n  Order ${orderId} not found on-chain.\n`);
    return;
  }
  
  console.log(`\n${DIVIDER}`);
  console.log(`  ORDER STATE (from blockchain)`);
  console.log(DIVIDER);
  console.log(`  Order ID: ${orderId}`);
  console.log(`  Status: ${OrderStatusLabels[order.status] || 'Unknown'}`);
  console.log(`\n  📝 COMMITMENTS (on-chain, privacy-preserving):`);
  
  const c = order.commitments;
  if (c.buyer?.some((b: number) => b !== 0)) console.log(`     Buyer:    ${formatCommitment(c.buyer)}`);
  if (c.payment?.some((b: number) => b !== 0)) console.log(`     Payment:  ${formatCommitment(c.payment)}`);
  if (c.shipping?.some((b: number) => b !== 0)) console.log(`     Shipping: ${formatCommitment(c.shipping)}`);
  if (c.merchant?.some((b: number) => b !== 0)) console.log(`     Merchant: ${formatCommitment(c.merchant)}`);
  if (c.shipment?.some((b: number) => b !== 0)) console.log(`     Shipment: ${formatCommitment(c.shipment)}`);
  if (c.courier?.some((b: number) => b !== 0)) console.log(`     Courier:  ${formatCommitment(c.courier)}`);
  if (c.return?.some((b: number) => b !== 0)) console.log(`     Return:   ${formatCommitment(c.return)}`);
  
  console.log(DIVIDER);
};

const displayPrivacySummary = (): void => {
  console.log(`
${DIVIDER}
  ✅ PRIVACY GUARANTEES DEMONSTRATED (with REAL ZK proofs)
${DIVIDER}
  • Buyer payment reference: NEVER stored in clear
  • Shipping address: NEVER stored in clear
  • Tracking number: NEVER stored in clear
  • Merchant return address: NEVER revealed to buyer
  • Courier only received route token, not full address
  • All state transitions enforced by ZK circuits
  • Replay attacks prevented by nullifiers
  • Each transaction verified by zero-knowledge proof
${DIVIDER}
`);
};

// ═══════════════════════════════════════════════════════════════════════════
// FLOW RUNNERS
// ═══════════════════════════════════════════════════════════════════════════

const runFullFlow = async (
  contract: DeployedCommerceContract,
  providers: CommerceProviders,
  orderData: OrderData,
): Promise<void> => {
  console.log('\n' + '═'.repeat(62));
  console.log('  RUNNING FULL ORDER FLOW WITH REAL ZK PROOFS');
  console.log('═'.repeat(62));
  
  console.log('\n📋 ORDER DATA:');
  console.log(`  Order ID: ${orderData.orderId}`);
  console.log(`  Item ID: ${orderData.itemId}, Quantity: ${orderData.quantity}`);
  console.log(`  Buyer Secret: ${Buffer.from(orderData.buyerSecret).toString('hex').slice(0, 16)}... (PRIVATE)`);
  console.log(`  Merchant Secret: ${Buffer.from(orderData.merchantSecret).toString('hex').slice(0, 16)}... (PRIVATE)`);
  console.log(`  Courier Secret: ${Buffer.from(orderData.courierSecret).toString('hex').slice(0, 16)}... (PRIVATE)`);
  
  const contractAddress = contract.deployTxData.public.contractAddress;
  
  try {
    // Update private state for buyer
    console.log('\n📝 Setting up buyer private state...');
    
    await createPrivateOrder(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await acceptOrder(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await submitShipment(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await authorizeCourierAccess(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await confirmDelivery(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await requestReturn(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await approveReturn(contract, orderData.orderId);
    await displayOrderState(providers, contractAddress, orderData.orderId);
    
    await confirmReturnReceived(contract, orderData.orderId);
    
    console.log('\n' + '═'.repeat(62));
    console.log('  FLOW COMPLETE - ALL ZK PROOFS GENERATED AND VERIFIED');
    console.log('═'.repeat(62));
    
    await displayOrderState(providers, contractAddress, orderData.orderId);
    displayPrivacySummary();
    
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.log(`\n❌ FLOW ERROR: ${msg}`);
    if (e instanceof Error && e.stack) {
      console.log(`   Stack: ${e.stack.split('\n').slice(0, 3).join('\n   ')}`);
    }
  }
};

const collectManualInput = async (rli: Interface): Promise<OrderData> => {
  console.log('\n📝 MANUAL INPUT MODE');
  console.log(DIVIDER);
  
  const orderIdStr = await rli.question('  Order ID (number, or press Enter for auto): ');
  const itemIdStr = await rli.question('  Item ID (number): ');
  const quantityStr = await rli.question('  Quantity: ');
  const paymentRef = await rli.question('  Payment Reference: ');
  const shippingAddr = await rli.question('  Shipping Address: ');
  const trackingNum = await rli.question('  Tracking Number: ');
  const routeToken = await rli.question('  Route Token: ');
  const returnDest = await rli.question('  Return Destination: ');
  
  return {
    orderId: orderIdStr.trim() ? BigInt(orderIdStr.trim()) : BigInt(Date.now()),
    buyerSecret: randomBytes(32),
    merchantSecret: randomBytes(32),
    courierSecret: randomBytes(32),
    paymentReference: stringToBytes32(paymentRef.trim() || `TX_${randomBytes(16).toString('hex')}`),
    shippingAddress: stringToBytes32(shippingAddr.trim() || '123 Privacy Lane, Crypto City, ZK 00000'),
    trackingNumber: stringToBytes32(trackingNum.trim() || `TRACK_${randomBytes(8).toString('hex')}`),
    routeToken: stringToBytes32(routeToken.trim() || `ROUTE_${randomBytes(8).toString('hex')}`),
    returnDestination: stringToBytes32(returnDest.trim() || '456 Merchant Warehouse, Commerce District'),
    itemId: BigInt(parseInt(itemIdStr) || Math.floor(Math.random() * 1000)),
    quantity: BigInt(parseInt(quantityStr) || 1),
  };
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
  providers: CommerceProviders,
  walletCtx: api.WalletContext,
  rli: Interface,
): Promise<void> => {
  const getDust = () => getDustLabel(walletCtx.wallet);
  
  let contract: DeployedCommerceContract | null = null;
  let currentOrderId: bigint = 0n;
  let currentOrderData: OrderData | null = null;
  
  while (true) {
    const dustLabel = await getDust();
    const contractAddr = contract?.deployTxData.public.contractAddress;
    const choice = await rli.question(MAIN_MENU(dustLabel, contractAddr));
    
    try {
      switch (choice.trim()) {
        case '1': {
          // Deploy new contract
          const privateState = createCommercePrivateState();
          contract = await api.withStatus('Deploying contract', () =>
            deployCommerceContract(providers, privateState)
          );
          await api.withStatus('Initializing contract', () =>
            initializeContract(contract!)
          );
          break;
        }
        case '2': {
          // Full flow with template data
          if (!contract) {
            console.log('\n  ⚠️  Deploy a contract first (option 1)\n');
            break;
          }
          const orderData = generateTemplateOrder();
          currentOrderData = orderData;
          currentOrderId = orderData.orderId;
          
          // Update private state with all participant data
          const privateState = withCourierData(
            withMerchantData(
              withBuyerData(
                createCommercePrivateState(),
                orderData.buyerSecret,
                orderData.paymentReference,
                orderData.shippingAddress,
                orderData.itemId,
                orderData.quantity,
              ),
              orderData.merchantSecret,
              orderData.trackingNumber,
              orderData.returnDestination,
            ),
            orderData.courierSecret,
            orderData.routeToken,
          );
          
          // Update the contract's private state
          await providers.privateStateProvider.set('commercePrivateState', privateState);
          
          await runFullFlow(contract, providers, orderData);
          break;
        }
        case '3': {
          // Full flow with manual input
          if (!contract) {
            console.log('\n  ⚠️  Deploy a contract first (option 1)\n');
            break;
          }
          const orderData = await collectManualInput(rli);
          currentOrderData = orderData;
          currentOrderId = orderData.orderId;
          
          // Update private state
          const privateState = withCourierData(
            withMerchantData(
              withBuyerData(
                createCommercePrivateState(),
                orderData.buyerSecret,
                orderData.paymentReference,
                orderData.shippingAddress,
                orderData.itemId,
                orderData.quantity,
              ),
              orderData.merchantSecret,
              orderData.trackingNumber,
              orderData.returnDestination,
            ),
            orderData.courierSecret,
            orderData.routeToken,
          );
          
          await providers.privateStateProvider.set('commercePrivateState', privateState);
          
          await runFullFlow(contract, providers, orderData);
          break;
        }
        case '4': {
          // Step-by-step flow
          if (!contract) {
            console.log('\n  ⚠️  Deploy a contract first (option 1)\n');
            break;
          }
          if (!currentOrderData) {
            currentOrderData = generateTemplateOrder();
            currentOrderId = currentOrderData.orderId;
            
            const privateState = withCourierData(
              withMerchantData(
                withBuyerData(
                  createCommercePrivateState(),
                  currentOrderData.buyerSecret,
                  currentOrderData.paymentReference,
                  currentOrderData.shippingAddress,
                  currentOrderData.itemId,
                  currentOrderData.quantity,
                ),
                currentOrderData.merchantSecret,
                currentOrderData.trackingNumber,
                currentOrderData.returnDestination,
              ),
              currentOrderData.courierSecret,
              currentOrderData.routeToken,
            );
            
            await providers.privateStateProvider.set('commercePrivateState', privateState);
            console.log(`\n  Created new order: ${currentOrderId}`);
          }
          
          await stepByStepFlow(contract, providers, currentOrderId, rli, getDust);
          break;
        }
        case '5': {
          // View contract state
          if (!contract) {
            console.log('\n  ⚠️  Deploy a contract first (option 1)\n');
            break;
          }
          if (currentOrderId === 0n) {
            console.log('\n  ⚠️  No order created yet. Run a flow first.\n');
            break;
          }
          await displayOrderState(providers, contract.deployTxData.public.contractAddress, currentOrderId);
          break;
        }
        case '6': {
          // Monitor DUST
          console.log('');
          const stopPromise = rli.question('  Press Enter to return to menu...\n').then(() => {});
          await api.monitorDustBalance(walletCtx.wallet, stopPromise);
          console.log('');
          break;
        }
        case '7':
          return;
        default:
          console.log(`  Invalid choice: ${choice}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`\n  ❌ Error: ${msg}\n`);
    }
  }
};

const stepByStepFlow = async (
  contract: DeployedCommerceContract,
  providers: CommerceProviders,
  orderId: bigint,
  rli: Interface,
  getDust: () => Promise<string>,
): Promise<void> => {
  const contractAddress = contract.deployTxData.public.contractAddress;
  
  while (true) {
    const dustLabel = await getDust();
    const order = await getOrderState(providers, contractAddress, orderId);
    const status = order ? OrderStatusLabels[order.status] : 'Not Created';
    
    const choice = await rli.question(STEP_MENU(orderId, status, dustLabel));
    
    try {
      switch (choice.trim()) {
        case '1':
          await createPrivateOrder(contract, orderId);
          break;
        case '2':
          await acceptOrder(contract, orderId);
          break;
        case '3':
          await submitShipment(contract, orderId);
          break;
        case '4':
          await authorizeCourierAccess(contract, orderId);
          break;
        case '5':
          await confirmDelivery(contract, orderId);
          break;
        case '6':
          await requestReturn(contract, orderId);
          break;
        case '7':
          await approveReturn(contract, orderId);
          break;
        case '8':
          await confirmReturnReceived(contract, orderId);
          break;
        case '9':
          await displayOrderState(providers, contractAddress, orderId);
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
      const providers = await api.withStatus('Configuring providers', () =>
        configureCommerceProviders(walletCtx, config)
      );
      console.log('');

      await mainLoop(providers, walletCtx, rli);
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
