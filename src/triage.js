const CATEGORIES = [
  'IT Support',
  'Facilities',
  'Hostel & Mess',
  'Academics & Exams',
  'Campus Security',
  'Library',
  'Sports & Athletics',
  'General'
];

const PRIORITIES = ['Urgent', 'High', 'Medium', 'Low'];

function normalizeValue(val, allowed, fallback) {
  if (!val || typeof val !== 'string') return fallback;
  const match = allowed.find((item) => item.toLowerCase() === val.trim().toLowerCase());
  return match || fallback;
}

function smartFallbackTriage({ title = '', description = '', location = '' }) {
  const combined = `${title} ${description} ${location}`.toLowerCase();

  let category = 'General';
  let suggestedAction = 'Review request details and route to the appropriate campus office.';

  if (/\b(wi-?fi|internet|network|projector|smartboard|login|portal|password|lms|email|router|lan|computer|lab pc|printer)\b/.test(combined)) {
    category = 'IT Support';
    suggestedAction = 'Assign to IT Helpdesk to inspect network/portal access or AV hardware at the reported location.';
  } else if (/\b(hostel|dorm|mess|canteen|warden|roommate|bunk|laundry|dining|water cooler|geyser)\b/.test(combined)) {
    category = 'Hostel & Mess';
    suggestedAction = 'Route to Hostel Warden Office to inspect the room/mess facility and coordinate maintenance.';
  } else if (/\b(lock|security|gate|cctv|theft|stolen|stranger|id card|harassment|fire|smoke|hazard|unsafe|emergency)\b/.test(combined)) {
    category = 'Campus Security';
    suggestedAction = 'Dispatch Campus Security officer immediately to verify safety and secure the area.';
  } else if (/\b(exam|quiz|grade|attendance|timetable|syllabus|registration|admit card|hall ticket|faculty|assignment)\b/.test(combined)) {
    category = 'Academics & Exams';
    suggestedAction = 'Escalate to Academic Affairs & Exam Cell for academic record or exam schedule resolution.';
  } else if (/\b(book|library|journal|overdue|renewal|isbn|reading room|catalog)\b/.test(combined)) {
    category = 'Library';
    suggestedAction = 'Forward to Central Library Desk to verify catalog status and assist the student.';
  } else if (/\b(badminton|cricket|football|basketball|gym|sports|racket|ball|court|ground|equipment)\b/.test(combined)) {
    category = 'Sports & Athletics';
    suggestedAction = 'Notify Sports & Athletics Complex staff to check equipment or court condition.';
  } else if (/\b(pipe|leak|water|power|electricity|blackout|ac|fan|light|elevator|lift|toilet|washroom|broken|door|window|roof|plumbing)\b/.test(combined)) {
    category = 'Facilities';
    suggestedAction = 'Dispatch Campus Maintenance technician to inspect and repair the affected infrastructure.';
  }

  let priority = 'Medium';
  if (
    /\b(fire|smoke|spark|shock|flood|burst|trapped|unsafe|emergency|outage|blackout|broken lock|security breach)\b/.test(combined) ||
    (/\b(exam|quiz|test)\b/.test(combined) && /\b(today|now|soon|hour|minutes|down|urgent|cannot|locked)\b/.test(combined))
  ) {
    priority = 'Urgent';
  } else if (
    /\b(urgent|asap|immediately|leak|no water|no power|down|not working|broken|failed|blocked|2 hours|since morning)\b/.test(combined)
  ) {
    priority = 'High';
  } else if (/\b(suggestion|request|minor|whenever|inquiry|info|information|update)\b/.test(combined)) {
    priority = 'Low';
  }

  const cleanTitle = String(title || '').trim();
  const cleanLoc = String(location || '').trim();
  const cleanDesc = String(description || '').trim();

  let summary = cleanTitle;
  if (!summary) {
    summary = cleanDesc.slice(0, 95) + (cleanDesc.length > 95 ? '...' : '');
  } else if (cleanLoc && !summary.toLowerCase().includes(cleanLoc.toLowerCase())) {
    summary = `${summary} (${cleanLoc})`;
  }
  if (summary.length > 110) {
    summary = `${summary.slice(0, 107)}...`;
  }

  return {
    category,
    priority,
    summary: summary || 'Campus support request awaiting review.',
    suggestedAction,
    mode: 'smart-fallback',
    model: 'keyword-rules-v2'
  };
}

async function runAITriage(input, apiKeyOverride) {
  const apiKey = (apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  const fallback = smartFallbackTriage(input);

  if (!apiKey) {
    return fallback;
  }

  const prompt = [
    'You are a Campus Helpdesk AI Triage assistant.',
    `Allowed categories: ${CATEGORIES.join(', ')}.`,
    `Allowed priorities: ${PRIORITIES.join(', ')}.`,
    'Analyze the student support request and return ONLY valid JSON with keys:',
    '{"category": string, "priority": string, "summary": string (max 15 words), "suggestedAction": string (max 20 words)}.',
    `Title: ${input.title || ''}`,
    `Location: ${input.location || ''}`,
    `Description: ${input.description || ''}`
  ].join('\n');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      })
    });
    clearTimeout(timer);

    if (!response.ok) {
      return fallback;
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);

    return {
      category: normalizeValue(parsed.category, CATEGORIES, fallback.category),
      priority: normalizeValue(parsed.priority, PRIORITIES, fallback.priority),
      summary: String(parsed.summary || fallback.summary).trim().slice(0, 140),
      suggestedAction: String(parsed.suggestedAction || fallback.suggestedAction).trim().slice(0, 220),
      mode: 'gemini',
      model: 'gemini-2.5-flash'
    };
  } catch {
    return fallback;
  }
}

module.exports = {
  CATEGORIES,
  PRIORITIES,
  smartFallbackTriage,
  runAITriage
};
