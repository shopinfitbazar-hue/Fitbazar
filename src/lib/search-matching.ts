type SearchVocabularyItem = {
  name: string;
  category?: string | null;
  tags?: string[];
  vendorName?: string | null;
};

export function normalizeSearchText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function searchEditDistance(left: string, right: string) {
  const a = normalizeSearchText(left);
  const b = normalizeSearchText(right);
  if (!a) return b.length;
  if (!b) return a.length;

  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      const substitution = previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1);
      current[column] = Math.min(current[column - 1] + 1, previous[column] + 1, substitution);
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[b.length];
}

function words(value: string) {
  const normalized = normalizeSearchText(value);
  return normalized ? normalized.split(" ").filter((word) => word.length >= 3) : [];
}

export function buildSearchVocabulary(items: SearchVocabularyItem[]) {
  const terms = new Set<string>();
  for (const item of items) {
    [
      ...words(item.name),
      ...words(item.category || ""),
      ...words(item.vendorName || ""),
      ...(item.tags || []).flatMap(words),
    ].forEach((term) => terms.add(term));
  }
  return Array.from(terms);
}

export function closestSearchTerm(input: string, vocabulary: string[]) {
  const query = normalizeSearchText(input);
  if (query.length < 3 || vocabulary.includes(query)) return query;

  const maximumDistance = query.length <= 5 ? 2 : query.length <= 9 ? 3 : 4;
  let best: { term: string; distance: number; ratio: number } | null = null;

  for (const candidate of vocabulary) {
    if (Math.abs(candidate.length - query.length) > maximumDistance) continue;
    const distance = searchEditDistance(query, candidate);
    if (distance > maximumDistance) continue;
    const ratio = distance / Math.max(query.length, candidate.length);
    if (ratio > 0.46) continue;
    if (!best || ratio < best.ratio || (ratio === best.ratio && distance < best.distance)) {
      best = { term: candidate, distance, ratio };
    }
  }

  return best?.term || query;
}

export function correctCatalogSearchQuery(input: string, vocabulary: string[]) {
  const normalized = normalizeSearchText(input);
  if (!normalized) return "";

  return normalized
    .split(" ")
    .map((term) => closestSearchTerm(term, vocabulary))
    .join(" ");
}
