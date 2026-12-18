/**
 * Is a picture eligible for a tagset with these moods?
 *
 * The one place that answers this for a picture already chosen: one staged on a TV, or
 * on screen.  Library pictures are judged by their tags, web pictures by the virtual tag
 * (source) they were fetched for and by what is known about them (title, description,
 * artist).  Richer associations for web pictures belong here, so that choosing, staging
 * and replacing pictures all follow them (docs/ROADMAP.md).
 *
 * Only rules that rule a picture out count.  Weights, mood boosts and penalties change
 * the odds of future picks, not whether this picture fits.
 */

'use strict';

const WEB_SOURCES_VIRTUAL_TAG = 'web_sources';
const WS_TAG_PREFIX = 'ws:';

function isVirtualWebTag(tag) {
  return tag === WEB_SOURCES_VIRTUAL_TAG || tag.startsWith(WS_TAG_PREFIX);
}

/** True when a mood that excludes (suppress_mode "exclude") suppresses one of these tags. */
function isMoodHardSuppressed(imageTags, activeMoodDefs) {
  const tagSet = new Set(imageTags);
  return activeMoodDefs.some(
    mood => mood.suppress_mode === 'exclude' &&
            (mood.suppress_tags || []).some(t => tagSet.has(t))
  );
}

/** The text of a web picture that mood reject terms are matched against. */
function rejectableText(meta) {
  return [meta?.title, meta?.description, meta?.creator_name, meta?.artist]
    .filter(Boolean).join(' ').toLowerCase();
}

/** The active moods' reject terms that a web picture's metadata matches. */
function matchedRejectTerms(meta, activeMoodDefs) {
  const text = rejectableText(meta);
  if (!text) return [];
  return activeMoodDefs
    .flatMap(m => m.reject_terms || [])
    .map(t => t.toLowerCase())
    .filter(t => t && text.includes(t));
}

/**
 * @param {object} picture
 *   { type: 'library', filename, tags, selectedTag? }
 *   { type: 'web', virtualTagId?, selectedTag?, moodKeyword?, artworkUrl?, metadata? }
 * @param {object} resolved  resolvePoolParams() output: includeTags, excludeTags,
 *   activeMoodDefs, moodExpandedTags
 * @param {object} blacklist { local: [], web: [] }
 * @returns {{eligible: boolean, reason: string}}
 */
function checkEligibility(picture, resolved, blacklist = {}) {
  const { includeTags = [], excludeTags = [], activeMoodDefs = [], moodExpandedTags = new Set() } = resolved;
  const libraryInclude = includeTags.filter(t => !isVirtualWebTag(t));
  const webInclude = new Set(includeTags.filter(isVirtualWebTag));

  if (picture.type === 'library') {
    if ((blacklist.local || []).includes(picture.filename)) return { eligible: false, reason: 'blacklisted' };
    const tags = picture.tags || [];
    const excluded = excludeTags.find(t => tags.includes(t));
    if (excluded) return { eligible: false, reason: `excluded tag ${excluded}` };
    if (isMoodHardSuppressed(tags, activeMoodDefs)) return { eligible: false, reason: 'excluded by a mood' };
    if (libraryInclude.length === 0 && webInclude.size === 0) return { eligible: true, reason: 'all pictures' };
    if (tags.some(t => libraryInclude.includes(t))) return { eligible: true, reason: 'tag included' };
    if (tags.some(t => moodExpandedTags.has(t))) return { eligible: true, reason: 'boosted by a mood' };
    // Chosen for an artist virtual tag: fits while that tag does.
    if (picture.selectedTag && webInclude.has(picture.selectedTag) && !excludeTags.includes(picture.selectedTag)) {
      return { eligible: true, reason: `chosen for ${picture.selectedTag}` };
    }
    return { eligible: false, reason: 'no tag included' };
  }

  if (picture.artworkUrl && (blacklist.web || []).includes(picture.artworkUrl)) {
    return { eligible: false, reason: 'blacklisted' };
  }
  const rejected = matchedRejectTerms(picture.metadata, activeMoodDefs);
  if (rejected.length) return { eligible: false, reason: `mood rejects "${rejected[0]}"` };

  const tag = picture.virtualTagId ? WS_TAG_PREFIX + picture.virtualTagId
    : (picture.selectedTag && isVirtualWebTag(picture.selectedTag) ? picture.selectedTag : null);
  if (tag) {
    if (excludeTags.includes(tag)) return { eligible: false, reason: `excluded ${tag}` };
    if (webInclude.has(tag) || webInclude.has(WEB_SOURCES_VIRTUAL_TAG)) return { eligible: true, reason: `${tag} included` };
    return { eligible: false, reason: `${tag} not included` };
  }
  // Fetched for a mood's search terms: fits while a mood searches.
  if (activeMoodDefs.some(m => (m.search_terms || []).length > 0)) {
    return { eligible: true, reason: 'a mood searches the web' };
  }
  if (webInclude.has(WEB_SOURCES_VIRTUAL_TAG)) return { eligible: true, reason: 'web sources included' };
  return { eligible: false, reason: 'no web source or mood search for it' };
}

module.exports = {
  checkEligibility,
  matchedRejectTerms,
  isMoodHardSuppressed,
  isVirtualWebTag,
};
