create table materia (
    id        bigint generated always as identity primary key,
    nombre    text        not null,
    periodo   text,
    enfoque   text,
    creado_en timestamptz not null default now()
);

create table material (
    id               bigint generated always as identity primary key,
    materia_id       bigint      not null references materia on delete cascade,
    titulo           text        not null,
    tipo             text        not null check (tipo in ('PROGRAMA', 'APUNTE', 'BIBLIOGRAFIA')),
    paginas          int,
    estado           text        not null default 'PENDIENTE'
                                 check (estado in ('PENDIENTE', 'LEYENDO', 'LISTO', 'ERROR')),
    error            text,
    intentos         int         not null default 0,
    disponible_desde timestamptz not null default now(),
    -- {resumen, unidades: [{titulo, resumen, temas}], ideas, terminos}, como lo devolvió la IA
    lectura          jsonb,
    creado_en        timestamptz not null default now()
);

create index material_materia_idx on material (materia_id);

create table seccion_material (
    id          bigint generated always as identity primary key,
    material_id bigint not null references material on delete cascade,
    orden       int    not null,
    titulo      text   not null,
    pagina      int,
    texto       text   not null,
    busqueda    tsvector generated always as (to_tsvector('spanish', titulo || ' ' || texto)) stored,
    unique (material_id, orden)
);

create index seccion_busqueda_idx on seccion_material using gin (busqueda);

-- Las que ella guardó sobreviven aunque se borre la materia o el material.
create table idea_contenido (
    id          bigint generated always as identity primary key,
    materia_id  bigint references materia on delete set null,
    material_id bigint references material on delete set null,
    titulo      text        not null,
    angulo      text        not null default 'OTRO'
                            check (angulo in ('MITO', 'EXAMEN', 'ERROR_COMUN', 'ESTUDIO', 'EJEMPLO', 'OTRO')),
    descripcion text        not null default '',
    unidad      text,
    estado      text        not null default 'GUARDADA'
                            check (estado in ('SUGERIDA', 'GUARDADA', 'GRABADA', 'DESCARTADA')),
    creado_en   timestamptz not null default now()
);

alter table termino_glosario add column material_id bigint references material on delete set null;

create table gasto_ia (
    id        bigint generated always as identity primary key,
    uso       text           not null,
    modelo    text           not null,
    entrada   int            not null,
    salida    int            not null,
    usd       numeric(12, 6) not null,
    creado_en timestamptz    not null default now()
);
