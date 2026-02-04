// Utility to call Gemini API through secure backend proxy
// Usage: import { fetchGeminiResponse } from '../utils/geminiApi';

// Backend proxy URL - prevents API key exposure in browser DevTools
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

export async function fetchGeminiResponse(prompt, apiKey) {
  if (!apiKey) {
    return 'Error: Please set your Gemini API key first';
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/gemini`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ 
        prompt,
        apiKey // Sent securely to backend proxy
      }),
    });

    if (!response.ok) {
      let errorMsg = 'API error';
      try {
        const errorData = await response.json();
        errorMsg += ': ' + (errorData.error || JSON.stringify(errorData));
      } catch {}
      throw new Error(errorMsg);
    }

    const data = await response.json();
    // Gemini returns response in data.candidates[0].content.parts[0].text
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';
  } catch (err) {
    if (err.message.includes('Failed to fetch')) {
      return 'Error: Cannot connect to backend server. Please ensure it is running on port 5000.';
    }
    return 'Error: ' + err.message;
  }
}
