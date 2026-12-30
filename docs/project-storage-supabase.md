# Saved projects: from localStorage to the student's Supabase account

Steam-Lab will move into the Mindivora site, where each student has
an account. Saved projects must then live on that account (Supabase),
not in one browser. The code is already shaped for that move:

- The UI (`ProjectsModal`, `CircuitWorkspace`) only talks to the
  `ProjectStore` interface in `src/lib/projectStore.ts`:
  `list / search / save / load / delete`, all async.
- Phase 1 (now): `LocalStorageProjectStore` keeps an array of
  `ProjectRecord` in localStorage (`steam_lab_projects_v1`).
- Phase 2 (Mindivora): write `SupabaseProjectStore implements
  ProjectStore` and swap the single `projectStore` export. No UI
  changes.

## Record shape (already the future row shape)

```ts
interface ProjectRecord {
  id: string;            // uuid
  name: string;
  data: ProjectData;     // { title, components, wires, sketches, userCode }
  createdAt: string;     // ISO timestamp
  updatedAt: string;     // ISO timestamp
  ownerId?: string;      // Supabase auth user id (undefined locally)
}
```

`data.components` / `data.wires` are the placed components and wires
exactly as the canvas holds them; `data.sketches` is one sketch per
Arduino component id, so multi-Arduino projects reopen complete.

## Supabase table

```sql
create table public.steam_lab_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index steam_lab_projects_owner_idx
  on public.steam_lab_projects (owner_id, updated_at desc);

alter table public.steam_lab_projects enable row level security;

-- A student sees and changes only their own projects.
create policy "own projects: select" on public.steam_lab_projects
  for select using (auth.uid() = owner_id);
create policy "own projects: insert" on public.steam_lab_projects
  for insert with check (auth.uid() = owner_id);
create policy "own projects: update" on public.steam_lab_projects
  for update using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);
create policy "own projects: delete" on public.steam_lab_projects
  for delete using (auth.uid() = owner_id);
```

Keep `updated_at` fresh with a trigger or set it in the client on
every save (the store already stamps it).

## Mapping the interface to Supabase queries

| ProjectStore method | Supabase query |
| --- | --- |
| `list(ownerId)` | `from('steam_lab_projects').select('*').eq('owner_id', ownerId).order('updated_at', { ascending: false })` |
| `search(query, ownerId)` | same + `.ilike('name', '%' + query + '%')` |
| `save({ id, name, data, ownerId })` | `upsert({ id, owner_id: ownerId, name, data, updated_at: now }).select().single()` |
| `load(id)` | `select('*').eq('id', id).maybeSingle()` |
| `delete(id)` | `delete().eq('id', id)` |

Row ↔ record mapping is a rename only:
`owner_id ↔ ownerId`, `created_at ↔ createdAt`,
`updated_at ↔ updatedAt`; `id`, `name`, `data` are identical.

## Wiring it up on Mindivora

1. The student signs in with the existing Mindivora/Supabase auth;
   `ownerId` is `supabase.auth.getUser()`'s `user.id`. The
   workspace already passes `ownerId: currentUser.id` on save.
2. Instantiate the store with the signed-in client:
   `export const projectStore = new SupabaseProjectStore(supabase)`.
3. Optional one-time migration: on first sign-in, read the local
   store's `list()` and `save()` each record into Supabase with the
   student's `ownerId`, then clear the local key. Records already
   carry the right shape, so this is a plain copy.
4. RLS (above) is the security boundary: even though the client
   sends `owner_id`, a student can never read or overwrite another
   student's projects.
