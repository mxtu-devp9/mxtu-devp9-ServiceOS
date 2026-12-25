# Vercel setup

- Framework: Next.js
- Root Directory: `frontend`
- Build Command: `npm run build`
- Install Command: `npm ci`
- Environment variable: `NEXT_PUBLIC_API_URL=https://YOUR-RENDER-API.onrender.com`
- Redeploy after changing environment variables.

The frontend must call the Render API URL in production; do not leave `http://localhost:8000` as the deployed API URL.
