const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

// Loaded only when someone pays. Razorpay does not allow hosting this file yourself.
function loadScript() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load the payment page, please try again'));
    document.head.append(script);
  });
}

// Opens the payment popup. Gives the order id, payment id and signature after a payment,
// or null if the customer closed the popup.
export async function openCheckout(checkout, secondsLeft) {
  await loadScript();
  return new Promise((resolve) => {
    new window.Razorpay({
      key: checkout.keyId,
      order_id: checkout.orderId,
      amount: checkout.amountPaise,
      currency: checkout.currency,
      name: 'Event Booking',
      timeout: secondsLeft, // close the popup when the hold ends
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
}
