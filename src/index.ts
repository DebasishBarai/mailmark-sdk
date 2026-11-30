// ─── Types ────────────────────────────────────────────────────────────────────

export interface Mailbox {
  id: string;
  address: string;
  fullAddress: string;
  displayName: string | null;
}

export interface SenderGroup {
  id: string;
  name: string;
  mailboxIds: string[];
  emails: string[];
}

export interface SendEmailOptions {
  /** Sender address — must be an existing mailbox on the API key's domain. */
  from: string;
  /** One or more recipient addresses. */
  to: string | string[];
  /** Email subject line. */
  subject: string;
  /** HTML body. Either html or text (or both) is required. */
  html?: string;
  /** Plain-text body. Used when html is not provided. */
  text?: string;
  /**
   * "transactional" (default) — sends one email to all recipients.
   * "campaign" — sends a separate individual email to each recipient,
   * tracked under a shared batchId.
   */
  type?: "transactional" | "campaign";
  /**
   * Schedule the email for a future time.
   * Unix millisecond timestamp (e.g. Date.now() + 60_000).
   * Must be in the future.
   */
  scheduledAt?: number;
}

export interface SendEmailResult {
  /** Present for transactional sends. */
  messageId?: string;
  /** Present for campaign sends (one per recipient). */
  messageIds?: string[];
  /** Present for campaign sends. */
  batchId?: string;
  status: "queued" | "scheduled";
}

export interface CreateMailboxOptions {
  address: string;
  displayName?: string;
}

export interface CreateSenderGroupOptions {
  name: string;
  /**
   * Mailbox addresses to include as senders.
   * Pass "all" to include every mailbox on the domain (default).
   */
  mailboxes?: string[] | "all";
  /** Initial recipient email list. */
  emails?: string[];
}

export interface UpdateSenderGroupOptions {
  name?: string;
  /** Replace the entire recipient list. */
  emails?: string[];
  /** Add emails to the recipient list (merged with existing). */
  addEmails?: string[];
  /** Remove emails from the recipient list. */
  removeEmails?: string[];
  /**
   * Replace the sender mailbox list.
   * Pass "all" to include every mailbox on the domain.
   */
  mailboxes?: string[] | "all";
}

export interface Email {
  id: string;
  messageId: string;
  from: string;
  to: string[];
  subject: string;
  snippet: string;
  folder: string;
  date: number;
  read: boolean;
  starred: boolean;
  hasAttachments: boolean;
  deliveryStatus: "pending" | "delivered" | "failed" | "bounced" | null;
  openedAt: number | null;
  batchId: string | null;
}

export interface EmailDetail extends Email {
  cc: string[] | null;
  bcc: string[] | null;
  s3Key: string;
}

export interface ListEmailsOptions {
  mailbox?: string;
  folder?: "inbox" | "sent" | "outbox" | "drafts" | "trash";
  limit?: number;
}

export interface Contact {
  id: string;
  email: string;
  name: string;
}

export interface CreateContactOptions {
  email: string;
  name: string;
}

export type SequenceStep = {
  type: "send_email";
  subject: string;
  html: string;
} | {
  type: "delay";
  delayMs: number;
}

export interface SequenceStats {
  total: number;
  active: number;
  completed: number;
  replied: number;
  bounced: number;
  cancelled: number;
}

export interface Sequence {
  id: string;
  name: string;
  status: "active" | "paused" | "completed";
  steps: SequenceStep[];
  mailboxAddress: string | null;
  stats: SequenceStats;
  createdAt: number;
}

export interface CreateSequenceOptions {
  name: string;
  from: string;
  steps: SequenceStep[];
}

export interface EnrollContactsOptions {
  contacts: Array<{
    email: string;
    mergeFields?: Record<string, string>;
  }>;
}

export interface EnrollResult {
  enrolled: number;
  skipped: number;
  enrollmentIds: string[];
}

// ─── Inbox rules & folders ────────────────────────────────────────────────────

export interface Folder {
  /** Custom folders only; null for built-in ones. */
  id: string | null;
  /** What emails carry in `folder`: "inbox", "archive", "blocked", "custom-<id>", ... */
  key: string;
  name: string;
  type: "system" | "custom";
  /** Messages in the folder. */
  total: number;
}

export interface CreateFolderOptions {
  /** Local part ("support") or full address of the mailbox. */
  mailbox: string;
  name: string;
}

export interface RuleConditions {
  /** Sender addresses. An entry may be a whole pasted list ("a@x.com, Name <b@x.com>; c@x.com"). */
  fromAddresses?: string[];
  /** Sender domains ("client.com" or "@client.com"). Subdomains match too. */
  fromDomains?: string[];
  /** Phrases; the subject must contain one (case-insensitive). */
  subjectContains?: string[];
  /** Recipient addresses in To or Cc, e.g. another mailbox on the domain. */
  toAddresses?: string[];
}

