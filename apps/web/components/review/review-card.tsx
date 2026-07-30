import Image from "next/image";
import Link from "next/link";
import { ConfidenceBadge } from "./confidence-badge";
import {
  formatConfidence,
  getNormalizedScalar,
  getNumericFieldValue,
} from "@/lib/review/mapping";
import type { ReviewItem } from "@/lib/review/types";

const FIELD_LABELS: Record<string, string> = {
  cp: "CP",
  displayed_name: "畫面名稱",
  hp_current: "目前 HP",
  hp_max: "最大 HP",
  pokemon_species_name: "正式物種",
};

const dateFormatter = new Intl.DateTimeFormat("zh-TW", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function ReviewCard({ item }: { item: ReviewItem }) {
  const displayedName = getNormalizedScalar(
    item.fields.find((field) => field.fieldName === "displayed_name")
      ?.normalizedValue,
  );
  const cp = getNumericFieldValue(item.fields, "cp");
  const hpCurrent = getNumericFieldValue(item.fields, "hp_current");
  const hpMax = getNumericFieldValue(item.fields, "hp_max");
  const averageConfidence =
    item.fields.length > 0
      ? item.fields.reduce((total, field) => total + field.confidence, 0) /
        item.fields.length
      : null;
  const methods = [
    ...new Set(item.fields.map((field) => field.extractionMethod)),
  ];

  return (
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="grid md:grid-cols-[14rem_1fr]">
        <div className="relative min-h-56 bg-slate-100">
          {item.imageUrl ? (
            <Image
              alt={`${item.originalFilename ?? "Pokémon GO 截圖"}縮圖`}
              className="object-contain"
              fill
              loading="eager"
              sizes="(max-width: 768px) 100vw, 224px"
              src={item.imageUrl}
              unoptimized
            />
          ) : (
            <div className="flex h-full min-h-56 items-center justify-center px-6 text-center text-sm text-slate-500">
              圖片預覽暫時無法使用
            </div>
          )}
        </div>
        <div className="space-y-5 p-6">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700">
                {item.screenshotType === "appraisal" ? "隊長評價" : "寶可夢詳情"}
              </p>
              <h2 className="mt-1 text-xl font-black text-slate-950">
                {typeof displayedName === "string"
                  ? displayedName
                  : item.originalFilename ?? "待辨識項目"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                完成於{" "}
                {dateFormatter.format(
                  new Date(item.finishedAt ?? item.createdAt),
                )}
              </p>
            </div>
            <ConfidenceBadge confidence={item.jobConfidence} />
          </header>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">CP</dt>
              <dd className="mt-1 font-black text-slate-950">{cp ?? "—"}</dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">HP</dt>
              <dd className="mt-1 font-black text-slate-950">
                {hpCurrent ?? "—"} / {hpMax ?? "—"}
              </dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">
                欄位平均信心
              </dt>
              <dd className="mt-1 font-black text-slate-950">
                {formatConfidence(averageConfidence)}
              </dd>
            </div>
            <div className="rounded-2xl bg-slate-50 p-3">
              <dt className="text-xs font-semibold text-slate-500">
                OCR variants
              </dt>
              <dd className="mt-1 font-black text-slate-950">
                {item.ocr.variantsAttempted ?? item.ocr.variants.length}
              </dd>
            </div>
          </dl>

          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="font-semibold text-slate-700">辨識方式</p>
              <p className="mt-1 text-slate-500">
                {methods.length > 0 ? methods.join("、") : "未提供"}
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">缺少欄位</p>
              <p className="mt-1 text-amber-800">
                {item.missingFields.length > 0
                  ? item.missingFields
                      .map((field) => FIELD_LABELS[field] ?? field)
                      .join("、")
                  : "無"}
              </p>
            </div>
          </div>

          <Link
            className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            href={`/dashboard/review/${item.jobId}`}
          >
            開始確認
          </Link>
        </div>
      </div>
    </article>
  );
}
