alter table video add column duracion double precision;
alter table video add column metadatos jsonb;

create table job (
    id               bigint generated always as identity primary key,
    video_id         uuid        not null references video on delete cascade,
    tipo             text        not null check (tipo in ('PREPARAR', 'TRANSCRIBIR')),
    estado           text        not null default 'PENDIENTE'
                                 check (estado in ('PENDIENTE', 'EN_CURSO', 'TERMINADO', 'ERROR')),
    intentos         int         not null default 0,
    progreso         int         not null default 0,
    error            text,
    latido           timestamptz,
    disponible_desde timestamptz not null default now(),
    creado_en        timestamptz not null default now()
);

create index job_video_idx on job (video_id, id desc);
create index job_abierto_idx on job (id) where estado in ('PENDIENTE', 'EN_CURSO');

create table transcripcion (
    video_id   uuid primary key references video on delete cascade,
    proveedor  text        not null,
    -- [{id, texto, inicio, fin, confianza}], en segundos respecto del original
    originales jsonb       not null,
    corregidas jsonb,
    creado_en  timestamptz not null default now()
);

create table termino_glosario (
    id        bigint generated always as identity primary key,
    termino   text        not null,
    categoria text,
    estado    text        not null default 'APROBADO' check (estado in ('SUGERIDO', 'APROBADO', 'RECHAZADO')),
    prioridad int         not null default 0,
    creado_en timestamptz not null default now()
);

create unique index termino_glosario_termino_idx on termino_glosario (lower(termino));

insert into termino_glosario (termino, categoria) values
    ('Freud', 'Autores'), ('Lacan', 'Autores'), ('Winnicott', 'Autores'), ('Melanie Klein', 'Autores'),
    ('Bowlby', 'Autores'), ('Piaget', 'Autores'), ('Vygotsky', 'Autores'), ('Aaron Beck', 'Autores'),
    ('Albert Ellis', 'Autores'), ('psicoanálisis', 'Conceptos'), ('TCC', 'Conceptos'), ('DSM-5', 'Conceptos'),
    ('transferencia', 'Conceptos'), ('contratransferencia', 'Conceptos'), ('apego', 'Conceptos'),
    ('superyó', 'Conceptos'), ('conductismo', 'Conceptos'), ('objeto transicional', 'Conceptos'),
    ('neurociencias', 'Conceptos'), ('estadio del espejo', 'Conceptos');

-- Los que ya estaban subidos entran a la cola.
insert into job (video_id, tipo) select id, 'PREPARAR' from video where estado = 'SUBIDO' and archivo is not null;
