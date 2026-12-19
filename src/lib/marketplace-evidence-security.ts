import { createHash } from "node:crypto";
import sharp from "sharp";

export const MARKETPLACE_IMAGE_OUTPUT_TYPE = "image/webp" as const;
export const MARKETPLACE_IMAGE_MAX_INPUT_PIXELS = 40_000_000;
export const MARKETPLACE_IMAGE_MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
export const MARKETPLACE_SCANNER_TIMEOUT_MS = 12_000;

export type MarketplaceImageInputType = "image/jpeg" | "image/png" | "image/webp";

export type SanitizedMarketplaceImage = {
  buffer: Buffer;
  contentType: typeof MARKETPLACE_IMAGE_OUTPUT_TYPE;
  width: number;
  height: number;
};

export type MarketplaceMalwareScannerConfig = {
  url?: string;
  token?: string;
};

export type MarketplaceMalwareScanResult = {
  verdict: "CLEAN";
  scanId: string | null;
  sha256: string;
  scannerEngine: string;
  signatureVersion: string;
};

export type MarketplaceMalwareScanErrorCode =
  | "SCANNER_NOT_CONFIGURED"
  | "SCANNER_URL_INVALID"
  | "SCANNER_UNAVAILABLE"
  | "SCANNER_INVALID_RESPONSE"
  | "MALWARE_DETECTED";

export class MarketplaceMalwareScanError extends Error {
  readonly code: MarketplaceMalwareScanErrorCode;
  readonly scanId: string | null;

  constructor(
    code: MarketplaceMalwareScanErrorCode,
    message: string,
    scanId: string | null = null,
  ) {
    super(message);
    this.name = "MarketplaceMalwareScanError";
    this.code = code;
    this.scanId = scanId;
  }
}

export class MarketplaceImageSanitizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarketplaceImageSanitizationError";
  }
}

export function getMarketplaceMalwareScannerConfig(): MarketplaceMalwareScannerConfig {
  return {
    url: process.env.ROAM_MARKETPLACE_MALWARE_SCANNER_URL?.trim() || undefined,
    token: process.env.ROAM_MARKETPLACE_MALWARE_SCANNER_TOKEN?.trim() || undefined,
  };
}

export function isMarketplaceMalwareScannerConfigured(config = getMarketplaceMalwareScannerConfig()) {
  return !!config.url && !!config.token;
}

/**
 * Decode and re-encode an untrusted image to WebP. This strips EXIF/XMP/IPTC
 * metadata, including embedded location tags, normalizes orientation, and
 * bounds decoded pixels and output dimensions. Animated/multi-page inputs are
 * rejected rather than silently retaining hidden frames.
 */
export async function sanitizeMarketplaceImage(
  input: Buffer,
  inputType: MarketplaceImageInputType,
): Promise<SanitizedMarketplaceImage> {
  try {
    const image = sharp(input, {
      failOn: "warning",
      limitInputPixels: MARKETPLACE_IMAGE_MAX_INPUT_PIXELS,
      animated: false,
      sequentialRead: true,
    });

    const metadata = await image.metadata();
    const expectedFormats: Record<MarketplaceImageInputType, string> = {
      "image/jpeg": "jpeg",
      "image/png": "png",
      "image/webp": "webp",
    };
    if (metadata.format !== expectedFormats[inputType]) {
      throw new MarketplaceImageSanitizationError("Image contents do not match the declared file type.");
    }
    if (!metadata.width || !metadata.height || metadata.width < 1 || metadata.height < 1) {
      throw new MarketplaceImageSanitizationError("Image dimensions are invalid.");
    }
    if ((metadata.channels ?? 0) > 4) {
      throw new MarketplaceImageSanitizationError("Images with unsupported channel layouts are not accepted.");
    }
    if ((metadata.pages ?? 1) > 1) {
      throw new MarketplaceImageSanitizationError("Animated or multi-page images are not accepted.");
    }

    const result = await image
      .rotate()
      .resize({
        width: 1600,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 80, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    if (result.data.length < 1 || result.data.length > MARKETPLACE_IMAGE_MAX_OUTPUT_BYTES) {
      throw new MarketplaceImageSanitizationError("The processed image exceeds the permitted size.");
    }
    if (result.info.format !== "webp" || !result.info.width || !result.info.height) {
      throw new MarketplaceImageSanitizationError("The processed image format is invalid.");
    }

    return {
      buffer: result.data,
      contentType: MARKETPLACE_IMAGE_OUTPUT_TYPE,
      width: result.info.width,
      height: result.info.height,
    };
  } catch (error) {
    if (error instanceof MarketplaceImageSanitizationError) throw error;
    throw new MarketplaceImageSanitizationError("The uploaded image could not be decoded and safely re-encoded.");
  }
}

function validateScannerUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new MarketplaceMalwareScanError("SCANNER_URL_INVALID", "The configured malware scanner URL is invalid.");
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.search || url.hash) {
    throw new MarketplaceMalwareScanError("SCANNER_URL_INVALID", "The configured malware scanner must be an HTTPS endpoint without embedded credentials or query parameters.");
  }
  return url.toString();
}

