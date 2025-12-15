// Utility to call Gemini API
// Usage: import { fetchGeminiResponse } from '../utils/geminiApi';

export async function fetchGeminiResponse(prompt) {
  const apiKey = process.env.REACT_APP_GEMINI_API_KEY;
  console.log('Gemini API Key:', apiKey); // Debug: check if key is loaded
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const body = {
    contents: [{ parts: [{ text: prompt }] }]
  };
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      let errorMsg = 'API error';
      try {
        const errorData = await response.json();
        errorMsg += ': ' + (errorData.error?.message || JSON.stringify(errorData));
      } catch {}
      throw new Error(errorMsg);
    }
    const data = await response.json();
    // Gemini returns response in data.candidates[0].content.parts[0].text
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
  } catch (err) {
    return 'Error: ' + err.message;
  }
}