export interface RuleActions {
  /** A custom folder key from listFolders(), or "archive". */
  moveToFolder?: string;
  markRead?: boolean;
  markImportant?: boolean;
  /** Keep it out of the inbox; without moveToFolder it goes to Archive. */
  skipInbox?: boolean;
  /** Send this sender's mail to the Blocked folder. */
  blockSender?: boolean;
}

export interface InboxRule {
  id: string;
  mailboxId: string;
  name: string;
  enabled: boolean;
  /** Lower runs first. The first enabled rule that matches decides. */
  priority: number;
  match: "any" | "all";
  conditions: RuleConditions;
  actions: RuleActions;
  summary: string | null;
  /** The rule blockSender / unsubscribe-and-block add addresses to. */
  blocklist: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CreateRuleOptions {
  /** Local part ("support") or full address of the mailbox. */
  mailbox: string;
  name?: string;
  enabled?: boolean;
  /** "any" (default): one condition is enough. "all": every condition given must match. */
  match?: "any" | "all";
  /** Run before every other rule ("top") or after them ("bottom", default). */
  position?: "top" | "bottom";
  conditions: RuleConditions;
  actions: RuleActions;
}

export interface UpdateRuleOptions {
  name?: string;
  enabled?: boolean;
  match?: "any" | "all";
  priority?: number;
  /** Replaces the whole condition set. */
  conditions?: RuleConditions;
  /** Replaces the whole action set. */
  actions?: RuleActions;
}

export interface ApplyRuleResult {
  scanned: number;
  matched: number;
  /** True when the rest of the inbox is still being sorted in the background. */
  continuing: boolean;
}

export interface UnsubscribeOptions {
  /** Also send the sender's future mail to the Blocked folder. */
  block?: boolean;
}

export interface UnsubscribeResult {
  unsubscribed: true;
  method: "one-click" | "mailto";
  blocked: boolean;
  sender: string;
  mailtoAddress?: string | null;
}

export interface MailmarkOptions {
  /** Override the default API base URL. Useful for self-hosted instances. */
  baseUrl?: string;
}

// ─── Error ────────────────────────────────────────────────────────────────────

export class MailmarkError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly response: unknown
  ) {
    super(message);
    this.name = "MailmarkError";
  }
}

// ─── Client ───────────────────────────────────────────────────────────────────

const DEFAULT_BASE_URL = "https://api.mailmark.dev";

export class Mailmark {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, options: MailmarkOptions = {}) {
    if (!apiKey) throw new Error("Mailmark API key is required");
    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const data = (await res.json()) as Record<string, unknown>;

    if (!res.ok) {
      throw new MailmarkError(
        (data.error as string) ?? `Request failed with status ${res.status}`,
        res.status,
        data
      );
    }

