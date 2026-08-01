// "AI detection suggestions" for officers planning a fix.
//
// By default this runs a transparent, rule-based heuristic (keyword + category
// matching, no external calls needed — works offline for the demo).
//
// If ANTHROPIC_API_KEY is set in the environment, it instead calls the Claude
// API for a short, real generated checklist. Both paths return the same shape
// so the frontend doesn't need to know which one ran.

import fs from 'fs';

const CATEGORY_CHECKLISTS = {
  'Road Cut / Restoration': [
    'Confirm the executing agency (APEPDCL / Telecom / GVMC UGD) has signed off on backfill compaction before resurfacing.',
    'Restore in layers: compacted base, then binder, then wearing coat — single-layer patches fail fastest.',
    'Photograph the restored surface flush with the surrounding road, not just filled.',
    'If rain is forecast in the next 24h, use cold-mix as a temporary measure rather than delaying restoration entirely.'
  ]
};

const URGENCY_KEYWORDS = [
  { pattern: /accident|injur|skidd/i, weight: 3, reason: 'mentions an accident/injury risk' },
  { pattern: /school|hospital|children/i, weight: 2, reason: 'near a school/hospital' },
  { pattern: /flood|stagnat|overflow/i, weight: 2, reason: 'active waterlogging' },
  { pattern: /deep|large|major/i, weight: 1, reason: 'described as large/deep' },
  { pattern: /week|days|still not/i, weight: 1, reason: 'complainant flags a long delay already' }
];

function daysOpen(complaint) {
  return Math.max(0, Math.round((Date.now() - new Date(complaint.createdAt)) / 86400000));
}

export function heuristicSuggestions(complaint) {
  const checklist = CATEGORY_CHECKLISTS[complaint.category] || CATEGORY_CHECKLISTS['Road Cut / Restoration'];

  let score = daysOpen(complaint) >= 5 ? 2 : daysOpen(complaint) >= 2 ? 1 : 0;
  const matchedReasons = [];
  for (const rule of URGENCY_KEYWORDS) {
    if (rule.pattern.test(complaint.description)) {
      score += rule.weight;
      matchedReasons.push(rule.reason);
    }
  }

  const priority = score >= 4 ? 'High' : score >= 2 ? 'Medium' : 'Low';

  return {
    source: 'heuristic',
    priority,
    priorityReasons: matchedReasons.length
      ? matchedReasons
      : [`${daysOpen(complaint)} day(s) open, no unusual risk keywords detected`],
    checklist
  };
}

export async function getSuggestions(complaint) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return heuristicSuggestions(complaint);

  try {
    const prompt = `A municipal field officer is about to fix this civic complaint. Category: "${complaint.category}". Location: "${complaint.locationText}". Description: "${complaint.description}". Days open: ${daysOpen(complaint)}.
Respond ONLY with JSON, no markdown fences, in exactly this shape:
{"priority":"High|Medium|Low","priorityReasons":["short reason", "..."],"checklist":["short actionable step", "..."]}
Keep each string under 20 words. 3-4 checklist items max.`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 400,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    const data = await response.json();
    const text = (data.content || []).map((b) => b.text || '').join('').trim();
    const cleaned = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return { source: 'claude', ...parsed };
  } catch (err) {
    console.error('Claude suggestion call failed, falling back to heuristic:', err.message);
    return heuristicSuggestions(complaint);
  }
}

// --- Optional: AI review of the before/after PHOTOS themselves ----------
//
// This is the "(optional) scan the before/after images" feature. It only
// runs a real vision check if ANTHROPIC_API_KEY is set — otherwise it
// returns a plain, honest message saying so, with a manual-checklist
// fallback rather than pretending to have looked at the images.

const IMAGE_MEDIA_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

function readImageAsBase64(filePath) {
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  const mediaType = IMAGE_MEDIA_TYPES[ext] || 'image/jpeg';
  const data = fs.readFileSync(filePath).toString('base64');
  return { mediaType, data };
}

const NO_KEY_PHOTO_REVIEW = {
  source: 'unavailable',
  looksComplete: null,
  remark:
    'Automatic photo review needs ANTHROPIC_API_KEY set on the server. Until then, ' +
    'confirm manually that the surface is flush with the surrounding road, fully ' +
    'compacted, and free of visible gaps before closing this ticket.'
};

export async function getPhotoReview({ beforePath, afterPath }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NO_KEY_PHOTO_REVIEW;

  try {
    const before = readImageAsBase64(beforePath);
    const after = readImageAsBase64(afterPath);

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 300,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'BEFORE photo (road cut):' },
              { type: 'image', source: { type: 'base64', media_type: before.mediaType, data: before.data } },
              { type: 'text', text: 'AFTER photo (claimed restoration):' },
              { type: 'image', source: { type: 'base64', media_type: after.mediaType, data: after.data } },
              {
                type: 'text',
                text:
                  'Compare these two road-cut photos. Does the AFTER photo look like a complete, ' +
                  'flush, properly resurfaced restoration of the cut shown in BEFORE? Respond ONLY ' +
                  'with JSON, no markdown fences: {"looksComplete": true|false, "remark": "one or two ' +
                  'short sentences, plain language, for a field officer deciding whether to close the ticket"}'
              }
            ]
          }
        ]
      })
    });

    const data = await response.json();
    const text = (data.content || []).map((b) => b.text || '').join('').trim();
    const cleaned = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);
    return { source: 'claude', ...parsed };
  } catch (err) {
    console.error('Claude photo review failed, falling back to manual-check message:', err.message);
    return { ...NO_KEY_PHOTO_REVIEW, source: 'error' };
  }
}
