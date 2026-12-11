# TABERNAGRAM

Plataforma cinematográfica de premiação privada construída com Next.js, Supabase e TypeScript.

## Configuração local

```bash
npm install
cp .env.example .env.local
npm run dev
```

Preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` no `.env.local`.

## Supabase

1. Execute `supabase/schema.sql` no SQL Editor.
2. Execute `supabase/seed.sql` para cadastrar as 8 pessoas, 19 categorias e os seis casais oficiais.
3. Crie um usuário no Supabase Authentication e adicione seu UUID em `admin_accounts`.
4. Gere códigos com `set_participant_code(participant_id, code)` em uma sessão administrativa.
5. Configure `settings.voting` com datas ISO 8601 e `manual_closed`.
6. Após o encerramento, execute `calculate_results(false)`.
7. Valide os resultados e libere a cerimônia com `ceremony_settings.released=true`.
8. Para agendar a publicação, preencha `ceremony_settings.scheduled_at`; a página mostra a contagem regressiva e o acesso aos resultados só é liberado no horário configurado.

Os códigos são armazenados como SHA-256 no banco. Votos são enviados por RPC com uma sessão temporária e validados no servidor. RLS impede alterações públicas diretas.

## Fotografias

Adicione arquivos em `public/images/participants/`: `daleno.png`, `willia.png`, `koelho.png`, `lais.png`, `bibizinha.png`, `goulef.png`, `nerpion.png` e `super-jo.png`.

## Áudio

Coloque `musica.mp3`, `tambor.mp3` e `palmas.mp3` em `public/sounds/`. A trilha fica em loop entre as páginas depois que o visitante ativa o áudio; os efeitos de suspense e aplausos tocam durante a cerimônia. A ativação inicial é necessária devido às regras de reprodução automática dos navegadores.

## Build e deploy

```bash
npm run build
```

Importe o repositório na Vercel e configure as duas variáveis públicas do Supabase.