    return data as unknown as T;
  }

  // ── Mailboxes ──────────────────────────────────────────────────────────────

  /** List all mailboxes on the API key's domain. */
  listMailboxes(): Promise<Mailbox[]> {
    return this.request("GET", "/v1/mailboxes");
  }

  /**
   * Create a new mailbox on the API key's domain.
   * The domain suffix is appended automatically.
   */
  createMailbox(options: CreateMailboxOptions): Promise<Mailbox> {
    if (!options.address) throw new Error('"address" is required');
    return this.request("POST", "/v1/mailboxes", options);
  }

  /**
   * Delete a mailbox and all its emails.
   * Pass either the local part ("hello") or the full address ("hello@domain.com").
   */
  async deleteMailbox(address: string): Promise<void> {
    await this.request("DELETE", `/v1/mailboxes/${encodeURIComponent(address)}`);
  }

  // ── Sender Groups ──────────────────────────────────────────────────────────

  /** List all sender groups for the API key's domain. */
  listSenderGroups(): Promise<SenderGroup[]> {
    return this.request("GET", "/v1/sender-groups");
  }

  /**
   * Create a sender group.
   * Groups define which mailboxes send and which recipient emails they target.
   */
  createSenderGroup(options: CreateSenderGroupOptions): Promise<SenderGroup> {
    if (!options.name) throw new Error('"name" is required');
    return this.request("POST", "/v1/sender-groups", {
      name: options.name,
      mailboxes: options.mailboxes ?? "all",
      emails: options.emails ?? [],
    });
  }

  /**
   * Update a sender group. All fields are optional.
   * Use addEmails / removeEmails for incremental changes to the recipient list,
   * or emails to replace the entire list at once.
   */
  updateSenderGroup(id: string, options: UpdateSenderGroupOptions): Promise<SenderGroup> {
    if (!id) throw new Error('"id" is required');
    return this.request("PATCH", `/v1/sender-groups/${encodeURIComponent(id)}`, options);
  }

  /** Delete a sender group by ID. */
  async deleteSenderGroup(id: string): Promise<void> {
    await this.request("DELETE", `/v1/sender-groups/${encodeURIComponent(id)}`);
  }

  // ── Emails ─────────────────────────────────────────────────────────────────

  /** List emails for a mailbox. Defaults to inbox, 50 results. */
  listEmails(options: ListEmailsOptions = {}): Promise<Email[]> {
    const params = new URLSearchParams();
    if (options.mailbox) params.set("mailbox", options.mailbox);
    if (options.folder) params.set("folder", options.folder);
    if (options.limit) params.set("limit", String(options.limit));
    const qs = params.toString();
    return this.request("GET", `/v1/emails${qs ? `?${qs}` : ""}`);
  }

  /** Get a single email by ID. */
  getEmail(id: string): Promise<EmailDetail> {
    return this.request("GET", `/v1/emails/${encodeURIComponent(id)}`);
  }

  /**
   * Delete an email. Moves to trash on first call;
   * permanently deletes if already in trash.
   */
  async deleteEmail(id: string): Promise<{ deleted?: boolean; moved?: string }> {
    return this.request("DELETE", `/v1/emails/${encodeURIComponent(id)}`);
  }

  // ── Inbox rules & folders ────────────────────────────────────────────────

  /** List a mailbox's folders (built-in and custom) with message counts. */
  listFolders(mailbox: string): Promise<Folder[]> {
    if (!mailbox) throw new Error('"mailbox" is required');
    return this.request("GET", `/v1/folders?mailbox=${encodeURIComponent(mailbox)}`);
  }

  /** Create a custom folder. Returns the existing one if the name is taken. */
  createFolder(options: CreateFolderOptions): Promise<Folder & { created?: boolean }> {
    if (!options.mailbox) throw new Error('"mailbox" is required');
    if (!options.name) throw new Error('"name" is required');
    return this.request("POST", "/v1/folders", options);
  }

  /** Rename a custom folder. */
  renameFolder(id: string, name: string): Promise<Folder> {
    if (!id) throw new Error('"id" is required');
    if (!name) throw new Error('"name" is required');
    return this.request("PATCH", `/v1/folders/${encodeURIComponent(id)}`, { name });
  }

  /** Delete a custom folder. Its mail returns to the inbox; rules that filed into it are switched off. */
  deleteFolder(id: string): Promise<{ deleted: true; rulesDisabled: number }> {
    if (!id) throw new Error('"id" is required');
    return this.request("DELETE", `/v1/folders/${encodeURIComponent(id)}`);
  }

  /** List emails in any folder by key, including custom folders ("custom-<id>"), archive and blocked. */
  listFolderEmails(folder: string, options: { mailbox?: string; limit?: number } = {}): Promise<Email[]> {
    if (!folder) throw new Error('"folder" is required');
    const params = new URLSearchParams({ folder });
    if (options.mailbox) params.set("mailbox", options.mailbox);
    if (options.limit) params.set("limit", String(options.limit));
    return this.request("GET", `/v1/emails?${params.toString()}`);
  }

  /** List a mailbox's inbox rules in the order they run. */
  listRules(mailbox: string): Promise<InboxRule[]> {
    if (!mailbox) throw new Error('"mailbox" is required');
    return this.request("GET", `/v1/rules?mailbox=${encodeURIComponent(mailbox)}`);
  }

  /** Get one inbox rule. */
  getRule(id: string): Promise<InboxRule> {
    if (!id) throw new Error('"id" is required');
    return this.request("GET", `/v1/rules/${encodeURIComponent(id)}`);
  }

  /** Create an inbox rule. It runs on new mail as it arrives. */
  createRule(options: CreateRuleOptions): Promise<InboxRule> {
    if (!options.mailbox) throw new Error('"mailbox" is required');
    if (!options.conditions) throw new Error('"conditions" is required');
    if (!options.actions) throw new Error('"actions" is required');
    return this.request("POST", "/v1/rules", options);
  }

  /** Update an inbox rule. Every field is optional. */
  updateRule(id: string, options: UpdateRuleOptions): Promise<InboxRule> {
    if (!id) throw new Error('"id" is required');
    return this.request("PATCH", `/v1/rules/${encodeURIComponent(id)}`, options);
  }

  /** Turn a rule on or off. */
  setRuleEnabled(id: string, enabled: boolean): Promise<InboxRule> {
    return this.updateRule(id, { enabled });
  }

  /** Delete an inbox rule. Mail it already filed stays where it is. */
  async deleteRule(id: string): Promise<void> {
    if (!id) throw new Error('"id" is required');
    await this.request("DELETE", `/v1/rules/${encodeURIComponent(id)}`);
  }

  /** Set the order rules run in (first runs first). Rules left out keep their order after these. */
  reorderRules(mailbox: string, ruleIds: string[]): Promise<InboxRule[]> {
    if (!mailbox) throw new Error('"mailbox" is required');
    if (!ruleIds || ruleIds.length === 0) throw new Error('"ruleIds" must be a non-empty array');
    return this.request("POST", "/v1/rules/reorder", { mailbox, ruleIds });
  }

  /** Run a rule over the mail already in the inbox. */
  applyRule(id: string): Promise<ApplyRuleResult> {
    if (!id) throw new Error('"id" is required');
    return this.request("POST", `/v1/rules/${encodeURIComponent(id)}/apply`);
  }

  /**
   * Unsubscribe from the mailing list a received email came from.
   * Uses only the List-Unsubscribe headers (RFC 8058 one-click, or mailto);
   * links in the email body are never followed.
   */
  unsubscribe(emailId: string, options: UnsubscribeOptions = {}): Promise<UnsubscribeResult> {
    if (!emailId) throw new Error('"emailId" is required');
    return this.request("POST", `/v1/emails/${encodeURIComponent(emailId)}/unsubscribe`, { block: options.block ?? false });
  }

  // ── Contacts ──────────────────────────────────────────────────────────────

  /** List all contacts for the authenticated user. */
  listContacts(): Promise<Contact[]> {
    return this.request("GET", "/v1/contacts");
  }

  /** Create or update a contact. */
  createContact(options: CreateContactOptions): Promise<{ email: string; name: string }> {
    if (!options.email) throw new Error('"email" is required');
    if (!options.name) throw new Error('"name" is required');
    return this.request("POST", "/v1/contacts", options);
  }

  /** Delete a contact by ID. */
  async deleteContact(id: string): Promise<void> {
    await this.request("DELETE", `/v1/contacts/${encodeURIComponent(id)}`);
  }

  // ── Sequences ────────────────────────────────────────────────────��────────

  /** List all sequences for the domain. */
  listSequences(): Promise<Sequence[]> {
    return this.request("GET", "/v1/sequences");
  }

  /** Create a new sequence. */
  createSequence(options: CreateSequenceOptions): Promise<Sequence> {
    if (!options.name) throw new Error('"name" is required');
    if (!options.from) throw new Error('"from" is required');
    if (!options.steps || options.steps.length === 0)
      throw new Error('"steps" must be a non-empty array');
    return this.request("POST", "/v1/sequences", options);
  }

  /** Pause an active sequence. */
  pauseSequence(id: string): Promise<{ id: string; status: string }> {
    return this.request("PATCH", `/v1/sequences/${encodeURIComponent(id)}`, { status: "paused" });
  }

  /** Resume a paused sequence. */
  resumeSequence(id: string): Promise<{ id: string; status: string }> {
    return this.request("PATCH", `/v1/sequences/${encodeURIComponent(id)}`, { status: "active" });
  }

  /** Cancel a sequence and all active enrollments. */
  deleteSequence(id: string): Promise<{ id: string; status: string; cancelledEnrollments: number }> {
    return this.request("DELETE", `/v1/sequences/${encodeURIComponent(id)}`);
  }

  /** Enroll contacts into a sequence. Max 100 per request. */
  enrollContacts(sequenceId: string, options: EnrollContactsOptions): Promise<EnrollResult> {
    if (!options.contacts || options.contacts.length === 0)
      throw new Error('"contacts" must be a non-empty array');
    return this.request("POST", `/v1/sequences/${encodeURIComponent(sequenceId)}/enroll`, options);
  }

  // ── Send ───────────────────────────────────────────────────────────────────

  /**
   * Send an email from a mailbox on the API key's domain.
   *
   * - type "transactional" (default): one email to all recipients together.
   * - type "campaign": one individual email per recipient, all tracked under a shared batchId.
   * - scheduledAt: schedule for a future unix ms timestamp instead of sending now.
   */
  send(options: SendEmailOptions): Promise<SendEmailResult> {
    const { from, to, subject, html, text, type, scheduledAt } = options;

    if (!from) throw new Error('"from" is required');
    if (!to || (Array.isArray(to) && to.length === 0)) throw new Error('"to" is required');
    if (!subject) throw new Error('"subject" is required');
    if (!html && !text) throw new Error('Either "html" or "text" is required');
    if (scheduledAt !== undefined && scheduledAt <= Date.now())
      throw new Error('"scheduledAt" must be a future timestamp');

    return this.request("POST", "/v1/send", {
      from,
      to: Array.isArray(to) ? to : [to],
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
      ...(type ? { type } : {}),
      ...(scheduledAt !== undefined ? { scheduledAt } : {}),
    });
  }
}

export default Mailmark;
