#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
echo "Starting the BRICKBARN Streamlit dashboard at http://localhost:8501/"
echo "Start FastAPI in another terminal first."
python3 -m streamlit run streamlit_app.py
