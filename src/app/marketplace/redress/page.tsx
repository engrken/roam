import MarketplaceRedressClient from "@/components/marketplace-redress-client";

export const dynamic = "force-dynamic";

export default function MarketplaceRedressPage() {
  return <MarketplaceRedressClient enabled={process.env.ROAM_MARKETPLACE_REDRESS_ENABLED === "true"} />;
}
