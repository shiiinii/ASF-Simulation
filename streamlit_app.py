"""Research dashboard client for the shared FastAPI ASF model."""
from __future__ import annotations

import os
from typing import Any

import pandas as pd
import requests
import streamlit as st


st.set_page_config(page_title="BRICKBARN Research Dashboard", page_icon="🐷", layout="wide")
st.title("BRICKBARN · ASF Research Dashboard")
st.caption("Streamlit dashboard connected to the same FastAPI sessions and Python model used by the Three.js farm.")


def api_request(base_url: str, path: str, *, payload: dict[str, Any] | None = None,
                timeout: float = 30) -> dict[str, Any]:
    url = f"{base_url.rstrip('/')}{path}"
    try:
        response = requests.get(url, timeout=timeout) if payload is None else requests.post(url, json=payload, timeout=timeout)
    except requests.Timeout as exc:
        raise RuntimeError("The FastAPI request timed out. Check the backend load and try again.") from exc
    except requests.RequestException as exc:
        raise RuntimeError(f"Could not reach FastAPI at {base_url}. Check the API URL and backend status.") from exc
    try:
        result = response.json()
    except ValueError as exc:
        raise RuntimeError(f"FastAPI returned a non-JSON response (HTTP {response.status_code}).") from exc
    if not response.ok:
        detail = result.get("detail", f"HTTP {response.status_code}")
        if isinstance(detail, list):
            detail = "; ".join(f"{'.'.join(map(str, item.get('loc', [])))}: {item.get('msg', 'invalid value')}" for item in detail)
        raise RuntimeError(str(detail))
    return result


if "run_id" not in st.session_state:
    st.session_state.run_id = None
    st.session_state.run_data = None
    st.session_state.run_record = None
    st.session_state.experiment = None

default_api = os.getenv("ASF_API_BASE_URL", "http://127.0.0.1:8000")
with st.sidebar:
    st.header("API connection")
    api_base = st.text_input("FastAPI base URL", value=st.session_state.get("api_base", default_api)).strip().rstrip("/")
    if st.session_state.get("api_base") != api_base:
        st.session_state.api_base = api_base
        st.session_state.run_id = None
        st.session_state.run_data = None
        st.session_state.run_record = None
        st.session_state.experiment = None
    else:
        st.session_state.api_base = api_base
    try:
        health = api_request(api_base, "/api/health", timeout=4)
        st.success(f"Backend connected · {health.get('version', 'API ready')}")
    except RuntimeError as exc:
        st.error(str(exc))

    st.header("Simulation configuration")
    with st.form("simulation_configuration"):
        pathway = st.selectbox("Transmission pathway", ["direct", "indirect", "vector", "all"],
                               format_func={"direct": "Direct", "indirect": "Indirect", "vector": "Vector-borne", "all": "Mixed (exploratory)"}.get,
                               key="pathway")
        timing = st.selectbox("Intervention timing", ["none", "early", "late"],
                              format_func={"none": "None", "early": "Early · Day 3", "late": "Late · Day 15"}.get,
                              key="timing")
        population = st.slider("Pig population", 20, 360, 120, 10, key="population")
        pens = st.slider("Pens", 2, 18, 10, key="pens")
        st.session_state.initial = min(st.session_state.get("initial", 2), population)
        initial = st.slider("Initially infectious", 1, population, key="initial")
        days = st.selectbox("Duration (days)", [30, 60, 90, 120], index=1, key="days")
        seed = st.number_input("Random seed", min_value=0, max_value=100_000_000, value=42, step=1, key="seed")
        with st.expander("Disease and intervention parameters"):
            latent_days = st.number_input("Latent period (days)", 0.0, 30.0, 3.0, .1, key="latent_days")
            infectious_days = st.number_input("Infectious period (days)", 0.0, 60.0, 6.0, .1, key="infectious_days")
            mortality = st.number_input("Disease mortality", 0.0, 1.0, .93, .01, key="mortality")
            direct_beta = st.number_input("Direct transmission β", 0.0, 20.0, 1.55, .05, key="direct_beta")
            indirect_beta = st.number_input("Indirect transmission β", 0.0, 20.0, 1.55, .05, key="indirect_beta")
            vector_beta = st.number_input("Vector transmission β", 0.0, 20.0, 1.65, .05, key="vector_beta")
            direct_eff = st.number_input("Direct intervention effectiveness", 0.0, 1.0, .78, .01, key="direct_effectiveness")
            indirect_eff = st.number_input("Indirect intervention effectiveness", 0.0, 1.0, .84, .01, key="indirect_effectiveness")
            vector_eff = st.number_input("Vector intervention effectiveness", 0.0, 1.0, .84, .01, key="vector_effectiveness")
        start_run = st.form_submit_button("Start / reset simulation", type="primary", width="stretch")

    config = {
        "population": population, "pens": pens, "initially_infectious": initial, "days": days,
        "pathway": pathway, "timing": timing, "seed": int(seed),
        "latent_days": latent_days, "infectious_days": infectious_days, "mortality": mortality,
        "direct_beta": direct_beta, "indirect_beta": indirect_beta, "vector_beta": vector_beta,
        "direct_effectiveness": direct_eff, "indirect_effectiveness": indirect_eff,
        "vector_effectiveness": vector_eff,
    }

    if start_run:
        try:
            response = api_request(api_base, "/api/session", payload=config)
            st.session_state.run_id = response["session_id"]
            st.session_state.run_data = response["data"]
            st.session_state.run_record = response["record"]
            st.success("Simulation initialized from Python.")
        except RuntimeError as exc:
            st.error(f"Could not start simulation: {exc}")

    st.divider()
    st.caption("The original project had no Streamlit source. This dashboard reuses the existing FastAPI/API model; it does not create a second ASF engine.")


