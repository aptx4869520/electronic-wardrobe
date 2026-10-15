import Image, { type ImageProps } from "next/image";

// Members' garment images are short-lived signed Storage URLs, already sized and compressed
// on upload. Passing them through the Next.js optimizer would treat every hourly URL as a new
// source image, so they are served as-is; local demo images keep full optimization.
export function GarmentImage({ alt, ...props }: ImageProps) {
  const remote = typeof props.src === "string" && /^https?:\/\//.test(props.src);
  return <Image {...props} alt={alt} unoptimized={remote || props.unoptimized} />;
}
