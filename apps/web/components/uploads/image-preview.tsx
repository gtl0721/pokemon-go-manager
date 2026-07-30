import Image from "next/image";

type ImagePreviewProps = {
  alt: string;
  height: number;
  src: string;
  width: number;
};

export function ImagePreview({ alt, height, src, width }: ImagePreviewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      <Image
        alt={alt}
        className="max-h-[34rem] w-full object-contain"
        height={height}
        sizes="(max-width: 768px) 100vw, 720px"
        src={src}
        unoptimized
        width={width}
      />
    </div>
  );
}
