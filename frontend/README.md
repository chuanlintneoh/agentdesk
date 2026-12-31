# AgentDesk frontend

One page, built with Next.js, React, TypeScript and Tailwind CSS. It sends a question to the backend, draws the agent's route while the answer is worked out, and puts the answer on a sign at the end.

## Run it

```bash
npm ci
npm run dev        # http://localhost:3000
```

It needs the backend on `http://localhost:8000` (see the [project README](../README.md)).

To use another address, set `NEXT_PUBLIC_BACKEND_API_URL` when building. It is fixed at build time.

## Check it

```bash
npm run lint
npm test           # recordings, headlines, the stream and what is rendered; needs Node 22.18 or later
npm run build      # also checks the types
```
