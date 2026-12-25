-- Online leaderboard table for Supabase. Players can read the lists and add a
-- result. Nobody can change or delete a row with the public key.
create table public.rlv_scores (
 id bigint generated always as identity primary key,
 board text not null check (board ~ '^[a-z0-9-]{2,40}$'),
 name text not null check (char_length(name) between 1 and 16 and name !~ '[<>&"]'),
 value numeric(12,3) not null check (value > 0 and value < 10000000),
 vehicle text not null default '' check (vehicle ~ '^[a-z0-9]{0,20}$'),
 created_at timestamptz not null default now(),
 unique (board, name, value)
);
create index rlv_scores_board on public.rlv_scores (board, value);
alter table public.rlv_scores enable row level security;
revoke all on public.rlv_scores from anon, authenticated;
grant select (name, value, vehicle, board) on public.rlv_scores to anon;
grant insert (board, name, value, vehicle) on public.rlv_scores to anon;
create policy "Anyone can read results" on public.rlv_scores for select to anon using (true);
create policy "Anyone can add a result" on public.rlv_scores for insert to anon with check (true);
