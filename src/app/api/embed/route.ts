// POST /api/embed — Generate embeddings for scored advisors
// GET /api/embed?advisorId=xxx — Find similar advisors
// GET /api/embed?q=query — Semantic search

import { NextResponse } from "next/server";
import { validateRequest, safeError } from "@/lib/auth";
import { batchEmbed, findSimilarAdvisors, semanticSearch } from "@/lib/storage/vectors";

export async function POST(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  try {
    const { searchId } = await request.json();
    const count = await batchEmbed(searchId);
    return NextResponse.json({ embedded: count });
  } catch (err) {
    return safeError(err, "Embedding");
  }
}

export async function GET(request: Request): Promise<Response> {
  const auth = validateRequest(request);
  if (!auth.valid) return auth.error!;

  const { searchParams } = new URL(request.url);
  const advisorId = searchParams.get("advisorId");
  const query = searchParams.get("q");

  try {
    if (advisorId) {
      const similar = await findSimilarAdvisors(advisorId, 10);
      return NextResponse.json({ similar });
    }
    if (query) {
      const results = await semanticSearch(query, 20);
      return NextResponse.json({ results });
    }
    return NextResponse.json({ error: "Provide advisorId or q parameter" }, { status: 400 });
  } catch (err) {
    return safeError(err, "Vector search");
  }
}
