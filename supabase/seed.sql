insert into participants(name,slug,sort_order) values
('Daleno','daleno',1),('Willia','willia',2),('Koelho','koelho',3),('Lais','lais',4),
('Bibizinha','bibizinha',5),('goulef','goulef',6),('nerpion','nerpion',7),('Super jô','super-jo',8)
on conflict(slug) do update set name=excluded.name,sort_order=excluded.sort_order;

insert into categories(name,kind,position,is_main) values
('Cancelado do Ano','individual',1,false),
('Fofoqueiro do Ano','individual',2,false),
('Personagem Principal do Grupo','individual',3,false),
('Maior Vitimista','individual',4,false),
('Mais Irritante (com carinho)','individual',5,false),
('Mais Desaparecido','individual',6,false),
('Maior Mico do Ano','individual',7,false),
('Frase do Ano','individual',8,false),
('Surto do Ano','individual',9,false),
('Plot Twist do Ano','individual',10,false),
('Melhor Barraco','individual',11,false),
('Maior Flop','individual',12,false),
('Acontecimento Mais Aleatório','individual',13,false),
('Casal do Ano','custom',14,false),
('Maior Pegador','individual',15,false),
('Maior Ímã de Problemas Amorosos','individual',16,false),
('Melhor Desenvolvimento de Personagem','individual',17,false),
('O Inesquecível','individual',18,false),
('MVP do Ano','individual',19,true)
on conflict do nothing;

do $$
declare c record; p record;
begin
  for c in select id,name from categories where kind='individual' loop
    for p in select id,name,photo_url,sort_order from participants loop
      insert into nominees(category_id,participant_id,name,photo_url,sort_order)
      values(c.id,p.id,p.name,p.photo_url,p.sort_order)
      on conflict do nothing;
    end loop;
  end loop;
  insert into nominees(category_id,name,sort_order)
  select id,n.name,n.sort_order
  from categories c cross join lateral (
    values ('Willia e Let',1),('Koelho e Let',2),('Nerpion e Nat',3),
           ('Super Jô e Nerpion',4),('Goulef e Nerpion',5),('Daleno e Lais',6)
  ) n(name,sort_order)
  where c.name='Casal do Ano'
  on conflict do nothing;
end $$;
