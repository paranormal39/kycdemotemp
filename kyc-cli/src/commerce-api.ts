// Private Commerce Demo - Contract API

import { type ContractAddress } from '@midnight-ntwrk/compact-runtime';
import { PrivateCommerce } from '@midnight-ntwrk/private-commerce-contract';
import { deployContract, findDeployedContract } from '@midnight-ntwrk/midnight-js/contracts';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { assertIsContractAddress } from '@midnight-ntwrk/midnight-js/utils';
import { CompiledContract } from '@midnight-ntwrk/compact-js';
import { type Logger } from 'pino';
import { randomBytes, createHash } from 'crypto';
import { type Config, commerceContractConfig } from './config.js';
import { type WalletContext, createWalletAndMidnightProvider } from './api.js';
import {
  type CommerceProviders,
  type CommercePrivateState,
  type DeployedCommerceContract,
  type OrderState,
  type TemplateData,
  OrderStatus,
  OrderStatusLabels,
} from './commerce-types.js';

let logger: Logger;

export const setCommerceLogger = (l: Logger) => {
  logger = l;
};

// ═══════════════════════════════════════════════════════════════════════════
// PRIVATE STATE MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════

export const createCommercePrivateState = (): CommercePrivateState => ({
  buyerSecret: new Uint8Array(32),
  paymentReference: new Uint8Array(32),
  shippingAddress: new Uint8Array(32),
  merchantSecret: new Uint8Array(32),
  trackingNumber: new Uint8Array(32),
  returnDestination: new Uint8Array(32),
  courierSecret: new Uint8Array(32),
  routeToken: new Uint8Array(32),
  itemId: 0n,
  quantity: 0,
});

// Update private state with buyer data
export const withBuyerData = (
  state: CommercePrivateState,
  buyerSecret: Uint8Array,
  paymentReference: Uint8Array,
  shippingAddress: Uint8Array,
  itemId: bigint,
  quantity: number,
): CommercePrivateState => ({
  ...state,
  buyerSecret,
  paymentReference,
  shippingAddress,
  itemId,
  quantity,
});

// Update private state with merchant data
export const withMerchantData = (
  state: CommercePrivateState,
  merchantSecret: Uint8Array,
  trackingNumber?: Uint8Array,
  returnDestination?: Uint8Array,
): CommercePrivateState => ({
  ...state,
  merchantSecret,
  trackingNumber: trackingNumber ?? state.trackingNumber,
  returnDestination: returnDestination ?? state.returnDestination,
});

// Update private state with courier data
export const withCourierData = (
  state: CommercePrivateState,
  courierSecret: Uint8Array,
  routeToken?: Uint8Array,
): CommercePrivateState => ({
  ...state,
  courierSecret,
  routeToken: routeToken ?? state.routeToken,
});

// ═══════════════════════════════════════════════════════════════════════════
// WITNESS FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

const commerceWitnesses = (state: CommercePrivateState) => ({
  get_buyer_secret: () => state.buyerSecret,
  get_merchant_secret: () => state.merchantSecret,
  get_courier_secret: () => state.courierSecret,
  get_payment_reference: () => state.paymentReference,
  get_shipping_address: () => state.shippingAddress,
  get_item_id: () => state.itemId,
  get_quantity: () => BigInt(state.quantity),
  get_tracking_number: () => state.trackingNumber,
  get_route_token: () => state.routeToken,
  get_return_destination: () => state.returnDestination,
});

// ═══════════════════════════════════════════════════════════════════════════
// CONTRACT COMPILATION
// ═══════════════════════════════════════════════════════════════════════════

const commerceCompiledContract = CompiledContract.make('private-commerce', PrivateCommerce.Contract).pipe(
  CompiledContract.withWitnesses(commerceWitnesses),
  CompiledContract.withCompiledFileAssets(commerceContractConfig.zkConfigPath),
);

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

export const generateSecret = (): Uint8Array => randomBytes(32);

export const stringToBytes32 = (str: string): Uint8Array => {
  const hash = createHash('sha256').update(str).digest();
  return new Uint8Array(hash);
};

