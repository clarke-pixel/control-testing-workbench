# Clarke's Control Testing Workbench

Internal tool for testing the design and operating effectiveness of controls (Finance, Actuarial, Investments, Risk, SOX), including controls operated by outsourced third parties. Claude suggests which evidence satisfies each sample and pass criterion, with verified verbatim citations; a human tester confirms or overrides every suggestion.

## Quick start

Requires Node 22+.

```bash
cp .env.example .env.local   # then set ANTHROPIC_API_KEY and ANTHROPIC_MODEL
npm run setup                # install, migrate, seed the sample engagement
npm run dev                  # http://localhost:3000
```

Use the "Acting as" switcher in the header to change between the Tester and Reviewer roles.

## Tests

```bash
npm test
```

See `CLAUDE.md` for the stack, conventions, commands and phase status. Deployment and the move to Postgres are documented in Phase 6.
