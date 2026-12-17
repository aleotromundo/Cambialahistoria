import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { OutboundLink } from '../launch/links.ts';
import { inviteFor, isInviteCall, shownHref } from './chat-invite.ts';

const LINKS: readonly OutboundLink[] = [
  { id: 'discord', label: 'Discord', href: 'https://discord.gg/abc' },
  { id: 'github', label: 'GitHub', href: 'https://github.com/x/y' },
];

void test('only a line that is exactly the command calls for the invite', (): void => {
  assert.equal(isInviteCall('!discord'), true);
  assert.equal(isInviteCall('  !Discord '), true);
  assert.equal(isInviteCall('join !discord'), false);
  assert.equal(isInviteCall('!discord now'), false);
  assert.equal(isInviteCall('discord'), false);
});

void test('the invite comes from the link set and never from what a player wrote', (): void => {
  assert.deepEqual(inviteFor('!discord', LINKS), LINKS[0]);
  assert.equal(inviteFor('https://discord.gg/evil', LINKS), null);
  assert.equal(inviteFor('!discord', LINKS.slice(1)), null);
  assert.equal(inviteFor('!discord', []), null);
});

void test('the invite is shown without its scheme', (): void => {
  assert.equal(shownHref('https://discord.gg/XTRePF4HJs'), 'discord.gg/XTRePF4HJs');
  assert.equal(shownHref('https://example.com/'), 'example.com');
  assert.equal(shownHref('not a url'), 'not a url');
});
