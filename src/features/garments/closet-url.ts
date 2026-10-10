export const CLOSET_CATEGORY_PARAM = "category";
export const CLOSET_ITEM_PARAM = "item";

interface ClosetUrlChanges {
  readonly category?: string | null;
  readonly itemId?: string | null;
}

export function buildClosetUrl(currentQuery: string, changes: ClosetUrlChanges) {
  const params = new URLSearchParams(currentQuery);

  if (changes.category !== undefined) {
    if (changes.category) params.set(CLOSET_CATEGORY_PARAM, changes.category);
    else params.delete(CLOSET_CATEGORY_PARAM);
  }

  if (changes.itemId !== undefined) {
    if (changes.itemId) params.set(CLOSET_ITEM_PARAM, changes.itemId);
    else params.delete(CLOSET_ITEM_PARAM);
  }

  const query = params.toString();
  return query ? `/closet?${query}` : "/closet";
}
