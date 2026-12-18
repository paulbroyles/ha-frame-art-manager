/**
 * Tell Home Assistant that pictures already chosen may no longer fit.
 *
 * Called after a tagset, mood or blacklist change.  Frame Art Shuffler then asks
 * POST /api/shuffle/eligible about the pictures staged and on screen, and replaces those
 * that no longer fit.  Debounced: a settings page saves on every change.
 */

'use strict';

const axios = require('axios');

const DELAY_MS = 2000;
let timer = null;
const reasons = new Set();

function notifyPicturesChanged(reason) {
  if (!process.env.SUPERVISOR_TOKEN) return;   // not running as an add-on
  reasons.add(reason);
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const why = [...reasons].join(', ');
    reasons.clear();
    try {
      await axios.post(
        `${process.env.HA_URL || 'http://supervisor/core/api'}/services/frame_art_shuffler/recheck_pictures`,
        { reason: why },
        { headers: { Authorization: `Bearer ${process.env.SUPERVISOR_TOKEN}` }, timeout: 10000 },
      );
      console.log(`[recheck] Asked Home Assistant to recheck pictures (${why})`);
    } catch (err) {
      console.warn(`[recheck] Could not ask Home Assistant to recheck pictures (${why}):`, err.message);
    }
  }, DELAY_MS);
}

module.exports = { notifyPicturesChanged };
