export default function ReviewDetailLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="正在載入辨識確認頁"
      className="grid gap-6 lg:grid-cols-2"
    >
      <div className="h-[42rem] animate-pulse rounded-3xl bg-slate-200" />
      <div className="h-[42rem] animate-pulse rounded-3xl bg-slate-200" />
    </div>
  );
}
