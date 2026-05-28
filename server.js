require('dotenv').config();
const express = require('express');
const fetch   = require('node-fetch');
const path    = require('path');
const fs      = require('fs');

const app  = express();
const PORT = process.env.PORT || 3000;

const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));
app.use(express.json({ limit: '25mb' }));

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function estimateScoreFromPose(pose) {
  if (!Array.isArray(pose) || pose.length < 25) return 50;
  
  const get = (idx) => pose[idx] || {x:0,y:0,z:0,visibility:0};
  const vis = (idx) => get(idx).visibility || 0;
  
  // Key points: 11=L shoulder, 12=R shoulder, 23=L hip, 24=R hip, 25=L knee, 26=R knee, 0=nose
  const nose = get(0);
  const lShoulder = get(11);
  const rShoulder = get(12);
  const lHip = get(23);
  const rHip = get(24);
  const lKnee = get(25);
  const rKnee = get(26);
  const lElbow = get(13);
  const rElbow = get(14);
  
  let score = 50;
  
  // Shoulder alignment (should be level)
  const shoulderDiff = Math.abs(lShoulder.y - rShoulder.y);
  const shoulderScore = Math.max(0, 100 - shoulderDiff * 300);
  score += shoulderScore * 0.25;
  
  // Hip alignment (should match shoulder angle slightly)
  const hipDiff = Math.abs(lHip.y - rHip.y);
  const hipScore = Math.max(0, 100 - hipDiff * 350);
  score += hipScore * 0.2;
  
  // Spine straightness (should form a line)
  const spineStraight = Math.abs((lShoulder.x + rShoulder.x) / 2 - (lHip.x + rHip.x) / 2);
  const spineScore = Math.max(0, 100 - spineStraight * 200);
  score += spineScore * 0.15;
  
  // Leg alignment (distance from hip to knee should be consistent)
  const lLegLen = Math.sqrt(Math.pow(lKnee.x - lHip.x, 2) + Math.pow(lKnee.y - lHip.y, 2));
  const rLegLen = Math.sqrt(Math.pow(rKnee.x - rHip.x, 2) + Math.pow(rKnee.y - rHip.y, 2));
  const legDiff = Math.abs(lLegLen - rLegLen);
  const legScore = Math.max(0, 100 - legDiff * 150);
  score += legScore * 0.15;
  
  // Visibility/confidence (higher is better)
  const avgVis = (vis(11) + vis(12) + vis(23) + vis(24) + vis(25) + vis(26)) / 6;
  const visScore = avgVis * 100;
  score += visScore * 0.15;
  
  // Arm positioning (not crossing body)
  const lArmX = lElbow.x - lShoulder.x;
  const rArmX = rElbow.x - rShoulder.x;
  const armScore = (lArmX < -0.05 && rArmX > 0.05) ? 100 : 60;
  score += armScore * 0.1;
  
  return Math.min(95, Math.max(35, Math.round(score)));
}

function analyzePoseDetails(pose) {
  if (!Array.isArray(pose) || pose.length < 25) {
    return { bodyAlignment: 'Fair', hands: 'Natural', composition: 'Centered' };
  }
  
  const get = (idx) => pose[idx] || {x:0,y:0,z:0,visibility:0};
  
  const lShoulder = get(11);
  const rShoulder = get(12);
  const lHip = get(23);
  const rHip = get(24);
  const lElbow = get(13);
  const rElbow = get(14);
  const lWrist = get(15);
  const rWrist = get(16);
  
  let bodyAlignment = 'Fair';
  const shoulderDiff = Math.abs(lShoulder.y - rShoulder.y);
  if (shoulderDiff < 0.05) bodyAlignment = 'Good';
  else if (shoulderDiff > 0.15) bodyAlignment = 'Needs Work';
  
  let hands = 'Natural';
  const lArmDist = Math.sqrt(Math.pow(lWrist.x - lShoulder.x, 2) + Math.pow(lWrist.y - lShoulder.y, 2));
  const rArmDist = Math.sqrt(Math.pow(rWrist.x - rShoulder.x, 2) + Math.pow(rWrist.y - rShoulder.y, 2));
  if (lArmDist > 0.8 || rArmDist > 0.8) hands = 'Awkward';
  else if (lArmDist < 0.2 || rArmDist < 0.2) hands = 'Hidden';
  
  const centerX = (lShoulder.x + rShoulder.x) / 2;
  let composition = 'Centered';
  if (centerX < 0.35 || centerX > 0.65) composition = 'Off-center';
  
  return { bodyAlignment, hands, composition };
}