export const generateTemplateData = (): TemplateData => ({
  buyerSecret: generateSecret(),
  merchantSecret: generateSecret(),
  courierSecret: generateSecret(),
  paymentReference: `TX_${randomBytes(16).toString('hex')}`,
  shippingAddress: '123 Privacy Lane, Crypto City, ZK 00000',
  trackingNumber: `TRACK_${randomBytes(8).toString('hex')}`,
  routeToken: `ROUTE_${randomBytes(8).toString('hex')}`,
  returnDestination: '456 Merchant Warehouse, Commerce District',
  itemId: BigInt(Math.floor(Math.random() * 1000)),
  quantity: Math.floor(Math.random() * 5) + 1,
});

// ═══════════════════════════════════════════════════════════════════════════
// PROVIDER CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════

export const configureCommerceProviders = async (
  walletCtx: WalletContext,
  config: Config,
): Promise<CommerceProviders> => {
  const { wallet, midnightProvider } = walletCtx;

  const zkConfigProvider = new NodeZkConfigProvider(commerceContractConfig.zkConfigPath);
  const proofProvider = httpClientProofProvider(config.proofServer);
  const publicDataProvider = indexerPublicDataProvider(config.indexer, config.indexerWS);
  const privateStateProvider = levelPrivateStateProvider<CommercePrivateState>({
    privateStateStoreName: 'commerce-private-state',
  });

  return {
    wallet,
    midnightProvider,
    zkConfigProvider,
    proofProvider,
    publicDataProvider,
    privateStateProvider,
  };
};

// ═══════════════════════════════════════════════════════════════════════════
// CONTRACT DEPLOYMENT & JOIN
// ═══════════════════════════════════════════════════════════════════════════

export const deployCommerceContract = async (
  providers: CommerceProviders,
  privateState: CommercePrivateState,
): Promise<DeployedCommerceContract> => {
  logger.info('Deploying Private Commerce contract...');
  
  const deployResult = await deployContract(providers, {
    contract: commerceCompiledContract,
    initialPrivateState: privateState,
  });

  logger.info(`Contract deployed at: ${deployResult.deployTxData.public.contractAddress}`);
  return deployResult as DeployedCommerceContract;
};

export const joinCommerceContract = async (
  providers: CommerceProviders,
  contractAddress: string,
  privateState: CommercePrivateState,
): Promise<DeployedCommerceContract> => {
  assertIsContractAddress(contractAddress);
  logger.info(`Joining contract at: ${contractAddress}`);
  
  const result = await findDeployedContract(providers, {
    contract: commerceCompiledContract,
    contractAddress: contractAddress as ContractAddress,
    initialPrivateState: privateState,
  });

  return result as DeployedCommerceContract;
};

// ═══════════════════════════════════════════════════════════════════════════
// LEDGER STATE QUERIES
// ═══════════════════════════════════════════════════════════════════════════

export const getOrderState = async (
  providers: CommerceProviders,
  contractAddress: string,
  orderId: bigint,
): Promise<OrderState | null> => {
  assertIsContractAddress(contractAddress);
  
  const contractState = await providers.publicDataProvider.queryContractState(contractAddress as ContractAddress);
  if (!contractState) return null;
  
  const ledgerState = PrivateCommerce.ledger(contractState.data);
  
  if (!ledgerState.orders.member(orderId)) {
    return null;
  }
  
  const order = ledgerState.orders.lookup(orderId);
  return {
    status: order.status as OrderStatus,
    buyerCommitment: order.buyerCommitment,
    paymentCommitment: order.paymentCommitment,
    shippingCommitment: order.shippingCommitment,
    merchantCommitment: order.merchantCommitment,
    shipmentCommitment: order.shipmentCommitment,
    courierCommitment: order.courierCommitment,
    returnCommitment: order.returnCommitment,
  };
};

export const getOrderCount = async (
  providers: CommerceProviders,
  contractAddress: string,
): Promise<bigint> => {
  assertIsContractAddress(contractAddress);
  
  const contractState = await providers.publicDataProvider.queryContractState(contractAddress as ContractAddress);
  if (!contractState) return 0n;
  
  const ledgerState = PrivateCommerce.ledger(contractState.data);
  return ledgerState.orderCount;
};

