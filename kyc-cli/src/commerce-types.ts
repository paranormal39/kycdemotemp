// Private Commerce Demo - Type Definitions

import { type Providers } from '@midnight-ntwrk/midnight-js/types';
import { type PrivateCommerce } from '@midnight-ntwrk/private-commerce-contract';

// Order status enum (matches contract)
export enum OrderStatus {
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

export const OrderStatusLabels: Record<OrderStatus, string> = {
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

// Private state for commerce contract
export interface CommercePrivateState {
  // Buyer data
  buyerSecret: Uint8Array;
  paymentReference: Uint8Array;
  shippingAddress: Uint8Array;
  
  // Merchant data
  merchantSecret: Uint8Array;
  trackingNumber: Uint8Array;
  returnDestination: Uint8Array;
  
  // Courier data
  courierSecret: Uint8Array;
  routeToken: Uint8Array;
  
  // Item data
  itemId: bigint;
  quantity: number;
}

// Order state from ledger
export interface OrderState {
  status: OrderStatus;
  buyerCommitment: Uint8Array;
  paymentCommitment: Uint8Array;
  shippingCommitment: Uint8Array;
  merchantCommitment: Uint8Array;
  shipmentCommitment: Uint8Array;
  courierCommitment: Uint8Array;
  returnCommitment: Uint8Array;
}

// Stored order metadata (local storage)
export interface StoredOrder {
  orderId: string;
  contractAddress: string;
  role: 'buyer' | 'merchant' | 'courier';
  createdAt: number;
  // Only store what's needed for the role
  buyerSecret?: string;
  merchantSecret?: string;
  courierSecret?: string;
  paymentReference?: string;
  shippingAddress?: string;
  trackingNumber?: string;
  routeToken?: string;
  returnDestination?: string;
}

// Commerce circuit types
export type CommerceCircuits = 
  | 'initialize_contract'
  | 'createPrivateOrder'
  | 'acceptOrder'
  | 'submitShipment'
  | 'authorizeCourierAccess'
  | 'confirmDelivery'
  | 'requestReturn'
  | 'approveReturn'
  | 'confirmReturnReceived'
  | 'closeOrder';

// Providers type for commerce
export type CommerceProviders = Providers<CommerceCircuits, CommercePrivateState>;

// Deployed contract type
export interface DeployedCommerceContract {
  contract: PrivateCommerce.Contract<CommercePrivateState>;
  deployTxData: {
    public: {
      contractAddress: string;
    };
  };
}

// Template data for quick testing
export interface TemplateData {
  buyerSecret: Uint8Array;
  merchantSecret: Uint8Array;
  courierSecret: Uint8Array;
  paymentReference: string;
  shippingAddress: string;
  trackingNumber: string;
  routeToken: string;
  returnDestination: string;
  itemId: bigint;
  quantity: number;
}
