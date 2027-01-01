import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf-8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8')) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number; pattern?: string }> }>;
  firestore: Record<string, unknown>;
};

test('firestore.rules enforces Global Safety Net and rules_version 2', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const expectedMatches = [
    'match /remoteSessions/{sessionId}',
    'match /members/{memberId}',
    'match /state/live',
    'match /state/config',
    'match /songs/{songId}',
  ];
  for (const snippet of expectedMatches) {
    assert.ok(rulesText.includes(snippet), `Missing rule block: ${snippet}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 5);
});

test('Dirty Dozen security gates are present across all collections', () => {
  // 1 & 2. Verified user & identity enforcement
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('incoming().ownerId == request.auth.uid'));
  assert.ok(rulesText.includes('data.updatedBy == request.auth.uid'));

  // 3 & 11. Anti-update-gap validation helpers & affectedKeys allowlists
  assert.ok(rulesText.includes('isValidRemoteSession(incoming())'));
  assert.ok(rulesText.includes('isValidSessionMember(incoming(), memberId)'));
  assert.ok(rulesText.includes('isValidLiveState(incoming(), sessionId)'));
  assert.ok(rulesText.includes('isValidSessionConfig(incoming(), sessionId)'));
  assert.ok(rulesText.includes('isValidRemoteSong(incoming(), sessionId, songId)'));
  assert.ok(rulesText.includes('affectedKeys().hasOnly('));

  // 4 & 5. Role escalation guard & collaborator gate
  assert.ok(rulesText.includes("getSession(sessionId).ownerId == request.auth.uid && incoming().role == 'host'"));
  assert.ok(rulesText.includes("getSession(sessionId).allowCollaborators == true && incoming().role == 'controller'"));

  // 6 & 7. Terminal state locking & immutable fields
  assert.ok(rulesText.includes("existing().status != 'closed'"));
  assert.ok(rulesText.includes('incoming().ownerId == existing().ownerId'));
  assert.ok(rulesText.includes('incoming().createdAt == existing().createdAt'));

  // 8. Server timestamp integrity
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));

  // 9. Path ID hardening & bounded lists
  assert.ok(rulesText.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rulesText.includes("id.matches('^[A-Z0-9_\\\\-]+$')"));
  assert.ok(rulesText.includes('isValidBoundedStringList(data.usedFonts, 20)'));
  assert.ok(rulesText.includes('isValidBoundedStringList(data.songOrder, 100)'));

  // 10. Master Gate parent existence & active check
  assert.ok(rulesText.includes('isAuthorizedActiveSession(sessionId)'));

  // 12. Query enforcer (no blanket list)
  assert.ok(rulesText.includes('allow list: if isSignedIn() && existing().ownerId == request.auth.uid;'));
});
