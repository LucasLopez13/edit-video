create table conversacion (
    id            bigint generated always as identity primary key,
    titulo        text        not null,
    -- Lo hablado hasta el mensaje resumen_hasta, para no mandar todo el historial en cada pedido.
    resumen       text,
    resumen_hasta bigint      not null default 0,
    creado_en     timestamptz not null default now()
);

create table mensaje (
    id              bigint generated always as identity primary key,
    conversacion_id bigint      not null references conversacion on delete cascade,
    rol             text        not null check (rol in ('ELLA', 'IA')),
    contenido       text        not null default '',
    -- [{seccionId, materialId, materia, material, seccion, pagina}]
    fuentes         jsonb       not null default '[]',
    estado          text        not null default 'LISTO' check (estado in ('ESCRIBIENDO', 'LISTO', 'ERROR')),
    error           text,
    creado_en       timestamptz not null default now()
);

create index mensaje_conversacion_idx on mensaje (conversacion_id, id);

-- Una sola respuesta a la vez por conversación.
create unique index mensaje_escribiendo_idx on mensaje (conversacion_id) where estado = 'ESCRIBIENDO';

alter table idea_contenido add column guion text;
