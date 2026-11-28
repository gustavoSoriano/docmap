// Pareceres (KV): append atômico + supersede. Nunca edita nem apaga; a
// única mutação é marcar o parecer antigo como obsoleto no mesmo commit.
// Registros apontados NÃO são tocados: o parecer só os anota.

import {
  buildReview,
  checkReviewEntries,
  checkReviewSupersede,
  markReviewObsolete,
} from './reviews.ts';
import {
  reviewByEntryKey,
  reviewByTopicKey,
  reviewIdKey,
  reviewKey,
  reviewsPrefix,
} from './keys.ts';
import { getEntry } from './store-entries.ts';
import { listValues } from './store-topics.ts';
import type { ReviewInput, ReviewRef, SourceReview } from './types.ts';

export type ReviewResult =
  | {
    readonly ok: true;
    readonly review: SourceReview;
    readonly superseded?: SourceReview;
  }
  | {
    readonly ok: false;
    readonly code: 'invalid';
    readonly problems: readonly string[];
  }
  | { readonly ok: false; readonly code: 'write_conflict' };

const refOf = (r: SourceReview): ReviewRef => ({
  topicId: r.topicId,
  day: r.day,
  at: r.at,
});

const getReviewRaw = async (
  kv: Deno.Kv,
  id: string,
): Promise<Deno.KvEntryMaybe<SourceReview> | null> => {
  const ref = await kv.get<ReviewRef>(reviewIdKey(id));
  if (!ref.value) return null;
  const { topicId, day, at } = ref.value;
  return await kv.get<SourceReview>(reviewKey(topicId, day, at, id));
};

export const getReview = async (
  kv: Deno.Kv,
  id: string,
): Promise<SourceReview | null> => (await getReviewRaw(kv, id))?.value ?? null;

export const listReviews = (
  kv: Deno.Kv,
  topicId: string,
): Promise<SourceReview[]> =>
  listValues<SourceReview>(kv, reviewsPrefix(topicId));

const tryAppend = async (
  kv: Deno.Kv,
  review: SourceReview,
): Promise<ReviewResult | null> => {
  const target = review.supersedes
    ? await getReviewRaw(kv, review.supersedes)
    : null;
  if (review.supersedes) {
    const problem = checkReviewSupersede(
      review.topicId,
      review.supersedes,
      target?.value ?? null,
    );
    if (problem) return { ok: false, code: 'invalid', problems: [problem] };
  }
  const ref = refOf(review);
  const op = kv.atomic()
    .set(reviewKey(review.topicId, review.day, review.at, review.id), review)
    .set(reviewIdKey(review.id), ref)
    .set(reviewByTopicKey(review.topicId, review.at, review.id), ref);
  for (const entryId of review.entryIds) {
    op.set(
      reviewByEntryKey(review.topicId, entryId, review.at, review.id),
      ref,
    );
  }
  const old = target?.value
    ? markReviewObsolete(target.value, review.id)
    : undefined;
  if (target && old) op.check(target).set(target.key, old);
  const res = await op.commit();
  if (!res.ok) return null;
  return { ok: true, review, ...(old ? { superseded: old } : {}) };
};

export const appendReview = async (
  kv: Deno.Kv,
  topicId: string,
  input: ReviewInput,
  nowMs: number,
): Promise<ReviewResult> => {
  const found = await Promise.all(input.entryIds.map((id) => getEntry(kv, id)));
  const problems = checkReviewEntries(topicId, input.entryIds, found);
  if (problems.length) return { ok: false, code: 'invalid', problems };
  const review = buildReview(topicId, input, crypto.randomUUID(), nowMs);
  for (let attempt = 0; attempt < 5; attempt++) {
    const result = await tryAppend(kv, review);
    if (result) return result;
  }
  return { ok: false, code: 'write_conflict' };
};
