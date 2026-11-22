"""API regression checks for configuration/session synchronization."""
import unittest
from pydantic import ValidationError
from fastapi import HTTPException

from backend.main import (Settings, clear_all_run_records, clear_run_record,
                          create_session, get_session_record, list_run_records,
                          run_to_completion, sessions, step)


class ApiConfigurationChecks(unittest.TestCase):
    def test_custom_configuration_reaches_the_python_session_and_visual_snapshot(self):
        config = {
            "population": 80, "pens": 8, "initially_infectious": 4, "days": 4,
            "pathway": "vector", "timing": "late", "seed": 314,
            "latent_days": 2.5, "infectious_days": 5.5, "mortality": .72,
            "direct_beta": 1.1, "indirect_beta": 1.2, "vector_beta": 1.9,
            "direct_effectiveness": .5, "indirect_effectiveness": .6, "vector_effectiveness": .7,
        }
        payload = create_session(Settings(**config))
        run_id = payload["session_id"]
        self.assertEqual(payload["record"]["settings"]["seed"], config["seed"])
        self.assertEqual(payload["record"]["settings"]["pathway"], config["pathway"])
        self.assertEqual(payload["record"]["settings"]["latent_days"], config["latent_days"])
        self.assertEqual(payload["record"]["settings"]["direct_beta"], config["direct_beta"])
        self.assertEqual(payload["record"]["settings"]["vector_effectiveness"], config["vector_effectiveness"])
        self.assertEqual(payload["data"]["counts"]["S"], 76)
        self.assertEqual(len(payload["data"]["pigs"]), 80)
        self.assertEqual(len(payload["data"]["pen_info"]), 8)

        step_result = step(run_id, 1)
        self.assertEqual(step_result["data"]["step"], 1)
        self.assertEqual(step_result["record"]["settings"], payload["record"]["settings"])
        self.assertEqual(len(step_result["record"]["history"]), 2)

        sessions.pop(run_id, None)

    def test_disease_parameter_bounds_and_cross_field_validation_are_reported(self):
        invalid_values = [
            {"mortality": 1.2},
            {"direct_beta": -0.1},
            {"latent_days": -1},
            {"direct_btea": 1.0},
        ]
        for update in invalid_values:
            with self.subTest(update=update):
                with self.assertRaises(ValidationError):
                    Settings(**update)
        with self.assertRaises(HTTPException) as raised:
            Settings(population=20, initially_infectious=21).config()
        self.assertEqual(raised.exception.status_code, 422)

    def test_expired_sessions_return_a_clear_error(self):
        with self.assertRaises(HTTPException) as raised:
            step("missing-session", 1)
        self.assertEqual(raised.exception.status_code, 404)
        self.assertIn("create a new session", raised.exception.detail)

    def test_run_endpoint_completes_the_actual_python_model(self):
        created = create_session(Settings(population=20, pens=2, initially_infectious=1, days=2))
        run_id = created["session_id"]
        payload = run_to_completion(run_id)
        self.assertTrue(payload["data"]["finished"])
        self.assertEqual(len(payload["record"]["history"]), 13)
        sessions.pop(run_id, None)

    def test_clearing_a_record_hides_it_without_deleting_or_changing_the_model(self):
        created = create_session(Settings(population=20, pens=2, initially_infectious=1, days=2))
        run_id = created["session_id"]
        model = sessions[run_id]
        before = model.snapshot()["counts"].copy()

        result = clear_run_record(run_id)
        self.assertTrue(result["simulation_retained"])
        self.assertIs(sessions[run_id], model)
        self.assertNotIn(run_id, [item["run_id"] for item in list_run_records()["records"]])
        with self.assertRaises(HTTPException) as raised:
            get_session_record(run_id)
        self.assertEqual(raised.exception.status_code, 404)

        stepped = step(run_id, 1)
        self.assertEqual(stepped["data"]["step"], 1)
        self.assertIsNone(stepped["record"])
        self.assertEqual(before["S"], 19)
        sessions.pop(run_id, None)

    def test_clear_all_records_does_not_touch_experiment_or_session_registry(self):
        created = create_session(Settings(population=20, pens=2, initially_infectious=1, days=2))
        run_id = created["session_id"]
        model = sessions[run_id]
        result = clear_all_run_records()
        self.assertEqual(result["cleared"], 1)
        self.assertEqual(result["simulation_sessions_retained"], 1)
        self.assertIs(sessions[run_id], model)
        self.assertEqual(list_run_records()["records"], [])
        self.assertIn(run_id, sessions)
        sessions.pop(run_id, None)

    def test_completed_run_can_be_cleared_for_a_blank_recorder(self):
        created = create_session(Settings(population=20, pens=2, initially_infectious=1, days=1))
        run_id = created["session_id"]
        completed = run_to_completion(run_id)
        self.assertTrue(completed["data"]["finished"])

        clear_run_record(run_id)

        self.assertIn(run_id, sessions)
        self.assertTrue(sessions[run_id].snapshot()["finished"])
        self.assertNotIn(run_id, [item["run_id"] for item in list_run_records()["records"]])
        sessions.pop(run_id, None)


if __name__ == "__main__":
    unittest.main()
