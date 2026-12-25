alter table payment_orders drop constraint payment_orders_enrollment_id_key;
alter table payment_orders add column product text not null default 'CERTIFICATE' check(product in ('CERTIFICATE','LOR'));
alter table payment_orders add unique(enrollment_id,product);
alter table payment_orders add check(product <> 'LOR' or amount=5000);
create table program_letters (
 enrollment_id uuid references enrollments not null,
 kind text not null check(kind in ('OFFER','LOR')),
 payment_id uuid unique references payments,
 pdf bytea not null,
 created_at timestamptz not null default now(),
 primary key(enrollment_id,kind),
 check((kind='OFFER' and payment_id is null) or (kind='LOR' and payment_id is not null))
);
alter table program_letters enable row level security;
