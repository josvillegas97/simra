begin;
insert into public.tipos_contrato(nombre) values ('Planta'),('Contrato parcial'),('Externo');
insert into public.responsabilidades(principal,secundaria) values ('Silabo','Silabo'),('Creacion de contenido','MDI'),('Creacion de contenido','Guia instructiva'),('Creacion de contenido','Guionizacion'),('Creacion de contenido','Correccion de estilo'),('Creacion de contenido','Videos');
insert into public.tarifarios(nombre) values ('Tarifario inicial SIMRA');
insert into public.tarifas(tarifario_id,responsabilidad_id,tramo,monto_unitario,cantidad_referencia)
select t.id,r.id,v.tramo,case r.secundaria when 'Silabo' then 240 when 'MDI' then 300 when 'Guia instructiva' then v.guia when 'Guionizacion' then 500 when 'Correccion de estilo' then 150 when 'Videos' then 150 end,case when r.secundaria='Videos' then 4 else 1 end
from public.tarifarios t cross join public.responsabilidades r cross join (values ('hasta_2',1000),('3_a_5',1300),('6_o_mas',1600)) v(tramo,guia) where t.nombre='Tarifario inicial SIMRA';
insert into public.tipos_recurso(nombre) values ('Rise'),('Ebook');
commit;
