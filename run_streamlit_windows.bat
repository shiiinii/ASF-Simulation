@echo off
cd /d "%~dp0"
echo Starting the BRICKBARN Streamlit dashboard at http://localhost:8501/
echo Start the FastAPI server in another terminal first.
python -m streamlit run streamlit_app.py
pause
