const abstract = "This study demonstrates that AAV-mediated CRISPRa targeting STXBP1 can restore synaptic function in patient-derived iPSC neurons.";
const promptText = `You are a neuroscience research assistant helping a graduate student in molecular and cellular integrative physiology. Analyze this paper abstract and respond ONLY with a JSON object (no markdown, no backticks, no explanation) with these exact fields:
{
  "summary": "2-3 sentence plain English summary",
  "keyFindings": "2-3 bullet points starting with •",
  "relevance": "1-2 sentences on relevance to CRISPRa, iPSC models, or STXBP1/UBE3A/CDKL5",
  "relatedTopics": ["4-6 search terms for related papers"]
}

Abstract:
${abstract}`;

async function run() {
  try {
    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=AIzaSyDvoYt0nAME2ocWbxPYJhxNtKKHJq96EV4',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 1000 }
        })
      }
    );
    const data = await response.json();
    console.log(JSON.stringify(data, null, 2));
  } catch(e) {
    console.error(e);
  }
}
run();
