export const CLOSET_CATEGORY_PARAM = "category";
export const CLOSET_COLLECTION_PARAM = "collection";
export const CLOSET_ITEM_PARAM = "item";

interface ClosetUrlChanges {
  readonly category?: string | null;
  readonly collection?: string | null;
  readonly itemId?: string | null;
}

// `pathname` is the page the closet is on: a member's own `/closet`, or `/friends` for a friend's.
export function buildClosetUrl(currentQuery: string, changes: ClosetUrlChanges, pathname = "/closet") {
  const params = new URLSearchParams(currentQuery);

  if (changes.category !== undefined) {
    if (changes.category) params.set(CLOSET_CATEGORY_PARAM, changes.category);
    else params.delete(CLOSET_CATEGORY_PARAM);
  }

  if (changes.collection !== undefined) {
    if (changes.collection) params.set(CLOSET_COLLECTION_PARAM, changes.collection);
    else params.delete(CLOSET_COLLECTION_PARAM);
  }

  if (changes.itemId !== undefined) {
    if (changes.itemId) params.set(CLOSET_ITEM_PARAM, changes.itemId);
    else params.delete(CLOSET_ITEM_PARAM);
  }

  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