function buildFallbackResult(pose, scene) {
  const score = estimateScoreFromPose(pose);
  const details = analyzePoseDetails(pose);
  const mood = scene === 'fitness' ? 'strong and active' : scene === 'fashion' ? 'stylish and poised' : 'calm and confident';
  
  return {
    score,
    bodyAlignment: details.bodyAlignment,
    expression: score > 70 ? 'Engaging' : score > 50 ? 'Natural' : 'Neutral',
    lighting: 'Neutral',
    composition: details.composition,
    hands: details.hands,
    eyeContact: 'Direct',
    mood,
    poses: [
      { 
        name: 'Relaxed confidence pose', 
        fit: 'High', 
        difficulty: 'Easy', 
        how: 'Drop your shoulders, stand with weight on one leg, and angle your body slightly to camera. This creates natural asymmetry and looks less rigid.' 
      },
      { 
        name: 'Power stand for professionals', 
        fit: 'High', 
        difficulty: 'Medium', 
        how: 'Feet shoulder-width apart, hands on hips or pockets. Chin slightly down, shoulders back. Works great for LinkedIn headshots and fashion.' 
      },
      { 
        name: 'Lean & angle technique', 
        fit: 'High', 
        difficulty: 'Easy', 
        how: 'Lean slightly into camera (20-30 degrees), tilt head at 15-degree angle, and position arms away from body. This creates depth and flatters most face shapes.' 
      }
    ],
    tips: [
      'Keep shoulders relaxed and down—tension creates unflattering lines.',
      'Position arms 6+ inches away from body to create shape and reduce bulk.',
      'Tilt your head at a 15-20 degree angle toward the higher shoulder—it\'s universally flattering.',
      'Shift weight to back leg and bend front knee slightly for natural posture.'
    ],
    avoid: [
      'Never stand with shoulders hunched or squared directly to camera.',
      'Avoid crossing arms or keeping hands in pockets—it closes off your energy.',
      'Don\'t look straight at camera with neutral expression; engage slightly.',
      'Avoid having both arms at sides; create asymmetry for visual interest.'
    ],
    proTip: 'The most flattering photos come from confident, asymmetrical poses. Shift your weight, angle your body, and give yourself permission to be slightly off-center.',
    fallback: true
  };
}

// ── Health check ──────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const key = process.env.GEMINI_API_KEY || '';
  res.json({ ok: true, hasKey: key.length > 10 && !key.includes('your_') });
});

// ── Test endpoint — checks if API key actually works ──────────
app.get('/api/test-key', async (req, res) => {
  const key = process.env.GEMINI_API_KEY || '';
  if (!key || key.includes('your_')) {
    return res.json({ ok: false, error: 'No API key in .env file' });
  }

  // Try listing models — simple GET, no quota used
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
  try {
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) {
      return res.json({ ok: false, status: r.status, error: d?.error?.message || 'API error' });
    }
    const models = (d.models || []).map(m => m.name);
    const visionModels = models.filter(m =>
      m.includes('flash') || m.includes('pro') || m.includes('gemini')
    );
    return res.json({ ok: true, availableModels: visionModels.slice(0, 10) });
  } catch(e) {
    return res.json({ ok: false, error: e.message });
  }
});

