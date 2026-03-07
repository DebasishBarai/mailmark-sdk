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

const DEFAULT_BASE_URL = "https://harmless-armadillo-386.convex.site";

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
