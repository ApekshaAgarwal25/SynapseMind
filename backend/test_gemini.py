"""Manual check that your Gemini API key and model work.

Run from the backend folder (with your venv active):
    python test_gemini.py

The key is read from backend/.env (GEMINI_API_KEY=...). Never paste a key into this file.
"""
import os

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
api_key = os.getenv("GEMINI_API_KEY", "")

if not api_key:
    raise SystemExit("GEMINI_API_KEY not found. Add it to backend/.env first.")

print(f"Key loaded: {len(api_key)} characters, starts with {api_key[:3]}")

client = genai.Client(api_key=api_key)

for model in ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite"]:
    try:
        response = client.models.generate_content(
            model=model,
            contents="Reply with one short sentence saying hello.",
            config=types.GenerateContentConfig(
                max_output_tokens=100,
                thinking_config=types.ThinkingConfig(thinking_level="minimal"),
            ),
        )
        print(f"OK   {model}: {response.text.strip()[:80]}")
    except Exception as e:
        print(f"FAIL {model}: {type(e).__name__}: {str(e)[:300]}")
