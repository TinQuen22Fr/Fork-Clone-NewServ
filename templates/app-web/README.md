# Application Web

Gabarit de projet App Web pour The Forge.

## Stack

- Backend : FastAPI + MongoDB via motor
- Frontend : React + Vite + Tailwind CSS

## Démarrage

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn main:app --reload
```

Dans un autre terminal :

```bash
cd frontend
npm install
npm run dev
```

Copier `backend/.env.example` vers `backend/.env` et renseigner les variables nécessaires.
