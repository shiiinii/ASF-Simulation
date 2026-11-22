# BRICKBARN 3D — ASF Simulation & Experiment Lab

A playable **real 3D toy-brick pig farm**, powered by **Three.js** in the browser and the single Python / FastAPI stochastic simulation engine. The project also includes a **Streamlit research dashboard** that calls the same FastAPI endpoints for runs, analysis, and exports. The farm includes selectable pens, health-colored pigs, animated workers, feed and water stations, a camera, live analytics, a run recorder, and the 3×3 experiment.

> **Research prototype, not a predictive tool.** The disease coefficients, vector assumptions, event animations, and intervention effectiveness are illustrative. Do not use the app to predict a real outbreak or make veterinary decisions. This version has internal verification tests, **not** field validation.

## Quick start (Windows + VS Code)

1. Extract `asf_3d_threejs_fastapi.zip` and open the extracted folder in VS Code.
2. Open **Terminal → New Terminal**.
3. In the first terminal, install dependencies and start FastAPI:

   ```powershell
   python -m pip install -r requirements.txt
   python -m uvicorn backend.main:app --reload
   ```
4. Open **http://127.0.0.1:8000/** in Chrome, Edge, or Firefox for the Three.js simulation.
5. In a second VS Code terminal, run `python -m streamlit run streamlit_app.py`, then open **http://localhost:8501/** for the research dashboard.
6. The Streamlit sidebar can configure a separate run against the same API. Use matching settings and seed in both interfaces to reproduce the same stochastic results.

You can also double-click `run_windows.bat` to install dependencies and start FastAPI, then `run_streamlit_windows.bat` in another terminal. Mac/Linux users can run `./run_mac_linux.sh` and `./run_streamlit_mac_linux.sh` in separate terminals.

**Internet access is needed to load Three.js from a pinned CDN.** The built-in canvas fallback shows the farm when Three.js cannot load, but it does not invent simulated pigs or epidemiological results. Start FastAPI before using either research interface.

## API configuration

- The Three.js interface uses same-origin relative API paths by default. For a separately hosted frontend, set `window.ASF_API_BASE_URL`, add `?apiBase=https://your-api.example.com`, or set the `api-base-url` meta tag in `frontend/index.html`.
- Streamlit reads `ASF_API_BASE_URL`. For local development it defaults to `http://127.0.0.1:8000`; its sidebar can override the address. For deployment, set this environment variable to the public FastAPI URL.
- FastAPI CORS origins are controlled by `ASF_CORS_ORIGINS`, a comma-separated list. Local development allows the FastAPI, Streamlit, and common local frontend origins. Add the exact deployed frontend origin when the Three.js site is hosted separately.
- Both interfaces send the same setting names to FastAPI. FastAPI validates parameters and owns all state transitions, random sampling, event records, and experiment results.

## Research design preserved

| Transmission pathway | No intervention | Early · Day 3 | Late · Day 15 |
|---|---|---|---|
| Direct | D1 | D2 | D3 |
| Indirect | I1 | I2 | I3 |
| Vector-borne* | V1 | V2 | V3 |

- **3 pathways × 3 intervention timings × 30 runs = 270 runs.**
- **120 pigs**, **2 initially infectious**, **60 days**, **10 pens**, with the **same random seeds** across timings within each pathway.
- A single model is used for live display and experiments, with **4-hour disease update steps**, 6 steps per simulated day. The visual worker and pig animations run between those steps as a game-style representation of farm activities.
- Only the chosen pathway is active in D1–V3. The UI's **Mixed pathways** option is exploratory and is *not* included in the 3×3 experiment.
- States are **S** (susceptible), **E** (exposed), **I** (infectious), **D** (ASF-related death), **R** (culled; reserved for future explicit removal scenarios), and **V** (survived modeled infection). Survival is not equivalent to a healthy pig recovering from ASF in the real world.
- Infection hazard follows `P = 1 − exp(−λ Δt)` and the timed intervention applies `λ_adjusted = λ × (1 − e)` to the selected active pathway. Mixed-mode hazards are summed and the assigned route is sampled in proportion to hazard, avoiding order bias.
- The indirect route requires an infectious pig to contribute to the environmental contamination index. The vector route requires an infectious pig or carcass to contribute to a **hypothetical competent soft-tick vector reservoir**, which can spread to adjacent pens and lose infectivity over time. These are deliberately simplified exposure indices, not verified vector ecology.
- Day 3 and Day 15 are **experimental timing labels**, not official treatment or regulatory guidance. Baseline scenario retains ordinary farm conditions; its label means no **additional** intervention.
- Experiment outputs: total infections, infection percentage, disease-related deaths, peak infectious, day of peak, outbreak duration/observation window, final susceptible; results are summarized as **mean ± sample standard deviation** and downloadable in run-level CSV format.

## Project structure

