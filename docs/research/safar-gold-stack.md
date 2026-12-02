# Safar Gold: stack research

Research date: 2026-11-27. This is preliminary guidance; workload, offline needs, team skills, integration requirements and hosting budget still need confirmation.

## Recommendation

Keep React/Next.js and TypeScript for the public site and administration UI. Begin the backend as a modular TypeScript application with explicit domain modules and transaction boundaries; expose APIs where needed. A separately deployed API is appropriate when independent clients, integrations, deployment needs or team boundaries justify its operational cost. This is an architectural recommendation, not a claim that a framework guarantees scalability.

Use PostgreSQL as the system of record and Docker for application packaging. Supabase already provides a PostgreSQL database, so choosing PostgreSQL alone does not imply a database-engine migration; choosing self-managed PostgreSQL instead changes responsibility for operations and may require replacing Supabase Auth, Storage, policies, and API features. Verify the actual dependencies before deciding. [Supabase architecture](https://supabase.com/docs/guides/getting-started/architecture), [Supabase database overview](https://supabase.com/docs/guides/database/overview).

Next.js supports deployment as a Docker container with full feature support. Its self-hosting guidance recommends a reverse proxy and describes cache coordination and deployment consistency requirements for multiple instances. [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying), [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting).

## Data and operations

- Define precision and rounding for prices, weights, and amounts. PostgreSQL `numeric` provides exact decimal storage and is recommended for monetary values where exactness matters; application calculations must also preserve precision. [PostgreSQL numeric types](https://www.postgresql.org/docs/17/datatype-numeric.html).
- Protect stock and order changes with appropriate transactions, constraints and concurrency control. Serializable transactions can fail on contention and require retry handling; the isolation choice must follow each business invariant. [PostgreSQL transaction isolation](https://www.postgresql.org/docs/18/transaction-iso.html).
- Docker volumes persist data outside the container lifecycle, but a volume is not a backup strategy. Establish off-host backups, restore drills, recovery objectives and, where required, point-in-time recovery. [Docker volumes](https://docs.docker.com/engine/storage/volumes), [PostgreSQL continuous archiving](https://www.postgresql.org/docs/18/continuous-archiving.html).
- For managed Supabase, select database connection and pooling modes based on the runtime; authentication, row-level security, and service-key use need their own migration review. [Supabase connection guidance](https://supabase.com/docs/guides/database/connecting-to-postgres).

## Decisions before committing

Confirm deployment ownership, target availability and recovery objectives, expected transaction volume, offline operation, number of branches, integrations, and whether existing Supabase services must be retained. Inventory existing schema, permissions and data, rehearse a migration and reconciliation on a copy, and plan cutover and rollback before changing production data.
