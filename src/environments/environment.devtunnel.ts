import packageInfo from '../../package.json';

// One HTTPS origin: Angular proxies API and uploaded files to the local backend.
export const environment = {
  appVersion: packageInfo.version,
  production: false,
  apiUrl: globalThis.location.origin,
  stripePublishableKey: 'pk_test_51REPLACEME',
  vivaWalletMerchantId: 'REPLACE_WITH_VIVA_MERCHANT_ID'
};
