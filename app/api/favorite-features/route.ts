import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getFeatureCatalogForSession } from "@/lib/featureAccess";
import { parseFavoriteFeatureIds, visibleFavoriteIds } from "@/lib/favoriteFeatures";
import { readFavoriteFeatureIds, writeFavoriteFeatureIds } from "@/lib/favoriteFeatureStore";

function respond(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function accountScope(accountId: string) {
  return createHash("sha256").update(accountId).digest("hex");
}

export async function GET(request: Request) {
  if (new URL(request.url).search) return respond({ error: "invalid request" }, 400);
  try {
    const catalog = await getFeatureCatalogForSession();
    if (!catalog) return respond({ error: "unauthorized" }, 401);
    const { accountId, features } = catalog;
    return respond({
      scope: accountScope(accountId),
      ids: visibleFavoriteIds(await readFavoriteFeatureIds(accountId), features),
      features: features.map(({ id, href, title, newTab }) => ({ id, href, title, newTab })),
    });
  } catch {
    return respond({ error: "favorites unavailable" }, 503);
  }
}

export async function PUT(request: Request) {
  if (new URL(request.url).search || request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return respond({ error: "invalid request" }, 400);
  }
  const body = await request.json().catch(() => null);
  const ids = parseFavoriteFeatureIds(body?.ids);
  if (!ids || Object.keys(body).length !== 1) return respond({ error: "invalid favorite list" }, 400);

  try {
    const catalog = await getFeatureCatalogForSession();
    if (!catalog) return respond({ error: "unauthorized" }, 401);
    if (request.headers.get("x-favorite-scope") !== accountScope(catalog.accountId)) {
      return respond({ error: "account changed" }, 409);
    }
    if (visibleFavoriteIds(ids, catalog.features).length !== ids.length) {
      return respond({ error: "feature not available" }, 403);
    }
    await writeFavoriteFeatureIds(catalog.accountId, ids);
    return respond({ ids });
  } catch {
    return respond({ error: "favorites unavailable" }, 503);
  }
}
