export const FAVORITE_FEATURE_LIMIT = 12;

export type FavoriteFeature = {
  id: string;
  href: string;
  title: string;
  newTab?: boolean;
};

export function parseFavoriteFeatureIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > FAVORITE_FEATURE_LIMIT) return null;
  if (!value.every((id): id is string => typeof id === "string" && /^[a-z0-9-]{1,64}$/.test(id))) return null;
  return new Set(value).size === value.length ? value : null;
}

export function visibleFavoriteIds(ids: string[], features: FavoriteFeature[]): string[] {
  const allowed = new Set(features.map(({ id }) => id));
  return ids.filter((id) => allowed.has(id));
}

export function activeFavoriteFeature(pathname: string, features: FavoriteFeature[]) {
  const path = pathname.replace(/\/$/, "");
  return features.reduce<FavoriteFeature | undefined>((best, feature) => {
    if (path !== feature.href && !path.startsWith(`${feature.href}/`)) return best;
    return !best || best.href.length < feature.href.length ? feature : best;
  }, undefined)?.id;
}
