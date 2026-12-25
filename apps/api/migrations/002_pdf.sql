alter table certificates add column pdf bytea;
create index submissions_by_time on submissions(created_at);
create index queue_claim on evaluation_jobs(status,updated_at);
