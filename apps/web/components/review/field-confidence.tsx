import { formatConfidence } from "@/lib/review/mapping";
import type { ReviewField, ReviewFieldName } from "@/lib/review/types";

export function FieldConfidence({
  fieldName,
  fields,
}: {
  fieldName: ReviewFieldName;
  fields: ReviewField[];
}) {
  const field = fields.find((candidate) => candidate.fieldName === fieldName);
  return (
    <span className="text-xs font-medium text-slate-500">
      信心：{formatConfidence(field?.confidence ?? null)}
      {field?.extractionMethod ? ` · ${field.extractionMethod}` : ""}
      {field?.rawText ? ` · 原文「${field.rawText}」` : ""}
    </span>
  );
}
