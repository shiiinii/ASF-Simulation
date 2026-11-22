"""Run with: python -m unittest discover -s tests -v"""
import unittest
from backend.model import Config, FarmModel, PATHWAYS, TIMINGS, STEPS_PER_DAY, experiment

class ModelChecks(unittest.TestCase):
    def test_initial_pigs_and_states(self):
        m=FarmModel(Config())
        c=m.snapshot()['counts']
        self.assertEqual(sum(c.values()),120)
        self.assertEqual(c['I'],2)
        self.assertEqual(c['S'],118)

    def test_time_step_is_four_hours(self):
        m=FarmModel(Config()).advance(3)
        self.assertEqual(m.snapshot()['hour'],12)
        self.assertEqual(m.snapshot()['day'],1)
        m.advance(3)
        self.assertEqual(m.snapshot()['day'],2)

    def test_population_conservation(self):
        m=FarmModel(Config()).advance(12*STEPS_PER_DAY)
        self.assertEqual(sum(m.snapshot()['counts'].values()),120)

    def test_zero_transmission(self):
        cfg=Config(pathway='all',direct_beta=0,indirect_beta=0,vector_beta=0)
        m=FarmModel(cfg).advance(60*STEPS_PER_DAY)
        self.assertEqual(m.infected_total,2)
        self.assertEqual(sum(m.routes.values()),0)

    def test_same_seed_same_results(self):
        cfg=Config(seed=178, pathway='vector')
        a=FarmModel(cfg).advance(60*STEPS_PER_DAY)
        b=FarmModel(cfg).advance(60*STEPS_PER_DAY)
        self.assertEqual(a.result(),b.result())
        self.assertEqual(a.history,b.history)

    def test_pathway_isolation(self):
        for path in PATHWAYS:
            m=FarmModel(Config(pathway=path,timing='none')).advance(25*STEPS_PER_DAY)
            for other in PATHWAYS:
                if other!=path:self.assertEqual(m.routes[other],0)

    def test_route_tally_matches_infections(self):
        m=FarmModel(Config(pathway='all',timing='none')).advance(60*STEPS_PER_DAY)
        self.assertEqual(sum(m.routes.values()),m.infected_total-m.cfg.initially_infectious)
        self.assertEqual(len(m.events),m.infected_total-m.cfg.initially_infectious)

    def test_intervention_start_day(self):
        for timing,expected in [('none',None),('early',3),('late',15)]:
            model=FarmModel(Config(timing=timing))
            if expected:
                model.advance((expected-1)*STEPS_PER_DAY-1)
                self.assertFalse(model.intervention_active)
                model.advance(1)
                self.assertTrue(model.intervention_active)
            else:
                model.advance(20*STEPS_PER_DAY)
                self.assertFalse(model.intervention_active)

    def test_full_effectiveness_stops_new_exposure_after_day3(self):
        for path in PATHWAYS:
            c=Config(pathway=path,timing='early',direct_effectiveness=1,indirect_effectiveness=1,vector_effectiveness=1)
            m=FarmModel(c).advance(2*STEPS_PER_DAY)
            count=m.infected_total
            m.advance(20*STEPS_PER_DAY)
            self.assertEqual(m.infected_total,count)

    def test_valid_state_transitions(self):
        m=FarmModel(Config(pathway='indirect'))
        seen=[m.state[:]]
        for _ in range(20*STEPS_PER_DAY):
            m.advance(1);seen.append(m.state[:])
        allowed={'S':{'S','E'},'E':{'E','I'},'I':{'I','D','V'},'D':{'D'},'R':{'R'},'V':{'V'}}
        for prev,nxt in zip(seen,seen[1:]):
            for a,b in zip(prev,nxt):self.assertIn(b,allowed[a])

    def test_all_nine_conditions_and_common_seeds(self):
        x=experiment(Config(days=8),repetitions=2)
        self.assertEqual(x['total_runs'],18)
        self.assertEqual(len(x['summary']),9)
        self.assertEqual({(s['pathway'],s['timing']) for s in x['summary']},{(p,t) for p in PATHWAYS for t in TIMINGS})
        for p in PATHWAYS:
            sets=[{r['seed'] for r in x['runs'] if r['pathway']==p and r['timing']==t} for t in TIMINGS]
            self.assertEqual(sets[0],sets[1]);self.assertEqual(sets[1],sets[2])

    def test_invalid_config_rejected(self):
        for cfg in [Config(population=0),Config(pens=1),Config(pathway='airborne'),Config(initially_infectious=121)]:
            with self.assertRaises(ValueError):cfg.validate()

if __name__=='__main__':unittest.main()
