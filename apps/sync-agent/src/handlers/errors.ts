/** A job that can never succeed; the web stops retrying it (SyncJobAck.retry = false). */
export class PermanentError extends Error {}
