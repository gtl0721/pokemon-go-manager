export default function ReviewListLoading() {
  return (
    <div aria-busy="true" aria-label="正在載入待確認項目" className="space-y-6">
      <div className="h-28 animate-pulse rounded-3xl bg-slate-200" />
      {[1, 2].map((item) => (
        <div
          className="h-72 animate-pulse rounded-3xl bg-slate-200"
          key={item}
        />
      ))}
    </div>
  );
}
