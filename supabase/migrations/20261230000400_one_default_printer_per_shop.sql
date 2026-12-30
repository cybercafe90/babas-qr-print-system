-- A shop may have one default printer. Jobs are pinned to the default active device
-- at upload time so an unrelated agent cannot claim another device's queue.
create unique index if not exists printer_devices_one_default_per_shop
  on public.printer_devices (shop_id)
  where is_default = true;
