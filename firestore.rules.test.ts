import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  firestore: Record<string, { schema: { $ref: string } }>;
};

describe('Firestore Security Rules — Eight Pillars & Dirty Dozen Verification', () => {
  it('starts with rules_version 2 and default-deny safety net', () => {
    assert.match(rules, /rules_version = '2';/);
    assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  });

  it('enforces email_verified == true on super-admin email check while allowing signed-in email/password members', () => {
    assert.match(rules, /function isVerified\(\) \{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/);
    assert.match(rules, /function isAdmin\(\) \{\s*return isVerified\(\)/);
    assert.match(rules, /function isBrandMember\(brandId\) \{\s*return isSignedIn\(\) && exists\(memberPath\(brandId, request\.auth\.uid\)\);\s*\}/);
  });

  it('enforces PII isolation for user private info and admin-only invites', () => {
    assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
    assert.match(rules, /match \/private\/\{docId\}[\s\S]*allow get: if isValidId\(userId\) && isValidId\(docId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);
    assert.match(rules, /match \/invites\/\{inviteId\}[\s\S]*allow get: if isValidId\(brandId\) && isValidId\(inviteId\) && isBrandAdmin\(brandId\);/);
  });

  it('enforces Master Gate brand membership and financial RBAC isolation', () => {
    assert.match(rules, /function isBrandMember\(brandId\)/);
    assert.match(rules, /match \/invoices\/\{invoiceId\}[\s\S]*allow get: if isValidId\(brandId\) && isValidId\(invoiceId\) && canViewFinancial\(brandId\);/);
    assert.match(rules, /match \/contracts\/\{contractId\}[\s\S]*allow get: if isValidId\(brandId\) && isValidId\(contractId\) && canViewFinancial\(brandId\);/);
    assert.match(rules, /match \/notifications\/\{notificationId\}[\s\S]*existing\(\)\.category != 'financial'/);
  });

  it('prevents shadow fields, ID poisoning, client timestamp forgery, and terminal state tampering', () => {
    assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
    assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
    assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
    assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
    assert.match(rules, /existing\(\)\.status != 'paid'/);
    assert.match(rules, /existing\(\)\.status != 'published'/);
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    const requiredMatches = [
      'match /users/{userId}',
      'match /private/{docId}',
      'match /userBrands/{linkId}',
      'match /brands/{brandId}',
      'match /members/{memberId}',
      'match /invites/{inviteId}',
      'match /projects/{projectId}',
      'match /deliverables/{deliverableId}',
      'match /calendar/{publicationId}',
      'match /conversations/{threadId}',
      'match /messages/{messageId}',
      'match /invoices/{invoiceId}',
      'match /contracts/{contractId}',
      'match /files/{fileId}',
      'match /results/{resultId}',
      'match /notifications/{notificationId}',
    ];
    assert.equal(Object.keys(blueprint.firestore).length, requiredMatches.length);
    for (const clause of requiredMatches) {
      assert.ok(rules.includes(clause), `Missing rules match block: ${clause}`);
    }
  });
});
