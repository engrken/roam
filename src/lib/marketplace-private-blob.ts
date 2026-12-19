/**
 * Marketplace identity/vehicle evidence must use its own private Blob store.
 * This must never fall back to the application's legacy BLOB_READ_WRITE_TOKEN.
 * Vercel connects the private store with a custom env prefix that provides
 * ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID and an OIDC-backed store connection.
 */
export function getMarketplacePrivateBlobStoreId(): string | null {
  const storeId = process.env.ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID?.trim();
  return storeId || null;
}
