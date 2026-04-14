/**
 * Private Commerce Demo - Flow Simulation Script
 * 
 * This script simulates the complete order lifecycle demonstrating:
 * - Buyer proof (payment + shipping commitment)
 * - Merchant fulfillment (acceptance + shipment)
 * - Courier access (route-level only)
 * - Private return flow (merchant address hidden from buyer)
 * 
 * NOTE: This is a simulation that mocks the witness functions and
 * demonstrates the flow logic. In production, these would be actual
 * ZK circuit executions with the Midnight proof server.
 */

import crypto from 'crypto';

// ═══════════════════════════════════════════════════════════════════════════
// MOCK CRYPTOGRAPHIC FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Simulates persistentCommit - domain-separated hash
 * In real Midnight, this is a cryptographic commitment scheme
 */
function mockCommit(domain, ...inputs) {
  const hash = crypto.createHash('sha256');
  hash.update(domain);
  inputs.forEach(input => {
    if (typeof input === 'string') {
      hash.update(input);
    } else if (Buffer.isBuffer(input)) {
      hash.update(input);
    } else {
      hash.update(JSON.stringify(input));
    }
  });
  return hash.digest('hex').slice(0, 64);
}

/**
 * Generate a random 32-byte secret
 */
function generateSecret() {
  return crypto.randomBytes(32).toString('hex');
}

// ═══════════════════════════════════════════════════════════════════════════
// SIMULATED CONTRACT STATE
// ═══════════════════════════════════════════════════════════════════════════

const contractState = {
  orders: new Map(),
  usedNullifiers: new Set(),
  orderCount: 0
};

const OrderStatus = {
  Created: 'Created',
  Paid: 'Paid',
  MerchantAccepted: 'MerchantAccepted',
  Shipped: 'Shipped',
  OutForDelivery: 'OutForDelivery',
  Delivered: 'Delivered',
  ReturnRequested: 'ReturnRequested',
  ReturnApproved: 'ReturnApproved',
  Returned: 'Returned',
  Closed: 'Closed'
};

// ═══════════════════════════════════════════════════════════════════════════
// PARTICIPANT SECRETS (In production, these are private witness inputs)
// ═══════════════════════════════════════════════════════════════════════════

