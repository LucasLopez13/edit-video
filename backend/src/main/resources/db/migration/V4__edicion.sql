alter table job drop constraint job_tipo_check;
alter table job add constraint job_tipo_check check (tipo in ('PREPARAR', 'TRANSCRIBIR', 'RENDERIZAR'));

create table edicion (
    video_id       uuid primary key references video on delete cascade,
    ritmo          text        not null,
    estilo         text        not null,
    color          text        not null check (color ~ '^#[0-9a-f]{6}$'),
    actualizada_en timestamptz not null default now()
);
