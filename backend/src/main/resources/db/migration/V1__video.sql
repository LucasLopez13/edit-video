create table video (
    id         uuid primary key default gen_random_uuid(),
    titulo     text        not null,
    estado     text        not null check (estado in (
                   'SUBIENDO', 'SUBIDO', 'PREPARANDO', 'TRANSCRIBIENDO',
                   'LISTO_PARA_REVISAR', 'RENDERIZANDO', 'TERMINADO', 'ERROR')),
    creado_en  timestamptz not null default now()
);

create index video_creado_en_idx on video (creado_en desc);
