import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFakeClock, createFakeTimers } from '../../test/backend-support.ts';
import {
  dismissUpdateNotice,
  formatIncomingNotice,
  formatLiveNotice,
  INITIAL_UPDATE_NOTICE,
  isBuildOutdated,
  normalizeBuildId,
  onRelease,
  onUpdateNotice,
  saveAndReload,
  UPDATE_NOTICE,
} from './update-notice.ts';
import type { UpdateNoticeState } from './update-notice.ts';

void test('build ids normalize 7 to 40 hex chars and ignore empty or dev strings', (): void => {
  assert.equal(normalizeBuildId('9ce1353'), '9ce1353');
  assert.equal(normalizeBuildId('9CE13534AB'), '9ce1353');
  assert.equal(normalizeBuildId(`9ce1353${'a'.repeat(33)}`), '9ce1353');
  assert.equal(normalizeBuildId(''), null);
  assert.equal(normalizeBuildId(undefined), null);
  assert.equal(normalizeBuildId('dev'), null);
  assert.equal(normalizeBuildId('123456'), null);
  assert.equal(normalizeBuildId('not-hex-id'), null);
});

void test('build mismatch compares 7-char prefixes cleanly for 7-char and 10-char local builds', (): void => {
  assert.equal(isBuildOutdated('9ce1353', '9ce1353'), false);
  assert.equal(isBuildOutdated('9ce13534ab', '9ce1353'), false);
  assert.equal(isBuildOutdated('9ce13534ab', '9ce13534ab'), false);
  assert.equal(isBuildOutdated('676be68', '9ce1353'), true);
  assert.equal(isBuildOutdated('676be68912', '9ce1353'), true);
  assert.equal(isBuildOutdated('', '9ce1353'), false);
  assert.equal(isBuildOutdated('dev', '9ce1353'), false);
  assert.equal(isBuildOutdated(undefined, '9ce1353'), false);
});

void test('incoming and live update copy formats cleanly with and without notes', (): void => {
  assert.equal(formatIncomingNotice(300, 'Open Beta'), 'Update incoming in 5 min: Open Beta');
  assert.equal(formatIncomingNotice(60, null), 'Update incoming in 1 min.');
  assert.equal(formatIncomingNotice(45, 'Quick fix'), 'Update incoming in 45 s: Quick fix');
  assert.equal(formatIncomingNotice(0, 'Restarting'), 'Update starting now: Restarting');
  assert.equal(formatIncomingNotice(0, null), 'Update starting now.');
  assert.equal(formatLiveNotice('Open Beta'), 'Update live: Open Beta');
  assert.equal(formatLiveNotice(null), 'A new update is live.');
});

void test('incoming warnings show, re-show on newer warnings, and yield to live build mismatches', (): void => {
  let state: UpdateNoticeState = onUpdateNotice(INITIAL_UPDATE_NOTICE, 300, 'Open Beta');
  assert.deepEqual(state.view, { kind: 'incoming', text: 'Update incoming in 5 min: Open Beta' });

  state = dismissUpdateNotice(state);
  assert.deepEqual(state.view, { kind: 'hidden' });

  state = onUpdateNotice(state, 60, 'Open Beta');
  assert.deepEqual(state.view, { kind: 'incoming', text: 'Update incoming in 1 min: Open Beta' });

  state = onRelease(state, '676be68', '9ce1353', 'Open Beta');
  assert.deepEqual(state.view, { kind: 'live', build: '9ce1353', text: 'Update live: Open Beta' });

  const keptLive: UpdateNoticeState = onUpdateNotice(state, 0, 'Other');
  assert.deepEqual(keptLive.view, state.view);
});

void test('dismissing a live build suppresses reconnect re-nagging until a newer build lands', (): void => {
  let state: UpdateNoticeState = onRelease(INITIAL_UPDATE_NOTICE, '676be68912', '9ce1353', 'Open Beta');
  assert.equal(state.view.kind, 'live');

  state = dismissUpdateNotice(state);
  assert.deepEqual(state.view, { kind: 'hidden' });
  assert.equal(state.dismissedLiveBuild, '9ce1353');

  state = onRelease(state, '676be68912', '9ce1353', 'Open Beta');
  assert.deepEqual(state.view, { kind: 'hidden' });

  state = onRelease(state, '676be68912', 'aaaa111', 'Hotfix');
  assert.deepEqual(state.view, { kind: 'live', build: 'aaaa111', text: 'Update live: Hotfix' });

  state = onRelease(state, '676be68912', '676be68', null);
  assert.deepEqual(state.view, { kind: 'hidden' });
});

void test('saveAndReload waits for sync before reloading and never hangs past the timeout', async (): Promise<void> => {
  const clock = createFakeClock();
  const fake = createFakeTimers(clock);
  let synced: boolean = false;
  let reloaded: number = 0;
  await saveAndReload(
    async (): Promise<void> => {
      await Promise.resolve();
      synced = true;
    },
    (): void => {
      reloaded += 1;
    },
    fake.timers,
  );
  assert.equal(synced, true);
  assert.equal(reloaded, 1);

  let stalledReloaded: number = 0;
  const stalled: Promise<void> = saveAndReload(
    (): Promise<void> => new Promise<void>((): void => undefined),
    (): void => {
      stalledReloaded += 1;
    },
    fake.timers,
  );
  assert.equal(stalledReloaded, 0);
  await fake.advance(UPDATE_NOTICE.reloadSyncWaitMs);
  await stalled;
  assert.equal(stalledReloaded, 1);

  let failedReloaded: number = 0;
  await saveAndReload(
    (): Promise<void> => Promise.reject(new Error('offline')),
    (): void => {
      failedReloaded += 1;
    },
    fake.timers,
  );
  assert.equal(failedReloaded, 1);
});