run_id = st.session_state.run_id
data = st.session_state.run_data
record = st.session_state.run_record

col_controls, col_state = st.columns([1, 3])
with col_controls:
    st.subheader("Session controls")
    has_session = bool(run_id)
    step_col, day_col = st.columns(2)
    if step_col.button("Advance 4 hours", disabled=not has_session, width="stretch"):
        try:
            result = api_request(api_base, f"/api/session/{run_id}/step?steps=1", payload={})
            st.session_state.run_data, st.session_state.run_record = result["data"], result["record"]
            st.rerun()
        except RuntimeError as exc:
            st.error(str(exc))
    if day_col.button("Advance 1 day", disabled=not has_session, width="stretch"):
        try:
            result = api_request(api_base, f"/api/session/{run_id}/step?steps=6", payload={})
            st.session_state.run_data, st.session_state.run_record = result["data"], result["record"]
            st.rerun()
        except RuntimeError as exc:
            st.error(str(exc))
    if st.button("Run to completion", disabled=not has_session or bool(data and data.get("finished")), width="stretch"):
        try:
            result = api_request(api_base, f"/api/session/{run_id}/run", payload={}, timeout=300)
            st.session_state.run_data, st.session_state.run_record = result["data"], result["record"]
            st.rerun()
        except RuntimeError as exc:
            st.error(str(exc))
    if st.button("Run 3 × 3 experiment · 270 runs", width="stretch"):
        try:
            with st.spinner("Running nine conditions with 30 repetitions each in FastAPI…"):
                st.session_state.experiment = api_request(
                    api_base, "/api/experiment", payload={"settings": config, "repetitions": 30}, timeout=600
                )
            st.rerun()
        except RuntimeError as exc:
            st.error(f"Experiment failed: {exc}")

