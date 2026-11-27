// "ghcr.io/org/show:61304a8" -> "show:61304a8"；去掉 registry、路徑與 digest
export function shortImage(image: string): string {
  const noDigest = image.split('@')[0];
  return noDigest.slice(noDigest.lastIndexOf('/') + 1);
}

export function shortImages(images?: string[] | string): string {
  const list = Array.isArray(images) ? images : images ? [images] : [];
  return list.map(shortImage).join(', ');
}
