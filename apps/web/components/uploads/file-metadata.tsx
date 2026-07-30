type FileMetadataProps = {
  contentType: string | null;
  fileSizeBytes: number | null;
  height: number | null;
  width: number | null;
};

export function FileMetadata({
  contentType,
  fileSizeBytes,
  height,
  width,
}: FileMetadataProps) {
  const size = fileSizeBytes
    ? `${(fileSizeBytes / 1024 / 1024).toFixed(2)} MB`
    : "未知";

  return (
    <dl className="grid gap-4 rounded-2xl bg-slate-50 p-5 sm:grid-cols-3">
      <div>
        <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">格式</dt>
        <dd className="mt-1 text-sm text-slate-900">{contentType ?? "未知"}</dd>
      </div>
      <div>
        <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">大小</dt>
        <dd className="mt-1 text-sm text-slate-900">{size}</dd>
      </div>
      <div>
        <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">尺寸</dt>
        <dd className="mt-1 text-sm text-slate-900">
          {width && height ? `${width} × ${height}px` : "未知"}
        </dd>
      </div>
    </dl>
  );
}