with col_state:
    st.subheader("Live simulation")
    if not data or not record:
        st.info("Start a simulation from the sidebar. No JavaScript or Streamlit placeholder results are used for research data.")
    else:
        counts = data.get("counts", {})
        metrics = st.columns(6)
        for column, label, key in zip(metrics, ["Susceptible", "Exposed", "Infectious", "Dead", "Removed", "Survivors"], ["S", "E", "I", "D", "R", "V"]):
            column.metric(label, counts.get(key, 0))
        clock = f"Day {data['day']} · {data['hour']:02d}:00"
        active_settings = record["settings"]
        st.caption(f"Run `{run_id}` · seed {active_settings['seed']} · {active_settings['pathway']} · {active_settings['timing']} · {clock} · {'Completed' if data['finished'] else 'Ready'}")
        st.metric("Cumulative infections", data.get("infections", 0))
        history_df = pd.DataFrame(record.get("history", []))
        if not history_df.empty:
            history_df["Simulation time"] = history_df.apply(lambda row: f"D{int(row['day']):02d} {int(row['hour']):02d}:00", axis=1)
            state_columns = [key for key in ["S", "E", "I", "D", "R", "V"] if key in history_df]
            st.line_chart(history_df.set_index("Simulation time")[state_columns], height=360)
            history_csv = history_df.to_csv(index=False).encode("utf-8-sig")
            st.download_button("Download Current Simulation History CSV", history_csv,
                               file_name="asf_current_run_history.csv", mime="text/csv")
        event_df = pd.DataFrame(record.get("events", []))
        if not event_df.empty:
            st.markdown("#### Current run event log")
            for field in ("pig_id", "pen", "from_state", "to_state", "pathway", "situation"):
                if field in event_df:
                    event_df[field] = event_df[field].astype("string")
            st.dataframe(event_df, width="stretch", height=260)
            st.download_button("Download Infection and Intervention Event Log CSV",
                               event_df.to_csv(index=False).encode("utf-8-sig"),
                               file_name="asf_current_run_events.csv", mime="text/csv")
        result = record.get("result", {})
        peak_col, duration_col = st.columns(2)
        peak_col.metric("Peak infectious population", result.get("peak_infectious", 0),
                        f"Day {result.get('peak_day', 0)}")
        duration_col.metric("Outbreak duration", f"{result.get('duration', 0)} days")


experiment_data = st.session_state.experiment
if experiment_data:
    st.divider()
    st.header("3 × 3 experimental analysis")
    st.caption(f"{experiment_data['total_runs']} backend runs · 3 pathways × 3 intervention timings × 30 repetitions")
    metric_options = {
        "Total infections": "total_infections", "Infection percentage": "infection_pct",
        "Disease-related deaths": "deaths", "Peak infectious": "peak_infectious",
        "Peak infection day": "peak_day", "Outbreak duration": "duration", "Final susceptible": "susceptible",
    }
    selected_label = st.selectbox("Compare metric", list(metric_options), key="experiment_metric")
    metric_key = metric_options[selected_label]
    summary_rows = []
    for item in experiment_data["summary"]:
        stats = item[metric_key]
        summary_rows.append({"condition": f"{item['pathway']} · {item['timing']}", "pathway": item["pathway"],
                             "timing": item["timing"], "runs": item["runs"], "mean": stats["mean"], "standard_deviation": stats["sd"],
                             "mean ± SD": f"{stats['mean']:.2f} ± {stats['sd']:.2f}"})
    summary_df = pd.DataFrame(summary_rows)
    left, right = st.columns([1, 1])
    with left:
        st.markdown(f"#### {selected_label} by condition · mean ± SD")
        st.dataframe(summary_df[["condition", "runs", "mean ± SD"]], hide_index=True, width="stretch")
        chart_df = summary_df.pivot(index="condition", columns="pathway", values="mean")
        st.bar_chart(chart_df, height=320)
    with right:
        st.markdown("#### Run-level experiment results")
        runs_df = pd.DataFrame(experiment_data["runs"])
        st.dataframe(runs_df, width="stretch", height=460)
        st.download_button("Download Complete 270-run Experiment CSV",
                           runs_df.to_csv(index=False).encode("utf-8-sig"),
                           file_name="asf_3x3_experiment_runs.csv", mime="text/csv")
    st.download_button("Download Experiment Summary CSV", summary_df.to_csv(index=False).encode("utf-8-sig"),
                       file_name="asf_3x3_experiment_summary.csv", mime="text/csv")

st.divider()
st.caption("Research prototype only. Streamlit and the 3D interface call the same FastAPI simulation engine; neither interface calculates its own epidemiological results.")