/**
 * Calls a privately operated HTTPS scanner. The scanner must return
 * {"verdict":"clean"|"infected"|"unknown","scanId":"optional-id"}.
 * Only an explicit CLEAN verdict is accepted. Missing configuration,
 * timeouts, redirects, non-2xx responses, malformed replies and UNKNOWN all
 * fail closed before an object can be written to private Blob storage.
 */
export async function scanMarketplaceEvidence(
  input: {
    buffer: Buffer;
    fileName: string;
    contentType: string;
  },
  config = getMarketplaceMalwareScannerConfig(),
  fetcher: typeof fetch = fetch,
): Promise<MarketplaceMalwareScanResult> {
  if (!config.url || !config.token) {
    throw new MarketplaceMalwareScanError(
      "SCANNER_NOT_CONFIGURED",
      "The private Marketplace malware scanner is not configured.",
    );
  }

  const url = validateScannerUrl(config.url);
  const sha256 = createHash("sha256").update(input.buffer).digest("hex");
  const body = Uint8Array.from(input.buffer).buffer;

  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.token,
        "Content-Type": input.contentType,
        "X-File-Name": input.fileName.slice(0, 160),
        "X-Content-SHA256": sha256,
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(MARKETPLACE_SCANNER_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new MarketplaceMalwareScanError(
      "SCANNER_UNAVAILABLE",
      "The private Marketplace malware scanner could not be reached.",
    );
  }

  if (!response.ok) {
    throw new MarketplaceMalwareScanError(
      "SCANNER_UNAVAILABLE",
      "The private Marketplace malware scanner returned an unsuccessful response.",
    );
  }

  const responseContentLength = Number(response.headers.get("content-length") || "0");
  if (responseContentLength > 4096) {
    throw new MarketplaceMalwareScanError(
      "SCANNER_INVALID_RESPONSE",
      "The private Marketplace malware scanner response was too large.",
    );
  }

  let payload: unknown;
  try {
    const text = await response.text();
    if (text.length > 4096) throw new Error("Oversized scanner response");
    payload = JSON.parse(text);
  } catch {
    throw new MarketplaceMalwareScanError(
      "SCANNER_INVALID_RESPONSE",
      "The private Marketplace malware scanner returned an invalid response.",
    );
  }

  if (!payload || typeof payload !== "object" || !("verdict" in payload)) {
    throw new MarketplaceMalwareScanError(
      "SCANNER_INVALID_RESPONSE",
      "The private Marketplace malware scanner response is missing a verdict.",
    );
  }

  const result = payload as { verdict?: unknown; scanId?: unknown; scanCompleted?: unknown; scannerEngine?: unknown; signatureVersion?: unknown; sha256?: unknown };
  const scanId = typeof result.scanId === "string" ? result.scanId.slice(0, 128) : null;
  if (result.verdict === "infected") {
    throw new MarketplaceMalwareScanError(
      "MALWARE_DETECTED",
      "The uploaded file was rejected by the malware scanner.",
      scanId,
    );
  }
  if (result.verdict !== "clean" || result.scanCompleted !== true
    || typeof result.scannerEngine !== "string" || !result.scannerEngine.trim()
    || typeof result.signatureVersion !== "string" || !result.signatureVersion.trim()
    || result.sha256 !== sha256) {
    throw new MarketplaceMalwareScanError(
      "SCANNER_INVALID_RESPONSE",
      "The private Marketplace malware scanner did not return a clean verdict.",
      scanId,
    );
  }

  return {
    verdict: "CLEAN", scanId, sha256,
    scannerEngine: result.scannerEngine.slice(0, 80),
    signatureVersion: result.signatureVersion.slice(0, 80),
  };
}
