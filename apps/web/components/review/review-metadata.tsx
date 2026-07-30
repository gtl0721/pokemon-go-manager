import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { ReviewItem } from "@/lib/review/types";

function milliseconds(value: number | null): string {
  return value === null ? "未提供" : `${value.toLocaleString("zh-TW")} ms`;
}

export function ReviewMetadata({ item }: { item: ReviewItem }) {
  const modelSummary = [
    item.ocr.modelProfile,
    item.ocr.detectionModel,
    item.ocr.recognitionModel,
  ].filter(Boolean);

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <h2 className="text-lg font-bold text-slate-950">OCR 執行摘要</h2>
        <p className="text-sm text-slate-500">
          僅顯示可操作的摘要，不顯示完整 raw OCR payload。
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-slate-700">引擎</dt>
            <dd className="mt-1 text-slate-500">
              {[item.engineName, item.engineVersion].filter(Boolean).join(" ") ||
                "未提供"}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">Pipeline</dt>
            <dd className="mt-1 text-slate-500">
              {item.pipelineVersion ?? "未提供"}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">模型</dt>
            <dd className="mt-1 break-words text-slate-500">
              {modelSummary.join(" · ") || "未提供"}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">裝置</dt>
            <dd className="mt-1 text-slate-500">
              {item.ocr.device ?? "未提供"}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">引擎初始化</dt>
            <dd className="mt-1 text-slate-500">
              {milliseconds(item.ocr.engineInitMs)}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">OCR 總耗時</dt>
            <dd className="mt-1 text-slate-500">
              {milliseconds(item.ocr.totalOcrMs)}
            </dd>
          </div>
        </dl>

        <div>
          <h3 className="text-sm font-bold text-slate-800">嘗試 variants</h3>
          {item.ocr.variants.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {item.ocr.variants.map((variant) => (
                <li
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-600"
                  key={variant.name}
                >
                  <span className="font-bold text-slate-800">{variant.name}</span>
                  {" · "}
                  {variant.boxCount} boxes · OCR {variant.ocrMs.toLocaleString("zh-TW")} ms
                  {" · "}
                  {variant.decision}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">未提供 variant metadata。</p>
          )}
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-800">Worker warnings</h3>
          <p className="mt-2 text-sm text-slate-500">
            {item.warnings.length > 0 ? item.warnings.join("、") : "無"}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
