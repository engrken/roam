import assert from "node:assert/strict";
import test from "node:test";

import { getMarketplacePrivateBlobStoreId } from "../src/lib/marketplace-private-blob.ts";

test("uses the OIDC-connected custom-prefix store ID and fails closed without it", () => {
  const originalStoreId = process.env.ROAM_MARKETPLACE_PRIVATE_STORE_ID;
  const originalLegacyAlias = process.env.ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID;

  try {
    delete process.env.ROAM_MARKETPLACE_PRIVATE_STORE_ID;
    process.env.ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID = "store-obsolete-alias";
    assert.equal(getMarketplacePrivateBlobStoreId(), null);

    process.env.ROAM_MARKETPLACE_PRIVATE_STORE_ID = "  store_private_evidence  ";
    assert.equal(getMarketplacePrivateBlobStoreId(), "store_private_evidence");
  } finally {
    if (originalStoreId === undefined) delete process.env.ROAM_MARKETPLACE_PRIVATE_STORE_ID;
    else process.env.ROAM_MARKETPLACE_PRIVATE_STORE_ID = originalStoreId;

    if (originalLegacyAlias === undefined) delete process.env.ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID;
    else process.env.ROAM_MARKETPLACE_PRIVATE_BLOB_STORE_ID = originalLegacyAlias;
  }
});
