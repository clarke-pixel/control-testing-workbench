export class AiDisabledError extends Error {
  constructor() {
    super("AI assistance is switched off (manual-only mode). Write the script by hand, or switch AI on in Settings.");
  }
}

export class AiNotConfiguredError extends Error {
  constructor(what: string) {
    super(`AI is not configured: ${what} is not set in .env.local.`);
  }
}

export class AiResponseError extends Error {}
