import test from 'node:test';
import assert from 'node:assert/strict';
import { createDialogQueue, dialogCancelSelection } from '../../shared/dialogQueue.js';

test('close chooses cancellation and never a primary or destructive action', () => {
  assert.equal(dialogCancelSelection([{ text: 'Remove', style: 'destructive' }]), null);
  assert.equal(dialogCancelSelection([{ text: 'Continue' }]), null);
  assert.equal(dialogCancelSelection([{ text: 'Remove', style: 'destructive' }, { text: 'Cancel', style: 'cancel' }]), 1);
});

test('confirmation waits for a choice and cancellation does not approve the action', async () => {
  const queue = createDialogQueue();
  let approved = false;
  const result = queue.open({ title: 'Delete record?' }).then(value => { approved = value; });
  await Promise.resolve();
  assert.equal(approved, false);
  queue.settle(queue.getSnapshot().id, false);
  await result;
  assert.equal(approved, false);
  assert.equal(queue.getSnapshot(), null);
});

test('overlapping dialogs retain order and a repeated click cannot approve the next dialog', async () => {
  const queue = createDialogQueue();
  const first = queue.open({ title: 'First' });
  const firstId = queue.getSnapshot().id;
  const second = queue.open({ title: 'Second' });
  assert.equal(queue.getSnapshot().title, 'First');
  queue.settle(firstId, true);
  queue.settle(firstId, true);
  assert.equal(await first, true);
  assert.equal(queue.getSnapshot().title, 'Second');
  queue.settle(queue.getSnapshot().id, false);
  assert.equal(await second, false);
});

test('mobile button selection is preserved and unsubscribed hosts stop receiving changes', async () => {
  const queue = createDialogQueue();
  let notifications = 0;
  const unsubscribe = queue.subscribe(() => notifications++);
  const result = queue.open({ title: 'Remove meal?' });
  unsubscribe();
  queue.settle(queue.getSnapshot().id, 1);
  assert.equal(await result, 1);
  assert.equal(notifications, 1);
});

test('text-entry cancellation stays distinct from a submitted reason', async () => {
  const queue = createDialogQueue();
  const cancelled = queue.open({ kind: 'prompt' });
  queue.settle(queue.getSnapshot().id, null);
  assert.equal(await cancelled, null);
  const submitted = queue.open({ kind: 'prompt' });
  queue.settle(queue.getSnapshot().id, 'Agent unavailable');
  assert.equal(await submitted, 'Agent unavailable');
});
