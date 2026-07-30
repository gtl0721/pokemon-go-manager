import Image from "next/image";

type ImagePreviewProps = {
  alt: string;
  eager?: boolean;
  height: number;
  src: string;
  width: number;
};

export function ImagePreview({
  alt,
  eager = false,
  height,
  src,
  width,
}: ImagePreviewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      <Image
        alt={alt}
        className="max-h-[34rem] w-full object-contain"
        height={height}
        loading={eager ? "eager" : undefined}
        sizes="(max-width: 768px) 100vw, 720px"
        src={src}
        unoptimized
        width={width}
      />
    </div>
  );
}
