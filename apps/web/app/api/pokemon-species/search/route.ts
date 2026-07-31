import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mapSpeciesOption, speciesRowSchema } from "@/lib/review/mapping";

const requestSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).catch(50),
  query: z.string().trim().max(100),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = requestSchema.safeParse({
    limit: url.searchParams.get("limit") ?? 50,
    query: url.searchParams.get("q") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ message: "搜尋條件格式不正確。" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ message: "請重新登入後再搜尋。" }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("search_pokemon_species", {
    result_limit: parsed.data.limit,
    search_query: parsed.data.query,
  });
  if (error) {
    return NextResponse.json({ message: "目前無法搜尋物種。" }, { status: 500 });
  }
  const rows = speciesRowSchema.array().safeParse(data);
  if (!rows.success) {
    return NextResponse.json({ message: "物種搜尋結果格式不正確。" }, { status: 500 });
  }

  return NextResponse.json({ items: rows.data.map(mapSpeciesOption) });
}
