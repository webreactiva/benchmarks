create table if not exists products (
  sku         text primary key,
  name        text    not null,
  price_cents integer not null check (price_cents >= 0),
  stock       integer not null check (stock >= 0),
  active      boolean not null default true
);

create table if not exists orders (
  id              uuid primary key,
  user_id         text        not null,
  idempotency_key text        not null,
  cart_revision   uuid        not null,
  status          text        not null default 'pending_payment',
  total_cents     bigint      not null check (total_cents >= 0),
  created_at      timestamptz not null default now(),
  -- Un reintento con la misma clave no crea otro pedido...
  unique (user_id, idempotency_key),
  -- ...y dos pestañas con claves distintas tampoco pueden comprar el mismo carrito.
  unique (user_id, cart_revision)
);

create table if not exists order_items (
  order_id         uuid    not null references orders (id) on delete cascade,
  sku              text    not null references products (sku),
  name             text    not null,
  quantity         integer not null check (quantity > 0),
  unit_price_cents integer not null,
  primary key (order_id, sku)
);
