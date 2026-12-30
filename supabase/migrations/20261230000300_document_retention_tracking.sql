-- Record deletion of private customer documents after each shop's retention window.
alter table public.print_jobs
  add column if not exists document_deleted_at timestamptz;

create index if not exists print_jobs_retention_scan_idx
  on public.print_jobs (shop_id, created_at)
  where document_deleted_at is null;

comment on column public.print_jobs.document_deleted_at is
  'Timestamp when the private source document was removed by the scheduled retention worker.';
