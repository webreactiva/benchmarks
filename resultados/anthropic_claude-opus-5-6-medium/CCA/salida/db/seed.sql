insert into products (sku, name, price_cents, stock) values
  ('CAMISETA-M', 'Camiseta básica M', 1995, 500),
  ('TAZA-01', 'Taza de cerámica', 1250, 200),
  ('MOCHILA-20L', 'Mochila 20 L', 5990, 50),
  ('LIBRETA-A5', 'Libreta A5', 675, 1000)
on conflict (sku) do nothing;
