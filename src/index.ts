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
  /**
   * Present when some recipients were refused and the email went to the rest:
   * the addresses it did not go to, and why.
   */
  recipients?: RecipientProblem[];
  /** The earlier shape of `recipients`, kept for existing code. */
  blocked?: BlockedRecipient[];
  /** A campaign that stopped part way (a quota ran out): why, and who was not sent to. */
  stopped?: { code: string; message: string; notSent: string[] };
}

/**
 * Why a recipient was refused.
 *
 * - `recipient_invalid`: no mailbox at the address, a disposable address, or not an address
 * - `recipient_suppressed`: hard bounced, complained, on the suppression list, or unsubscribed
 * - `recipient_unverified`: verification did not complete (retry shortly), or the sending policy blocks unconfirmed addresses
 * - `recipient_blocked`: an account limit, such as the plan's contact limit
 */
export type RecipientErrorCode =
  | "recipient_invalid"
  | "recipient_suppressed"
  | "recipient_unverified"
  | "recipient_blocked";

export interface RecipientProblem {
  address: string;
  /** Stable reason code from the send policy, e.g. "invalid_address". */
  reason: string;
  code: RecipientErrorCode;
  /** One plain sentence, e.g. "No mailbox exists for x@example.com. Check the address for typos." */
  message: string;
}

export interface BlockedRecipient {
  email: string;
  reason: string;
  message: string;
  detail?: string;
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

export interface MailmarkOptions {
  /** Override the default API base URL. Useful for self-hosted instances. */
  baseUrl?: string;
}

// ─── Error ────────────────────────────────────────────────────────────────────

export class MailmarkError extends Error {
  /**
   * Machine-readable code, e.g. "recipient_invalid", "recipient_suppressed",
   * "recipient_unverified", "monthly_limit_reached", "sending_paused",
   * "unauthorized" or "internal_error".
   */
  public readonly code?: string;
  /** For recipient errors (422): each address that failed, and why. */
  public readonly recipients?: RecipientProblem[];
  /** For a server fault (500): the request ID to give support. */
  public readonly requestId?: string;

  constructor(
    message: string,
    public readonly status: number,
    public readonly response: unknown
  ) {
    super(message);
    this.name = "MailmarkError";
    const body = (response ?? {}) as Record<string, unknown>;
    if (typeof body.code === "string") this.code = body.code;
    if (Array.isArray(body.recipients)) this.recipients = body.recipients as RecipientProblem[];
    if (typeof body.request_id === "string") this.requestId = body.request_id;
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

    // A proxy or platform error page may not be JSON; report it rather than
    // failing with a JSON parse error that hides the status.
    // Old: const data = (await res.json()) as Record<string, unknown>;
    const raw = await res.text();
    let data: Record<string, unknown>;
    try {
      data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      data = { error: raw.slice(0, 500) || `Request failed with status ${res.status}` };
    }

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
