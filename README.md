# mailmark-sdk

Official Node.js SDK for the [Mailmark](https://www.mailmark.dev) email API.

[![npm version](https://img.shields.io/npm/v/mailmark-sdk)](https://www.npmjs.com/package/mailmark-sdk)

## Installation

```bash
bun add mailmark-sdk
# or
pnpm add mailmark-sdk
# or
npm install mailmark-sdk
```

## Upgrading

0.4.0 is backwards compatible with 0.2.0 and 0.3.0. No method, option or type was removed or renamed, so existing code keeps working unchanged. It adds:

- [Inbox rules, folders](#inbox-rules--folders) and `unsubscribe()`
- `code`, `recipients` and `requestId` on `MailmarkError`
- `recipients`, `blocked` and `stopped` on the result of `send()`

An error response that is not JSON (from a proxy, for example) now throws a `MailmarkError` with the HTTP status. Earlier versions threw a `SyntaxError`.

## Quick Start

```ts
import { Mailmark } from 'mailmark-sdk';

const client = new Mailmark('dm_live_your_api_key');

await client.send({
  from: 'hello@yourdomain.com',
  to: ['recipient@example.com'],
  subject: 'Hello from Mailmark',
  html: '<h1>Hello!</h1><p>This email was sent via the Mailmark API.</p>',
});
```

## API Key Scopes

Mailmark supports two types of API keys:

| Scope | Access |
|-------|--------|
| **Domain-scoped** | Tied to a single domain. Can use all endpoints (mailboxes, send, emails, folders, rules, contacts, sequences, sender groups, plus the read-only analytics endpoints scoped to that domain). |
| **Org-wide** | Tied to your user account. Can query analytics across all your domains (domain health, warmup, bounces, suppressions, campaign stats). Every other endpoint, including read-only ones such as `listMailboxes`, returns a `403`. |

Both key types use the same `Authorization: Bearer <key>` header.

## API Reference

### `new Mailmark(apiKey, options?)`

| Parameter | Type | Description |
|-----------|------|-------------|
| `apiKey` | `string` | Your API key from the Mailmark Developer dashboard |
| `options.baseUrl` | `string` | Override the API base URL (for self-hosted instances) |

---

### Mailboxes

*Requires a domain-scoped API key.*

#### `client.listMailboxes()`

Returns all mailboxes on the API key's domain.

```ts
const mailboxes = await client.listMailboxes();
// [{ id, address, fullAddress, displayName }, ...]
```

#### `client.createMailbox(options)`

Creates a new mailbox. Pass only the local part of the address -- the domain is appended automatically.

```ts
const mailbox = await client.createMailbox({
  address: 'support',       // becomes support@yourdomain.com
  displayName: 'Support Team',
});
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `address` | `string` | Yes | Local part of the address (e.g. `support`). Letters, digits and `. _ % + -` |
| `displayName` | `string` | No | Optional sender display name |

Throws a `MailmarkError` with status `409` if the mailbox cannot be created, for example because it already exists.

#### `client.deleteMailbox(address)`

Deletes a mailbox and all its emails. Pass either the local part (`"support"`) or the full address (`"support@yourdomain.com"`). Before 0.4.0, only the local part worked.

```ts
await client.deleteMailbox('support');
```

---

### Sender Groups

*Requires a domain-scoped API key.*

Sender groups define which mailboxes send to which recipient lists.

#### `client.listSenderGroups()`

Returns all sender groups on the API key's domain.

```ts
const groups = await client.listSenderGroups();
// [{ id, name, mailboxIds, emails }, ...]
```

#### `client.createSenderGroup(options)`

Creates a new sender group.

```ts
const group = await client.createSenderGroup({
  name: 'Newsletter',
  mailboxes: 'all',                          // or ['hello@yourdomain.com']
  emails: ['alice@example.com', 'bob@example.com'],
});
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | `string` | Yes | Group name |
| `mailboxes` | `string[] \| "all"` | No | Sender mailbox addresses. Defaults to `"all"` |
| `emails` | `string[]` | No | Initial recipient list |

#### `client.updateSenderGroup(id, options)`

Updates a sender group. All fields are optional.

```ts
await client.updateSenderGroup('group_id', {
  name: 'Newsletter v2',
  addEmails: ['carol@example.com'],
  removeEmails: ['bob@example.com'],
});
```

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string` | Rename the group |
| `emails` | `string[]` | Replace the entire recipient list |
| `addEmails` | `string[]` | Add emails to the recipient list |
| `removeEmails` | `string[]` | Remove emails from the recipient list |
| `mailboxes` | `string[] \| "all"` | Replace the sender mailbox list |

#### `client.deleteSenderGroup(id)`

Deletes a sender group by ID.

```ts
await client.deleteSenderGroup('group_id');
```

---

### Emails

*Requires a domain-scoped API key.*

#### `client.listEmails(options?)`

List emails for a mailbox. Defaults to the first mailbox's inbox, 50 results.

```ts
const emails = await client.listEmails({
  mailbox: 'hello@yourdomain.com',
  folder: 'inbox',
  limit: 25,
});
// [{ id, messageId, from, to, subject, snippet, folder, date, read, starred, ... }]
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `mailbox` | `string` | First mailbox | Mailbox to list emails for: full address or local part |
| `folder` | `"inbox" \| "sent" \| "outbox" \| "drafts" \| "trash"` | `"inbox"` | Folder to list |
| `limit` | `number` | `50` | Max results (up to 100) |

For custom folders, `archive` and `blocked`, use [`listFolderEmails`](#clientlistfolderemailsfolderkey-options).

#### `client.getEmail(id)`

Get a single email by ID, including cc, bcc, and s3Key.

```ts
const email = await client.getEmail('EMAIL_ID');
```

#### `client.deleteEmail(id)`

Delete an email. First call moves to trash; second call permanently deletes.

```ts
await client.deleteEmail('EMAIL_ID');
// { moved: "trash" } or { deleted: true }
```

---

### Inbox Rules & Folders

*Requires a domain-scoped API key. Added in 0.4.0.*

Rules sort received mail as it arrives, before it reaches the inbox. They run in priority order and the first enabled rule that matches decides. Mailboxes are given as a local part (`"support"`) or full address.

#### `client.listFolders(mailbox)`

Built-in folders (`inbox`, `archive`, `blocked`, `sent`, `outbox`, `trash`) and custom ones, with counts. A folder's `key` is what emails carry in `folder`.

```ts
const folders = await client.listFolders('support');
// [{ id, key, name, type: "system" | "custom", total }]
```

#### `client.createFolder({ mailbox, name })`, `client.renameFolder(id, name)`, `client.deleteFolder(id)`

```ts
const clients = await client.createFolder({ mailbox: 'support', name: 'Clients' });
await client.renameFolder(clients.id!, 'Key clients');
await client.deleteFolder(clients.id!);
// { deleted: true, rulesDisabled: 1 }
```

- If a folder with that name already exists, `createFolder` returns it with `created: false`.
- `createFolder` and `renameFolder` do not return `total`; use `listFolders` for counts.
- Deleting a folder moves its mail back to the inbox in the background, and turns off any rule that filed into it.
- A mailbox can have up to 100 custom folders. Built-in folder names cannot be used.

#### `client.listFolderEmails(folderKey, options?)`

List any folder by key, including custom folders, `archive` and `blocked`. Without `mailbox` it lists the first mailbox; `limit` defaults to 50, up to 100.

```ts
const mail = await client.listFolderEmails(clients.key, { mailbox: 'support', limit: 25 });
```

#### `client.createRule(options)`

```ts
const rule = await client.createRule({
  mailbox: 'support',
  name: 'Clients',
  match: 'any', // or 'all'
  conditions: {
    fromDomains: ['client.com'],
    // A pasted list works too: commas, semicolons, spaces or newlines.
    fromAddresses: ['ceo@bigco.com, "Jane" <jane@bigco.com>; ops@bigco.com'],
  },
  actions: { moveToFolder: clients.key, markImportant: true },
});
```

| Conditions | Description |
|------------|-------------|
| `fromAddresses` | Sender addresses |
| `fromDomains` | Sender domains (subdomains match too) |
| `subjectContains` | Subject phrases, case-insensitive |
| `toAddresses` | Recipients in To or Cc |

| Actions | Description |
|---------|-------------|
| `moveToFolder` | A custom folder key, or `"archive"` |
| `markRead` | Mark as read |
| `markImportant` | Mark as important |
| `skipInbox` | Keep out of the inbox (Archive unless moved elsewhere) |
| `blockSender` | Send to the Blocked folder |

#### Managing rules

```ts
await client.listRules('support');           // in run order
await client.getRule(rule.id);
await client.updateRule(rule.id, { match: 'all' });
await client.setRuleEnabled(rule.id, false);
await client.reorderRules('support', [rule.id, otherRule.id]);
await client.applyRule(rule.id);              // sort mail already in the inbox
await client.deleteRule(rule.id);             // mail it already filed stays where it is
```

- `updateRule` replaces the whole `conditions` or `actions` object when you pass one.
- `reorderRules` puts any rules you leave out after the ones you list, in their current order.
- `applyRule` returns `{ scanned, matched, continuing }`. On a large inbox the counts cover the first batch only, and `continuing: true` means the rest is being sorted in the background.
- A mailbox can have up to 200 rules.

#### `client.unsubscribe(emailId, options?)`

One-click unsubscribe from a received email's mailing list. Uses only the `List-Unsubscribe` headers: the RFC 8058 one-click POST, or an email to the list's `mailto:` address. Links in the email body are never followed. Throws a `MailmarkError` with status 422 when the email has no usable header or the request to the list failed.

This contacts the sender for real. Calling it again for the same email does not send a second request; the result then has `alreadyUnsubscribed: true`. With `block: true`, the sender's future mail goes to the Blocked folder.

```ts
const result = await client.unsubscribe('EMAIL_ID', { block: true });
// { unsubscribed: true, method: "one-click" | "mailto", blocked: true, sender }
```

---

### Contacts

*Requires a domain-scoped API key.*

#### `client.listContacts()`

Returns all contacts on your account, across all its domains.

```ts
const contacts = await client.listContacts();
// [{ id, email, name }, ...]
```

#### `client.createContact(options)`

Create or update a contact.

```ts
await client.createContact({
  email: 'jane@example.com',
  name: 'Jane Smith',
});
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `email` | `string` | Yes | Contact email address |
| `name` | `string` | Yes | Contact display name |

#### `client.deleteContact(id)`

Delete a contact by ID.

```ts
await client.deleteContact('CONTACT_ID');
```

---

### Sequences

*Requires a domain-scoped API key.*

Sequences are automated multi-step email flows with configurable delays.

#### `client.listSequences()`

Returns all sequences for the domain with enrollment stats.

```ts
const sequences = await client.listSequences();
// [{ id, name, status, steps, mailboxAddress, stats, createdAt }]
```

#### `client.createSequence(options)`

Create a new sequence. The first step must be `send_email`.

```ts
const sequence = await client.createSequence({
  name: 'Welcome Series',
  from: 'hello@yourdomain.com',
  steps: [
    { type: 'send_email', subject: 'Welcome {{firstName}}', html: '<p>Hello!</p>' },
    { type: 'delay', delayMs: 86400000 }, // 1 day
    { type: 'send_email', subject: 'Follow up', html: '<p>Checking in</p>' },
  ],
});
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | `string` | Yes | Sequence name |
| `from` | `string` | Yes | Sender mailbox address |
| `steps` | `SequenceStep[]` | Yes | Array of send_email and delay steps |

The sequence is active as soon as it is created. The returned object has no `stats`; use `listSequences` for those.

#### `client.pauseSequence(id)`

Pause an active sequence.

```ts
await client.pauseSequence('SEQUENCE_ID');
```

#### `client.resumeSequence(id)`

Resume a paused sequence.

```ts
await client.resumeSequence('SEQUENCE_ID');
```

#### `client.deleteSequence(id)`

Cancel a sequence and all active enrollments. The sequence is not removed: it stays in `listSequences` as `completed` and cannot be resumed. `cancelledEnrollments` counts every cancelled enrollment, including earlier ones.

```ts
const result = await client.deleteSequence('SEQUENCE_ID');
// { id, status: "completed", cancelledEnrollments: 42 }
```

#### `client.enrollContacts(sequenceId, options)`

Enroll contacts into an active sequence. Max 100 per request. Contacts already active in the sequence are counted in `skipped`. Throws a `400` if the sequence is paused or completed.

```ts
const result = await client.enrollContacts('SEQUENCE_ID', {
  contacts: [
    { email: 'jane@example.com', mergeFields: { firstName: 'Jane', company: 'Acme' } },
    { email: 'bob@example.com', mergeFields: { firstName: 'Bob' } },
  ],
});
// { enrolled: 2, skipped: 0, enrollmentIds: [...] }
```

---

### Send Email

*Requires a domain-scoped API key.*

#### `client.send(options)`

Sends an email from a mailbox on the API key's domain.

```ts
// Transactional (default) -- one email to all recipients together
await client.send({
  from: 'hello@yourdomain.com',
  to: ['alice@example.com', 'bob@example.com'],
  subject: 'Welcome',
  html: '<p>Hello!</p>',
});

// Campaign -- one individual email per recipient, tracked under a shared batchId
await client.send({
  from: 'hello@yourdomain.com',
  to: ['alice@example.com', 'bob@example.com'],
  subject: 'Our newsletter',
  html: '<p>This month in Mailmark...</p>',
  type: 'campaign',
});

// Scheduled -- send at a future time (Unix ms timestamp)
await client.send({
  from: 'hello@yourdomain.com',
  to: 'alice@example.com',
  subject: 'Reminder',
  text: 'Just a reminder!',
  scheduledAt: Date.now() + 60 * 60 * 1000, // 1 hour from now
});
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `from` | `string` | Yes | Sender address -- must be an existing mailbox on the domain |
| `to` | `string \| string[]` | Yes | One or more recipient addresses |
| `subject` | `string` | Yes | Email subject line |
| `html` | `string` | One of | HTML email body |
| `text` | `string` | One of | Plain-text body (used when `html` is not provided) |
| `type` | `"transactional" \| "campaign"` | No | How to send. See below for what leaving it out means |
| `scheduledAt` | `number` | No | Future Unix ms timestamp to schedule the send |

**Choosing a `type`:**

| `type` | Sends | People who unsubscribed |
|--------|-------|-------------------------|
| Left out | One email to all recipients | Not sent to |
| `"transactional"` | One email to all recipients | **Sent to.** Use it only for email the person needs, such as a password reset or a receipt |
| `"campaign"` | One email per recipient, with an unsubscribe footer | Not sent to |

Addresses that hard bounced, reported spam or are on your suppression list are refused for every type.

**Returns** `Promise<SendEmailResult>`:

| Field | Description |
|-------|-------------|
| `messageId` | Present for transactional sends |
| `messageIds` | Present for campaign sends (one per recipient) |
| `batchId` | Present for campaign sends |
| `status` | `"queued"` or `"scheduled"` |
| `recipients` | Present when some recipients were refused and the email went to the rest: `{ address, reason, code, message }` for each one it did not go to. Immediate sends only |
| `blocked` | An earlier form of `recipients`: `{ email, reason, message }`. For scheduled campaigns, this is the field that lists refused recipients |
| `stopped` | Present when a campaign ran out of quota part way: `{ code, message, notSent }`, where `notSent` lists the recipients it did not reach |

Scheduled emails are checked again when they are due, so a recipient accepted now can still be refused then.

---

### Domain Health

*Works with both domain-scoped and org-wide API keys.*

#### `client.getDomainHealth(domain?)`

Get SPF/DKIM/DMARC status, blacklist checks, bounce rate, and reputation score.

```ts
// Domain-scoped key -- returns a single object
const health = await client.getDomainHealth();

// Org-wide key -- returns an array of all domains
const allHealth = await client.getDomainHealth();

// Org-wide key -- filter to a specific domain (still returns an array)
const filtered = await client.getDomainHealth('yourdomain.com');
```

Domain-scoped keys always get their own domain; the `domain` argument is ignored.

**Response shape:**

```ts
{
  domain: string;
  checkedAt: number;        // Unix ms timestamp of last check
  overallScore: number;     // 0-100
  reputationStatus: "healthy" | "warning" | "critical";
  spf: { valid: boolean };
  dkim: { valid: boolean };
  dmarc: { valid: boolean };
  blacklisted: boolean;
  blacklistEntries: string[];  // e.g. ["zen.spamhaus.org"]
  blacklistChecked?: string[]; // the blacklists that were checked
  bounceRate: number;       // percentage
  complaintRate: number;    // percentage
}
```

**Before the first health check has run**, a domain-scoped key gets only `{ domain, checkedAt: null, message }`, without `spf`, `dkim` or the other fields. An org-wide key gets every field, with `null` values. Check `checkedAt` before reading the rest.

---

### Warmup Status

*Works with both domain-scoped and org-wide API keys.*

#### `client.getWarmupStatus(mailbox?)`

Get warmup status for mailboxes -- ramp day, daily limits, health score, inbox placement rate.

```ts
// All mailboxes on the domain (or all domains for org-wide keys)
const warmups = await client.getWarmupStatus();

// Filter to a specific mailbox (full address)
const status = await client.getWarmupStatus('hello@yourdomain.com');
```

**Response shape (array):**

```ts
{
  mailbox: string;
  status: "active" | "paused";
  speed: "slow" | "normal" | "fast";
  currentDay: number;
  dailyLimit: number;
  sentToday: number;
  receivedToday: number;
  healthScore: number;   // 0-100
  inboxRate: number;     // 0-100 percentage
  startedAt: number;
  lastActivityAt: number | null;
}
```

---

### Bounce Stats

*Works with both domain-scoped and org-wide API keys.*

#### `client.getBounceStats(options?)`

Get bounce and complaint rates over a configurable lookback window.

```ts
// Last 30 days (default)
const stats = await client.getBounceStats();

// Last 7 days
const weekStats = await client.getBounceStats({ days: 7 });

// Org-wide key -- filter to a specific domain
const domainStats = await client.getBounceStats({ domain: 'yourdomain.com', days: 14 });
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `days` | `number` | `30` | Lookback window (1-90 days) |
| `domain` | `string` | -- | Filter to a domain (org-wide keys only) |

**Response shape:**

```ts
{
  domain: string;
  period: { days: number; from: number; to: number };
  totalSent: number;
  delivered: number;
  bounced: number;        // soft bounces (temporary)
  failed: number;         // hard bounces (permanent)
  complained?: number;    // reported as spam
  bounceRate: number;     // percentage: (bounced + failed) / totalSent
  complaintRate: number;  // percentage: complained / totalSent
}
```

Org-wide keys get an array with one entry per domain, even when filtered with `domain`.

---

### Suppression List

*Works with both domain-scoped and org-wide API keys.*

#### `client.getSuppressions(options?)`

Get the people who unsubscribed from your domain, newest first. Addresses suppressed for a hard bounce or spam complaint are not in this list.

```ts
// First page
const page1 = await client.getSuppressions({ limit: 50 });

// Next page (cursor-based). Org-wide keys get an array with one list per domain instead.
if (!Array.isArray(page1) && page1.hasMore) {
  const lastItem = page1.items[page1.items.length - 1];
  const page2 = await client.getSuppressions({
    limit: 50,
    after: lastItem.unsubscribedAt,
  });
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | `number` | `100` | Items per page (1-500) |
| `after` | `number` | -- | Cursor: `unsubscribedAt` timestamp for pagination |

**Response shape:**

```ts
{
  domain: string;
  total: number;
  items: [{
    email: string;
    unsubscribedAt: number;
    source: "one-click" | "link" | "manual";
  }];
  hasMore: boolean;
}
```

---

### Campaign Stats

*Works with both domain-scoped and org-wide API keys.*

#### `client.getCampaignStats(options?)`

Get stats for sequences (multi-step campaigns) and batch sends (one-off campaigns).

```ts
// All campaign stats
const stats = await client.getCampaignStats();

// Sequences only
const seqStats = await client.getCampaignStats({ type: 'sequence' });

// Batch sends only
const batchStats = await client.getCampaignStats({ type: 'batch' });

// Specific sequence
const oneSeq = await client.getCampaignStats({ type: 'sequence', sequenceId: 'SEQUENCE_ID' });

// Specific batch
const oneBatch = await client.getCampaignStats({ type: 'batch', batchId: 'batch-1715300000000' });
```

Pass `type` along with an ID. `sequenceId` only filters `sequences` and `batchId` only filters `batches`, so without `type` the other list still comes back in full.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `type` | `"sequence" \| "batch" \| "all"` | `"all"` | Filter by campaign type |
| `sequenceId` | `string` | -- | Filter to a specific sequence |
| `batchId` | `string` | -- | Filter to a specific batch |

**Response shape:**

```ts
{
  sequences?: [{
    id: string;
    name: string;
    status: "active" | "paused" | "completed";
    stats: {
      total: number;
      active: number;
      completed: number;
      replied: number;
      bounced: number;
      cancelled: number;
      replyRate: number;   // percentage
      bounceRate: number;  // percentage
    };
  }];
  batches?: [{
    batchId: string;
    sentAt: number;
    stats: {
      total: number;
      delivered: number;
      bounced: number;
      failed: number;
      opened: number;
      clicked: number;
      replied: number;
      openRate: number;    // percentage
      clickRate: number;   // percentage
      replyRate: number;   // percentage
      bounceRate: number;  // percentage, soft bounces only (hard bounces are in `failed`)
    };
  }];
  batchWindow?: {          // only when older batches were left out
    applied: boolean;
    days: number;
    from: number;
    note: string;
  };
}
```

On a domain with a lot of sent mail, `batches` covers recent batches only and `batchWindow` says how far back it goes. Older batches can still be fetched with `batchId`. If there is too much mail even for that, the call throws a `400`.

---

## Error Handling

All API errors throw a `MailmarkError` with:

- `.message` -- human-readable error description
- `.status` -- HTTP status code
- `.response` -- parsed response body
- `.code` -- machine-readable code, such as `recipient_invalid`, `unauthorized` or `not_found`
- `.recipients` -- for recipient errors, each failed address with its reason
- `.requestId` -- for a server fault (500), the ID to give support, when there is one

Missing or invalid arguments, such as `send()` without a `subject`, throw a plain `Error` before any request is made.

```ts
import { Mailmark, MailmarkError } from 'mailmark-sdk';

try {
  await client.send({ ... });
} catch (err) {
  if (err instanceof MailmarkError) {
    console.error(err.status, err.message);
  }
}
```

Org-wide keys that attempt to call domain-scoped endpoints (e.g. `send`, `listMailboxes`) will receive a `403` error.

### Recipient errors

When nothing is sent because of its recipients, `send()` throws a `MailmarkError` with status `422`:

| `code` | Meaning | Retry? |
|--------|---------|--------|
| `recipient_invalid` | No mailbox exists at the address, it is a disposable address, or it is not an address | No: fix the address |
| `recipient_suppressed` | It hard bounced, reported spam, is on your suppression list, or unsubscribed (unless you pass `type: "transactional"`) | No |
| `recipient_unverified` | Verification did not complete, your verification limit is used up, or your policy blocks unconfirmed addresses | In a minute, if `reason` is `awaiting_verification` or `verifier_unavailable`. Otherwise no |
| `recipient_blocked` | An account limit, such as the plan's contact limit | No |

```ts
try {
  await client.send({ from: 'hello@yourdomain.com', to: 'typo@example.com', subject: 'Hi', text: 'Hi' });
} catch (err) {
  if (err instanceof MailmarkError && err.code?.startsWith('recipient_')) {
    console.error(err.message);
    // "No mailbox exists for typo@example.com. Check the address for typos. Nothing was sent."
    for (const r of err.recipients ?? []) console.error(r.address, r.reason);
  }
}
```

With several recipients, refused addresses are dropped and the email goes to the rest; the result's `recipients` names the dropped ones. If a recipient of a transactional send is still being verified, nothing is sent.

Other refusals of an immediate send: `429` `monthly_limit_reached` or `warming_limit_reached`, `503` `sending_paused`, `403` `sending_suspended`. With `scheduledAt`, a used-up monthly limit or paused sending is reported as a `500` instead.

Any other `500` is a fault on Mailmark's side.

---

## cURL Reference

```bash
# List mailboxes (domain-scoped key)
curl https://api.mailmark.dev/v1/mailboxes \
  -H "Authorization: Bearer dm_live_your_key"

# Send email (domain-scoped key)
curl -X POST https://api.mailmark.dev/v1/send \
  -H "Authorization: Bearer dm_live_your_key" \
  -H "Content-Type: application/json" \
  -d '{"from":"hello@yourdomain.com","to":["recipient@example.com"],"subject":"Hello","html":"<p>Hello!</p>"}'

# List emails (domain-scoped key)
curl "https://api.mailmark.dev/v1/emails?mailbox=hello@yourdomain.com&folder=inbox&limit=25" \
  -H "Authorization: Bearer dm_live_your_key"

# Domain health (either key type)
curl https://api.mailmark.dev/v1/domain-health \
  -H "Authorization: Bearer dm_live_your_key"

# Warmup status (either key type)
curl https://api.mailmark.dev/v1/warmup \
  -H "Authorization: Bearer dm_live_your_key"

# Bounce stats -- last 7 days (either key type)
curl "https://api.mailmark.dev/v1/bounces?days=7" \
  -H "Authorization: Bearer dm_live_your_key"

# Suppression list -- paginated (either key type)
curl "https://api.mailmark.dev/v1/suppressions?limit=50" \
  -H "Authorization: Bearer dm_live_your_key"

# Campaign stats -- all (either key type)
curl https://api.mailmark.dev/v1/campaign-stats \
  -H "Authorization: Bearer dm_live_your_key"

# Campaign stats -- sequences only
curl "https://api.mailmark.dev/v1/campaign-stats?type=sequence" \
  -H "Authorization: Bearer dm_live_your_key"

# Campaign stats -- specific batch
curl "https://api.mailmark.dev/v1/campaign-stats?type=batch&batchId=batch-1715300000000" \
  -H "Authorization: Bearer dm_live_your_key"
```

## License

MIT
