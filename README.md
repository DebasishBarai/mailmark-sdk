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
| **Domain-scoped** | Tied to a single domain. Can use all endpoints (mailboxes, send, emails, contacts, sequences, sender groups, plus the read-only analytics endpoints scoped to that domain). |
| **Org-wide** | Tied to your user account. Can query analytics across all your domains (domain health, warmup, bounces, suppressions, campaign stats). Cannot use domain-specific mutation endpoints (send, create mailbox, etc.). |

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
| `address` | `string` | Yes | Local part of the address (e.g. `support`) |
| `displayName` | `string` | No | Optional sender display name |

#### `client.deleteMailbox(address)`

Deletes a mailbox and all its emails. Pass either the local part (`"support"`) or the full address (`"support@yourdomain.com"`).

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
| `mailbox` | `string` | First mailbox | Mailbox address to list emails for |
| `folder` | `"inbox" \| "sent" \| "outbox" \| "drafts" \| "trash"` | `"inbox"` | Folder to list |
| `limit` | `number` | `50` | Max results (up to 100) |

#### `client.getEmail(id)`

Get a single email by ID, including cc, bcc, and s3Key.

```ts
const email = await client.getEmail('emails:abc123');
```

#### `client.deleteEmail(id)`

Delete an email. First call moves to trash; second call permanently deletes.

```ts
await client.deleteEmail('emails:abc123');
// { moved: "trash" } or { deleted: true }
```

---

### Inbox Rules & Folders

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
await client.deleteFolder(clients.id!); // its mail returns to the inbox
```

#### `client.listFolderEmails(folderKey, options?)`

List any folder by key, including custom folders, `archive` and `blocked`.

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
await client.deleteRule(rule.id);
```

#### `client.unsubscribe(emailId, options?)`

One-click unsubscribe from a received email's mailing list. Uses only the `List-Unsubscribe` headers: the RFC 8058 one-click POST, or an email to the list's `mailto:` address. Links in the email body are never followed. Throws a `MailmarkError` with status 422 when the email has no usable header.

```ts
const result = await client.unsubscribe('EMAIL_ID', { block: true });
// { unsubscribed: true, method: "one-click" | "mailto", blocked: true, sender }
```

---

### Contacts

*Requires a domain-scoped API key.*

#### `client.listContacts()`

Returns all contacts for the authenticated user.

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
await client.deleteContact('contacts:abc123');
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

#### `client.pauseSequence(id)`

Pause an active sequence.

```ts
await client.pauseSequence('sequences:abc123');
```

#### `client.resumeSequence(id)`

Resume a paused sequence.

```ts
await client.resumeSequence('sequences:abc123');
```

#### `client.deleteSequence(id)`

Cancel a sequence and all active enrollments.

```ts
const result = await client.deleteSequence('sequences:abc123');
// { id, status: "completed", cancelledEnrollments: 42 }
```

#### `client.enrollContacts(sequenceId, options)`

Enroll contacts into a sequence. Max 100 per request.

```ts
const result = await client.enrollContacts('sequences:abc123', {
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
| `type` | `"transactional" \| "campaign"` | No | Defaults to `"transactional"` |
| `scheduledAt` | `number` | No | Future Unix ms timestamp to schedule the send |

**Returns** `Promise<SendEmailResult>`:

| Field | Description |
|-------|-------------|
| `messageId` | Present for transactional sends |
| `messageIds` | Present for campaign sends (one per recipient) |
| `batchId` | Present for campaign sends |
| `status` | `"queued"` or `"scheduled"` |
| `recipients` | Present when some recipients were refused and the email went to the rest: `{ address, reason, code, message }` for each one it did not go to |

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

// Org-wide key -- filter to a specific domain
const filtered = await client.getDomainHealth('yourdomain.com');
```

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
  bounceRate: number;       // percentage
  complaintRate: number;    // percentage
}
```

---

### Warmup Status

*Works with both domain-scoped and org-wide API keys.*

#### `client.getWarmupStatus(mailbox?)`

Get warmup status for mailboxes -- ramp day, daily limits, health score, inbox placement rate.

```ts
// All mailboxes on the domain (or all domains for org-wide keys)
const warmups = await client.getWarmupStatus();

// Filter to a specific mailbox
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
  bounced: number;
  failed: number;
  bounceRate: number;     // percentage
  complaintRate: number;  // percentage
}
```

---

### Suppression List

*Works with both domain-scoped and org-wide API keys.*

#### `client.getSuppressions(options?)`

Get the unsubscribe/suppression list with pagination.

```ts
// First page
const page1 = await client.getSuppressions({ limit: 50 });

// Next page (cursor-based)
if (page1.hasMore) {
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
const oneSeq = await client.getCampaignStats({ sequenceId: 'sequences:abc123' });

// Specific batch
const oneBatch = await client.getCampaignStats({ batchId: 'batch-1715300000000' });
```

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
      bounceRate: number;  // percentage
    };
  }];
}
```

---

## Error Handling

All API errors throw a `MailmarkError` with:

- `.message` -- human-readable error description
- `.status` -- HTTP status code
- `.response` -- parsed response body

- `.code` - machine-readable code, such as `recipient_invalid` or `monthly_limit_reached`
- `.recipients` - for recipient errors, each failed address with its reason
- `.requestId` - for a server fault (500), the ID to give support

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

Org-wide keys that attempt to call domain-scoped endpoints (e.g. `send`, `createMailbox`) will receive a `403` error.

### Recipient errors

When nothing is sent because of its recipients, `send()` throws a `MailmarkError` with status `422`:

| `code` | Meaning | Retry? |
|--------|---------|--------|
| `recipient_invalid` | No mailbox exists at the address, it is a disposable address, or it is not an address | No: fix the address |
| `recipient_suppressed` | It hard bounced, reported spam, is on your suppression list, or unsubscribed | No |
| `recipient_unverified` | Verification did not complete, or your policy blocks unconfirmed addresses | Yes, in a minute |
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

Other refusals: `429` `monthly_limit_reached` or `warming_limit_reached`, `503` `sending_paused`, `403` `sending_suspended`. A `500` is a fault on Mailmark's side and carries `.requestId`.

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
