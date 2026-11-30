# BRICKBARN 3D — ASF Simulation & Experiment Lab

A playable **real 3D toy-brick pig farm**, powered by **Three.js** in the browser and the single Python / FastAPI stochastic simulation engine. The project also includes a **Streamlit research dashboard** that calls the same FastAPI endpoints for runs, analysis, and exports. The farm includes selectable pens, health-colored pigs, animated workers, feed and water stations, a camera, live analytics, a run recorder, and the 3×3 experiment.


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


CS3110 MODELLING ASF.pdf` study design**. The report itself describes proposed assumptions, so this code should be checked against the final approved methodology before being used for reported research findings.
