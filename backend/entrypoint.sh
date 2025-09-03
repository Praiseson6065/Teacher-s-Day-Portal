#!/bin/sh
export $(grep -v '^#' .env | xargs)

pip install --no-cache-dir -r requirements.txt

uvicorn main:app --host 0.0.0.0 --port 8000 