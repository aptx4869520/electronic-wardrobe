-- Let a workspace delete cascade through outfits that reference its garments.
--
-- outfit_items -> garments is ON DELETE RESTRICT: a garment that an outfit still uses must not
-- be deleted on its own. When a whole workspace is deleted, its garments and outfits are both
-- removed by cascade, but PostgreSQL runs those cascades as separate internal statements and
-- the garment cascade fires before the outfit cascade. The garment rows are then deleted while
-- outfit_items still reference them, so the RESTRICT (and equally a NO ACTION) check rejects
-- the whole workspace delete whenever any outfit exists.
--
-- Fix the ordering instead of weakening the rule: delete a workspace's outfits (and through
-- them its outfit_items) before the workspace row itself is deleted. Deleting a garment that an
-- outfit uses on its own is still rejected with 23503.
--
-- Forward-only: to revert, drop the trigger and the function.

create function public.delete_workspace_outfits_before_workspace()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.outfits where workspace_id = old.id;
  return old;
end;
$$;

revoke all on function public.delete_workspace_outfits_before_workspace() from public;

create trigger workspaces_delete_outfits_first
before delete on public.workspaces
for each row execute function public.delete_workspace_outfits_before_workspace();
