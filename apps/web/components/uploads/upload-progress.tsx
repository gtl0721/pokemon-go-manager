const STAGES = ["驗證圖片", "建立保留項目", "直接上傳", "完成登記", "完成"] as const;

export type UploadStage =
  | "idle"
  | "validating"
  | "reserving"
  | "uploading"
  | "finalizing"
  | "complete"
  | "failed";

const STAGE_INDEX: Record<UploadStage, number> = {
  complete: 4,
  failed: -1,
  finalizing: 3,
  idle: -1,
  reserving: 1,
  uploading: 2,
  validating: 0,
};

export function UploadProgress({ stage }: { stage: UploadStage }) {
  if (stage === "idle") return null;

  return (
    <div aria-live="polite" className="rounded-2xl bg-slate-100 p-4">
      <p className="text-sm font-bold text-slate-900">
        {stage === "failed" ? "上傳未完成" : STAGES[STAGE_INDEX[stage]]}
      </p>
      <ol className="mt-3 grid gap-2 text-xs sm:grid-cols-5">
        {STAGES.map((label, index) => (
          <li
            className={
              stage !== "failed" && index <= STAGE_INDEX[stage]
                ? "font-semibold text-indigo-700"
                : "text-slate-500"
            }
            key={label}
          >
            {index + 1}. {label}
          </li>
        ))}
      </ol>
    </div>
  );
}
