begin;

create schema express_network;
revoke all on schema express_network from public, anon, authenticated, service_role;

create table express_network.settings (
    id boolean primary key default true check (id),
    system_bp integer not null default 1500 check (system_bp between 0 and 10000),
    referral_bp integer not null default 1000 check (referral_bp between 0 and 10000)
);
insert into express_network.settings default values;

create table express_network.stores (
    id text primary key,
    name text not null,
    province text not null,
    owner text not null,
    username text not null unique check (username = lower(username)),
    package_id text not null check (package_id in ('software', 'franchise')),
    fee integer not null check (fee between 0 and 100000000),
    referrer_id text references express_network.stores(id),
    status text not null check (status in ('active', 'pending')),
    created_at timestamptz not null default now(),
    paid_at timestamptz,
    referral_bp integer check (referral_bp between 0 and 10000),
    referral_fee integer not null default 0 check (referral_fee between 0 and fee),
    check (referrer_id is distinct from id),
    check ((status = 'active') = (paid_at is not null))
);
create index stores_referrer_idx on express_network.stores(referrer_id);

create table express_network.users (
    username text primary key check (username = lower(username)),
    password_hash text not null,
    name text not null,
    role text not null check (role in ('admin', 'store')),
    store_id text unique references express_network.stores(id),
    check ((role = 'store') = (store_id is not null))
);

create table express_network.sessions (
    token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
    username text not null references express_network.users(username) on delete cascade,
    expires_at timestamptz not null
);
create index sessions_expires_at_idx on express_network.sessions(expires_at);

create table express_network.bootstrap (
    id boolean primary key default true check (id),
    token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
    expires_at timestamptz not null,
    used_at timestamptz
);

create table express_network.login_limits (
    key text primary key,
    hits integer not null check (hits > 0),
    expires_at timestamptz not null
);
create index login_limits_expires_at_idx on express_network.login_limits(expires_at);

create table express_network.shipments (
    id text primary key,
    store_id text not null references express_network.stores(id),
    carrier text not null,
    tracking text not null check (tracking = upper(tracking)),
    recipient text not null,
    weight integer not null check (weight between 1 and 100000),
    price integer not null check (price between 0 and 100000000),
    cost integer not null check (cost between 0 and 100000000),
    status text not null check (status in ('received', 'handed', 'delivered', 'cancelled')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    system_bp integer not null check (system_bp between 0 and 10000),
    system_fee integer not null check (system_fee between 0 and greatest(0, price - cost)),
    store_profit integer not null check (store_profit = price - cost - system_fee)
);
create unique index shipments_tracking_idx on express_network.shipments(lower(carrier), tracking);
create index shipments_store_idx on express_network.shipments(store_id, created_at);

create table express_network.shipment_events (
    id bigint generated always as identity primary key,
    shipment_id text not null references express_network.shipments(id),
    status text not null check (status in ('received', 'handed', 'delivered', 'cancelled')),
    username text not null references express_network.users(username),
    created_at timestamptz not null default now()
);
create index shipment_events_shipment_idx on express_network.shipment_events(shipment_id);

create table express_network.payouts (
    id text primary key,
    store_id text not null references express_network.stores(id),
    amount bigint not null check (amount > 0 and amount <= 9007199254740991),
    created_at timestamptz not null default now(),
    reference text not null,
    username text not null references express_network.users(username)
);
create unique index payouts_reference_idx on express_network.payouts(lower(reference));
create index payouts_store_idx on express_network.payouts(store_id, created_at);

create table express_network.system_collections (
    id text primary key,
    store_id text not null references express_network.stores(id),
    amount bigint not null check (amount > 0 and amount <= 9007199254740991),
    created_at timestamptz not null default now(),
    reference text not null,
    username text not null references express_network.users(username)
);
create unique index system_collections_reference_idx on express_network.system_collections(lower(reference));
create index system_collections_store_idx on express_network.system_collections(store_id, created_at);

alter table express_network.settings enable row level security;
alter table express_network.stores enable row level security;
alter table express_network.users enable row level security;
alter table express_network.sessions enable row level security;
alter table express_network.bootstrap enable row level security;
alter table express_network.login_limits enable row level security;
alter table express_network.shipments enable row level security;
alter table express_network.shipment_events enable row level security;
alter table express_network.payouts enable row level security;
alter table express_network.system_collections enable row level security;

revoke all on all tables in schema express_network from public, anon, authenticated, service_role;
revoke all on all sequences in schema express_network from public, anon, authenticated, service_role;
alter default privileges in schema express_network revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema express_network revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema express_network revoke all on functions from public, anon, authenticated, service_role;

commit;