const participants = {
  buyer: {
    secret: generateSecret(),
    paymentReference: 'TX_' + crypto.randomBytes(16).toString('hex'),
    shippingAddress: '123 Private Lane, Crypto City, ZK 00000'
  },
  merchant: {
    secret: generateSecret(),
    returnWarehouse: '456 Merchant Warehouse, Commerce District'
  },
  courier: {
    secret: generateSecret(),
    routeToken: 'ROUTE_' + crypto.randomBytes(8).toString('hex')
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// COMMITMENT DERIVATION (Mirrors contract circuits)
// ═══════════════════════════════════════════════════════════════════════════

function deriveBuyerCommitment(buyerSecret, orderId) {
  return mockCommit('BUYER', buyerSecret);
}

function derivePaymentCommitment(orderId, paymentRef) {
  return mockCommit('PAYMENT', orderId, paymentRef);
}

function deriveShippingCommitment(orderId, shippingAddr) {
  return mockCommit('SHIPPING', orderId, shippingAddr);
}

function deriveBuyerNullifier(buyerSecret, orderId) {
  return mockCommit('BUY_ORD', orderId, buyerSecret);
}

function deriveMerchantCommitment(merchantSecret, orderId) {
  return mockCommit('MERCHANT', orderId, merchantSecret);
}

function deriveShipmentCommitment(orderId, trackingNum) {
  return mockCommit('SHIPMENT', orderId, trackingNum);
}

function deriveShipmentNullifier(merchantSecret, orderId) {
  return mockCommit('SHIP_NUL', orderId, merchantSecret);
}

function deriveCourierCommitment(orderId, routeToken) {
  return mockCommit('COURIER', orderId, routeToken);
}

function deriveDeliveryNullifier(courierSecret, orderId) {
  return mockCommit('DELIVERY', orderId, courierSecret);
}

function deriveReturnNullifier(buyerSecret, orderId) {
  return mockCommit('RET_REQ', orderId, buyerSecret);
}

function deriveReturnCommitment(orderId, returnDest) {
  return mockCommit('RETURN', orderId, returnDest);
}

function deriveReturnReceiptNullifier(merchantSecret, orderId) {
  return mockCommit('RET_DONE', orderId, merchantSecret);
}

// ═══════════════════════════════════════════════════════════════════════════
// CIRCUIT SIMULATIONS
// ═══════════════════════════════════════════════════════════════════════════

function createPrivateOrder(orderId, buyerSecret, paymentRef, shippingAddr) {
  console.log('\n📦 CIRCUIT: createPrivateOrder');
  console.log('─'.repeat(50));
  
  // Derive commitments
  const buyerCommitment = deriveBuyerCommitment(buyerSecret, orderId);
  const paymentCommitment = derivePaymentCommitment(orderId, paymentRef);
  const shippingCommitment = deriveShippingCommitment(orderId, shippingAddr);
  const buyerNullifier = deriveBuyerNullifier(buyerSecret, orderId);
  
  // Check nullifier
  if (contractState.usedNullifiers.has(buyerNullifier)) {
    throw new Error('Order already created by this buyer');
  }
  
  // Create order
  const order = {
    status: OrderStatus.Paid,
    buyerCommitment,
    paymentCommitment,
    shippingCommitment,
    merchantCommitment: null,
    shipmentCommitment: null,
    courierCommitment: null,
    returnCommitment: null
  };
  
  contractState.orders.set(orderId, order);
  contractState.usedNullifiers.add(buyerNullifier);
  contractState.orderCount++;
  
  console.log('✅ Order created with status: Paid');
  console.log('📝 Commitments stored (NOT raw data):');
  console.log(`   buyerCommitment:    ${buyerCommitment.slice(0, 16)}...`);
  console.log(`   paymentCommitment:  ${paymentCommitment.slice(0, 16)}...`);
  console.log(`   shippingCommitment: ${shippingCommitment.slice(0, 16)}...`);
  console.log(`🔒 Nullifier used: ${buyerNullifier.slice(0, 16)}...`);
  
  return order;
}

function acceptOrder(orderId, merchantSecret) {
  console.log('\n🏪 CIRCUIT: acceptOrder');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.Paid) {
    throw new Error(`Invalid status: ${order.status}, expected: Paid`);
  }
  
  const merchantCommitment = deriveMerchantCommitment(merchantSecret, orderId);
  
  order.status = OrderStatus.MerchantAccepted;
  order.merchantCommitment = merchantCommitment;
  
  console.log('✅ Order accepted by merchant');
  console.log(`📝 merchantCommitment: ${merchantCommitment.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  
  return order;
}

function submitShipment(orderId, trackingNum, merchantSecret) {
  console.log('\n🚚 CIRCUIT: submitShipment');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.MerchantAccepted) {
    throw new Error(`Invalid status: ${order.status}, expected: MerchantAccepted`);
  }
  
  const shipmentCommitment = deriveShipmentCommitment(orderId, trackingNum);
  const shipmentNullifier = deriveShipmentNullifier(merchantSecret, orderId);
  
  if (contractState.usedNullifiers.has(shipmentNullifier)) {
    throw new Error('Shipment already submitted');
  }
  
  order.status = OrderStatus.Shipped;
  order.shipmentCommitment = shipmentCommitment;
  contractState.usedNullifiers.add(shipmentNullifier);
  
  console.log('✅ Shipment submitted');
  console.log(`📝 shipmentCommitment: ${shipmentCommitment.slice(0, 16)}...`);
  console.log(`🔒 Nullifier used: ${shipmentNullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  console.log('⚠️  NOTE: Tracking number is NOT stored - only commitment!');
  
  return order;
}

function authorizeCourierAccess(orderId, routeToken, merchantSecret) {
  console.log('\n🛵 CIRCUIT: authorizeCourierAccess');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.Shipped) {
    throw new Error(`Invalid status: ${order.status}, expected: Shipped`);
  }
  
  // Verify merchant
  const expectedMerchantCommitment = deriveMerchantCommitment(merchantSecret, orderId);
  if (expectedMerchantCommitment !== order.merchantCommitment) {
    throw new Error('Invalid merchant credentials');
  }
  
  const courierCommitment = deriveCourierCommitment(orderId, routeToken);
  
  order.status = OrderStatus.OutForDelivery;
  order.courierCommitment = courierCommitment;
  
  console.log('✅ Courier authorized with route-level access');
  console.log(`📝 courierCommitment: ${courierCommitment.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  console.log('⚠️  NOTE: Courier only receives route token, NOT full shipping address!');
  
  return order;
}

function confirmDelivery(orderId, courierSecret) {
  console.log('\n✅ CIRCUIT: confirmDelivery');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.OutForDelivery) {
    throw new Error(`Invalid status: ${order.status}, expected: OutForDelivery`);
  }
  
  const deliveryNullifier = deriveDeliveryNullifier(courierSecret, orderId);
  
  if (contractState.usedNullifiers.has(deliveryNullifier)) {
    throw new Error('Delivery already confirmed');
  }
  
  order.status = OrderStatus.Delivered;
  contractState.usedNullifiers.add(deliveryNullifier);
  
  console.log('✅ Delivery confirmed');
  console.log(`🔒 Nullifier used: ${deliveryNullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  
  return order;
}

function requestReturn(orderId, buyerSecret) {
  console.log('\n↩️  CIRCUIT: requestReturn');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.Delivered) {
    throw new Error(`Invalid status: ${order.status}, expected: Delivered`);
  }
  
  // Verify buyer
  const expectedBuyerCommitment = deriveBuyerCommitment(buyerSecret, orderId);
  if (expectedBuyerCommitment !== order.buyerCommitment) {
    throw new Error('Invalid buyer credentials');
  }
  
  const returnNullifier = deriveReturnNullifier(buyerSecret, orderId);
  
  if (contractState.usedNullifiers.has(returnNullifier)) {
    throw new Error('Return already requested');
  }
  
  order.status = OrderStatus.ReturnRequested;
  contractState.usedNullifiers.add(returnNullifier);
  
  console.log('✅ Return requested');
  console.log(`🔒 Nullifier used: ${returnNullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  
  return order;
}

function approveReturn(orderId, merchantSecret, returnDest) {
  console.log('\n📋 CIRCUIT: approveReturn');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.ReturnRequested) {
    throw new Error(`Invalid status: ${order.status}, expected: ReturnRequested`);
  }
  
  // Verify merchant
  const expectedMerchantCommitment = deriveMerchantCommitment(merchantSecret, orderId);
  if (expectedMerchantCommitment !== order.merchantCommitment) {
    throw new Error('Invalid merchant credentials');
  }
  
  const returnCommitment = deriveReturnCommitment(orderId, returnDest);
  
  order.status = OrderStatus.ReturnApproved;
  order.returnCommitment = returnCommitment;
  
  console.log('✅ Return approved');
  console.log(`📝 returnCommitment: ${returnCommitment.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  console.log('🔐 PRIVACY: Return destination is committed but NOT revealed to buyer!');
  
  return order;
}

function confirmReturnReceived(orderId, merchantSecret) {
  console.log('\n📦 CIRCUIT: confirmReturnReceived');
  console.log('─'.repeat(50));
  
  const order = contractState.orders.get(orderId);
  if (!order) throw new Error('Order not found');
  if (order.status !== OrderStatus.ReturnApproved) {
    throw new Error(`Invalid status: ${order.status}, expected: ReturnApproved`);
  }
  
  // Verify merchant
  const expectedMerchantCommitment = deriveMerchantCommitment(merchantSecret, orderId);
  if (expectedMerchantCommitment !== order.merchantCommitment) {
    throw new Error('Invalid merchant credentials');
  }
  
  const returnReceiptNullifier = deriveReturnReceiptNullifier(merchantSecret, orderId);
  
  if (contractState.usedNullifiers.has(returnReceiptNullifier)) {
    throw new Error('Return receipt already confirmed');
  }
  
  order.status = OrderStatus.Returned;
  contractState.usedNullifiers.add(returnReceiptNullifier);
  
  console.log('✅ Return received by merchant');
  console.log(`🔒 Nullifier used: ${returnReceiptNullifier.slice(0, 16)}...`);
  console.log(`📊 Status: ${order.status}`);
  
  return order;
}

// ═══════════════════════════════════════════════════════════════════════════
// MAIN SIMULATION
// ═══════════════════════════════════════════════════════════════════════════

async function runSimulation() {
  console.log('═'.repeat(70));
  console.log('  PRIVATE COMMERCE DEMO - Order Flow Simulation');
  console.log('  Demonstrating selective disclosure with zero-knowledge proofs');
  console.log('═'.repeat(70));
  
  const orderId = 'ORDER_001';
  const trackingNumber = 'TRACK_' + crypto.randomBytes(8).toString('hex');
  
  console.log('\n📋 PARTICIPANT SETUP (secrets are private witness inputs):');
  console.log('─'.repeat(50));
  console.log(`Buyer secret:    ${participants.buyer.secret.slice(0, 16)}... (PRIVATE)`);
  console.log(`Merchant secret: ${participants.merchant.secret.slice(0, 16)}... (PRIVATE)`);
  console.log(`Courier secret:  ${participants.courier.secret.slice(0, 16)}... (PRIVATE)`);
  
  try {
    // Step 1: Buyer creates order
    createPrivateOrder(
      orderId,
      participants.buyer.secret,
      participants.buyer.paymentReference,
      participants.buyer.shippingAddress
    );
    
    // Step 2: Merchant accepts order
    acceptOrder(orderId, participants.merchant.secret);
    
    // Step 3: Merchant submits shipment
    submitShipment(orderId, trackingNumber, participants.merchant.secret);
    
    // Step 4: Merchant authorizes courier
    authorizeCourierAccess(
      orderId,
      participants.courier.routeToken,
      participants.merchant.secret
    );
    
    // Step 5: Courier confirms delivery
    confirmDelivery(orderId, participants.courier.secret);
    
    // Step 6: Buyer requests return
    requestReturn(orderId, participants.buyer.secret);
    
    // Step 7: Merchant approves return
    approveReturn(
      orderId,
      participants.merchant.secret,
      participants.merchant.returnWarehouse
    );
    
    // Step 8: Merchant confirms return received
    confirmReturnReceived(orderId, participants.merchant.secret);
    
    // Final summary
    console.log('\n' + '═'.repeat(70));
    console.log('  SIMULATION COMPLETE');
    console.log('═'.repeat(70));
    
    const finalOrder = contractState.orders.get(orderId);
    console.log('\n📊 FINAL ORDER STATE:');
    console.log('─'.repeat(50));
    console.log(`Status: ${finalOrder.status}`);
    console.log('\n📝 STORED COMMITMENTS (on-chain, public but privacy-preserving):');
    Object.entries(finalOrder).forEach(([key, value]) => {
      if (key !== 'status' && value) {
        console.log(`   ${key}: ${value.slice(0, 24)}...`);
      }
    });
    
    console.log('\n🔒 NULLIFIERS USED:', contractState.usedNullifiers.size);
    console.log('\n✅ PRIVACY GUARANTEES DEMONSTRATED:');
    console.log('   • Buyer payment reference: NEVER stored in clear');
    console.log('   • Shipping address: NEVER stored in clear');
    console.log('   • Tracking number: NEVER stored in clear');
    console.log('   • Merchant return address: NEVER revealed to buyer');
    console.log('   • Courier only received route token, not full address');
    console.log('   • All state transitions enforced by ZK circuits');
    console.log('   • Replay attacks prevented by nullifiers');
    
  } catch (error) {
    console.error('\n❌ SIMULATION ERROR:', error.message);
    process.exit(1);
  }
}

// Run the simulation
runSimulation().catch(console.error);
