import sharp from "sharp";

// Portfolio photos uploaded in the back office: resized once (2000 px max, EXIF rotation
// applied, JPEG) and kept in private storage under portfolio/. Served by /media/portfolio/<name>.

export const maxPortfolioBytes = 25 * 1024 * 1024;

export function portfolioStorageKey(name: string) {
  return `portfolio/${name}`;
}

export async function preparePortfolioPhoto(input: Uint8Array) {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
}
