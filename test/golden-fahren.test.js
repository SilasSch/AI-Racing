// Pins the behaviour of the "fahren" rule set. Later stages add rule sets;
// this one must keep computing exactly the same numbers for the same seed.
// The values below were recorded after the driver upgrade (time-to-wall input and crash
// penalty, branch fahrer-verbessern). Before it they were recorded at stage 1 (commit cc13304);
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
        "mean": 0.44830495467260156,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 3,
        "best": 4.874680116541228,
        "mean": 0.8438978703939514,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 4,
        "best": 8.179010268968675,
        "mean": 1.510151960444376,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 5,
        "best": 4.727385735974112,
        "mean": 1.3231268559085365,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 6,
        "best": 12.686857498995609,
        "mean": 1.911829196673953,
        "difficulty": 0,
        "clean": 2,
        "eliteClean": 0
      }
    ],
    "tests": [
      {
        "gen": 5,
        "passed": 2,
        "meanSpeed": 3.7004102382811226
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
        "mean": 0.4551432875033986,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 3,
        "best": 5.379480624631868,
        "mean": 0.973153542470667,
        "difficulty": 0,
        "clean": 0,
        "eliteClean": 0
      },
      {
        "gen": 4,
        "best": 15.407202859679161,
        "mean": 1.6320859218521417,
        "difficulty": 0,
        "clean": 3,
        "eliteClean": 0
      },
      {
        "gen": 5,
        "best": 16.180173103157056,
        "mean": 2.218796908698043,
        "difficulty": 0,
        "clean": 3,
        "eliteClean": 3
      },
      {
        "gen": 6,
        "best": 7.081807004316426,
        "mean": 1.3734780022086446,
        "difficulty": 0.1,
        "clean": 1,
        "eliteClean": 1
      }
    ],
    "tests": [
      {
        "gen": 5,
        "passed": 0,
        "meanSpeed": 4.60953382615377
      }
    ],
    "champion": "e5f5748fd7aefd2f17fb550f07f13617ce279399aa3939e6ff336ba9ec56b1d0"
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
