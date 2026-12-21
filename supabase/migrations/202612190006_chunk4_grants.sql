-- OppSift Part 7 Chunk 4: explicit grants for additive workflow tables.
-- Default privileges were hardened by 202612170004, so new tables require
-- explicit grants. RLS policies still govern authenticated browser access.

grant select, insert, update, delete on public.saved_opportunities to service_role;
grant select, insert, update, delete on public.opportunity_applications to service_role;
grant select, insert, update, delete on public.project_training_progress to service_role;
grant select, insert, update, delete on public.contributor_preferences to service_role;

grant select on public.saved_opportunities to authenticated;
grant select on public.opportunity_applications to authenticated;
grant select on public.project_training_progress to authenticated;
grant select on public.contributor_preferences to authenticated;
