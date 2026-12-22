-- archivo: ruta relativa a la carpeta de datos. tamano: bytes que tiene que tener completo.
-- Lo recibido hasta el momento es el tamaño real del archivo en disco.
alter table video add column archivo text;
alter table video add column tamano bigint check (tamano > 0);
