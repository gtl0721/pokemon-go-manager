import type { ReviewConfidence } from "@/lib/review/types";
import { cn } from "@/lib/utils";

const LABELS: Record<ReviewConfidence, string> = {
  high: "高信心",
  low: "低信心",
  medium: "中等信心",
};

const STYLES: Record<ReviewConfidence, string> = {
  high: "bg-emerald-100 text-emerald-800",
  low: "bg-rose-100 text-rose-800",
  medium: "bg-amber-100 text-amber-900",
};

export function ConfidenceBadge({
  confidence,
}: {
  confidence: ReviewConfidence | null;
}) {
  if (!confidence) {
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
        尚未評分
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-xs font-bold",
        STYLES[confidence],
      )}
    >
      {LABELS[confidence]}
    </span>
  );
}
