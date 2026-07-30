"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { FieldConfidence } from "./field-confidence";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FormField, getFieldDescription } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { confirmRecognition } from "@/lib/review/actions";
import {
  initialReviewActionState,
  type ReviewActionState,
} from "@/lib/review/action-types";
import { mapRecognitionFieldsToForm } from "@/lib/review/mapping";
import type {
  PokemonSpeciesOption,
  ReviewBooleanValue,
  ReviewFieldName,
  ReviewItem,
} from "@/lib/review/types";

const selectClassName =
  "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-950 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100 aria-invalid:border-red-500";

const booleanFields: {
  fieldName: ReviewFieldName;
  label: string;
  name:
    | "isShiny"
    | "isLucky"
    | "isShadow"
    | "isPurified"
    | "isFavorite"
    | "isBestBuddy";
}[] = [
  { fieldName: "is_shiny", label: "異色", name: "isShiny" },
  { fieldName: "is_lucky", label: "亮晶晶", name: "isLucky" },
  { fieldName: "is_shadow", label: "暗影", name: "isShadow" },
  { fieldName: "is_purified", label: "淨化", name: "isPurified" },
  { fieldName: "is_favorite", label: "最愛", name: "isFavorite" },
  { fieldName: "is_best_buddy", label: "最佳夥伴", name: "isBestBuddy" },
];

function BooleanSelect({
  defaultValue,
  error,
  fieldName,
  fields,
  label,
  name,
}: {
  defaultValue: ReviewBooleanValue;
  error?: string;
  fieldName: ReviewFieldName;
  fields: ReviewItem["fields"];
  label: string;
  name: string;
}) {
  return (
    <FormField error={error} htmlFor={name} label={label}>
      <select
        aria-describedby={getFieldDescription(name, { error })}
        aria-invalid={Boolean(error)}
        className={selectClassName}
        defaultValue={defaultValue}
        id={name}
        name={name}
      >
        <option value="unknown">未知（保留 null）</option>
        <option value="true">是</option>
        <option value="false">否</option>
      </select>
      <FieldConfidence fieldName={fieldName} fields={fields} />
    </FormField>
  );
}

export function ReviewForm({
  item,
  species,
}: {
  item: ReviewItem;
  species: PokemonSpeciesOption[];
}) {
  const defaults = useMemo(
    () => mapRecognitionFieldsToForm(item, species),
    [item, species],
  );
  const [speciesQuery, setSpeciesQuery] = useState(defaults.speciesQuery);
  const [state, formAction, pending] = useActionState<
    ReviewActionState,
    FormData
  >(confirmRecognition, initialReviewActionState);
  const selectedSpeciesId =
    species
      .find((option) => option.label === speciesQuery)
      ?.id.toString() ?? "";

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <h2 className="text-xl font-black text-slate-950">確認辨識欄位</h2>
        <p className="text-sm leading-6 text-slate-600">
          OCR 值只作為起始建議。正式物種必須從資料庫清單選擇；畫面名稱可保留自訂暱稱。
        </p>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-6" noValidate>
          <input name="jobId" type="hidden" value={item.jobId} />
          <input name="speciesId" type="hidden" value={selectedSpeciesId} />

          {state.message ? (
            <Alert variant="error">{state.message}</Alert>
          ) : null}

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              error={state.fieldErrors?.displayedName}
              htmlFor="displayedName"
              label="畫面名稱／暱稱"
            >
              <Input
                aria-describedby={getFieldDescription("displayedName", {
                  error: state.fieldErrors?.displayedName,
                })}
                aria-invalid={Boolean(state.fieldErrors?.displayedName)}
                defaultValue={defaults.displayedName}
                id="displayedName"
                maxLength={40}
                name="displayedName"
                placeholder="可留空"
              />
              <FieldConfidence
                fieldName="displayed_name"
                fields={item.fields}
              />
            </FormField>

            <FormField
              error={state.fieldErrors?.speciesId}
              htmlFor="speciesQuery"
              label="正式物種"
              required
            >
              <Input
                aria-describedby={getFieldDescription("speciesQuery", {
                  error: state.fieldErrors?.speciesId,
                })}
                aria-invalid={Boolean(state.fieldErrors?.speciesId)}
                autoComplete="off"
                id="speciesQuery"
                list="pokemon-species-options"
                onChange={(event) => setSpeciesQuery(event.target.value)}
                placeholder="輸入圖鑑編號或英文名稱後選擇"
                required
                type="search"
                value={speciesQuery}
              />
              <datalist id="pokemon-species-options">
                {species.map((option) => (
                  <option key={option.id} value={option.label}>
                    {option.nameZhTw}
                  </option>
                ))}
              </datalist>
              <FieldConfidence
                fieldName="pokemon_species_name"
                fields={item.fields}
              />
              {!defaults.speciesId ? (
                <p className="text-xs font-medium text-amber-700">
                  OCR 未能可靠確認物種，請由清單選擇，系統不會用暱稱自動代入。
                </p>
              ) : null}
            </FormField>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <FormField
              error={state.fieldErrors?.cp}
              htmlFor="cp"
              label="CP"
            >
              <Input
                aria-invalid={Boolean(state.fieldErrors?.cp)}
                defaultValue={defaults.cp}
                id="cp"
                inputMode="numeric"
                max={100000}
                min={1}
                name="cp"
                placeholder="可留空"
                step={1}
                type="number"
              />
              <FieldConfidence fieldName="cp" fields={item.fields} />
            </FormField>
            <FormField
              error={state.fieldErrors?.hpCurrent}
              htmlFor="hpCurrent"
              label="目前 HP"
            >
              <Input
                aria-invalid={Boolean(state.fieldErrors?.hpCurrent)}
                defaultValue={defaults.hpCurrent}
                id="hpCurrent"
                inputMode="numeric"
                max={10000}
                min={0}
                name="hpCurrent"
                placeholder="可留空"
                step={1}
                type="number"
              />
              <FieldConfidence fieldName="hp_current" fields={item.fields} />
            </FormField>
            <FormField
              error={state.fieldErrors?.hpMax}
              htmlFor="hpMax"
              label="最大 HP"
            >
              <Input
                aria-invalid={Boolean(state.fieldErrors?.hpMax)}
                defaultValue={defaults.hpMax}
                id="hpMax"
                inputMode="numeric"
                max={10000}
                min={1}
                name="hpMax"
                placeholder="可留空"
                step={1}
                type="number"
              />
              <FieldConfidence fieldName="hp_max" fields={item.fields} />
            </FormField>
          </div>

          <fieldset>
            <legend className="text-sm font-bold text-slate-900">
              畫面狀態
            </legend>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              「未知」會送出 null，不會被誤判為否。
            </p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {booleanFields.map((field) => (
                <BooleanSelect
                  defaultValue={defaults[field.name]}
                  error={state.fieldErrors?.[field.name]}
                  fieldName={field.fieldName}
                  fields={item.fields}
                  key={field.name}
                  label={field.label}
                  name={field.name}
                />
              ))}
            </div>
          </fieldset>

          <Alert variant="warning">
            確認後會呼叫既有交易 RPC，建立收藏實例與觀察紀錄，並將此工作標記為
            confirmed。相同工作不能重複確認。
          </Alert>

          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-6">
            <Button loading={pending} type="submit">
              確認並加入收藏
            </Button>
            <Link
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              href="/dashboard/review"
            >
              返回清單
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
