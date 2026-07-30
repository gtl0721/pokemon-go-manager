import type { UploadStatus } from "@pokemon-go-manager/shared-types";
import { UPLOAD_STATUS_LABELS } from "@/lib/uploads/status";
import { cn } from "@/lib/utils";

const STYLES: Record<UploadStatus, string> = {
  cancelled: "bg-slate-100 text-slate-700",
  confirmed: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
  needs_review: "bg-amber-100 text-amber-900",
  pending: "bg-slate-100 text-slate-700",
  processing: "bg-blue-100 text-blue-800",
  queued: "bg-indigo-100 text-indigo-800",
  uploaded: "bg-emerald-100 text-emerald-800",
  uploading: "bg-blue-100 text-blue-800",
};

export function UploadStatusBadge({ status }: { status: UploadStatus }) {
  return (
    <span
      className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-bold", STYLES[status])}
    >
      狀態：{UPLOAD_STATUS_LABELS[status]}
    </span>
  );
}
