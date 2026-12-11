type VendorExposureRecord = {
  riskTier?: string | null;
};

export function calculateVendorExposureScore(vendors: VendorExposureRecord[]): number | null {
  if (vendors.length === 0) return null;

  const weightedExposure = vendors.reduce((total, vendor) => {
    if (vendor.riskTier === 'critical') return total + 35;
    if (vendor.riskTier === 'high') return total + 20;
    if (vendor.riskTier === 'medium') return total + 8;
    return total;
  }, 0);

  return Math.max(0, Math.min(100, Math.round(100 - weightedExposure / vendors.length)));
}
