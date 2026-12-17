-- The policy runs as the reader, who cannot execute the internal two-account helper.
alter policy discoveries_select on public.discoveries
  using (removed_at is null and hidden_at is null and not public.is_blocked_with(creator_id));
