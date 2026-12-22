-- [{nombre, ini, dura, x, y, tamano}]; ver Sticker.java
alter table edicion add column stickers jsonb not null default '[]';