// ═══════════════════════════════════════════════════════════════════════════
// CONTRACT CIRCUIT CALLS
// ═══════════════════════════════════════════════════════════════════════════

export const initializeContract = async (
  contract: DeployedCommerceContract,
): Promise<void> => {
  logger.info('Initializing contract...');
  await contract.contract.callTx.initialize_contract();
  logger.info('Contract initialized');
};

export const createPrivateOrder = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Creating private order ${orderId}...`);
  await contract.contract.callTx.createPrivateOrder(orderId);
  logger.info(`Order ${orderId} created with status: Paid`);
};

export const acceptOrder = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Accepting order ${orderId}...`);
  await contract.contract.callTx.acceptOrder(orderId);
  logger.info(`Order ${orderId} accepted`);
};

export const submitShipment = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Submitting shipment for order ${orderId}...`);
  await contract.contract.callTx.submitShipment(orderId);
  logger.info(`Shipment submitted for order ${orderId}`);
};

export const authorizeCourierAccess = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Authorizing courier access for order ${orderId}...`);
  await contract.contract.callTx.authorizeCourierAccess(orderId);
  logger.info(`Courier authorized for order ${orderId}`);
};

export const confirmDelivery = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Confirming delivery for order ${orderId}...`);
  await contract.contract.callTx.confirmDelivery(orderId);
  logger.info(`Delivery confirmed for order ${orderId}`);
};

export const requestReturn = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Requesting return for order ${orderId}...`);
  await contract.contract.callTx.requestReturn(orderId);
  logger.info(`Return requested for order ${orderId}`);
};

export const approveReturn = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Approving return for order ${orderId}...`);
  await contract.contract.callTx.approveReturn(orderId);
  logger.info(`Return approved for order ${orderId}`);
};

export const confirmReturnReceived = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Confirming return received for order ${orderId}...`);
  await contract.contract.callTx.confirmReturnReceived(orderId);
  logger.info(`Return received for order ${orderId}`);
};

export const closeOrder = async (
  contract: DeployedCommerceContract,
  orderId: bigint,
): Promise<void> => {
  logger.info(`Closing order ${orderId}...`);
  await contract.contract.callTx.closeOrder(orderId);
  logger.info(`Order ${orderId} closed`);
};

// ═══════════════════════════════════════════════════════════════════════════
// DISPLAY HELPERS
// ═══════════════════════════════════════════════════════════════════════════

export const formatCommitment = (commitment: Uint8Array): string => {
  return Buffer.from(commitment).toString('hex').slice(0, 16) + '...';
};

export const displayOrderState = (order: OrderState): void => {
  console.log(`  Status: ${OrderStatusLabels[order.status]}`);
  console.log(`  Commitments:`);
  if (order.buyerCommitment.some(b => b !== 0)) {
    console.log(`    Buyer:    ${formatCommitment(order.buyerCommitment)}`);
  }
  if (order.paymentCommitment.some(b => b !== 0)) {
    console.log(`    Payment:  ${formatCommitment(order.paymentCommitment)}`);
  }
  if (order.shippingCommitment.some(b => b !== 0)) {
    console.log(`    Shipping: ${formatCommitment(order.shippingCommitment)}`);
  }
  if (order.merchantCommitment.some(b => b !== 0)) {
    console.log(`    Merchant: ${formatCommitment(order.merchantCommitment)}`);
  }
  if (order.shipmentCommitment.some(b => b !== 0)) {
    console.log(`    Shipment: ${formatCommitment(order.shipmentCommitment)}`);
  }
  if (order.courierCommitment.some(b => b !== 0)) {
    console.log(`    Courier:  ${formatCommitment(order.courierCommitment)}`);
  }
  if (order.returnCommitment.some(b => b !== 0)) {
    console.log(`    Return:   ${formatCommitment(order.returnCommitment)}`);
  }
};

export { OrderStatus, OrderStatusLabels };
