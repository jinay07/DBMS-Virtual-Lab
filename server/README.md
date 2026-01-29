# Backend Server Setup

The backend server acts as a secure proxy for the Gemini API, preventing API key exposure in the browser.

## Quick Start

1. **Start both frontend and backend together:**
   ```bash
   npm run dev
   ```

2. **Or run them separately:**
   ```bash
   # Terminal 1 - Backend
   npm run server
   
   # Terminal 2 - Frontend  
   npm start
   ```

## How It Works

- **Frontend**: Users enter their Gemini API key (stored encrypted in localStorage)
- **Backend Proxy**: Receives requests from frontend with prompt + API key
- **Security**: API key never appears in browser Network tab URLs
- **Rate Limiting**: 100 requests per 15 minutes per IP

## Endpoints

- `GET /api/health` - Health check
- `POST /api/gemini` - Proxy to Gemini API
  - Body: `{ prompt: string, apiKey: string }`

## Configuration

Edit `server/.env`:
- `PORT` - Server port (default: 5000)
- `NODE_ENV` - Environment (development/production)

## Security Features

✅ Helmet.js security headers
✅ CORS protection
✅ Rate limiting
✅ Request size limits (10mb)
✅ API key passed in request body, not URL