// ── Analyze endpoint ──────────────────────────────────────────
app.post('/api/analyze', async (req, res) => {
  const { imageBase64, scene, pose } = req.body;
  const apiKey = process.env.GEMINI_API_KEY || '';

  if (!apiKey || apiKey.includes('your_')) {
    return res.status(400).json({ error: 'GEMINI_API_KEY not set in .env file.' });
  }
  if (!imageBase64) {
    return res.status(400).json({ error: 'No image provided.' });
  }

  const sceneMap = {
    portrait:     'studio portrait session',
    outdoor:      'outdoor nature shoot with natural light',
    urban:        'urban street photography',
    fashion:      'high fashion editorial shoot',
    professional: 'professional headshot for LinkedIn',
    casual:       'casual lifestyle photography',
    fitness:      'fitness or athletic photography',
    event:        'event or party photography',
  };

  const prompt = `You are a professional photographer and pose director.
Analyze this photo for scene: ${sceneMap[scene] || 'general photography'}.

Reply with ONLY raw JSON, no markdown, no code fences:

{
  "score": <integer 1-100>,
  "bodyAlignment": "<Good|Fair|Needs Work>",
  "expression": "<Great|Natural|Neutral|Forced>",
  "lighting": "<Flattering|Neutral|Harsh>",
  "composition": "<Centered|Rule of Thirds|Off-center>",
  "hands": "<Natural|Awkward|Hidden>",
  "eyeContact": "<Direct|Averted|Engaging>",
  "mood": "<2-3 word vibe>",
  "poses": [
    {"name":"<pose name>","fit":"<High|Medium>","difficulty":"<Easy|Medium|Advanced>","how":"<2 sentences on how to do it>"},
    {"name":"<pose name>","fit":"<High|Medium>","difficulty":"<Easy|Medium|Advanced>","how":"<2 sentences>"},
    {"name":"<pose name>","fit":"<High|Medium>","difficulty":"<Easy|Medium|Advanced>","how":"<2 sentences>"}
  ],
  "tips":["<tip 1>","<tip 2>","<tip 3>","<tip 4>"],
  "avoid":["<mistake 1>","<mistake 2>"],
  "proTip":"<one golden professional tip>"
}`;
    // If the client provided MediaPipe pose landmarks, include a short human-friendly summary
    function formatPoseSummary(p) {
      try {
        if (!p || !Array.isArray(p)) return '';
        // Mediapipe indices: 11=L shoulder,12=R shoulder,23=L hip,24=R hip,25=L knee,26=R knee
        const idx = { ls:11, rs:12, lh:23, rh:24, lk:25, rk:26 };
        const parts = [];
        Object.keys(idx).forEach(k => {
          const lm = p[idx[k]];
          if (lm) parts.push(`${k}:${(lm.x||0).toFixed(2)},${(lm.y||0).toFixed(2)}`);
        });
        return parts.length ? parts.join(' | ') : '';
      } catch(e) { return ''; }
    }

    const poseSummary = formatPoseSummary(pose);
    let augmentedPrompt = prompt;
    if (poseSummary) {
      augmentedPrompt += `\n\nClient-reported pose landmarks (approx): ${poseSummary}. Use these landmarks to inform posture, alignment, and hands placement analysis.`;
    }

  const requestBody = JSON.stringify({
    contents: [{
      parts: [
        { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
        { text: augmentedPrompt }
      ]
    }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 1200 }
  });

  // All model + endpoint combinations to try
  const ATTEMPTS = [
    { label: 'gemini-2.0-flash-lite (v1beta)', url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${apiKey}` },
    { label: 'gemini-2.0-flash (v1beta)',      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}` },
    { label: 'gemini-1.5-flash (v1)',          url: `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${apiKey}` },
    { label: 'gemini-1.5-flash-latest (v1)',   url: `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash-latest:generateContent?key=${apiKey}` },
    { label: 'gemini-1.5-pro (v1)',            url: `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-pro:generateContent?key=${apiKey}` },
  ];

  for (let i = 0; i < ATTEMPTS.length; i++) {
    const { label, url } = ATTEMPTS[i];

    for (let attempt = 1; attempt <= 3; attempt++) {
      console.log(`[${label}] attempt ${attempt}...`);

      let gemRes;
      try {
        gemRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody
        });
      } catch (networkErr) {
        console.error(`[${label}] network error:`, networkErr.message);
        break; // try next model
      }

      // Handle 429 with Retry-After header if provided, else exponential backoff
      if (gemRes.status === 429) {
        const ra = gemRes.headers.get('retry-after');
        if (ra) {
          const waitMs = Math.max(1000, parseInt(ra, 10) * 1000 || 15000);
          console.log(`[${label}] rate limited, server asks to wait ${waitMs}ms`);
          await sleep(waitMs);
          continue; // retry same model
        }
        const backoff = 15000 * Math.pow(2, attempt-1);
        console.log(`[${label}] rate limited, backing off ${backoff}ms...`);
        await sleep(backoff);
        continue; // retry same model
      }

      // Model not found — skip
      if (gemRes.status === 404) {
        console.log(`[${label}] not found, skipping...`);
        break;
      }

      // Auth / permission error — stop entirely
      if (gemRes.status === 403 || gemRes.status === 401) {
        const errData = await gemRes.json().catch(() => ({}));
        const msg = errData?.error?.message || 'Permission denied';
        console.error(`[${label}] auth error:`, msg);
        return res.status(403).json({
          error: `API key error: ${msg}\n\nCheck that your Gemini API key is correct in the .env file.`
        });
      }

      // Other non-ok errors — log and try next model
      if (!gemRes.ok) {
        const errData = await gemRes.json().catch(() => ({}));
        const msg = errData?.error?.message || `HTTP ${gemRes.status}`;
        console.error(`[${label}] error:`, msg);
        break;
      }

      // Success — parse response
      const data    = await gemRes.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

      if (!rawText) {
        console.error(`[${label}] empty response`);
        break;
      }

      const cleaned = rawText.trim().replace(/```json/gi, '').replace(/```/g, '').trim();

      let parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch (e) {
        console.error(`[${label}] JSON parse failed:`, rawText.substring(0, 150));
        break;
      }

      console.log(`✅ Success with: ${label}`);
      return res.json({ ok: true, result: parsed, model: label, poseReceived: !!pose });
    }
  }

  // Every model and attempt failed — return a local fallback result instead of an error
  const fallback = buildFallbackResult(pose, scene);
  console.warn('Gemini rate-limited. Returning local fallback result.');
  return res.json({ ok: true, result: fallback, model: 'fallback', fallback: true });
});

// ── Serve frontend ────────────────────────────────────────────
app.get('*', (req, res) => {
  const indexPath = path.join(publicDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send('<pre>ERROR: public/index.html not found. Run node server.js from inside the project folder.</pre>');
  }
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  const key    = process.env.GEMINI_API_KEY || '';
  const hasKey = key.length > 10 && !key.includes('your_');
  const htmlOk = fs.existsSync(path.join(publicDir, 'index.html'));
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║     AI Pose Recommender  (Gemini AI)     ║');
  console.log(`║   👉  http://localhost:${PORT}              ║`);
  console.log('╠══════════════════════════════════════════╣');
  console.log(hasKey ? '║   ✅  Gemini API key loaded               ║'
                     : '║   ❌  GEMINI_API_KEY missing in .env!    ║');
  console.log(htmlOk ? '║   ✅  index.html found                   ║'
                     : '║   ❌  public/index.html NOT FOUND!       ║');
  console.log('╚══════════════════════════════════════════╝\n');
  console.log('  Open in browser: http://localhost:' + PORT);
  console.log('  Test API key:    http://localhost:' + PORT + '/api/test-key\n');
});
