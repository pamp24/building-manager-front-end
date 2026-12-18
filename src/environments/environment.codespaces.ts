import packageInfo from '../../package.json';

/** Codespaces uses the Angular origin and proxies /api and /uploads to Spring. */
export const environment = {
  appVersion: packageInfo.version,
  production: false,
  apiUrl: globalThis.location.origin,
  stripePublishableKey: 'pk_test_51REPLACEME',
  vivaWalletMerchantId: 'REPLACE_WITH_VIVA_MERCHANT_ID'
};
