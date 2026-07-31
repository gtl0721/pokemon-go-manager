"use client";

import Link from "next/link";
import { useActionState, useCallback, useMemo, useState } from "react";
import { FieldConfidence } from "./field-confidence";
import { SpeciesCombobox } from "./species-combobox";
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
  onChange,
}: {
  defaultValue: ReviewBooleanValue;
  error?: string;
  fieldName: ReviewFieldName;
  fields: ReviewItem["fields"];
  label: string;
  name: string;
  onChange?: () => void;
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
        onChange={onChange}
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
  const [attackIv, setAttackIv] = useState(defaults.attackIv);
  const [defenseIv, setDefenseIv] = useState(defaults.defenseIv);
  const [hpIv, setHpIv] = useState(defaults.hpIv);
  const [estimatedLevel, setEstimatedLevel] = useState(
    defaults.estimatedLevel,
  );
  const [levelConfidence, setLevelConfidence] = useState(
    defaults.levelConfidence,
  );
  const invalidateLevel = useCallback(() => {
    setEstimatedLevel("");
    setLevelConfidence("");
  }, []);
  const derivedAppraisal = useMemo(() => {
    const rawValues = [attackIv, defenseIv, hpIv];
    if (rawValues.some((value) => value.trim() === "")) {
      return { percentage: "", stars: "" };
    }
    const values = rawValues.map(Number);
    if (
      values.some(
        (value) => !Number.isInteger(value) || value < 0 || value > 15,
      )
    ) {
      return { percentage: "", stars: "" };
    }
    const total = values.reduce((sum, value) => sum + value, 0);
    return {
      percentage: ((total / 45) * 100).toFixed(2),
      stars:
        total === 45
          ? "4"
          : total >= 37
            ? "3"
            : total >= 30
              ? "2"
              : total >= 23
                ? "1"
                : "0",
    };
  }, [attackIv, defenseIv, hpIv]);
  const [state, formAction, pending] = useActionState<
    ReviewActionState,
    FormData
  >(confirmRecognition, initialReviewActionState);
  const initialSpecies =
    species.find((option) => option.id.toString() === defaults.speciesId) ??
    null;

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
          <input name="levelConfidence" type="hidden" value={levelConfidence} />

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
              <SpeciesCombobox
                describedBy={getFieldDescription("speciesQuery", {
                  error: state.fieldErrors?.speciesId,
                })}
                error={state.fieldErrors?.speciesId}
                initialOption={initialSpecies}
                initialQuery={defaults.speciesQuery}
                onValueChange={invalidateLevel}
              />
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
                onChange={invalidateLevel}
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
                onChange={invalidateLevel}
                placeholder="可留空"
                step={1}
                type="number"
              />
              <FieldConfidence fieldName="hp_max" fields={item.fields} />
            </FormField>
          </div>

          <fieldset>
            <legend className="text-sm font-bold text-slate-900">
              Level 與個體值
            </legend>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              IV 來自長條幾何；百分比與星等會由三項 IV 重新推導，不接受任意值。
            </p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <FormField
                error={state.fieldErrors?.estimatedLevel}
                htmlFor="estimatedLevel"
                label="Level"
              >
                <Input
                  id="estimatedLevel"
                  max={50}
                  min={1}
                  name="estimatedLevel"
                  onChange={(event) => {
                    setEstimatedLevel(event.target.value);
                    setLevelConfidence("");
                  }}
                  placeholder="未知"
                  step={0.5}
                  type="number"
                  value={estimatedLevel}
                />
                <FieldConfidence
                  fieldName="estimated_level"
                  fields={item.fields}
                />
                {levelConfidence ? (
                  <p className="text-xs text-slate-500">
                    Level confidence：
                    {Math.round(Number(levelConfidence) * 100)}%
                  </p>
                ) : null}
              </FormField>
              <FormField
                error={state.fieldErrors?.gender}
                htmlFor="gender"
                label="性別"
              >
                <select
                  className={selectClassName}
                  defaultValue={defaults.gender}
                  id="gender"
                  name="gender"
                >
                  <option value="unknown">未知</option>
                  <option value="male">雄性</option>
                  <option value="female">雌性</option>
                  <option value="genderless">無性別（僅可靠物種）</option>
                </select>
                <FieldConfidence fieldName="gender" fields={item.fields} />
              </FormField>
              {(
                [
                  ["attackIv", "攻擊 IV", "attack_iv", attackIv, setAttackIv],
                  [
                    "defenseIv",
                    "防禦 IV",
                    "defense_iv",
                    defenseIv,
                    setDefenseIv,
                  ],
                  ["hpIv", "HP IV", "hp_iv", hpIv, setHpIv],
                ] as const
              ).map(([name, label, fieldName, value, setValue]) => (
                <FormField
                  error={state.fieldErrors?.[name]}
                  htmlFor={name}
                  key={name}
                  label={label}
                >
                  <Input
                    id={name}
                    max={15}
                    min={0}
                    name={name}
                    onChange={(event) => {
                      setValue(event.target.value);
                      invalidateLevel();
                    }}
                    placeholder="未知"
                    step={1}
                    type="number"
                    value={value}
                  />
                  <FieldConfidence
                    fieldName={fieldName}
                    fields={item.fields}
                  />
                </FormField>
              ))}
              <FormField htmlFor="ivPercentage" label="IV Percentage">
                <Input
                  id="ivPercentage"
                  readOnly
                  value={
                    derivedAppraisal.percentage
                      ? `${derivedAppraisal.percentage}%`
                      : ""
                  }
                />
                <FieldConfidence
                  fieldName="iv_percentage"
                  fields={item.fields}
                />
              </FormField>
              <FormField htmlFor="appraisalStars" label="Appraisal Stars">
                <Input
                  id="appraisalStars"
                  readOnly
                  value={
                    derivedAppraisal.stars
                      ? `${derivedAppraisal.stars}★`
                      : ""
                  }
                />
                <FieldConfidence
                  fieldName="appraisal_stars"
                  fields={item.fields}
                />
              </FormField>
            </div>
          </fieldset>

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
                  onChange={
                    field.name === "isBestBuddy" ? invalidateLevel : undefined
                  }
                />
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-bold text-slate-900">
              捕捉資訊
            </legend>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <FormField
                error={state.fieldErrors?.caughtDate}
                htmlFor="caughtDate"
                label="捕捉日期"
              >
                <Input
                  defaultValue={defaults.caughtDate}
                  id="caughtDate"
                  name="caughtDate"
                  type="date"
                />
                <FieldConfidence
                  fieldName="caught_date"
                  fields={item.fields}
                />
              </FormField>
              <FormField
                error={state.fieldErrors?.caughtLocationRaw}
                htmlFor="caughtLocationRaw"
                label="捕捉地點原文"
              >
                <Input
                  defaultValue={defaults.caughtLocationRaw}
                  id="caughtLocationRaw"
                  maxLength={500}
                  name="caughtLocationRaw"
                />
                <FieldConfidence
                  fieldName="caught_location_raw"
                  fields={item.fields}
                />
              </FormField>
              {(
                [
                  ["caughtCountry", "國家／地區", defaults.caughtCountry],
                  ["caughtCity", "城市", defaults.caughtCity],
                  ["caughtDistrict", "行政區", defaults.caughtDistrict],
                ] as const
              ).map(([name, label, value]) => (
                <FormField
                  error={state.fieldErrors?.[name]}
                  htmlFor={name}
                  key={name}
                  label={label}
                >
                  <Input
                    defaultValue={value}
                    id={name}
                    maxLength={100}
                    name={name}
                  />
                </FormField>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-bold text-slate-900">
              招式（由使用者選擇）
            </legend>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              現有 schema 尚無經審核的 move master；本次不建立假資料，招式保持
              nullable，也不由 OCR 填入。
            </p>
            <div className="mt-4 grid gap-5 sm:grid-cols-3">
              {["Fast Move", "Charged Move 1", "Charged Move 2"].map(
                (label) => (
                  <select
                    aria-label={label}
                    className={selectClassName}
                    disabled
                    key={label}
                  >
                    <option>待 move master 建立後選擇</option>
                  </select>
                ),
              )}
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
