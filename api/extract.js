const Anthropic = require('@anthropic-ai/sdk');

const EXTRACTION_PROMPT = `You are a research methodology expert. Read this academic PDF thoroughly and extract all information. Return ONLY valid JSON with no markdown fences or explanation.

Return exactly this structure:
{
  "filename": "",
  "type": "journal article or review etc",
  "title": "full title",
  "author": "Author et al.",
  "journal": "journal name",
  "year": "YYYY",
  "doi": "DOI if present",
  "abstract": "full abstract",
  "keywords": ["kw1", "kw2", "kw3", "kw4", "kw5"],
  "evidenceStrength": "strong or moderate or weak",
  "evidenceCommentary": "brief rationale",
  "contributions": "main contributions",
  "findings": "key findings with statistics",
  "highlights": "highlight 1; highlight 2; highlight 3",
  "objectives": "study objectives starting with To...",
  "methods": "methods used",
  "results": "key results",
  "conclusion": "conclusions",
  "limitations": "limitations stated or implied",
  "futureWork": "future research directions",
  "buildOn": "works this builds on",
  "confirming": "findings this confirms",
  "contrasting": "findings this contrasts",
  "differsFrom": "how this differs from prior work",
  "funding": "funding sources",
  "disclosures": "conflicts of interest",
  "ethicalCompliance": "ethical approval",
  "dataAvailability": "data availability",
  "participants": "participant description",
  "citations": "approximate reference count",
  "gapTypes": ["literature and/or methodological and/or contextual and/or theoretical and/or empirical"],
  "gap": "specific research gap left by this paper",
  "relevance": "relevance to researchers in this field",
  "score": "high or med or low",
  "design": "Systematic Review or Cross-sectional or RCT or Qualitative etc",
  "notes": ""
}`;

module.exports = async function handler(req, res) {

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // CORS headers — change this to your actual domain when live
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { base64, filename } = req.body;

  // Validate inputs
  if (!base64 || !filename) {
    return res.status(400).json({ success: false, error: 'Missing base64 or filename' });
  }

  // Validate API key is configured
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ success: false, error: 'API key not configured on server' });
  }

  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: base64
            }
          },
          {
            type: 'text',
            text: EXTRACTION_PROMPT
          }
        ]
      }]
    });

    // Extract text from response
    const rawText = response.content
      .map(block => block.text || '')
      .join('')
      .replace(/```json|```/g, '')
      .trim();

    // Parse JSON
    const parsed = JSON.parse(rawText);

    // Always enforce the correct filename
    parsed.filename = filename;

    return res.status(200).json({ success: true, data: parsed });

  } catch (err) {

    // JSON parse failed — Claude returned something unexpected
    if (err instanceof SyntaxError) {
      return res.status(500).json({ success: false, error: 'AI returned malformed JSON. Try again.' });
    }

    // Anthropic API error
    return res.status(500).json({ success: false, error: err.message || 'Extraction failed' });
  }
};
