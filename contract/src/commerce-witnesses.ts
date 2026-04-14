// Private Commerce Contract - Witness Functions
// These functions provide private data to the ZK circuits

import type { WitnessContext } from '@midnight-ntwrk/compact-runtime';

// Private state structure for commerce contract
export interface CommercePrivateState {
  // Buyer data
  buyerSecret: Uint8Array;
  paymentReference: Uint8Array;
  shippingAddress: Uint8Array;
  itemId: bigint;
  quantity: bigint;
  
  // Merchant data
  merchantSecret: Uint8Array;
  trackingNumber: Uint8Array;
  returnDestination: Uint8Array;
  
  // Courier data
  courierSecret: Uint8Array;
  routeToken: Uint8Array;
}

// Create initial empty private state
export const createCommercePrivateState = (): CommercePrivateState => ({
  buyerSecret: new Uint8Array(32),
  paymentReference: new Uint8Array(32),
  shippingAddress: new Uint8Array(32),
  itemId: 0n,
  quantity: 0n,
  merchantSecret: new Uint8Array(32),
  trackingNumber: new Uint8Array(32),
  returnDestination: new Uint8Array(32),
  courierSecret: new Uint8Array(32),
  routeToken: new Uint8Array(32),
});

// Helper to update private state with buyer data
export const withBuyerData = (
  state: CommercePrivateState,
  buyerSecret: Uint8Array,
  paymentReference: Uint8Array,
  shippingAddress: Uint8Array,
  itemId: bigint,
  quantity: bigint,
): CommercePrivateState => ({
  ...state,
  buyerSecret,
  paymentReference,
  shippingAddress,
  itemId,
  quantity,
});

// Helper to update private state with merchant data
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

// Helper to update private state with courier data
export const withCourierData = (
  state: CommercePrivateState,
  courierSecret: Uint8Array,
  routeToken?: Uint8Array,
): CommercePrivateState => ({
  ...state,
  courierSecret,
  routeToken: routeToken ?? state.routeToken,
});

// Witness functions - these provide private data to circuits
// Matches the DAO pattern: destructure { privateState } from context
export const commerceWitnesses = {
  get_buyer_secret: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.buyerSecret];
  },

  get_merchant_secret: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.merchantSecret];
  },

  get_courier_secret: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.courierSecret];
  },

  get_payment_reference: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.paymentReference];
  },

  get_shipping_address: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.shippingAddress];
  },

  get_item_id: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, bigint] => {
    return [privateState, privateState.itemId];
  },

  get_quantity: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, bigint] => {
    return [privateState, privateState.quantity];
  },

  get_tracking_number: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.trackingNumber];
  },

  get_route_token: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.routeToken];
  },

  get_return_destination: ({ privateState }: WitnessContext<CommercePrivateState>): [CommercePrivateState, Uint8Array] => {
    return [privateState, privateState.returnDestination];
  },
};

export type CommerceWitnesses = typeof commerceWitnesses;
