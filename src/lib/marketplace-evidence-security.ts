import sharp from "sharp";

export const MARKETPLACE_IMAGE_OUTPUT_TYPE = "image/webp" as const;
export const MARKETPLACE_IMAGE_MAX_INPUT_PIXELS = 40_000_000;
export const MARKETPLACE_IMAGE_MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

export type MarketplaceImageInputType = "image/jpeg" | "image/png" | "image/webp";

export type SanitizedMarketplaceImage = {
  buffer: Buffer;
  contentType: typeof MARKETPLACE_IMAGE_OUTPUT_TYPE;
  width: number;
  height: number;
};

export class MarketplaceImageSanitizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarketplaceImageSanitizationError";
  }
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