```text
asf_3d_threejs_fastapi/
├── backend/
│   ├── main.py      # FastAPI endpoints / static hosting
│   └── model.py     # Source of truth: stochastic individual-pig engine
├── frontend/
│   ├── index.html   # Dashboard and experiment tables
│   ├── style.css    # Layout and visual style
│   ├── app.js       # API calls, charts, events, control logic, canvas fallback
│   └── scene.js     # Three.js farm, 3D models, shadows, orbit controls
├── streamlit_app.py # Research dashboard client for the shared FastAPI engine
├── tests/
│   ├── test_model.py
│   └── test_api.py
├── requirements.txt
├── run_windows.bat
├── run_streamlit_windows.bat
└── README.md
```

## API endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Browser UI |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/defaults` | Default model settings |
| `POST` | `/api/session` | Start/reset pig-level simulation |
| `POST` | `/api/session/{session_id}/step?steps=1` | Advance 4 hours per step; 1–6 steps |
| `POST` | `/api/session/{session_id}/run` | Run the active session to completion |
| `GET` | `/api/session/{session_id}/record` | Get complete time-step history and event log |
| `GET` | `/api/records` | List backend runs available in recorder history |
| `DELETE` | `/api/session/{session_id}/record` | Clear one recorder entry; keep its simulation session |
| `DELETE` | `/api/records` | Clear all recorder entries; keep simulation sessions and experiment results |
| `POST` | `/api/experiment` | Run all pathway × timing combinations, seeded repeats |
| `GET` | `/docs` | Interactive FastAPI endpoint docs |

The browser recorder loads run summaries from FastAPI and fetches full histories when a run is selected. Clear actions hide recorder entries only; they do not delete or reset simulation sessions or experimental results. The epidemic chart automatically fits every recorded data point as the selected run grows.

Example experiment request (30 repetitions):

```json
{
  "settings": {"population": 120, "pens": 10, "initially_infectious": 2,
               "days": 60, "pathway": "direct", "timing": "early", "seed": 42},
  "repetitions": 30
}
```

## Verify the implementation

Run tests from the root folder:

```bash
python -m unittest discover -s tests -v
```

Tests check population conservation, starting states, correct stepping, zero transmission, reproducibility, isolation of inactive routes, event and route tallies, valid state transitions, exact intervention start days, maximum effectiveness behavior, and nine conditions/common seeds.

API regression tests also cover edited disease parameters, population/pen/session synchronization, invalid settings, stale sessions, and run-to-completion responses.

## Streamlit and deployment

There was no Streamlit application or Streamlit-specific model source in the supplied project. `streamlit_app.py` is a new **API client dashboard**, not a recovered original Streamlit app. It calls the same FastAPI session and experiment endpoints as the Three.js UI, so it does not contain a second ASF calculation engine. Current-history, event-log, experiment-run, and experiment-summary CSV downloads all come from FastAPI responses.

Streamlit Community Cloud hosts the Streamlit interface; it does **not** automatically host the separate persistent FastAPI service. For an online deployment, host FastAPI as an ASGI service (for example, on a container or a persistent application host), set `ASF_API_BASE_URL` in Streamlit to that service, and set `ASF_CORS_ORIGINS` on FastAPI to the deployed Three.js origin. Use HTTPS for both services and keep the API reachable for the duration of a run. Alternatively, a Streamlit-only deployment can import `backend.model` directly, but that would be a different deployment architecture; this project currently keeps FastAPI as the shared stateful API.

### Common connection problems

- **Backend disconnected:** Start FastAPI and check `http://127.0.0.1:8000/api/health`.
- **Streamlit cannot connect:** Confirm the sidebar URL or `ASF_API_BASE_URL`, including scheme and port.
- **Browser CORS error:** Add the exact browser origin to `ASF_CORS_ORIGINS`, then restart FastAPI. Streamlit's Python-to-Python requests are not subject to browser CORS.
- **Session expired after restarting FastAPI:** The Three.js client detects a missing session and creates a new one. Re-apply current settings if necessary; server-side sessions are in memory.
- **Validation error:** The control panel marks changed settings for restart; inspect the returned field message, correct the range, then apply again.
- **3D farm is not rendered:** Check internet access for the pinned Three.js CDN. The simulation API can still run, but the canvas fallback is not an epidemiological engine.

## Notes before submission

1. **Review all transmission coefficients** with your adviser and published ASF sources. Current figures are illustrative, **not** real-world estimates.
2. **Decide whether the study requires explicit culling (R)**; the report primarily describes preventive interventions, so this prototype deliberately does **not** silently cull pigs when Day 3/15 arrives.
3. **Validate the vector model separately**; biological soft-tick transmission cannot be generalized to all farms or confused with mechanical insect contamination.
4. Define "outbreak duration" carefully if the observation period ends while infectious or exposed pigs remain (this first version reports last observed active day, capped at the simulation length).
5. The 270-run experiment currently executes synchronously through FastAPI. For multiple concurrent research users, move it to a background task queue and persist session/result data outside process memory.

**Built as a prototype of the user-provided `CS3110 MODELLING ASF.pdf` study design**. The report itself describes proposed assumptions, so this code should be checked against the final approved methodology before being used for reported research findings.
