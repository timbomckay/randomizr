# Self-hosted backend, not Firebase or Supabase

Saved family data, shared access and RSVPs will need a backend. It will be self-hosted, not built on a hosted platform like Firebase or Supabase (the original idea in #15), so the family's data stays under our control and there's no vendor to outgrow. Once the self-hosted app is live, GitHub Pages is retired: keeping a separate static, backend-free deployment is more upkeep than it's worth.

The stack (language, database, family login) is deliberately undecided until the backend work starts. A starting suggestion: a small TypeScript server (Hono on Node or Bun) with SQLite and WebSockets, running in Docker on a home server.
