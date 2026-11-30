// Pins the behaviour of the "fahren" rule set. Later stages add rule sets;
// this one must keep computing exactly the same numbers for the same seed.
// The values below were recorded after the driver upgrade (time-to-wall input,
// branch fahrer-verbessern). Before it they were recorded at stage 1 (commit cc13304);
// the upgrade changed them on purpose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createTrainer, runGeneration } from '../src/core/trainer.js';

const GOLDEN = {
  "1": {
    "history": [
      {
        "gen": 1,
        "best": 1.304045436487272,
        "mean": 0.1634354426455634,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": null
      },
      {
        "gen": 2,
        "best": 3.9859509936036206,
        "mean": 0.4517631220249611,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 3,
        "best": 4.874680116541228,
        "mean": 0.8646354538069395,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 4,
        "best": 8.179010268968675,
        "mean": 1.5543726787890344,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 5,
        "best": 5.214056840536821,
        "mean": 1.327323132790115,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 6,
        "best": 12.686857498995609,
        "mean": 1.9214616802018054,
        "difficulty": 0,
        "clean": 2,
        "eliteClean": 0
      }
    ],
    "tests": [
      {
        "gen": 5,
        "passed": 0,
        "meanSpeed": 5.004951754706415
      }
    ],
    "champion": "7516b13ff0a88e7a5a2b4812c59ceafe927cf4c65d812dcc112b8be4c8cde31e"
  },
  "7": {
    "history": [
      {
        "gen": 1,
        "best": 5.186962265810819,
        "mean": 0.2842955999017842,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": null
      },
      {
        "gen": 2,
        "best": 4.667487546769108,
        "mean": 0.45687199400942474,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 3,
        "best": 5.379480624631868,
        "mean": 0.9420324109041949,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 4,
        "best": 7.5702427576494475,
        "mean": 1.3622130662648564,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 5,
        "best": 7.497277655545307,
        "mean": 1.7327845483047368,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 6,
        "best": 5.243492499577359,
        "mean": 1.223331888607296,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      }
    ],
    "tests": [
      {
        "gen": 5,
        "passed": 1,
        "meanSpeed": 1.2066935962692242
      }
    ],
    "champion": "5e7c395d3131ba99d05058304de2a6634de7b5beca1980e9a7828b3f1af5125c"
  }
};

for (const seed of Object.keys(GOLDEN)) {
  test(`fahren, Seed ${seed}: sechs Generationen rechnen wie festgehalten`, () => {
    const t = createTrainer({ seed: Number(seed) });
    for (let i = 0; i < 6; i++) runGeneration(t);
    const expected = GOLDEN[seed];
    t.history.forEach((h, i) => {
      for (const key of ['gen', 'best', 'mean', 'difficulty', 'clean', 'eliteClean']) {
        assert.equal(h[key], expected.history[i][key], `Generation ${i + 1}, ${key}`);
      }
    });
    assert.deepEqual(t.tests, expected.tests);
    const hash = createHash('sha256').update(new Uint8Array(t.champion.buffer)).digest('hex');
    assert.equal(hash, expected.champion);
  });
}
